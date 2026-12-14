import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { users, type User } from "../db/schema.ts";
import { UsersRepository } from "./users.repository.ts";

// A stand-in for the pg pool: drizzle builds and maps queries for real, so the tests
// check the SQL that would reach Postgres without needing a database.
const client = vi.hoisted(() => ({ query: vi.fn() }));

vi.mock(import("../config/db.config.ts"), async () => {
	const { drizzle } = await import("drizzle-orm/node-postgres");
	const schema = await import("../db/schema.ts");
	return { db: drizzle({ client: client as never, schema }) };
});

const storedUser = (): User => ({
	id: 1,
	username: "player_one",
	firstName: "Ada",
	lastName: "Lovelace",
	email: "ada@example.com",
	password: "secret1",
	role: "user",
	isVerified: false,
	score: 0,
	createdAt: new Date("2026-01-01T00:00:00Z"),
	updatedAt: new Date("2026-01-01T00:00:00Z"),
});

// Selects and RETURNING run in pg's array row mode, with values in column order.
const columns = Object.keys(getTableColumns(users)) as (keyof User)[];
const asRow = (user: User) => columns.map((column) => user[column]);
const respondWith = (...rows: User[]) =>
	client.query.mockResolvedValueOnce({ rows: rows.map(asRow) });

const lastQuery = () => {
	const [config, params] = client.query.mock.lastCall!;
	return { text: config.text as string, params };
};

beforeEach(() => {
	client.query.mockReset();
});

describe("UsersRepository.createUser", () => {
	it("inserts the user and returns the stored row", async () => {
		respondWith(storedUser());
		const { username, firstName, lastName, email, password } = storedUser();

		const created = await UsersRepository.createUser({
			username,
			firstName,
			lastName,
			email,
			password,
		});

		expect(created).toEqual(storedUser());
		const { text, params } = lastQuery();
		expect(text).toMatch(/^insert into "users" .+ returning /);
		expect(params).toEqual(
			expect.arrayContaining([username, firstName, lastName, email, password]),
		);
	});
});
