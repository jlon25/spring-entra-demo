CREATE TABLE auditions.hearing_venue (
    id uuid PRIMARY KEY,
    label varchar(120) NOT NULL CHECK (length(btrim(label)) > 0),
    version bigint NOT NULL DEFAULT 0 CHECK (version >= 0)
);

GRANT SELECT, INSERT, UPDATE ON auditions.hearing_venue TO auditions_app;
