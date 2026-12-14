import { AdminRepository } from "./admin.repository.ts";
import { AppError } from "../error/app-error.ts";
import { UsersService } from "../users/users.service.ts";
import { toUserResponse, type UserResponse } from "../users/users.dto.ts";
import type { CreateUserInput } from "../users/users.validation.ts";

export const AdminService = {
	deleteUser: async (userId: number): Promise<void> => {
		// TODO: Nothing was deleted error
		await AdminRepository.deleteUser(userId);
	},

	createUser: (userData: CreateUserInput): Promise<UserResponse> =>
		UsersService.createUser(userData),

	getUserById: async (userId: number): Promise<UserResponse> => {
		const user = await AdminRepository.getUserById(userId);
		if (!user)
			throw new AppError("NOT_FOUND", {
				message: `User with the given ID doesn't exist`,
			});

		return toUserResponse(user);
	},

	getAllUsers: async (): Promise<UserResponse[]> => {
		const users = await AdminRepository.getAllUsers();
		return users.map(toUserResponse);
	},
};
