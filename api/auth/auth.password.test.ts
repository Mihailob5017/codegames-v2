import { describe, expect, it } from "vitest";
import { encryptPassword, verifyPassword } from "./auth.password.ts";

// The lowest cost bcrypt allows: the behaviour is the same, only faster.
const COST = 4;

describe("encryptPassword", () => {
	it("returns a bcrypt hash, never the password itself", async () => {
		const hash = await encryptPassword("correct horse", COST);

		expect(hash).not.toContain("correct horse");
		expect(hash).toMatch(/^\$2[aby]\$\d{2}\$.{53}$/);
	});

	it("records the cost it was given in the hash", async () => {
		const hash = await encryptPassword("correct horse", COST);

		expect(hash.startsWith("$2b$04$")).toBe(true);
	});

	it("salts every hash, so the same password hashes differently each time", async () => {
		const first = await encryptPassword("correct horse", COST);
		const second = await encryptPassword("correct horse", COST);

		expect(first).not.toBe(second);
	});
});

describe("verifyPassword", () => {
	it("accepts the password that was hashed", async () => {
		const hash = await encryptPassword("correct horse", COST);

		await expect(verifyPassword("correct horse", hash)).resolves.toBe(true);
	});

	it.each([
		["a different password", "wrong horse"],
		["a different letter case", "Correct Horse"],
		["an extra trailing space", "correct horse "],
		["an empty string", ""],
	])("rejects %s", async (_label, attempt) => {
		const hash = await encryptPassword("correct horse", COST);

		await expect(verifyPassword(attempt, hash)).resolves.toBe(false);
	});

	it("verifies a hash made at a different cost, since the cost is read from the hash", async () => {
		const hash = await encryptPassword("correct horse", 5);

		await expect(verifyPassword("correct horse", hash)).resolves.toBe(true);
	});
});
