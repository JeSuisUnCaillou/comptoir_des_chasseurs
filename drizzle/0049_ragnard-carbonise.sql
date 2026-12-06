-- The burnt skeever joins the list every shop starts with (lib/creatures.ts,
-- DEFAULT_CREATURES), with the rat drawn for it (lib/creature-marks.ts);
-- shops already open get it too, unless they already have a creature of that
-- name. Replayable.
INSERT INTO "map_creatures" ("shop_id", "name", "emoji", "group")
SELECT s.id, 'Ragnard carbonisé', ':ragnard-carbonise:', 'Animaux' FROM "shops" s
ON CONFLICT DO NOTHING;
