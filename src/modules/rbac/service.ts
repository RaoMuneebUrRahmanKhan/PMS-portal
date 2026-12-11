import { prisma } from "@/lib/prisma";
import { recordAuditLog, type RequestMeta } from "@/lib/audit";
import type { AuthContext } from "@/lib/permissions";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { SYSTEM_MODULES } from "@/lib/rbac-catalog";
import type { CreateRoleInput, UpdateRoleInput } from "./schemas";

const SUPER_ADMIN_LOCKED_PERMISSIONS = [
  "dashboard:view",
  "branches:view",
  "branches:manage",
  "users:view",
  "users:manage",
  "roles:view",
  "roles:edit",
  "roles:manage",
  "audit_logs:view",
  "settings:view",
  "settings:edit",
];

export async function listRolesAndPermissions(ctx: AuthContext) {
  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      where: { organizationId: ctx.organizationId },
      include: {
        rolePermissions: {
          include: { permission: { select: { code: true } } },
        },
        _count: {
          select: { userRoles: true },
        },
      },
      orderBy: [{ isSystem: "desc" }, { scope: "asc" }, { name: "asc" }],
    }),
    prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { action: "asc" }],
    }),
  ]);

  return {
    roles: roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      scope: r.scope,
      isSystem: r.isSystem,
      isActive: r.isActive,
      assignedUsersCount: r._count.userRoles,
      permissionCodes: r.rolePermissions.map((rp) => rp.permission.code),
      createdAt: r.createdAt,
    })),
    permissions,
    modules: SYSTEM_MODULES,
  };
}

export async function createRole(
  ctx: AuthContext,
  input: CreateRoleInput,
  meta: RequestMeta
) {
  const existing = await prisma.role.findFirst({
    where: {
      organizationId: ctx.organizationId,
      OR: [{ code: input.code }, { name: input.name }],
    },
  });
  if (existing) {
    throw new ConflictError("A role with this code or name already exists.");
  }

  const validPerms = await prisma.permission.findMany({
    where: { code: { in: input.permissionCodes } },
  });

  return prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        organizationId: ctx.organizationId,
        code: input.code,
        name: input.name,
        description: input.description || null,
        scope: input.scope,
        isSystem: false,
        isActive: true,
      },
    });

    if (validPerms.length > 0) {
      await tx.rolePermission.createMany({
        data: validPerms.map((p) => ({
          roleId: role.id,
          permissionId: p.id,
        })),
      });
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: null,
        actorUserId: ctx.userId,
        action: "ROLE_CREATED",
        entityType: "Role",
        entityId: role.id,
        summary: `Created custom role "${role.name}" (${role.code}) with ${validPerms.length} permissions`,
        newValues: {
          code: role.code,
          name: role.name,
          scope: role.scope,
          permissions: validPerms.map((p) => p.code),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return role;
  });
}

export async function updateRole(
  ctx: AuthContext,
  roleId: string,
  input: UpdateRoleInput,
  meta: RequestMeta
) {
  const existing = await prisma.role.findFirst({
    where: { id: roleId, organizationId: ctx.organizationId },
    include: {
      rolePermissions: { include: { permission: true } },
    },
  });
  if (!existing) {
    throw new NotFoundError("Role not found.");
  }

  const prevCodes = existing.rolePermissions.map((rp) => rp.permission.code).sort();
  let nextCodes = prevCodes;

  if (input.permissionCodes) {
    const requestedSet = new Set(input.permissionCodes);
    if (existing.code === "SUPER_ADMIN") {
      for (const locked of SUPER_ADMIN_LOCKED_PERMISSIONS) {
        requestedSet.add(locked);
      }
    }
    nextCodes = Array.from(requestedSet).sort();
  }

  const validPerms = await prisma.permission.findMany({
    where: { code: { in: nextCodes } },
  });

  return prisma.$transaction(async (tx) => {
    const updated = await tx.role.update({
      where: { id: roleId },
      data: {
        ...(input.name !== undefined && !existing.isSystem ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description || null }
          : {}),
      },
    });

    if (input.permissionCodes) {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (validPerms.length > 0) {
        await tx.rolePermission.createMany({
          data: validPerms.map((p) => ({
            roleId,
            permissionId: p.id,
          })),
        });
      }
    }

    const added = nextCodes.filter((c) => !prevCodes.includes(c));
    const removed = prevCodes.filter((c) => !nextCodes.includes(c));

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: null,
        actorUserId: ctx.userId,
        action: "ROLE_PERMISSIONS_UPDATED",
        entityType: "Role",
        entityId: roleId,
        summary: `Updated role "${updated.name}" (+${added.length} / -${removed.length} permissions)`,
        previousValues: { permissionsCount: prevCodes.length, removed },
        newValues: { permissionsCount: nextCodes.length, added },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function deleteRole(
  ctx: AuthContext,
  roleId: string,
  meta: RequestMeta
) {
  const existing = await prisma.role.findFirst({
    where: { id: roleId, organizationId: ctx.organizationId },
    include: { _count: { select: { userRoles: true } } },
  });
  if (!existing) {
    throw new NotFoundError("Role not found.");
  }
  if (existing.isSystem) {
    throw new ValidationError("Built-in system roles cannot be deleted.");
  }
  if (existing._count.userRoles > 0) {
    throw new ValidationError(
      `Cannot delete role "${existing.name}" while assigned to ${existing._count.userRoles} staff record(s).`
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.role.delete({ where: { id: roleId } });
    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: null,
        actorUserId: ctx.userId,
        action: "ROLE_DELETED",
        entityType: "Role",
        entityId: roleId,
        summary: `Deleted custom role "${existing.name}" (${existing.code})`,
        previousValues: { code: existing.code, name: existing.name },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );
  });
}
