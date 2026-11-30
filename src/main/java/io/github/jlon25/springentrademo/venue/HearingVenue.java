package io.github.jlon25.springentrademo.venue;

import java.util.UUID;

public record HearingVenue(UUID id, String label, long version) {
}
