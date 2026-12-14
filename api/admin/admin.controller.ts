import type { Controller } from "../types/shared.types.ts";
import { validateCreateUser } from "../users/users.validation.ts";
import { AdminService } from "./admin.service.ts";
import { AppError } from "../error/app-error.ts";
import { HTTP_STATUS } from "../helpers/constants.ts";

export const healthCheck: Controller = async (req, res) => {
	res.status(HTTP_STATUS.OK).json({ status: "ok" });
};

export const createUser: Controller = async (req, res) => {
	const validatedUser = validateCreateUser(req.body);

	const createdUser = await AdminService.createUser(validatedUser);

	res.status(HTTP_STATUS.CREATED).json(createdUser);
};

export const deleteUser: Controller = async (req, res) => {
	const userId = Number(req.params.id);

	if (!Number.isInteger(userId) || userId <= 0) {
		throw new AppError("VALIDATION_ERROR", {
			message: `Invalid user ID`,
			details: { fields: ["id"], reason: "User ID must be a positive integer" },
		});
	}

	await AdminService.deleteUser(userId);

	res.status(HTTP_STATUS.OK).json({ message: "User deleted successfully" });
};

export const getAllUsers: Controller = async (req, res) => {
	const users = await AdminService.getAllUsers();

	res.status(HTTP_STATUS.OK).json(users);
};

export const getUserById: Controller = async (req, res) => {
	const userId = Number(req.params.id);

	if (!Number.isInteger(userId) || userId <= 0) {
		throw new AppError("VALIDATION_ERROR", {
			message: `Invalid user ID`,
			details: { fields: ["id"], reason: "User ID must be a positive integer" },
		});
	}
	const user = await AdminService.getUserById(userId);

	res.status(HTTP_STATUS.OK).json(user);
};
