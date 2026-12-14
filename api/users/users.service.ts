import { hashPassword } from "../auth/auth.password.ts";
import { env } from "../config/env.config.ts";
import { toUserResponse, type UserResponse } from "./users.dto.ts";
import { UsersRepository } from "./users.repository.ts";
import type { CreateUserInput } from "./users.validation.ts";

export const UsersService = {
	// The one place a user is created, for both admin creation and public registration,
	// so the password is always hashed and the response is always the public DTO.
	createUser: async (input: CreateUserInput): Promise<UserResponse> => {
		const password = await hashPassword(input.password, env.BCRYPT_ROUNDS);

		// A new object, so the caller's input keeps its own values.
		const createdUser = await UsersRepository.createUser({
			...input,
			password,
		});

		return toUserResponse(createdUser);
	},
};
