import { Router } from "express";
import { authRoutes } from "../shared/routes.shared.ts";
import { registerUser } from "./auth.controller.ts";

const router = Router();

// Only routes with a handler are registered: an empty handler never responds, so the
// request would hang until the client gives up. Login, refresh, logout and email
// verification are added here as they are built (TD-017).
router.post(authRoutes.register, registerUser);

export default router;
