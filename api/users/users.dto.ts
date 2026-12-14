import type { User } from "../db/schema.ts";

// The only user fields the API may expose. The password hash, the role and the
// timestamps stay server-side; every response that contains a user goes through this.
export type UserResponse = Pick<
	User,
	| "id"
	| "firstName"
	| "lastName"
	| "email"
	| "username"
	| "score"
	| "isVerified"
>;

// An explicit allowlist, not `const { password, ...rest } = user`: a column added to
// the table later stays private until someone deliberately adds it here.
export const toUserResponse = (user: User): UserResponse => {
	const { id, firstName, lastName, email, username, score, isVerified } = user;

	return { id, firstName, lastName, email, username, score, isVerified };
};
