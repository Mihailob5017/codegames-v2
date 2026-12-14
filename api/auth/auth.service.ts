import { UsersService } from "../users/users.service.ts";
import type { UserResponse } from "../users/users.dto.ts";
import type { CreateUserInput } from "../users/users.validation.ts";

export const AuthService = {
	// Creates an unverified account and nothing else. No tokens here: until the email
	// is verified the user cannot log in at all (TD-017), so login is the only place
	// tokens are issued.
	registerUser: (input: CreateUserInput): Promise<UserResponse> =>
		UsersService.createUser(input),
};
