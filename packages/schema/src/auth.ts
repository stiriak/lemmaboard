/**
 * What the login screens send to the server and get back. Shared, so the browser and
 * the server check the same rules (e.g. the minimum password length).
 */
import { z } from 'zod';
import { idSchema } from './ids.ts';

/** Minimum length for new passwords. Long passwords (or passphrases) beat complex rules. */
export const MIN_PASSWORD_LENGTH = 12;
/** Upper limit, so nobody can make the server hash a megabyte of text. */
export const MAX_PASSWORD_LENGTH = 1024;

/** Email addresses are compared without surrounding spaces and in lower case. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'is not a valid email address' }));

/** Rules for a new password. */
export const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `must be at least ${MIN_PASSWORD_LENGTH} characters long`)
  .max(MAX_PASSWORD_LENGTH, `must be at most ${MAX_PASSWORD_LENGTH} characters long`);

export const loginRequestSchema = z.object({
  // Not checked as an email here: a typo should give "wrong email or password", not a different error.
  email: z.string().trim().toLowerCase().min(1).max(320),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  newPassword: newPasswordSchema,
});

export const userRoleSchema = z.enum(['admin', 'member']);

/** The logged-in user, as the server reports it (never includes the password hash). */
export const currentUserSchema = z.object({
  id: idSchema,
  email: z.string(),
  displayName: z.string(),
  role: userRoleSchema,
});

// `z.infer<typeof X>` turns a Zod schema into the matching TypeScript type,
// so each shape is written once and both the check and the type follow from it.
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
export type UserRole = z.infer<typeof userRoleSchema>;
export type CurrentUser = z.infer<typeof currentUserSchema>;
