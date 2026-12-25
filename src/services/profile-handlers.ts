import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import {
  getAuthenticatedUser,
  type AuthenticatedUser,
} from "@/lib/supabase/server";
import { ClaimGuestSchema, UpdateProfileSchema } from "@/schemas/auth";
import {
  handleCommerceError,
  parseJsonBody,
  validationErrorResponse,
} from "@/services/commerce-helpers";
import {
  claimGuestDataForUser,
  getOrCreateUserProfile,
  updateUserProfile,
  type UserProfilePrismaClient,
} from "@/services/user-profile-service";

export interface ProfileHandlerDeps {
  prisma?: UserProfilePrismaClient;
  getUser?: (request: Request) => Promise<AuthenticatedUser | null>;
}

/**
 * Handles GET /api/profile — returns the authenticated user's profile.
 */
export async function handleGetProfile(
  request: Request,
  deps: ProfileHandlerDeps = {}
): Promise<NextResponse> {
  const getUserFn = deps.getUser ?? getAuthenticatedUser;
  const authUser = await getUserFn(request);

  if (!authUser) {
    return NextResponse.json(
      {
        error: "Please log in to view your profile.",
        code: "UNAUTHORIZED",
      },
      { status: 401 }
    );
  }

  try {
    const prisma =
      deps.prisma ?? (getPrismaClient() as unknown as UserProfilePrismaClient);
    const profile = await getOrCreateUserProfile(prisma, authUser);
    return NextResponse.json(
      {
        profile,
        auth: {
          emailConfirmed: authUser.emailConfirmed,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    return handleCommerceError(error, "Get Profile API");
  }
}

/**
 * Handles PATCH /api/profile — updates authenticated user profile fields.
 */
export async function handleUpdateProfile(
  request: Request,
  deps: ProfileHandlerDeps = {}
): Promise<NextResponse> {
  const getUserFn = deps.getUser ?? getAuthenticatedUser;
  const authUser = await getUserFn(request);

  if (!authUser) {
    return NextResponse.json(
      {
        error: "Please log in to update your profile.",
        code: "UNAUTHORIZED",
      },
      { status: 401 }
    );
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = UpdateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid profile update payload.",
        parsed.error.issues
      );
    }

    const prisma =
      deps.prisma ?? (getPrismaClient() as unknown as UserProfilePrismaClient);
    const profile = await updateUserProfile(prisma, authUser, parsed.data);
    return NextResponse.json({ profile }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Update Profile API");
  }
}

/**
 * Handles POST /api/auth/claim-guest — migrates guest session cart, orders,
 * and AI conversations into the authenticated user's account.
 */
export async function handleClaimGuestSession(
  request: Request,
  deps: ProfileHandlerDeps = {}
): Promise<NextResponse> {
  const getUserFn = deps.getUser ?? getAuthenticatedUser;
  const authUser = await getUserFn(request);

  if (!authUser) {
    return NextResponse.json(
      {
        error: "Authentication is required to link guest data.",
        code: "UNAUTHORIZED",
      },
      { status: 401 }
    );
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = ClaimGuestSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid guest session payload.",
        parsed.error.issues
      );
    }

    const prisma =
      deps.prisma ?? (getPrismaClient() as unknown as UserProfilePrismaClient);
    const claimed = await claimGuestDataForUser(
      prisma,
      authUser,
      parsed.data.guestSessionId
    );
    return NextResponse.json({ claimed }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Claim Guest Session API");
  }
}
