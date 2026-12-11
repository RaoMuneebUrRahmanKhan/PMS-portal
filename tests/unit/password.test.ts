import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";

describe("Password Security", () => {
  it("hashes with unique salts and verifies correctly", async () => {
    const hashA = await hashPassword("DaVinci@2026!");
    const hashB = await hashPassword("DaVinci@2026!");

    expect(hashA).not.toBe("DaVinci@2026!");
    expect(hashA).not.toBe(hashB);

    expect(await verifyPassword("DaVinci@2026!", hashA)).toBe(true);
    expect(await verifyPassword("WrongPassword1", hashA)).toBe(false);
    expect(await verifyPassword("", hashA)).toBe(false);
  });
});
