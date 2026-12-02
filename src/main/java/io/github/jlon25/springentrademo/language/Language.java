package io.github.jlon25.springentrademo.language;

import java.util.UUID;

public record Language(UUID id, String code, String languageTag, Labels labels, long version, UUID languageId, UUID regionId, boolean active, boolean effectiveActive) {
    public record Labels(String de, String fr, String it) {
    }
}

