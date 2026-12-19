import { betterAuth } from "better-auth";
import { getPool } from "@/lib/db";

export const auth = betterAuth({
  database: getPool(),
  secret:
    process.env.BETTER_AUTH_SECRET ||
    "dev-only-secret-change-this-in-production-32chars",
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  trustedOrigins: [
    "http://localhost:3000",
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
    "https://*.ngrok-free.app",
    "https://*.ngrok-free.dev",
    "https://*.ngrok.io",
  ],
  user: {
    modelName: "mandarin_user",
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: false,
      },
      preferredLang: {
        type: "string",
        required: false,
        defaultValue: "id",
      },
    },
  },
  session: {
    modelName: "mandarin_session",
  },
  account: {
    modelName: "mandarin_account",
  },
  verification: {
    modelName: "mandarin_verification",
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
