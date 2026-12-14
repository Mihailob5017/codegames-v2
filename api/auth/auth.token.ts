import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { AppError } from "../error/app-error.ts";
import { userRole, type UserRole } from "../db/schema.ts";

// TD-017. In the format jsonwebtoken's `expiresIn` accepts.
export const ACCESS_TOKEN_TTL = "15m";
export const REFRESH_TOKEN_TTL = "7d";

// The only algorithm we sign with and the only one we accept. Pinning it on verify
// stops a token's own header from choosing how it gets checked.
const JWT_ALGORITHM = "HS256";

// What a verified access token contains. Parsed, not cast: jwt.verify returns
// `string | JwtPayload`, which says nothing about our claims.
const accessPayloadSchema = z.object({
	sub: z.string(), // the user id, as a string by JWT convention
	// The same values as the database enum, so the two cannot drift apart.
	role: z.enum(userRole.enumValues),
});

export type AccessTokenPayload = z.infer<typeof accessPayloadSchema>;

export const signAccessToken = (
	user: { id: number; role: UserRole },
	secret: string,
): string =>
	// Build the claims explicitly: a JWT payload is readable by anyone, so passing an
	// object straight through could leak whatever else it carries (a password hash, an email).
	jwt.sign({ sub: String(user.id), role: user.role }, secret, {
		algorithm: JWT_ALGORITHM,
		expiresIn: ACCESS_TOKEN_TTL,
	});

export const verifyAccessToken = (
	token: string,
	secret: string,
): AccessTokenPayload => {
	try {
		const payload = jwt.verify(token, secret, { algorithms: [JWT_ALGORITHM] });
		return accessPayloadSchema.parse(payload);
	} catch (error) {
		// Expired, tampered, wrong secret or algorithm, or the wrong claims: all the same
		// 401 for the client. The real reason stays on `cause` for the log (TD-027).
		throw new AppError("UNAUTHORIZED", {
			message: "Invalid or expired access token",
			cause: error,
		});
	}
};

export const signRefreshToken = (userId: number, secret: string): string =>
	// `jti` makes every refresh token unique, even two issued in the same second,
	// so a single one can be found and revoked later (rotation, TD-017).
	jwt.sign({ sub: String(userId), jti: randomUUID() }, secret, {
		algorithm: JWT_ALGORITHM,
		expiresIn: REFRESH_TOKEN_TTL,
	});
