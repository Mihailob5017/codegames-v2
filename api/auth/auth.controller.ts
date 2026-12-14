import { HTTP_STATUS } from "../helpers/constants.ts";
import type { Controller } from "../types/shared.types.ts";
import { validateCreateUser } from "../users/users.validation.ts";
import { AuthService } from "./auth.service.ts";

export const registerUser: Controller = async (req, res) => {
	const input = validateCreateUser(req.body);

	const user = await AuthService.registerUser(input);

	res.status(HTTP_STATUS.CREATED).json(user);
};
