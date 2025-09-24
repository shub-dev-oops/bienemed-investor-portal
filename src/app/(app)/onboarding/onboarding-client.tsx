
"use client";

import React from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Loader2, Terminal, UserCheck, Upload, AlertCircle, FileCheck2, FileX2 } from "lucide-react";
import { submitOnboarding, type OnboardingState } from "./actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useActionState } from 'react';


const initialState: OnboardingState = {
  message: "",
  success: false,
  errors: null,
};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="w-full md:w-auto">
      {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      Submit ACH Information
    </Button>
  );
}

function ACHForm({ onFormSubmitSuccess, initialData, chequeFile }: { onFormSubmitSuccess: (data: any) => void, initialData?: any, chequeFile: any }) {
  const { toast } = useToast();
  const [state, formAction] = useActionState(submitOnboarding, initialState);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = React.useState(chequeFile?.name || '');

  React.useEffect(() => {
    if (state.success && state.data) {
      toast({
        title: "ACH Information Submitted",
        description: state.message,
        variant: "default",
      });
      onFormSubmitSuccess(state.data);
    } else if (state.message && !state.success && !state.errors) {
        toast({
            title: "Submission Failed",
            description: state.message,
            variant: "destructive",
        });
    }
  }, [state, toast, onFormSubmitSuccess]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setFileName(file ? file.name : 'No file selected');
  };

  return (
        <form action={formAction} className="space-y-8">
             {initialData?.numericId && <input type="hidden" name="numericId" value={initialData.numericId} />}
             <input type="hidden" name="chequeAlreadyExists" value={String(!!chequeFile)} />
             
             {/* Pass through readonly values so the server action has them */}
             <input type="hidden" name="fullName" value={initialData?.fullName || ''} />
             <input type="hidden" name="email" value={initialData?.email || ''} />
             <input type="hidden" name="phone" value={initialData?.phone || ''} />
             <input type="hidden" name="address" value={initialData?.address || ''} />
             <input type="hidden" name="investorType" value={initialData?.investorType || ''} />
             <input type="hidden" name="authorizedRepresentative" value={initialData?.authorizedRepresentative || ''} />


            <div className="grid md:grid-cols-2 gap-8">
                <div className="space-y-6 rounded-lg bg-muted/40 p-6">
                    <div className="space-y-4">
                        <div className="flex flex-col">
                            <Label className="text-sm text-muted-foreground">Full Name / Entity Name</Label>
                            <p className="font-medium">{initialData?.fullName || 'N/A'}</p>
                        </div>
                         <div className="flex flex-col">
                            <Label className="text-sm text-muted-foreground">Authorized Representative</Label>
                            <p className="font-medium">{initialData?.authorizedRepresentative || 'N/A'}</p>
                        </div>
                        <div className="flex flex-col">
                            <Label className="text-sm text-muted-foreground">Investor Type</Label>
                            <p className="font-medium">{initialData?.investorType || 'N/A'}</p>
                        </div>
                        <div className="flex flex-col">
                            <Label className="text-sm text-muted-foreground">Email</Label>
                            <p className="font-medium">{initialData?.email || 'N/A'}</p>
                        </div>
                        <div className="flex flex-col">
                            <Label className="text-sm text-muted-foreground">Phone Number</Label>
                            <p className="font-medium">{initialData?.phone || 'N/A'}</p>
                        </div>
                        <div className="flex flex-col">
                            <Label className="text-sm text-muted-foreground">Full Address</Label>
                            <p className="font-medium">{initialData?.address || 'N/A'}</p>
                        </div>
                    </div>
                </div>


                <div className="space-y-6">
                    <h3 className="text-lg font-semibold font-headline">Banking & Documents</h3>
                    <div className="space-y-2">
                        <Label htmlFor="bankName">Bank Name</Label>
                        <Input id="bankName" name="bankName" placeholder="Example Bank" defaultValue={initialData?.bankName}/>
                        {state.errors?.bankName && <p className="text-sm font-medium text-destructive">{state.errors.bankName[0]}</p>}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="routingNumber">ABA Routing #</Label>
                            <Input id="routingNumber" name="routingNumber" placeholder="123456789" defaultValue={initialData?.routingNumber}/>
                            {state.errors?.routingNumber && <p className="text-sm font-medium text-destructive">{state.errors.routingNumber[0]}</p>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="accountNumber">Account #</Label>
                            <Input id="accountNumber" name="accountNumber" placeholder="987654321" defaultValue={initialData?.accountNumber}/>
                            {state.errors?.accountNumber && <p className="text-sm font-medium text-destructive">{state.errors.accountNumber[0]}</p>}
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="beneficiaryName">Name on beneficiary's bank account.</Label>
                        <Input id="beneficiaryName" name="beneficiaryName" placeholder="Jane Doe" defaultValue={initialData?.beneficiaryName}/>
                        {state.errors?.beneficiaryName && <p className="text-sm font-medium text-destructive">{state.errors.beneficiaryName[0]}</p>}
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="cancelledCheque">Upload Cancelled Cheque</Label>
                        <Input id="cancelledCheque" name="cancelledCheque" type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden"/>
                         <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                            <Upload className="mr-2 h-4 w-4" />
                            {fileName || (chequeFile ? "Upload New" : "Select File")}
                        </Button>
                        <p className="text-xs text-muted-foreground">PDF, PNG, JPG accepted. Max 5MB.</p>
                        {state.errors?.cancelledCheque && <p className="text-sm font-medium text-destructive">{state.errors.cancelledCheque[0]}</p>}
                    </div>
                </div>
            </div>
            
            {state.message && !state.success && !state.errors && (
                <Alert variant="destructive">
                    <Terminal className="h-4 w-4" />
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>
                    {state.message}
                    </AlertDescription>
                </Alert>
            )}

            <div className="flex justify-end pt-4">
                <SubmitButton />
            </div>
        </form>
  );
}

function ConfirmationView({ investorData, chequeFile }: { investorData: any, chequeFile: any }) {
    return (
        <div className="space-y-6">
             <Alert variant="default" className="border-green-500 text-green-700">
                <UserCheck className="h-4 w-4 !text-green-700" />
                <AlertTitle>ACH Information Submitted Successfully!</AlertTitle>
                <AlertDescription>
                    Thank you for submitting your information. We have received it and will be in touch shortly.
                    Below is a summary of the information we have on file for you.
                </AlertDescription>
            </Alert>
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline">Confirmation Details</CardTitle>
                    <CardDescription>Please review the information you submitted.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid md:grid-cols-2 gap-x-8 gap-y-4">
                       <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Investor ID</Label>
                           <p className="font-medium">{investorData.id}</p>
                       </div>
                       <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Full Name / Entity Name</Label>
                           <p className="font-medium">{investorData.fullName}</p>
                       </div>
                        <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Authorized Representative</Label>
                           <p className="font-medium">{investorData.authorizedRepresentative || 'N/A'}</p>
                       </div>
                       <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Investor Type</Label>
                           <p className="font-medium">{investorData.investorType || 'N/A'}</p>
                       </div>
                       <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Email</Label>
                           <p className="font-medium">{investorData.email}</p>
                       </div>
                       <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Phone</Label>
                           <p className="font-medium">{investorData.phone}</p>
                       </div>
                       <div className="flex flex-col md:col-span-2">
                           <Label className="text-sm text-muted-foreground">Address</Label>
                           <p className="font-medium">{investorData.address}</p>
                       </div>
                       <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Bank Name</Label>
                           <p className="font-medium">{investorData.bankName}</p>
                       </div>
                        <div className="flex flex-col">
                           <Label className="text-sm text-muted-foreground">Name on beneficiary's bank account.</Label>
                           <p className="font-medium">{investorData.beneficiaryName}</p>
                       </div>
                    </div>
                </CardContent>
                <CardFooter>
                     {chequeFile ? (
                        <Button asChild variant="secondary">
                            <Link href={chequeFile.webUrl} target="_blank">
                                <FileCheck2 className="mr-2" />
                                View Uploaded Cheque
                            </Link>
                        </Button>
                     ) : (
                        <Button variant="outline" disabled>
                           <FileX2 className="mr-2" />
                            Cheque Not Found
                        </Button>
                     )}
                </CardFooter>
            </Card>
        </div>
    );
}

// Helper to check if bank details are complete
function isBankDataIncomplete(investor: any, chequeFile: any): boolean {
    if (!investor) return true;
    return !investor.bankName || !investor.routingNumber || !investor.accountNumber || !investor.beneficiaryName || !chequeFile;
}

export function OnboardingClient({ initialInvestor, email, chequeFile }: { initialInvestor: any, email: string, chequeFile: any }) {
    const [investor, setInvestor] = React.useState<any>(initialInvestor);
    const [currentChequeFile, setCurrentChequeFile] = React.useState<any>(chequeFile);
    
    // Default to 'form' view if initialInvestor is null/undefined or incomplete
    const [view, setView] = React.useState<'form' | 'confirmation'>(
        !isBankDataIncomplete(initialInvestor, chequeFile) 
        ? 'confirmation' 
        : 'form'
    );

    const handleSuccess = (data: any) => {
        setInvestor(data.investor);
        if(data.chequeFile) {
            setCurrentChequeFile(data.chequeFile);
        }
        setView('confirmation');
    };
    
    if(view === 'confirmation' && investor) {
        return <ConfirmationView investorData={investor} chequeFile={currentChequeFile} />;
    }

    const formData = initialInvestor || { 
        email,
        fullName: '',
        authorizedRepresentative: '',
        investorType: '',
        phone: '',
        address: '',
        bankName: '',
        routingNumber: '',
        accountNumber: '',
        beneficiaryName: '',
    };

    return (
        <ACHForm onFormSubmitSuccess={handleSuccess} initialData={formData} chequeFile={currentChequeFile} />
    );
}
