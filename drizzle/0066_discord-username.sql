ALTER TABLE "members" ADD COLUMN IF NOT EXISTS "discord_username" text;--> statement-breakpoint
DROP INDEX IF EXISTS "members_discord_username_idx";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "members_discord_username_waiting_idx" ON "members" USING btree ("discord_username") WHERE "members"."discord_id" is null;
