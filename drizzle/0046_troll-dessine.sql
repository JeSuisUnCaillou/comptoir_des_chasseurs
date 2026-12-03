-- The trolls take the marks drawn for them (lib/creature-marks.ts) in place of
-- the ogre emoji, in every shop that still shows them with it. Replayable.
UPDATE "map_creatures" SET "emoji" = ':troll:' WHERE lower("name") = 'troll' AND "emoji" = '👹';--> statement-breakpoint
UPDATE "map_creatures" SET "emoji" = ':troll-des-glaces:' WHERE lower("name") = 'troll des glaces' AND "emoji" = '👹';
