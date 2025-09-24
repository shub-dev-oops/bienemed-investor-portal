
import { NextRequest, NextResponse } from 'next/server';
import { getInvestorByEmail } from '@/lib/sharepoint';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get('email');

  if (!email) {
    return NextResponse.json({ error: 'Email query parameter is required' }, { status: 400 });
  }

  try {
    const { investor, error } = await getInvestorByEmail(email);

    if (error) {
      // Pass the specific error message from SharePoint to the client
      return NextResponse.json({ error }, { status: 500 });
    }

    return NextResponse.json({ investor });

  } catch (e: any) {
    console.error('API Route Error in /api/investor/status:', e);
    let errorMessage = "An unknown server error occurred.";
    if (e.body) {
      try {
        const errorBody = JSON.parse(e.body);
        if (errorBody.error) {
            errorMessage = `SharePoint API Error: ${errorBody.error.message}`;
        }
      } catch {
        // ignore parsing error
      }
    } else if (e.message) {
      errorMessage = e.message;
    }
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
