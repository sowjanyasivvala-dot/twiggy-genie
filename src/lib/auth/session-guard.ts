import {
  extractUserIdFromSessionId,
  formatUserSessionId,
  USER_SESSION_PREFIX,
  type AuthenticatedUser,
} from "@/lib/auth/session-shared";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { CommerceServiceError, resolveSessionId } from "@/services/commerce-helpers";

export { USER_SESSION_PREFIX, formatUserSessionId, extractUserIdFromSessionId };

export interface AuthorizedActor {
  sessionId: string;
  userId: string | null;
  authUser: AuthenticatedUser | null;
}

/**
 * Verifies that the request comes from an authenticated Supabase Auth user.
 */
export async function requireAuthenticatedUser(
  request: Request,
  options?: {
    getUser?: (req: Request) => Promise<AuthenticatedUser | null>;
  },
  message = "Please log in to view menus, add dishes to your cart, or place an order."
): Promise<AuthenticatedUser> {
  const getUserFn = options?.getUser ?? getAuthenticatedUser;
  const authUser = await getUserFn(request);
  if (!authUser) {
    throw new CommerceServiceError(401, "AUTH_REQUIRED", message);
  }
  return authUser;
}

/**
 * Resolves the authoritative sessionId and optional authenticated user ID
 * while blocking cross-user access to `usr_<userId>` sessions.
 */
export async function resolveAuthorizedActor(
  request: Request,
  explicitSessionId?: string,
  options?: {
    getUser?: (req: Request) => Promise<AuthenticatedUser | null>;
    requireAuth?: boolean;
  }
): Promise<AuthorizedActor> {
  const getUserFn = options?.getUser ?? getAuthenticatedUser;
  const authUser = await getUserFn(request);

  if (options?.requireAuth && !authUser) {
    throw new CommerceServiceError(
      401,
      "AUTH_REQUIRED",
      "Please log in to manage your cart, access menus, or place orders."
    );
  }

  const requestedSessionOwner = explicitSessionId
    ? extractUserIdFromSessionId(explicitSessionId)
    : null;

  const { searchParams } = new URL(request.url);
  const querySession = searchParams.get("sessionId")?.trim();
  const headerSession = request.headers.get("x-session-id")?.trim();
  const candidateSession =
    explicitSessionId?.trim() || querySession || headerSession || undefined;

  const candidateOwner = candidateSession
    ? extractUserIdFromSessionId(candidateSession)
    : null;
  const ownerToCheck = requestedSessionOwner ?? candidateOwner;

  if (ownerToCheck) {
    if (!authUser) {
      throw new CommerceServiceError(
        401,
        "AUTH_REQUIRED",
        "Please log in to access your account data."
      );
    }
    if (authUser.id !== ownerToCheck) {
      throw new CommerceServiceError(
        403,
        "FORBIDDEN_USER_ACCESS",
        "You are not authorized to access another user's private resources."
      );
    }
    return {
      sessionId: formatUserSessionId(authUser.id),
      userId: authUser.id,
      authUser,
    };
  }

  if (authUser) {
    // When authenticated without explicitly targeting an isolated test/guest session,
    // bind to the authenticated user's canonical session and ID.
    const sessionId = candidateSession ?? formatUserSessionId(authUser.id);
    return {
      sessionId,
      userId: authUser.id,
      authUser,
    };
  }

  const sessionId = resolveSessionId(request, explicitSessionId);
  return {
    sessionId,
    userId: null,
    authUser: null,
  };
}

/**
 * Verifies resource ownership whenever a cart/order/conversation belongs
 * to an authenticated user account.
 */
export async function assertResourceOwnership(
  request: Request,
  owner: { userId?: string | null; sessionId: string },
  options?: {
    getUser?: (req: Request) => Promise<AuthenticatedUser | null>;
  }
): Promise<AuthenticatedUser | null> {
  const ownerUserId =
    owner.userId ?? extractUserIdFromSessionId(owner.sessionId);

  if (!ownerUserId) {
    return null;
  }

  const getUserFn = options?.getUser ?? getAuthenticatedUser;
  const authUser = await getUserFn(request);
  if (!authUser) {
    throw new CommerceServiceError(
      401,
      "AUTH_REQUIRED",
      "Please log in to view or modify this private record."
    );
  }
  if (authUser.id !== ownerUserId) {
    throw new CommerceServiceError(
      403,
      "FORBIDDEN_USER_ACCESS",
      "You are not authorized to access another user's private records."
    );
  }

  return authUser;
}
