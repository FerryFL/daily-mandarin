import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role?: string | null;
  preferredLang?: string | null;
}

export async function getServerSessionUser(): Promise<SessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user) return null;
    return session.user as unknown as SessionUser;
  } catch {
    return null;
  }
}

export async function requireAdminUser(): Promise<SessionUser | null> {
  const user = await getServerSessionUser();
  if (!user || user.role !== "admin") return null;
  return user;
}
