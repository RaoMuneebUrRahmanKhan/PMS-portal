import type { NextAuthConfig } from "next-auth";

export const authConfig: NextAuthConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8 hours clinical shift session
  },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.organizationId = (user as { organizationId?: string }).organizationId;
        token.sessionTokenId = (user as { sessionTokenId?: string }).sessionTokenId;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.userId ?? "");
        session.user.organizationId = String(token.organizationId ?? "");
        session.user.sessionTokenId = String(token.sessionTokenId ?? "");
      }
      return session;
    },
  },
};
