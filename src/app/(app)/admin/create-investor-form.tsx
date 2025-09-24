
'use client';

import React from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { createInvestorAction, type FormState } from './actions';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';

const initialState: FormState = {
    message: '',
    success: false,
};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className="w-full sm:w-auto">
      {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      Create Investor & Send Invite
    </Button>
  );
}

export function CreateInvestorForm() {
    const { toast } = useToast();
    const formRef = React.useRef<HTMLFormElement>(null);
    const [state, formAction] = useFormState(createInvestorAction, initialState);

    React.useEffect(() => {
        if(state.message) {
            toast({
                title: state.success ? "Success" : "Error",
                description: state.message,
                variant: state.success ? "default" : "destructive",
            });
        }
        if (state.success) {
            formRef.current?.reset();
        }
    }, [state, toast]);

    return (
        <form ref={formRef} action={formAction} className="space-y-4">
            <div className="space-y-2">
                <label htmlFor="email" className="text-sm font-medium">Investor Email</label>
                <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="investor@example.com"
                    required
                />
            </div>
            <SubmitButton />
        </form>
    )
}
