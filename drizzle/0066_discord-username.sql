ALTER TABLE "members" ADD COLUMN IF NOT EXISTS "discord_username" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "members_discord_username_idx" ON "members" USING btree ("discord_username");
