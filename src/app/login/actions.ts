
'use server';

import { z } from 'zod';
import { getUserByEmail } from '@/lib/sharepoint';
import { createSession } from '@/lib/session';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

type LoginState = {
  success: boolean;
  message: string;
}

export async function loginAction(
    prevState: LoginState,
    formData: FormData
): Promise<LoginState> {

  const validatedFields = loginSchema.safeParse(Object.fromEntries(formData.entries()));

  if (!validatedFields.success) {
    return { success: false, message: 'Invalid input.' };
  }
  
  const { email, password } = validatedFields.data;

  try {
    const { user, error } = await getUserByEmail(email);

    if (error) {
      return { success: false, message: error };
    }

    if (!user) {
      return { success: false, message: 'No account found with that email address.' };
    }

    // IMPORTANT: This is a prototype. In a real application, you would use a secure,
    // constant-time comparison against a hashed password.
    // Storing and comparing plaintext passwords is a major security risk.
    if (user.password !== password) {
      return { success: false, message: 'Incorrect password.' };
    }
    
    await createSession({ email: user.email, isAdmin: user.isAdmin });

    return { success: true, message: 'Login successful!' };

  } catch (e) {
    const message = e instanceof Error ? e.message : 'An unknown server error occurred.';
    console.error("Login action error:", e);
    return { success: false, message };
  }
}
