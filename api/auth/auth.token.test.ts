import jwt from "jsonwebtoken";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../error/app-error.ts";
import {
	signAccessToken,
	signRefreshToken,
	verifyAccessToken,
} from "./auth.token.ts";

const SECRET = "test-access-secret-at-least-32-characters";
const OTHER_SECRET = "another-secret-that-is-at-least-32-chars";

const user = (overrides = {}) => ({
	id: 42,
	role: "user" as const,
	...overrides,
});

// The three parts of a JWT, with the payload decoded.
const decodePayload = (token: string) =>
	JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());

// Every way a token can be bad must end the same way: a 401 AppError.
const expectUnauthorized = (fn: () => unknown) => {
	let thrown: unknown;
	try {
		fn();
	} catch (error) {
		thrown = error;
	}
	expect(thrown).toBeInstanceOf(AppError);
	expect(thrown).toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
};

describe("signAccessToken", () => {
	it("puts only the user id and role in the payload, plus iat and exp", () => {
		const token = signAccessToken(user(), SECRET);

		expect(Object.keys(decodePayload(token)).sort()).toEqual([
			"exp",
			"iat",
			"role",
			"sub",
		]);
	});

	it("never copies other fields of the object it is given into the token", () => {
		// e.g. a whole DB row passed by mistake: the payload is readable by anyone.
		const dbRow = {
			...user(),
			password: "$2b$12$hash",
			email: "a@example.com",
		};

		const payload = decodePayload(signAccessToken(dbRow, SECRET));

		expect(payload).not.toHaveProperty("password");
		expect(payload).not.toHaveProperty("email");
	});

	it("expires after 15 minutes", () => {
		const payload = decodePayload(signAccessToken(user(), SECRET));

		expect(payload.exp - payload.iat).toBe(15 * 60);
	});
});

describe("verifyAccessToken", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("returns the user id as a string and the role for a valid token", () => {
		const token = signAccessToken(user({ role: "admin" }), SECRET);

		expect(verifyAccessToken(token, SECRET)).toEqual({
			sub: "42",
			role: "admin",
		});
	});

	it("rejects a token after it expires", () => {
		vi.useFakeTimers();
		const token = signAccessToken(user(), SECRET);

		vi.advanceTimersByTime(15 * 60 * 1000 + 1000);

		expectUnauthorized(() => verifyAccessToken(token, SECRET));
	});

	it("accepts a token just before it expires", () => {
		vi.useFakeTimers();
		const token = signAccessToken(user(), SECRET);

		vi.advanceTimersByTime(14 * 60 * 1000);

		expect(verifyAccessToken(token, SECRET).sub).toBe("42");
	});

	it("rejects a token signed with a different secret", () => {
		const token = signAccessToken(user(), OTHER_SECRET);

		expectUnauthorized(() => verifyAccessToken(token, SECRET));
	});

	it("rejects a token whose payload was changed, e.g. role raised to admin", () => {
		const [header, payload, signature] = signAccessToken(user(), SECRET).split(
			".",
		);
		const raised = Buffer.from(
			JSON.stringify({
				...JSON.parse(Buffer.from(payload ?? "", "base64url").toString()),
				role: "admin",
			}),
		).toString("base64url");

		expectUnauthorized(() =>
			verifyAccessToken(`${header}.${raised}.${signature}`, SECRET),
		);
	});

	it("rejects a token signed with another algorithm, even with the right secret", () => {
		const token = jwt.sign({ sub: "42", role: "user" }, SECRET, {
			algorithm: "HS512",
		});

		expectUnauthorized(() => verifyAccessToken(token, SECRET));
	});

	it("rejects an unsigned token (alg: none)", () => {
		const token = jwt.sign({ sub: "42", role: "user" }, "", {
			algorithm: "none",
		});

		expectUnauthorized(() => verifyAccessToken(token, SECRET));
	});

	it.each([
		["no role", { sub: "42" }],
		["an unknown role", { sub: "42", role: "superuser" }],
		["no subject", { role: "user" }],
		["a numeric subject", { sub: 42, role: "user" }],
	])("rejects a correctly signed token with %s", (_label, claims) => {
		const token = jwt.sign(claims, SECRET, { algorithm: "HS256" });

		expectUnauthorized(() => verifyAccessToken(token, SECRET));
	});

	it.each([
		["an empty string", ""],
		["random text", "not-a-jwt"],
	])("rejects %s", (_label, token) => {
		expectUnauthorized(() => verifyAccessToken(token, SECRET));
	});

	it("keeps the underlying reason on `cause` for the logs", () => {
		const token = signAccessToken(user(), OTHER_SECRET);

		try {
			verifyAccessToken(token, SECRET);
			expect.unreachable();
		} catch (error) {
			expect((error as AppError).cause).toMatchObject({
				name: "JsonWebTokenError",
				message: "invalid signature",
			});
		}
	});
});

describe("signRefreshToken", () => {
	it("contains the user id and a unique token id", () => {
		const payload = decodePayload(signRefreshToken(42, SECRET));

		expect(payload.sub).toBe("42");
		expect(payload.jti).toMatch(/^[0-9a-f-]{36}$/);
	});

	it("issues a different token each time, even within the same second", () => {
		vi.useFakeTimers();

		const first = signRefreshToken(42, SECRET);
		const second = signRefreshToken(42, SECRET);

		expect(first).not.toBe(second);
		vi.useRealTimers();
	});

	it("expires after 7 days", () => {
		const payload = decodePayload(signRefreshToken(42, SECRET));

		expect(payload.exp - payload.iat).toBe(7 * 24 * 60 * 60);
	});

	it("is not accepted as an access token when signed with the refresh secret", () => {
		const refresh = signRefreshToken(42, OTHER_SECRET);

		expectUnauthorized(() => verifyAccessToken(refresh, SECRET));
	});
});
