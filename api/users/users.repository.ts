import { db } from "../config/db.config.ts";
import { users, type NewUser, type User } from "../db/schema.ts";

export const UsersRepository = {
	// Expects the password already hashed: this layer stores what it is given.
	createUser: async (user: NewUser): Promise<User> => {
		const [createdUser] = await db.insert(users).values(user).returning();

		return createdUser;
	},
};
