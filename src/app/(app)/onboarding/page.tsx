
import React, { Suspense } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { OnboardingClient } from './onboarding-client';
import { getInvestorByEmail, getInvestorChequeFile } from '@/lib/sharepoint';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { UserCheck } from 'lucide-react';
import { getSession } from '@/lib/session';
import { redirect } from 'next/navigation';


async function OnboardingData() {
    const session = await getSession();
    if (!session) {
        redirect('/login');
    }

    const { investor, error: investorError } = await getInvestorByEmail(session.email);

     if (investorError) {
        return (
            <Alert variant="destructive">
                <AlertTitle>Error Loading Your Information</AlertTitle>
                <AlertDescription>{investorError}</AlertDescription>
            </Alert>
        );
    }
    
    let chequeFile = null;
    let chequeError = null;

    if (investor && investor.numericId) {
        const { file, error } = await getInvestorChequeFile(investor.numericId);
        chequeFile = file;
        chequeError = error;
    }

    if (chequeError) {
         return (
            <Alert variant="destructive">
                <AlertTitle>Error Loading Document Information</AlertTitle>
                <AlertDescription>{chequeError}</AlertDescription>
            </Alert>
        );
    }
    
    return <OnboardingClient initialInvestor={investor} email={session.email} chequeFile={chequeFile} />;
}

function OnboardingSkeleton() {
    return (
        <div className="space-y-8">
            <div className="grid md:grid-cols-2 gap-8">
                <div className="space-y-6">
                    <Skeleton className="h-6 w-1/3" />
                    <div className="space-y-2"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-10 w-full" /></div>
                    <div className="space-y-2"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-10 w-full" /></div>
                    <div className="space-y-2"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-10 w-full" /></div>
                    <div className="space-y-2"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-10 w-full" /></div>
                </div>
                 <div className="space-y-6">
                    <Skeleton className="h-6 w-1/3" />
                    <div className="space-y-2"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-10 w-full" /></div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-10 w-full" /></div>
                        <div className="space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-10 w-full" /></div>
                    </div>
                    <div className="space-y-2"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-10 w-full" /></div>
                    <div className="space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-10 w-1/4" /></div>
                </div>
            </div>
            <div className="flex justify-end pt-4">
                 <Skeleton className="h-10 w-40" />
            </div>
        </div>
    )
}


export default function ACHInformationPage() {
    return (
        <Card className="w-full max-w-4xl mx-auto">
            <CardHeader>
                <CardTitle className="font-headline text-2xl">ACH Information</CardTitle>
                <CardDescription>
                    Please enter the details of the bank where you would like to receive the proceeds from this investment.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Suspense fallback={<OnboardingSkeleton/>}>
                    <OnboardingData />
                </Suspense>
            </CardContent>
        </Card>
    );
}
