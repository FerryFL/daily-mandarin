"use client";

import React, { createContext, useContext, useCallback } from "react";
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = useSession();
  const user = (session?.user as unknown as AppUser | undefined) ?? null;

  const signOut = useCallback(async () => {
    await betterSignOut();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin: user?.role === "admin",
        loading: isPending,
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
