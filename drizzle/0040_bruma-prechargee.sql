-- Every shop gets the map of Bruma the app ships (lib/shop-map.ts, BUILTIN_MAPS),
-- after its other maps; replayable.
INSERT INTO "shop_maps" ("shop_id", "name", "builtin", "width", "height")
SELECT s."id", 'Bruma', 'bruma', 1664, 883 FROM "shops" s
WHERE NOT EXISTS (SELECT 1 FROM "shop_maps" m WHERE m."shop_id" = s."id" AND m."builtin" = 'bruma');
