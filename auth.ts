import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { findByLogin } from "./lib/users-repo";
import { catalogId, issuer } from "./lib/pocket-id";
import type { NextAuthConfig } from "next-auth";

const { POCKET_ID_CLIENT_ID: clientId, POCKET_ID_CLIENT_SECRET: clientSecret,
  POCKET_ID_OWNER_SUB: ownerSubject, POCKET_ID_OWNER_CATALOG: ownerId } = process.env;

const pocketId: NextAuthConfig["providers"] = clientId && clientSecret && ownerSubject && ownerId ? [{
  id: "pocket-id",
  name: "id.ya-erm.ru",
  type: "oidc",
  issuer, clientId, clientSecret,
  checks: ["pkce", "state", "nonce"],
  authorization: { params: { scope: "openid profile" } },
  profile(profile) {
    return {
      id: z.string().min(1).parse(profile.sub),
      name: profile.preferred_username || profile.name || "id.ya-erm.ru",
    };
  },
}] : [];

const credentialsSchema = z.object({
  login: z.string().trim().min(1),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    jwt(params) {
      const { account, token } = params;
      if (account?.provider !== "pocket-id") return authConfig.callbacks.jwt(params);
      if (!ownerSubject || !ownerId) return null;
      token.sub = token.id = catalogId(account.providerAccountId, ownerSubject, ownerId);
      return token;
    },
  },
  providers: [
    ...pocketId,
    Credentials({
      credentials: {
        login: { label: "Логин", type: "text" },
        password: { label: "Пароль", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const { login, password } = parsed.data;
        const user = await findByLogin(login);
        if (!user) return null;

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        return { id: user.id, name: user.login };
      },
    }),
  ],
});
