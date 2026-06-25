import { z } from 'zod';
import { normalizeEmail } from './password';

export const registerInputSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform((email) => normalizeEmail(email)),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/\d/, 'Password must contain at least one number'),
  name: z.string().trim().min(1).max(80).optional()
});

export type RegisterInput = z.infer<typeof registerInputSchema>;
