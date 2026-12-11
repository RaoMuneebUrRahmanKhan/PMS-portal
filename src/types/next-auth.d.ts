import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      organizationId: string;
      sessionTokenId: string;
    };
  }

  interface User {
    organizationId?: string;
    sessionTokenId?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    organizationId?: string;
    sessionTokenId?: string;
  }
}
