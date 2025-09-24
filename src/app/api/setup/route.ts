
import { NextResponse } from 'next/server';
import { setupSharePoint } from '@/lib/sharepoint';

export async function POST() {
  try {
    const result = await setupSharePoint();
    if (result.success) {
      return NextResponse.json(result, { status: 200 });
    }
    // The setup function returned a failure, but didn't throw an error.
    // The 'result' object contains the detailed error message and logs.
    return NextResponse.json(result, { status: 500 });
  } catch (e: any) {
    // An unexpected error was thrown.
    console.error("Critical error in /api/setup route:", e);

    let detailedMessage = "An unknown server error occurred during setup.";
    let logs: string[] = [];

    if (e.body) {
        try {
            const errorBody = JSON.parse(e.body);
            if (errorBody.error && errorBody.error.message) {
                detailedMessage = `SharePoint API Error: ${errorBody.error.message}`;
            }
        } catch (parseError) {
            console.error("Could not parse SharePoint error body:", e.body);
        }
    } else if (e.message) {
        detailedMessage = e.message;
    }

    if (e.logs && Array.isArray(e.logs)) {
        logs = e.logs;
    }
    
    logs.push("--- A CRITICAL ERROR OCCURRED ---");
    logs.push(detailedMessage);
    
    // We log the detailed error for debugging, but return a generic message to the client.
    console.error("Setup failed with detail:", detailedMessage);

    return NextResponse.json({ 
        success: false, 
        message: "An unknown server error occurred during setup.",
        logs: logs,
    }, { status: 500 });
  }
}
