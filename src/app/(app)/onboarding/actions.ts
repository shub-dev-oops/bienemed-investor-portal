
'use server';

import { z } from 'zod';
import { updateInvestorDetails, getInvestorByEmail } from '@/lib/sharepoint';
import { getSession } from '@/lib/session';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];


const onboardingSchema = z.object({
  // Read-only fields are still part of the form submission, so we need them in the schema
  // But we won't show validation errors for them on the client since they can't be changed.
  fullName: z.string(),
  email: z.string().email(),
  phone: z.string().optional(),
  address: z.string().optional(),
  authorizedRepresentative: z.string().optional(),
  investorType: z.string().optional(),
  
  // Editable fields
  bankName: z.string().min(2, { message: 'Bank name is required.' }),
  routingNumber: z.string().regex(/^\d{9}$/, { message: 'ABA Routing number must be 9 digits.' }),
  accountNumber: z.string().min(4, { message: 'Account number is required.' }),
  beneficiaryName: z.string().min(2, { message: 'Name on beneficiary\'s bank account is required.' }),
  cancelledCheque: z
    .any()
    .refine((file) => file?.size, `A cancelled cheque file is required.`)
    .refine((file) => file.size <= MAX_FILE_SIZE, `Max file size is 5MB.`)
    .refine(
      (file) => ACCEPTED_IMAGE_TYPES.includes(file.type),
      '.jpg, .jpeg, .png, .webp and .pdf files are accepted.'
    ),
});


export type OnboardingState = {
  message: string;
  success: boolean;
  errors?: {
    [key: string]: string[] | undefined;
  } | null;
  data?: any;
};

export async function submitOnboarding(
  prevState: OnboardingState,
  formData: FormData
): Promise<OnboardingState> {

  const numericId = formData.get('numericId') as string | null;
  
  if (!numericId) {
      return { message: "Cannot submit form: Missing investor ID.", success: false };
  }

  const session = await getSession();
  if (!session?.email) {
    return { message: 'Authentication required. Please log in.', success: false };
  }

  // The cheque is only strictly required if it wasn't already uploaded.
  const chequeAlreadyExists = formData.get('chequeAlreadyExists') === 'true';
  const schema = onboardingSchema.extend({
      cancelledCheque: chequeAlreadyExists 
          ? z.any().optional()
          : onboardingSchema.shape.cancelledCheque
  });
  
  const rawData = Object.fromEntries(formData.entries());
  // The server gets the authoritative email from the session, not the form
  rawData.email = session.email;

  const validatedFields = schema.safeParse(rawData);

  if (!validatedFields.success) {
    return {
      message: 'Validation failed. Please check your input.',
      success: false,
      errors: validatedFields.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await updateInvestorDetails(numericId, formData);
    if (result.success && result.data) {
        return { 
            message: result.message, 
            success: true, 
            errors: null, 
            data: result.data
        };
    } else {
        return { message: result.message, success: false, errors: null };
    }

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
    console.error("Onboarding submission error:", error);
    return {
      message: `Failed to submit ACH form: ${errorMessage}`,
      success: false,
      errors: null,
    };
  }
}
