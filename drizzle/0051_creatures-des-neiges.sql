-- The snow beasts take their emoji with white fur (lib/creature-marks.ts),
-- the wolf a darker grey, the vale sabre cat the leopard, in every shop that still shows them with
-- their cousin's emoji. Replayable.
UPDATE "map_creatures" SET "emoji" = ':loup:' WHERE lower("name") = 'loup' AND "emoji" = '🐺';--> statement-breakpoint
UPDATE "map_creatures" SET "emoji" = ':loup-des-glaces:' WHERE lower("name") = 'loup des glaces' AND "emoji" = '🐺';--> statement-breakpoint
UPDATE "map_creatures" SET "emoji" = ':smilodon-des-neiges:' WHERE lower("name") = 'smilodon des neiges' AND "emoji" = '🐅';--> statement-breakpoint
UPDATE "map_creatures" SET "emoji" = ':renard-des-neiges:' WHERE lower("name") = 'renard des neiges' AND "emoji" = '🦊';--> statement-breakpoint
UPDATE "map_creatures" SET "emoji" = '🐆' WHERE lower("name") = 'smilodon des vallées' AND "emoji" = '🐅';
