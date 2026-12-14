import bcrypt from "bcryptjs";

// `cost` must be a number: bcrypt.hash treats a string second argument as a ready-made
// salt, so "12" throws "Invalid salt version" instead of hashing at cost 12.
export const hashPassword = (password: string, cost: number): Promise<string> =>
	bcrypt.hash(password, cost);

export const verifyPassword = (
	password: string,
	hash: string,
): Promise<boolean> => bcrypt.compare(password, hash);
