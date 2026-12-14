import { API_ROUTE } from "../helpers/constants.ts";

// TODO[maybe]: Add a env secret to an admin route for enhanced security, and a login for the admin dashboard if I decide to build it
export const adminRoutes = {
	healthCheck: `${API_ROUTE}/admin/health-check`,
	users: `${API_ROUTE}/admin/users`,
	userById: `${API_ROUTE}/admin/users/:id`,
	// Add more admin routes here as needed
};

// The auth routes decided in TD-017. Only `register` is wired up so far; the others
// get a handler in auth.route.ts as they are built.
export const authRoutes = {
	register: `${API_ROUTE}/auth/register`,
	verifyEmail: `${API_ROUTE}/auth/verify-email`,
	resendVerification: `${API_ROUTE}/auth/resend-verification`,
	login: `${API_ROUTE}/auth/login`,
	refresh: `${API_ROUTE}/auth/refresh`,
	logout: `${API_ROUTE}/auth/logout`,
};
