import { DatabaseError } from "pg";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ExpressServer from "../config/express.config.ts";
import type { User } from "../db/schema.ts";
import { UsersRepository } from "../users/users.repository.ts";
import { verifyPassword } from "./auth.password.ts";
import authRouter from "./auth.route.ts";

// The DB boundary: the controller, service, validation and hashing all run for real.
vi.mock(import("../users/users.repository.ts"), () => ({
	UsersRepository: { createUser: vi.fn() },
}));

const app = new ExpressServer(
	{
		PORT: 0,
		NODE_ENV: "test",
		DATABASE_URL: "postgresql://unused@localhost/unused",
		RATE_LIMIT_WINDOW_MS: 60_000,
		RATE_LIMIT_MAX: 1_000,
		TRUST_PROXY: 0,
		CORS_ORIGINS: ["http://localhost:5173"],
		BCRYPT_ROUNDS: 4,
		JWT_ACCESS_SECRET: "test-access-secret-at-least-32-characters",
		JWT_REFRESH_SECRET: "test-refresh-secret-at-least-32-characters",
	},
	[authRouter],
).getApp();

const REGISTER = "/api/v1/auth/register";

const validRegistration = () => ({
	username: "player_one",
	firstName: "Ada",
	lastName: "Lovelace",
	email: "ada@example.com",
	password: "secret1",
});

// A new account as the database returns it: unverified, a plain user, and a hash.
const storedUser = (): User => ({
	...validRegistration(),
	id: 1,
	password: "$2b$04$storedhashstoredhashstoredhashstoredhashstoredhash12",
	role: "user",
	isVerified: false,
	score: 0,
	createdAt: new Date("2026-01-01T00:00:00Z"),
	updatedAt: new Date("2026-01-01T00:00:00Z"),
});

const savedInput = () =>
	vi.mocked(UsersRepository.createUser).mock.calls[0]?.[0];

beforeEach(() => {
	vi.resetAllMocks();
});

describe(`POST ${REGISTER}`, () => {
	it("responds 201 with exactly the public fields of the new, unverified user", async () => {
		vi.mocked(UsersRepository.createUser).mockResolvedValueOnce(storedUser());

		const res = await request(app).post(REGISTER).send(validRegistration());

		expect(res.status).toBe(201);
		expect(res.body).toEqual({
			id: 1,
			username: "player_one",
			firstName: "Ada",
			lastName: "Lovelace",
			email: "ada@example.com",
			score: 0,
			isVerified: false,
		});
	});

	it("never returns the password hash, the role, timestamps or any token", async () => {
		vi.mocked(UsersRepository.createUser).mockResolvedValueOnce(storedUser());

		const res = await request(app).post(REGISTER).send(validRegistration());

		for (const field of ["password", "role", "createdAt", "updatedAt"]) {
			expect(res.body).not.toHaveProperty(field);
		}
		// Option A (TD-017): no tokens until the email is verified.
		expect(res.text).not.toMatch(/token/i);
		expect(res.headers["set-cookie"]).toBeUndefined();
	});

	it("stores a bcrypt hash of the password, never the password itself", async () => {
		vi.mocked(UsersRepository.createUser).mockResolvedValueOnce(storedUser());

		await request(app).post(REGISTER).send(validRegistration());

		const stored = savedInput();
		expect(stored?.password).not.toBe("secret1");
		await expect(
			verifyPassword("secret1", stored?.password ?? ""),
		).resolves.toBe(true);
	});

	it("ignores a client trying to make itself an admin or verified", async () => {
		vi.mocked(UsersRepository.createUser).mockResolvedValueOnce(storedUser());

		await request(app)
			.post(REGISTER)
			.send({
				...validRegistration(),
				role: "admin",
				isVerified: true,
				id: 99,
			});

		const stored = savedInput();
		expect(stored).not.toHaveProperty("role");
		expect(stored).not.toHaveProperty("isVerified");
		expect(stored).not.toHaveProperty("id");
	});

	it("responds 400 for an invalid registration without creating anyone", async () => {
		const res = await request(app)
			.post(REGISTER)
			.send({ ...validRegistration(), email: "not-an-email", password: "123" });

		expect(res.status).toBe(400);
		expect(res.body.code).toBe("VALIDATION_ERROR");
		expect(UsersRepository.createUser).not.toHaveBeenCalled();
	});

	it("responds 409 when the email or username is already taken", async () => {
		const duplicate = Object.assign(
			new DatabaseError(
				"duplicate key value violates unique constraint",
				100,
				"error",
			),
			{ code: "23505", constraint: "users_email_unique" },
		);
		vi.mocked(UsersRepository.createUser).mockRejectedValueOnce(duplicate);

		const res = await request(app).post(REGISTER).send(validRegistration());

		expect(res.status).toBe(409);
		expect(res.body.code).toBe("CONFLICT");
		expect(res.text).not.toContain("secret1");
	});
});

describe("auth routes that are not built yet", () => {
	it.each(["/login", "/refresh", "/logout", "/verify-email"])(
		"responds 404 for %s instead of hanging",
		async (path) => {
			const res = await request(app).post(`/api/v1/auth${path}`).timeout(2000);

			expect(res.status).toBe(404);
		},
	);
});
