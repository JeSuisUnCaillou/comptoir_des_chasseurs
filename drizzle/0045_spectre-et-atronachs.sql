-- The ice wraith and the atronachs join the list every shop starts with
-- (lib/creatures.ts, DEFAULT_CREATURES); shops already open get them too,
-- unless they already have a creature of that name. Replayable.
INSERT INTO "map_creatures" ("shop_id", "name", "emoji", "group")
SELECT s.id, d.name, d.emoji, d.group FROM "shops" s CROSS JOIN (VALUES
    ('Spectre de glace', '👻', 'Monstres'),
    ('Atronach de flammes', '🔥', 'Monstres'),
    ('Atronach de givre', '❄️', 'Monstres'),
    ('Atronach de foudre', '⚡', 'Monstres')
) AS d("name", "emoji", "group")
ON CONFLICT DO NOTHING;
