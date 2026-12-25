export const USER_SESSION_PREFIX = "usr_";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string | null;
  emailConfirmed: boolean;
}

export function formatUserSessionId(userId: string): string {
  return `${USER_SESSION_PREFIX}${userId}`;
}

export function extractUserIdFromSessionId(sessionId: string): string | null {
  if (
    sessionId.startsWith(USER_SESSION_PREFIX) &&
    sessionId.length > USER_SESSION_PREFIX.length
  ) {
    return sessionId.slice(USER_SESSION_PREFIX.length);
  }
  return null;
}
