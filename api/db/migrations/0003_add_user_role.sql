CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" "user_role" DEFAULT 'user' NOT NULL;--> statement-breakpoint
-- Hand-written backfill: existing admins keep their rights. is_admin is dropped in 0004.
UPDATE "users" SET "role" = 'admin' WHERE "is_admin" = true;
