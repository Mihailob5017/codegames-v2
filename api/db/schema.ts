import {
	pgTable,
	serial,
	text,
	timestamp,
	boolean,
	integer,
	pgEnum,
} from "drizzle-orm/pg-core";

// What a user may do (TD-017). An enum rather than an isAdmin flag, so another role
// can be added later without a second boolean column.
export const userRole = pgEnum("user_role", ["user", "admin"]);

export const users = pgTable("users", {
	id: serial("id").primaryKey(),
	username: text("username").notNull().unique(),
	firstName: text("first_name").notNull(),
	lastName: text("last_name").notNull(),
	email: text("email").notNull().unique(),
	password: text("password").notNull(),
	role: userRole("role").notNull().default("user"),
	isVerified: boolean("is_verified").notNull().default(false),
	score: integer("score").notNull().default(0),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type UserRole = (typeof userRole.enumValues)[number];
