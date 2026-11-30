package io.github.jlon25.springentrademo.venue;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("postgres")
public class HearingVenueRepository {
    private static final String COLUMNS = "id, label, version";
    private final JdbcClient jdbc;

    public HearingVenueRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<HearingVenue> findAll() {
        return jdbc.sql("SELECT " + COLUMNS + " FROM hearing_venue ORDER BY label, id")
                .query(HearingVenue.class).list();
    }

    public Optional<HearingVenue> findById(UUID id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM hearing_venue WHERE id = :id")
                .param("id", id).query(HearingVenue.class).optional();
    }

    public HearingVenue create(String label) {
        return jdbc.sql("INSERT INTO hearing_venue (id, label, version) VALUES (:id, :label, 0) RETURNING " + COLUMNS)
                .param("id", UUID.randomUUID()).param("label", label).query(HearingVenue.class).single();
    }

    public Optional<HearingVenue> update(UUID id, String label, long version) {
        // Compare and update atomically: concurrent writers cannot consume the same version.
        return jdbc.sql("""
                UPDATE hearing_venue SET label = :label, version = version + 1
                WHERE id = :id AND version = :version
                """ + " RETURNING " + COLUMNS)
                .param("id", id).param("label", label).param("version", version)
                .query(HearingVenue.class).optional();
    }

    public Optional<UUID> delete(UUID id, long version) {
        // Compare and delete in one statement; PostgreSQL rechecks after a concurrent writer.
        return jdbc.sql("DELETE FROM hearing_venue WHERE id = :id AND version = :version RETURNING id")
                .param("id", id).param("version", version).query(UUID.class).optional();
    }
}
