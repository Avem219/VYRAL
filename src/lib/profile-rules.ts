import { z } from "zod";

export const BIO_LIMIT = 80;
export const USERNAME_DAYS = 30;

export const Username = z.string().trim().toLowerCase().min(3).max(24).regex(/^[a-z0-9_]+$/, "Use letters, numbers and underscores only");

export const Link = z.object({
  platform: z.string().trim().min(1, "Give each link a title").max(40),
  url: z.string().trim().max(500).url("Enter a full link, such as https://example.com").refine((v) => /^https?:\/\//i.test(v), "Links must start with http or https"),
});

/** The date the username can next change, or null if it can change now. */
export function usernameLockedUntil(changedAt: string | null, now = Date.now()): Date | null {
  if (!changedAt) return null;
  const until = new Date(changedAt).getTime() + USERNAME_DAYS * 86_400_000;
  return until > now ? new Date(until) : null;
}
