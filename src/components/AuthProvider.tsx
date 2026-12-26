"use client";

import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
} from "react";
import { useSession, signOut as betterSignOut } from "@/lib/auth-client";

export interface AppUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role?: string | null;
  preferredLang?: string | null;
}

interface AuthContextValue {
  user: AppUser | null;
  isAdmin: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAdmin: false,
  loading: true,
  signOut: async () => {},
});

const USER_CACHE_KEY = "daily-mandarin-cached-user";
const GAMIFICATION_CACHE_KEY = "daily-mandarin-cached-gamification";

function readCachedUser(): AppUser | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppUser>;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.email !== "string") {
      return null;
    }
    return {
      id: parsed.id,
      name: typeof parsed.name === "string" ? parsed.name : "",
      email: parsed.email,
      image: parsed.image ?? null,
      role: parsed.role ?? null,
      preferredLang: parsed.preferredLang ?? null,
    };
  } catch {
    return null;
  }
}

function writeCachedUser(user: AppUser | null) {
  try {
    if (!user) {
      localStorage.removeItem(USER_CACHE_KEY);
      localStorage.removeItem(GAMIFICATION_CACHE_KEY);
      return;
    }
    localStorage.setItem(
      USER_CACHE_KEY,
      JSON.stringify({
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image ?? null,
        role: user.role ?? null,
        preferredLang: user.preferredLang ?? null,
      })
    );
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = useSession();
  const sessionUser = (session?.user as unknown as AppUser | undefined) ?? null;

  const [cachedUser, setCachedUser] = useState<AppUser | null>(null);

  // Hydrate cached user immediately on mount (stale-while-revalidate)
  useEffect(() => {
    setCachedUser(readCachedUser());
  }, []);

  // Sync authoritative session result back into localStorage
  useEffect(() => {
    if (isPending) return;
    setCachedUser(sessionUser);
    writeCachedUser(sessionUser);
  }, [isPending, sessionUser]);

  const user = isPending ? cachedUser : sessionUser;
  const loading = isPending && !cachedUser;

  const signOut = useCallback(async () => {
    setCachedUser(null);
    writeCachedUser(null);
    await betterSignOut();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin: user?.role === "admin",
        loading,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
