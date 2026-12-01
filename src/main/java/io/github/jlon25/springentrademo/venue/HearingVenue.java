package io.github.jlon25.springentrademo.venue;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record HearingVenue(UUID id, String label, long version, boolean active,
        List<StatusChange> statusChanges) {
    public record StatusChange(LocalDate effectiveDate, boolean active) {
    }
}
