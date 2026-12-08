import bcrypt from "bcryptjs";

// `cost` must be a number: bcrypt.hash treats a string second argument as a ready-made
// salt, so "12" throws "Invalid salt version" instead of hashing at cost 12.
export const encryptPassword = async (pass: string, cost: number) =>
	await bcrypt.hash(pass, cost);

export const verifyPassword = async (pass: string, hash: string) =>
	await bcrypt.compare(pass, hash);
