# bienemed Investor Portal

This application is the **bienemed Investor Portal**, a web app designed for managing financial investments. It's built with Next.js and uses SharePoint as its database. The portal serves two distinct types of users: regular **Investors** and **Admins**.

Here is a step-by-step breakdown of the application's functionality:

### 1. One-Time Setup (`/setup`)

This is the very first step required to make the app functional.
*   **Purpose:** To automatically create and configure all the necessary data structures (lists and libraries) in your SharePoint site.
*   **Process:** An administrator visits the `/setup` page and clicks a button. This triggers an API call that connects to SharePoint and creates the following:
    *   **`Users` List:** Stores login credentials (email, password) and a flag to identify if a user is an `Admin`. It also creates a default `admin@bienemed.com` user.
    *   **`InvestorDetails` List:** Stores a profile for each investor, including their full name, contact information, and banking details for ACH payouts.
    *   **`Investments` List:** Stores individual investment records. Each record includes details like the investment amount, APR, maturity date, and is linked to a specific investor from the `InvestorDetails` list.
    *   **`Investor-Docs` Document Library:** A secure place to store investor-related files, such as scanned copies of cancelled cheques.

### 2. Login & Authentication (`/login`)

*   **Purpose:** To provide secure, role-based access to the portal.
*   **Process:** Users enter their email and password. The system checks their credentials against the `Users` list in SharePoint.
    *   On successful login, a secure session cookie is created in the user's browser.
    *   The user is then redirected to their main dashboard.
    *   If the user is not logged in, they are automatically sent back to the login page.

### 3. Investor Experience (What a regular investor sees)

#### a. Dashboard (`/dashboard`)

This is the main landing page after an investor logs in. It provides a high-level financial summary of their portfolio, displayed in several key metric cards:
*   **Total Investment:** The total sum of their active investments.
*   **YTD Returns:** The total returns earned from investments that have already matured this year.
*   **Next Payout:** The amount and date of the next upcoming payout from an active investment.
*   **Average APR:** The weighted average annual percentage rate across all their active investments.
*   It also includes a placeholder for a future "Upcoming Payouts" calendar view.

#### b. ACH Information (`/onboarding`)

This page allows investors to securely manage their banking information for receiving funds.
*   **If information is missing:** The user is presented with a form to enter their bank name, routing number, account number, beneficiary name, and upload a voided cheque for verification.
*   **If information is complete:** The user sees a confirmation screen displaying the information they have on file, with an option to view their uploaded cheque.

### 4. Admin Experience (What an administrator sees)

Admins have access to everything an investor sees, plus a special admin section.

#### a. Admin Page (`/admin`)

This page provides tools for managing all investors in the system.
*   **Create New Investor:** An admin can enter an email address to create a new investor profile. This sends an "invite" (currently logged to the console) for the new user to complete their onboarding.
*   **Investor Overview:** A comprehensive table that lists every investor in the system, showing their name, email, and investor type. This gives the admin a complete view of all user accounts.

### 5. Backend and Data

*   **SharePoint:** Acts as the database for the entire application. All user data, investor profiles, investment records, and uploaded documents are stored securely in the SharePoint lists and libraries created during setup.
*   **Server Actions:** The app uses Next.js Server Actions to securely handle all form submissions (like login, onboarding, and creating investors). The logic to communicate with SharePoint is encapsulated in these server-side functions, ensuring that sensitive credentials and data operations are never exposed to the user's browser.
