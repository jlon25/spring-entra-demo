-- Initial hearing locations only; these are not interpreter residences.
-- Match exact labels to preserve existing identifiers, versions and duplicate rows.
INSERT INTO auditions.hearing_venue (id, label, version)
SELECT seed.id, seed.label, 0
FROM (VALUES
    ('e8095afd-60eb-44f0-83a5-32dfba769101'::uuid, 'Altstätten'),
    ('e8095afd-60eb-44f0-83a5-32dfba769102'::uuid, 'Basel'),
    ('e8095afd-60eb-44f0-83a5-32dfba769103'::uuid, 'Bern'),
    ('e8095afd-60eb-44f0-83a5-32dfba769104'::uuid, 'Boudry'),
    ('e8095afd-60eb-44f0-83a5-32dfba769105'::uuid, 'Chiasso'),
    ('e8095afd-60eb-44f0-83a5-32dfba769106'::uuid, 'Wabern'),
    ('e8095afd-60eb-44f0-83a5-32dfba769107'::uuid, 'Zürich')
) AS seed(id, label)
WHERE NOT EXISTS (
    SELECT 1 FROM auditions.hearing_venue existing WHERE existing.label = seed.label
);
