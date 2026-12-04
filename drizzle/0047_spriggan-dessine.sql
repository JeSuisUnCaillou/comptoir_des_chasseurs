-- The spriggans take the mark drawn for them (lib/creature-marks.ts) in place
-- of the leaf emoji, in every shop that still shows them with it. Replayable.
UPDATE "map_creatures" SET "emoji" = ':spriggan:' WHERE lower("name") = 'spriggan' AND "emoji" = '🌿';
