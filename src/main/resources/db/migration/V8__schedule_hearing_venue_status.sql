-- Preserve all venues and past migrations; physical venue deletion is no longer allowed.
REVOKE DELETE ON auditions.hearing_venue FROM auditions_app;

CREATE TABLE auditions.hearing_venue_status (
    venue_id uuid NOT NULL REFERENCES auditions.hearing_venue(id) ON DELETE RESTRICT,
    effective_date date NOT NULL CHECK (effective_date BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
    active boolean NOT NULL,
    PRIMARY KEY (venue_id, effective_date)
);

GRANT SELECT, INSERT, UPDATE ON auditions.hearing_venue_status TO auditions_app;
