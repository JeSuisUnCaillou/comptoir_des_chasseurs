-- The dwemer machines join the list every shop starts with (lib/creatures.ts,
-- DEFAULT_CREATURES), with the gear drawn for them (lib/creature-marks.ts);
-- shops already open get them too, unless they already have a creature of
-- that name. Replayable.
INSERT INTO "map_creatures" ("shop_id", "name", "emoji", "group")
SELECT s.id, 'Machines dwemer', ':dwemer:', 'Monstres' FROM "shops" s
ON CONFLICT DO NOTHING;
