import { z } from "zod";
import { SessionIdSchema } from "@/schemas/commerce";

export const SignUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(80, "Full name must be 80 characters or fewer."),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const LoginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
});

export const ForgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address."),
});

export const ResetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password must be 128 characters or fewer."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const UpdateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(80, "Full name must be 80 characters or fewer."),
    phone: z
      .string()
      .trim()
      .max(24, "Phone number must be 24 characters or fewer.")
      .optional()
      .nullable(),
    defaultCity: z
      .string()
      .trim()
      .max(60, "City must be 60 characters or fewer.")
      .optional()
      .nullable(),
    defaultAddress: z
      .string()
      .trim()
      .max(300, "Delivery address must be 300 characters or fewer.")
      .optional()
      .nullable(),
    dietPreference: z
      .enum(["veg", "egg", "nonveg", "jain"])
      .optional()
      .nullable(),
    allergenPreferences: z
      .array(z.string().trim().min(1).max(40))
      .max(15)
      .optional(),
  })
  .strict();

export const ClaimGuestSchema = z
  .object({
    guestSessionId: SessionIdSchema.refine(
      (value) => value !== "default" && !value.startsWith("usr_"),
      "Invalid guest session ID."
    ),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
