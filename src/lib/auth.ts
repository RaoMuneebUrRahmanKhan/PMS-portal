import crypto from "node:crypto";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { recordAuditLog } from "@/lib/audit";
import { authConfig } from "@/lib/auth.config";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const credentialsSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "DaVinci Staff Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const normalizedEmail = parsed.data.email.toLowerCase();
        const ipAddress =
          request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          request?.headers?.get("x-real-ip") ||
          null;
        const userAgent =
          request?.headers?.get("user-agent")?.slice(0, 500) || null;

        const user = await prisma.user.findUnique({
          where: { email: normalizedEmail },
          include: {
            userBranches: {
              where: { isActive: true, branch: { isActive: true } },
              orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
              select: { branchId: true },
            },
          },
        });

        if (!user) {
          await prisma.loginHistory.create({
            data: {
              email: normalizedEmail,
              success: false,
              failureReason: "INVALID_CREDENTIALS",
              ipAddress,
              userAgent,
            },
          });
          return null;
        }

        if (user.status !== "ACTIVE") {
          await prisma.$transaction(async (tx) => {
            await tx.loginHistory.create({
              data: {
                organizationId: user.organizationId,
                userId: user.id,
                email: normalizedEmail,
                success: false,
                failureReason: `ACCOUNT_${user.status}`,
                ipAddress,
                userAgent,
              },
            });
            await recordAuditLog(
              {
                organizationId: user.organizationId,
                branchId: user.defaultBranchId,
                actorUserId: user.id,
                action: "AUTH_LOGIN_BLOCKED",
                entityType: "Auth",
                entityId: user.id,
                summary: `Blocked login attempt for ${user.status.toLowerCase()} account ${user.email}`,
                metadata: { status: user.status },
                ipAddress,
                userAgent,
              },
              tx
            );
          });
          return null;
        }

        const isValid = await verifyPassword(
          parsed.data.password,
          user.passwordHash
        );
        if (!isValid) {
          await prisma.$transaction(async (tx) => {
            await tx.loginHistory.create({
              data: {
                organizationId: user.organizationId,
                userId: user.id,
                email: normalizedEmail,
                success: false,
                failureReason: "INVALID_PASSWORD",
                ipAddress,
                userAgent,
              },
            });
            await recordAuditLog(
              {
                organizationId: user.organizationId,
                branchId: user.defaultBranchId,
                actorUserId: user.id,
                action: "AUTH_LOGIN_FAILED",
                entityType: "Auth",
                entityId: user.id,
                summary: `Failed login attempt for ${user.email} (invalid password)`,
                ipAddress,
                userAgent,
              },
              tx
            );
          });
          return null;
        }

        const tokenId = crypto.randomUUID();
        const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

        const initialActiveBranchId = user.allBranchesAccess
          ? null
          : user.defaultBranchId &&
              user.userBranches.some((b) => b.branchId === user.defaultBranchId)
            ? user.defaultBranchId
            : (user.userBranches[0]?.branchId ?? null);

        await prisma.$transaction(async (tx) => {
          await tx.userSession.create({
            data: {
              userId: user.id,
              tokenId,
              activeBranchId: initialActiveBranchId,
              ipAddress,
              userAgent,
              expiresAt,
            },
          });

          await tx.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() },
          });

          await tx.loginHistory.create({
            data: {
              organizationId: user.organizationId,
              userId: user.id,
              email: normalizedEmail,
              success: true,
              ipAddress,
              userAgent,
            },
          });

          await recordAuditLog(
            {
              organizationId: user.organizationId,
              branchId: initialActiveBranchId,
              actorUserId: user.id,
              action: "AUTH_LOGIN_SUCCESS",
              entityType: "Auth",
              entityId: user.id,
              summary: `${user.firstName} ${user.lastName} (${user.employeeCode}) signed in`,
              ipAddress,
              userAgent,
            },
            tx
          );
        });

        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          organizationId: user.organizationId,
          sessionTokenId: tokenId,
        };
      },
    }),
  ],
  events: {
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      const sessionTokenId =
        typeof token?.sessionTokenId === "string" ? token.sessionTokenId : null;
      if (!sessionTokenId) return;

      const existing = await prisma.userSession.findUnique({
        where: { tokenId: sessionTokenId },
        include: { user: true },
      });
      if (!existing || existing.revokedAt) return;

      await prisma.$transaction(async (tx) => {
        await tx.userSession.update({
          where: { id: existing.id },
          data: { revokedAt: new Date() },
        });
        await recordAuditLog(
          {
            organizationId: existing.user.organizationId,
            branchId: existing.activeBranchId,
            actorUserId: existing.userId,
            action: "AUTH_LOGOUT",
            entityType: "UserSession",
            entityId: existing.id,
            summary: `${existing.user.firstName} ${existing.user.lastName} signed out`,
          },
          tx
        );
      });
    },
  },
});
