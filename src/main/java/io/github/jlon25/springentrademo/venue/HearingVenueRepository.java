package io.github.jlon25.springentrademo.venue;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
@Profile("postgres")
public class HearingVenueRepository {
    private final JdbcClient jdbc;

    public HearingVenueRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<HearingVenue> findByActive(boolean active, LocalDate onDate) {
        return read(null, onDate).stream().filter(venue -> venue.active() == active).toList();
    }

    public Optional<HearingVenue> findById(UUID id, LocalDate onDate) {
        return read(id, onDate).stream().findFirst();
    }

    @Transactional
    public HearingVenue create(String label, LocalDate onDate) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO hearing_venue (id, label, version) VALUES (:id, :label, 0)")
                .param("id", id).param("label", label).update();
        return findById(id, onDate).orElseThrow();
    }

    @Transactional
    public Optional<HearingVenue> update(UUID id, String label, long version, LocalDate onDate) {
        // The parent row serializes both label changes and dated state changes.
        int changed = jdbc.sql("""
                UPDATE hearing_venue SET label = :label, version = version + 1
                WHERE id = :id AND version = :version
                """).param("id", id).param("label", label).param("version", version).update();
        return changed == 0 ? Optional.empty() : findById(id, onDate);
    }

    @Transactional
    public Optional<HearingVenue> schedule(UUID id, LocalDate effectiveDate, boolean active,
            long version, LocalDate onDate) {
        // Consume the version and hold the parent lock until the dated change is committed.
        int changed = jdbc.sql("""
                UPDATE hearing_venue SET version = version + 1
                WHERE id = :id AND version = :version
                """).param("id", id).param("version", version).update();
        if (changed == 0) return Optional.empty();
        jdbc.sql("""
                INSERT INTO hearing_venue_status (venue_id, effective_date, active)
                VALUES (:id, :date, :active)
                ON CONFLICT (venue_id, effective_date) DO UPDATE SET active = EXCLUDED.active
                """).param("id", id).param("date", effectiveDate).param("active", active).update();
        return findById(id, onDate);
    }

    private List<HearingVenue> read(UUID id, LocalDate onDate) {
        // One statement provides a consistent snapshot and avoids a query per venue.
        var query = jdbc.sql("""
                SELECT v.id, v.label, v.version, s.effective_date, s.active
                FROM hearing_venue v
                LEFT JOIN hearing_venue_status s ON s.venue_id = v.id
                """ + (id == null ? "" : " WHERE v.id = :id")
                + " ORDER BY v.label, v.id, s.effective_date");
        if (id != null) query = query.param("id", id);
        List<Row> rows = query.query((rs, rowNumber) -> new Row(
                rs.getObject("id", UUID.class), rs.getString("label"), rs.getLong("version"),
                rs.getObject("effective_date", LocalDate.class),
                rs.getObject("active", Boolean.class))).list();
        Map<UUID, List<Row>> grouped = new LinkedHashMap<>();
        for (Row row : rows) grouped.computeIfAbsent(row.id(), ignored -> new ArrayList<>()).add(row);
        return grouped.values().stream().map(values -> {
            Row venue = values.getFirst();
            List<HearingVenue.StatusChange> changes = values.stream().filter(row -> row.date() != null)
                    .map(row -> new HearingVenue.StatusChange(row.date(), row.active())).toList();
            boolean active = true; // Existing venues are active before their first transition.
            for (var change : changes) {
                if (!change.effectiveDate().isAfter(onDate)) active = change.active();
            }
            return new HearingVenue(venue.id(), venue.label(), venue.version(), active, changes);
        }).toList();
    }

    private record Row(UUID id, String label, long version, LocalDate date, Boolean active) {
    }
}
