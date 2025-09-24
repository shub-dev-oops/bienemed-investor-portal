
// src/app/(app)/admin/actions.ts
'use server';

import { z } from 'zod';
import { getSession } from '@/lib/session';
import { addInvestorDetails, getInvestorByEmail } from '@/lib/sharepoint';
import { revalidatePath } from 'next/cache';

const createInvestorSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email address.' }),
});

export type FormState = {
    message: string;
    success: boolean;
    errors?: {
        email?: string[];
    }
};

export async function createInvestorAction(
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  try {
    const session = await getSession();
    if (!session?.isAdmin) {
      return { message: 'You are not authorized to perform this action.', success: false };
    }
    
    const validatedFields = createInvestorSchema.safeParse({
        email: formData.get('email'),
    });
    
    if (!validatedFields.success) {
      return {
        message: 'Validation failed.',
        success: false,
        errors: validatedFields.error.flatten().fieldErrors,
      };
    }
    
    const { email } = validatedFields.data;

    // Check if investor already exists
    const { investor: existingInvestor } = await getInvestorByEmail(email);
    if (existingInvestor) {
        return { message: `An investor with the email ${email} already exists.`, success: false };
    }

    const shellFormData = new FormData();
    shellFormData.set('fullName', email); // Default full name to email
    shellFormData.set('email', email);
    shellFormData.set('phone', '');
    shellFormData.set('address', '');
    shellFormData.set('investorType', 'Individual');
    shellFormData.set('authorizedRepresentative', '');

    const result = await addInvestorDetails(shellFormData);

    if (result.success) {
      console.log(`--- ADMIN ACTION ---`);
      console.log(`New investor created for email: ${email}`);
      console.log(`Next step: New user should log in and complete onboarding.`);
      console.log(`--- END ADMIN ACTION ---`);
      
      revalidatePath('/admin'); // Refresh the investor list table
      return { message: `Successfully created an investor profile for ${email}.`, success: true };
    }

    return { message: result.message || "Failed to create investor.", success: false };

  } catch (e) {
    console.error('Create investor error:', e);
    const errorMessage = e instanceof Error ? e.message : "An unknown error occurred.";
    return { message: `Failed to create investor: ${errorMessage}`, success: false };
  }
}
