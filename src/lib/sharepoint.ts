
'use server';

import 'isomorphic-fetch';
import { Client } from '@microsoft/microsoft-graph-client';
import type { Site, List, ListItem, ColumnDefinition, DriveItem } from '@microsoft/microsoft-graph-types';
import { getSession } from './session';

// =========================================================================
// Error & String Helpers
// =========================================================================

function asMessage(e: any): string {
    try {
        const body = JSON.parse(e.body);
        if (body.error && body.error.message) {
            return body.error.message;
        }
    } catch { /* ignore */ }
    return e.message || 'An unknown error occurred';
}

function escapeODataString(value: string) {
  return value.replace(/'/g, "''");
}

// =========================================================================
// Authentication & Client Initialization
// =========================================================================

async function getAccessToken(): Promise<string> {
  const { TENANT_ID, CLIENT_ID, CLIENT_SECRET } = process.env;
  if (!TENANT_ID || !CLIENT_ID || !CLIENT_SECRET) {
    throw new Error('Missing SharePoint OAuth environment variables.');
  }
  const url = `https://login.microsoftonline.com/${TENANT_ID}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
    client_secret: CLIENT_SECRET,
  });
  const response = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!response.ok) throw new Error(`Failed to get access token: ${response.statusText} - ${await response.text()}`);
  return ((await response.json()) as TokenResponse).access_token;
}

function getAuthenticatedClient(accessToken: string): Client {
  return Client.init({ authProvider: (done) => done(null, accessToken) });
}

// =========================================================================
// Core SharePoint Interaction Functions (Get Site, List, etc.)
// =========================================================================

async function getSite(client: Client, siteName: string, logs: string[]): Promise<Site> {
    const { SHAREPOINT_SITE_ID } = process.env;

    if (SHAREPOINT_SITE_ID) {
        try {
            logs.push(`Attempting to get site by ID: ${SHAREPOINT_SITE_ID}`);
            const siteById = await client.api(`/sites/${SHAREPOINT_SITE_ID}`).get();
            logs.push(`Successfully found site '${siteById.displayName}' using Site ID.`);
            return siteById;
        } catch (error: any) {
            logs.push(`Error fetching site by ID '${SHAREPOINT_SITE_ID}'. Falling back to search. Error: ${error.message}`);
        }
    }

    const { SHAREPOINT_HOST } = process.env;
    if (!SHAREPOINT_HOST) throw new Error('SHAREPOINT_HOST is required for site lookup by name.');

    logs.push(`Falling back to search for site name: '${siteName}' on host '${SHAREPOINT_HOST}'`);
    try {
        const searchRequest = await client.api(`/sites?search=${siteName}`).get();
        const matchingSite = searchRequest?.value?.find((site: Site) => site.displayName?.toLowerCase() === siteName.toLowerCase());
        if (matchingSite) {
            logs.push(`Found site '${matchingSite.displayName}' by search.`);
            return matchingSite;
        }

        logs.push(`Search didn't find a direct match. Trying lookup by relative path: /sites/${siteName}`);
        const siteByPath = await client.api(`/sites/${SHAREPOINT_HOST}:/sites/${siteName}`).get();
        logs.push(`Found site '${siteByPath.displayName}' by relative path.`);
        return siteByPath;
    } catch (error: any) {
        if (error.statusCode === 404) throw new Error(`Could not find SharePoint site '${siteName}'. Please verify the site name and API permissions.`);
        throw new Error(`An error occurred while accessing SharePoint site '${siteName}': ${asMessage(error)}`);
    }
}

async function getSharePointList(client: Client, siteId: string, listName: string): Promise<List | null> {
    const list = await client.api(`/sites/${siteId}/lists`).filter(`displayName eq '${escapeODataString(listName)}'`).get();
    return list.value[0] || null;
}

// =========================================================================
// Setup and Schema Management (The Source of Truth)
// =========================================================================

// Find a column's internal name by internal or display name
async function getInternalName(
  client: Client,
  siteId: string,
  listId: string,
  logicalName: string
): Promise<string> {
  const res = await client.api(`/sites/${siteId}/lists/${listId}/columns`).get();
  const cols: ColumnDefinition[] = res.value;
  let col = cols.find(c => c.name === logicalName);
  if (col?.name) return col.name;
  col = cols.find(c => (c.displayName || '').toLowerCase() === logicalName.toLowerCase());
  if (col?.name) return col.name;
  throw new Error(`Column '${logicalName}' not found on list ${listId}.`);
}


async function ensureColumn(client: Client, siteId: string, listId: string, columnDef: any, logs: string[]) {
  try {
    const existingColumnsResult = await client.api(`/sites/${siteId}/lists/${listId}/columns`).get();
    const existingColumns: ColumnDefinition[] = existingColumnsResult.value;

    const targetName = columnDef.name as string;
    const existing =
      existingColumns.find(c => c.name === targetName) ||
      existingColumns.find(c => (c.displayName || '').toLowerCase() === targetName.toLowerCase());

    if (existing) {
      const wantIndexed = typeof columnDef.indexed === 'boolean' ? columnDef.indexed : undefined;
      if (typeof wantIndexed === 'boolean' && existing.indexed !== wantIndexed) {
        await client.api(`/sites/${siteId}/lists/${listId}/columns/${existing.id}`).patch({ indexed: wantIndexed });
        logs.push(`UPDATED: Column '${existing.name}' index => ${wantIndexed}`);
      } else {
        logs.push(`OK: Column '${existing.name}' already exists. Skipping.`);
      }
      return;
    }

    logs.push(`ACTION: Creating column '${targetName}'...`);
    await client.api(`/sites/${siteId}/lists/${listId}/columns`).post(columnDef);
    logs.push(`SUCCESS: Column '${targetName}' created.`);
  } catch (e: any) {
    const msg = (() => { try { return JSON.parse(e.body)?.error?.message || e.message; } catch { return e.message; } })();
    if (msg?.includes('already exists')) {
      logs.push(`WARN: Column '${columnDef.name}' exists (race). Skipping.`);
      return;
    }
    logs.push(`ERROR: Failed to create column '${columnDef.name}': ${msg}`);
    throw e;
  }
}

async function getColumnByName(client: Client, siteId: string, listId: string, columnName: string): Promise<ColumnDefinition | null> {
    const columns = (await client.api(`/sites/${siteId}/lists/${listId}/columns`).get()).value;
    return columns.find((c: ColumnDefinition) => c.name === columnName || c.displayName === columnName) || null;
}

async function ensureList(client: Client, siteId: string, listName: string, template: "genericList", logs: string[]): Promise<List> {
    let list = await getSharePointList(client, siteId, listName);
    if (list) {
        logs.push(`OK: List '${listName}' already exists.`);
        return list;
    }
    logs.push(`ACTION: List '${listName}' not found, creating it...`);
    list = await client.api(`/sites/${siteId}/lists`).post({ displayName: listName, list: { template } });
    logs.push(`SUCCESS: List '${listName}' created.`);
    return list;
}

async function ensureDocumentLibrary(client: Client, siteId: string, listName: string, logs: string[]): Promise<List> {
    let list = await getSharePointList(client, siteId, listName);
    if (list) {
        logs.push(`OK: Document library '${listName}' already exists.`);
        return list;
    }
    logs.push(`ACTION: Document library '${listName}' not found, creating it...`);
    list = await client.api(`/sites/${siteId}/lists`).post({ displayName: listName, list: { template: 'documentLibrary' } });
    logs.push(`SUCCESS: Document library '${listName}' created.`);
    return list;
}

// Ensure the simple metadata on Investor-Docs (no lookups)
async function ensureDocsSimpleMetadata(
  client: Client,
  siteId: string,
  docsListId: string,
  logs: string[] = []
): Promise<{ investorNumericIdCol: string }> {
  await ensureColumn(client, siteId, docsListId, { name: 'InvestorNumericId', number: {}, indexed: true }, logs);
  await ensureColumn(client, siteId, docsListId, { name: 'DocumentType', choice: { choices: ['CancelledCheque', 'Other'] } }, logs);

  const investorNumericIdCol = await getInternalName(client, siteId, docsListId, 'InvestorNumericId');
  return { investorNumericIdCol };
}

export async function setupSharePoint() {
    const logs: string[] = [];
    const { SHAREPOINT_SITE_NAME } = process.env;
    if (!SHAREPOINT_SITE_NAME) {
        return { success: false, message: "SharePoint site name is not configured.", logs };
    }

    try {
        logs.push("--- Starting SharePoint Setup ---");
        const client = getAuthenticatedClient(await getAccessToken());
        logs.push("Successfully obtained Access Token.");
        const site = await getSite(client, SHAREPOINT_SITE_NAME, logs);
        logs.push(`SUCCESS: Connected to SharePoint site '${site.displayName}' with ID: ${site.id!}`);


        // --- Step 1: Ensuring Lists and Libraries ---
        logs.push("\n--- Step 1: Ensuring Lists and Libraries ---");
        const usersList = await ensureList(client, site.id!, 'Users', 'genericList', logs);
        const investorDetailsList = await ensureList(client, site.id!, 'InvestorDetails', 'genericList', logs);
        const investmentsList = await ensureList(client, site.id!, 'Investments', 'genericList', logs);
        const docsList = await ensureDocumentLibrary(client, site.id!, 'Investor-Docs', logs);
        
        
        // --- Step 2: Ensuring Columns for 'Users' List ---
        logs.push("\n--- Step 2: Ensuring Columns for 'Users' List ---");
        await ensureColumn(client, site.id!, usersList.id!, { name: 'Email', text: {}, indexed: true }, logs);
        await ensureColumn(client, site.id!, usersList.id!, { name: 'Password', text: {} }, logs);
        await ensureColumn(client, site.id!, usersList.id!, { name: 'IsAdmin', boolean: {} }, logs);


        // --- Step 3: Creating Default Admin User ---
        logs.push("\n--- Step 3: Creating Default Admin User ---");
        const { user: adminUser } = await getUserByEmail('admin@bienemed.com');
        if (!adminUser) {
            logs.push("ACTION: Admin user not found, creating default admin...");
            const adminUserData = { fields: { Title: 'admin@bienemed.com', Email: 'admin@bienemed.com', Password: 'password', IsAdmin: true } };
            await client.api(`/sites/${site.id}/lists/${usersList.id}/items`).post(adminUserData);
            logs.push("SUCCESS: Default admin user created.");
        } else {
            logs.push("OK: Default admin user already exists.");
        }


        // --- Step 4: Ensuring Columns for 'InvestorDetails' List ---
        logs.push("\n--- Step 4: Ensuring Columns for 'InvestorDetails' List ---");
        const titleCol = await getColumnByName(client, site.id!, investorDetailsList.id!, 'Title');
        if (titleCol?.id && titleCol.displayName !== 'Investor ID') {
            await client.api(`/sites/${site.id}/lists/${investorDetailsList.id}/columns/${titleCol.id}`).patch({ displayName: 'Investor ID' });
            logs.push("UPDATED: Renamed 'Title' column to 'Investor ID'.");
        }
        const investorDetailsColumns = [
            { name: 'FullName', text: {}, indexed: true },
            { name: 'AuthorizedRepresentative', text: {} },
            { name: 'Email', text: {}, indexed: true },
            { name: 'Phone', text: {} },
            { name: 'Address', text: { allowMultipleLines: true } },
            { name: 'InvestorType', choice: { choices: ['Individual', 'LLC'] } },
            { name: 'BankName', text: {} },
            { name: 'RoutingNumber', text: {} },
            { name: 'AccountNumber', text: {} },
            { name: 'BeneficiaryName', text: {} },
            { name: 'UserEmail', lookup: { listId: usersList.id!, columnName: 'Email' }, indexed: true },
        ];
        for (const colDef of investorDetailsColumns) {
            await ensureColumn(client, site.id!, investorDetailsList.id!, colDef, logs);
        }

        // --- Step 5: Ensuring Columns for 'Investments' List ---
        logs.push("\n--- Step 5: Ensuring Columns for 'Investments' List ---");
        const investmentsColumns = [
            { name: 'LeadGenerator', choice: { choices: ['Preetham', 'Anand', 'Praneeth'] } },
            { name: 'LoanType', choice: { choices: ['Unsecured', 'Secured'] } },
            { name: 'APR', number: {} },
            { name: 'Amount', currency: { locale: 'en-US' } },
            { name: 'Stage', choice: { choices: ['Loan Active','Contract Pending','Contract Sent','Negotiation','Matured'] } },
            { name: 'StartDate', dateTime: {} },
            { name: 'MaturityDate', dateTime: {} },
            { name: 'Notes', text: { allowMultipleLines: true } },
        ];
        for (const colDef of investmentsColumns) {
            await ensureColumn(client, site.id!, investmentsList.id!, colDef, logs);
        }


        // --- Step 6: Ensuring Lookup Columns for 'Investments' (Primary and Secondary) ---
        logs.push("\n--- Step 6: Ensuring Lookup Columns (Primary and Secondary) ---");
        await ensureColumn(client, site.id!, investmentsList.id!, { name: 'InvestorName', lookup: { listId: investorDetailsList.id!, columnName: 'FullName' }, indexed: true }, logs);
        
        const investorNameCol = await getColumnByName(client, site.id!, investmentsList.id!, 'InvestorName');
        if (investorNameCol?.id) {
            await ensureColumn(client, site.id!, investmentsList.id!, { 
                name: 'InvestorID', 
                lookup: { listId: investorDetailsList.id!, columnName: 'Title', primaryLookupColumnId: investorNameCol.id }, 
                indexed: true 
            }, logs);
        } else {
            logs.push("WARN: 'InvestorName' column not found; cannot create secondary 'InvestorID' lookup. This might happen on first run and resolve on second.");
        }


        // --- Step 7: Ensuring Columns for 'Investor-Docs' Library ---
        logs.push("\n--- Step 7: Ensuring Columns for 'Investor-Docs' Library ---");
        // No lookups here anymore:
        await ensureColumn(client, site.id!, docsList.id!, { name: 'InvestorNumericId', number: {}, indexed: true }, logs);
        await ensureColumn(client, site.id!, docsList.id!, { name: 'DocumentType', choice: { choices: ['CancelledCheque', 'Other'] } }, logs);
        // If an old 'InvestorName' lookup exists, we simply ignore it; we don't depend on it.


        logs.push("\n--- SharePoint Setup Completed Successfully ---");
        return { success: true, message: `SharePoint is configured successfully.`, logs };

    } catch (error: any) {
        const errorMessage = asMessage(error);
        logs.push(`--- A CRITICAL ERROR OCCURRED DURING SHAREPOINT SETUP ---`);
        logs.push(`ERROR: ${errorMessage}`);
        console.error("Full error object for debugging:", JSON.stringify(error, null, 2));
        throw new Error(`Setup failed. Details: ${errorMessage}`, { cause: error });
    }
}

// =========================================================================
// Data Types
// =========================================================================

export type Investor = {
    id: string; // Title field, e.g., INV-0001
    numericId: string; // SharePoint list item ID
    fullName: string;
    email: string;
    investorType: 'Individual' | 'LLC' | null;
    phone?: string;
    address?: string;
    bankName?: string;
    beneficiaryName?: string;
    routingNumber?: string;
    accountNumber?: string;
    authorizedRepresentative?: string;
}

// =========================================================================
// Data Access Functions
// =========================================================================

export async function getUserByEmail(email: string): Promise<{user: any, error: string | null}> {
    const { SHAREPOINT_SITE_NAME } = process.env;
    if (!SHAREPOINT_SITE_NAME) return { user: null, error: "SharePoint site name not configured." };

    try {
        const client = getAuthenticatedClient(await getAccessToken());
        const site = await getSite(client, SHAREPOINT_SITE_NAME, []);
        const list = await getSharePointList(client, site.id!, 'Users');
        if (!list?.id) return { user: null, error: "The 'Users' list could not be found." };

        const filterQuery = `fields/Email eq '${escapeODataString(email)}'`;
        const itemsResponse = await client.api(`/sites/${site.id}/lists/${list.id}/items`).filter(filterQuery).expand('fields').get();
        
        if (!itemsResponse?.value?.length) return { user: null, error: null };

        const userItem = itemsResponse.value[0];
        return {
            user: {
                id: userItem.id,
                email: userItem.fields?.['Email'],
                password: userItem.fields?.['Password'],
                isAdmin: userItem.fields?.['IsAdmin'] || false,
            },
            error: null
        };
    } catch(error: any) {
        console.error('Error in getUserByEmail:', error);
        return { user: null, error: `An unexpected error occurred while fetching user data: ${asMessage(error)}` };
    }
}

export async function getInvestorByEmail(email: string): Promise<{ investor: Investor | null; error: string | null }> {
    const { SHAREPOINT_SITE_NAME } = process.env;
    if (!SHAREPOINT_SITE_NAME) return { investor: null, error: "SharePoint site name not configured." };

    try {
        const client = getAuthenticatedClient(await getAccessToken());
        const site = await getSite(client, SHAREPOINT_SITE_NAME, []);
        const list = await getSharePointList(client, site.id!, "InvestorDetails");
        if (!list?.id) return { investor: null, error: null }; // Not an error, just no profile yet

        const filterQuery = `fields/Email eq '${escapeODataString(email)}'`;
        const itemsResponse = await client.api(`/sites/${site.id}/lists/${list.id}/items`).filter(filterQuery).expand("fields").get();
        const item: ListItem | undefined = itemsResponse?.value?.[0];

        if (!item) return { investor: null, error: null };

        const f = item.fields!;
        const investor: Investor = {
            id: f["Title"],
            numericId: item.id!,
            fullName: f["FullName"],
            email: f["Email"],
            phone: f["Phone"],
            address: f["Address"],
            investorType: f["InvestorType"],
            bankName: f["BankName"],
            beneficiaryName: f["BeneficiaryName"],
            routingNumber: f["RoutingNumber"],
            accountNumber: f["AccountNumber"],
            authorizedRepresentative: f["AuthorizedRepresentative"],
        };
        return { investor, error: null };
    } catch (error: any) {
        console.error("Error in getInvestorByEmail:", error);
        return { investor: null, error: `An unexpected error occurred fetching investor data: ${asMessage(error)}` };
    }
}


export async function getInvestments(email: string) {
  const { SHAREPOINT_SITE_NAME } = process.env;
  if (!SHAREPOINT_SITE_NAME || !email) return [];
  
  try {
    const { investor } = await getInvestorByEmail(email);
    if (!investor) return [];

    const client = getAuthenticatedClient(await getAccessToken());
    const site = await getSite(client, SHAREPOINT_SITE_NAME, []);
    const list = await getSharePointList(client, site.id!, 'Investments');
    if (!list) return [];

    const items = await client.api(`/sites/${site.id}/lists/${list.id}/items`)
      .filter(`fields/InvestorNameLookupId eq ${investor.numericId}`)
      .expand('fields($select=Title,Amount,APR,MaturityDate,Stage,InvestorID,InvestorName)')
      .get();
    
    return items.value.map((item: ListItem) => ({
      id: item.id!,
      name: item.fields?.['InvestorName']?.['LookupValue'] || 'N/A',
      amount: item.fields?.['Amount'] || 0,
      return: (item.fields?.['APR'] || 0) * 100, // SharePoint stores 25% as 0.25
      payoutDate: item.fields?.['MaturityDate'] ? new Date(item.fields['MaturityDate']).toISOString() : 'N/A',
      status: item.fields?.['Stage'] || 'N/A',
    }));
  } catch(error) {
    console.error('Error fetching investments:', error);
    return [];
  }
}

export async function getAllInvestors(): Promise<{investors: Investor[], error: string | null}> {
    const { SHAREPOINT_SITE_NAME } = process.env;
    if (!SHAREPOINT_SITE_NAME) return { investors: [], error: "SharePoint site name not configured." };

    try {
        const client = getAuthenticatedClient(await getAccessToken());
        const site = await getSite(client, SHAREPOINT_SITE_NAME, []);
        const list = await getSharePointList(client, site.id!, 'InvestorDetails');
        if (!list?.id) return { investors: [], error: "The 'InvestorDetails' list could not be found." };

        const itemsResponse = await client.api(`/sites/${site.id}/lists/${list.id}/items`).expand('fields').get();
        if (!itemsResponse?.value) return { investors: [], error: null };

        const investors = itemsResponse.value.map((item: ListItem) => {
            const fields = item.fields;
            return {
                id: fields?.['Title'],
                numericId: item.id!,
                fullName: fields?.['FullName'] || 'N/A',
                email: fields?.['Email'],
                investorType: fields?.['InvestorType'],
            }
        }).filter((inv: any) => inv.id);
        return { investors, error: null };
    } catch(error: any) {
        console.error('Error in getAllInvestors:', error);
        return { investors: [], error: `An unexpected error occurred fetching investors: ${asMessage(error)}` };
    }
}

export async function addInvestorDetails(formData: FormData): Promise<{success: boolean, message: string, data?: any}> {
    const { SHAREPOINT_SITE_NAME } = process.env;
    if (!SHAREPOINT_SITE_NAME) return { success: false, message: "SharePoint site name not configured." };
    
    const investorData = Object.fromEntries(formData.entries());
    const email = investorData.email as string;

    try {
        const client = getAuthenticatedClient(await getAccessToken());
        const site = await getSite(client, SHAREPOINT_SITE_NAME, []);
        const list = await getSharePointList(client, site.id!, 'InvestorDetails');
        if (!list?.id) return { success: false, message: "'InvestorDetails' list not found." };

        let { user: userItem } = await getUserByEmail(email);
        if (!userItem) {
            const usersList = await getSharePointList(client, site.id!, 'Users');
            if (!usersList) throw new Error("Users list not found");
            const createdUser = await client.api(`/sites/${site.id}/lists/${usersList.id}/items`).post({ fields: { Email: email, Title: email, Password: 'password', IsAdmin: false }});
            userItem = { id: createdUser.id };
        }
        
        const initialListItem = {
            fields: {
                FullName: investorData.fullName,
                AuthorizedRepresentative: investorData.authorizedRepresentative,
                InvestorType: investorData.investorType,
                Email: email,
                Phone: investorData.phone,
                Address: investorData.address,
                UserEmailLookupId: Number(userItem.id)
            }
        };

        const createdItem: ListItem = await client.api(`/sites/${site.id}/lists/${list.id}/items`).post(initialListItem);
        const numericId = createdItem.id!;
        const investorId = `INV-${numericId.padStart(4, '0')}`;

        await client.api(`/sites/${site.id}/lists/${list.id}/items/${numericId}/fields`).patch({ Title: investorId });
       
        const { investor: createdInvestor } = await getInvestorByEmail(email);
        return { success: true, message: "Investor profile created.", data: { investor: createdInvestor } };
    } catch (error) {
        console.error('Error adding investor details:', error);
        return { success: false, message: `An error occurred creating the investor: ${asMessage(error)}` };
    }
}

export async function updateInvestorDetails(numericId: string, formData: FormData): Promise<{ success: boolean; message: string; data?: any }> {
    const { SHAREPOINT_SITE_NAME } = process.env;
    if (!SHAREPOINT_SITE_NAME) return { success: false, message: "SharePoint site name not configured." };
  
    const investorData = Object.fromEntries(formData.entries());
    const chequeFile = investorData.cancelledCheque as File | null;
    const libraryName = 'Investor-Docs';

    try {
        const client = getAuthenticatedClient(await getAccessToken());
        const site = await getSite(client, SHAREPOINT_SITE_NAME, []);
        const list = await getSharePointList(client, site.id!, "InvestorDetails");
        if (!list?.id) throw new Error("The 'InvestorDetails' list could not be found.");

        const fieldsToUpdate: Record<string, any> = {
            BankName: investorData.bankName ?? null,
            RoutingNumber: investorData.routingNumber ?? null,
            AccountNumber: investorData.accountNumber ?? null,
            BeneficiaryName: investorData.beneficiaryName ?? null,
        };

        try {
            await client.api(`/sites/${site.id}/lists/${list.id}/items/${numericId}/fields`).patch(fieldsToUpdate);
        } catch (e) {
            throw new Error(`Failed to update bank fields: ${asMessage(e)}`);
        }

        let uploadedFileResult: DriveItem | null = null;

        if (chequeFile && chequeFile.size > 0) {
            try {
                // Ensure lib + minimal columns
                const docsList = await ensureDocumentLibrary(client, site.id!, libraryName, []);
                const { investorNumericIdCol } = await ensureDocsSimpleMetadata(client, site.id!, docsList.id!, []);
            
                // Resolve drive for library
                const docsDrive = await client.api(`/sites/${site.id}/lists/${docsList.id}/drive`).get();
            
                // Get investor item to read Investor ID (Title) for filename only
                const investorItem: ListItem = await client
                  .api(`/sites/${site.id}/lists/${list.id}/items/${numericId}?expand=fields`)
                  .get();
                const investorIdString = investorItem.fields?.['Title'] as string | undefined;
            
                // Build final filename (purely cosmetic; no metadata dependency)
                const ext = (chequeFile.name.split('.').pop() || 'bin').toLowerCase();
                const finalFileName = `${(investorIdString || `INV-${numericId}`)}-CancelledCheque.${ext}`;
            
                // Upload
                const uploadPath = `/drives/${docsDrive.id}/root:/${finalFileName}:/content`;
                const fileBuffer = Buffer.from(await chequeFile.arrayBuffer());
                const uploadedDriveItem: DriveItem = await client.api(uploadPath).put(fileBuffer);
            
                // Resolve the list item behind the uploaded file
                const listItemForUpload: ListItem = await client
                  .api(`/drives/${docsDrive.id}/items/${uploadedDriveItem.id}/listItem`)
                  .get();
        
                // Patch listItem fields with *internal* names
                const payload: Record<string, any> = {
                  [investorNumericIdCol]: Number(numericId),
                  DocumentType: 'CancelledCheque',
                };
            
                await client
                  .api(`/drives/${docsDrive.id}/items/${uploadedDriveItem.id}/listItem/fields`)
                  .patch(payload);
            
                // Return the DriveItem with webUrl
                uploadedFileResult = await client.api(`/drives/${docsDrive.id}/items/${uploadedDriveItem.id}`).get();
            } catch (e: any) {
                const msg = (() => { try { return JSON.parse(e.body)?.error?.message || e.message; } catch { return e.message; } })();
                throw new Error(`Failed to upload and tag cheque file: ${msg}`);
            }
        }
  
        const session = await getSession();
        if (!session) throw new Error("Session not found.");
        const { investor } = await getInvestorByEmail(session.email);
  
        if (!uploadedFileResult) {
            const { file } = await getInvestorChequeFile(numericId);
            uploadedFileResult = file;
        }
  
        return {
            success: true,
            message: "Your information has been successfully updated.",
            data: { investor, chequeFile: uploadedFileResult },
        };
    } catch (error) {
        console.error("Error updating investor details:", error);
        return { success: false, message: `An error occurred while updating your information: ${asMessage(error)}` };
    }
}

export async function getInvestorChequeFile(numericId: string): Promise<{ file: DriveItem | null, error: string | null }> {
    const { SHAREPOINT_SITE_NAME } = process.env;
    if (!SHAREPOINT_SITE_NAME) return { file: null, error: "SharePoint site name is not configured in .env" };
    if (!numericId) return { file: null, error: "Investor numeric ID is required." };
  
    try {
        const accessToken = await getAccessToken();
        const client = getAuthenticatedClient(accessToken);
        const site = await getSite(client, SHAREPOINT_SITE_NAME, []);
    
        const docsList = await ensureDocumentLibrary(client, site.id!, 'Investor-Docs', []);
        const { investorNumericIdCol } = await ensureDocsSimpleMetadata(client, site.id!, docsList.id!, []);
    
        // IMPORTANT: filter with the actual internal name
        const filterQuery = `fields/${investorNumericIdCol} eq ${Number(numericId)}`;
    
        const filesResponse = await client.api(`/sites/${site.id}/lists/${docsList.id}/items`)
          .filter(filterQuery)
          .expand('driveItem')
          .get();
    
        if (filesResponse?.value?.length) {
          const match = filesResponse.value.find((li: ListItem) =>
            li.driveItem?.name?.toLowerCase().includes('cancelledcheque')
          ) || filesResponse.value[0];
    
          return { file: match?.driveItem || null, error: null };
        }
    
        return { file: null, error: null };
    } catch (error: any) {
        const msg = (() => { try { return JSON.parse(error.body)?.error?.message || error.message; } catch { return error.message; } })();
        return { file: null, error: `An error occurred while fetching the cheque file: ${msg}` };
    }
}

interface TokenResponse {
  access_token: string;
}

    
