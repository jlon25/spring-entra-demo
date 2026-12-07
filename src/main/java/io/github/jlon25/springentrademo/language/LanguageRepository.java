package io.github.jlon25.springentrademo.language;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@Profile("postgres")
public class LanguageRepository {
    private static final String COLUMNS = "v.id, v.code, v.language_tag, b.label_de || CASE WHEN r.id IS NULL THEN '' ELSE ' (' || r.label_de || ')' END AS label_de, b.label_fr || CASE WHEN r.id IS NULL THEN '' ELSE ' (' || r.label_fr || ')' END AS label_fr, b.label_it || CASE WHEN r.id IS NULL THEN '' ELSE ' (' || r.label_it || ')' END AS label_it, v.version, v.language_id, v.region_id, v.active, (v.active AND b.active) AS effective_active";
    private static final RowMapper<Language> MAPPER = (rs, row) -> new Language(
            rs.getObject("id", UUID.class), rs.getString("code"), rs.getString("language_tag"),
            new Language.Labels(rs.getString("label_de"), rs.getString("label_fr"), rs.getString("label_it")),
            rs.getLong("version"), rs.getObject("language_id", UUID.class), rs.getObject("region_id", UUID.class),
            rs.getBoolean("active"), rs.getBoolean("effective_active"));
    private final JdbcClient jdbc;

    public LanguageRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Language> findAll() {
        return jdbc.sql("SELECT " + COLUMNS + " FROM language_variant v JOIN language_base b ON b.id = v.language_id LEFT JOIN geographic_region r ON r.id = v.region_id ORDER BY v.code, v.id").query(MAPPER).list();
    }

    public Optional<Language> findById(UUID id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM language_variant v JOIN language_base b ON b.id = v.language_id LEFT JOIN geographic_region r ON r.id = v.region_id WHERE v.id = :id")
                .param("id", id).query(MAPPER).optional();
    }

    @org.springframework.transaction.annotation.Transactional
    public Language create(UUID languageId, UUID regionId) {
        UUID id = UUID.randomUUID();
        String code = "L" + new java.math.BigInteger(id.toString().replace("-", ""), 16)
                .toString(32).toUpperCase(java.util.Locale.ROOT);
        requireActiveParent(languageId);
        // Legacy label columns remain a creation snapshot; reads always compose current references.
        jdbc.sql("""
                INSERT INTO language_variant (id, code, label_de, label_fr, label_it, language_id, region_id)
                SELECT :id, :code, b.label_de, b.label_fr, b.label_it, b.id, :region
                FROM language_base b WHERE b.id = :parent
                """).param("id", id).param("code", code)
                .param("parent", languageId).param("region", regionId).update();
        return findById(id).orElseThrow();
    }

    @org.springframework.transaction.annotation.Transactional
    public Optional<Language> status(UUID id, boolean active, long version) {
        int changed = jdbc.sql("UPDATE language_variant SET active = :active, version = version + 1 WHERE id = :id AND version = :version")
                .param("active", active).param("id", id).param("version", version).update();
        return changed == 0 ? Optional.empty() : findById(id);
    }

    @org.springframework.transaction.annotation.Transactional
    public Optional<Language> associate(UUID id, UUID languageId, UUID regionId, long version) {
        requireActiveParent(languageId);
        int changed = jdbc.sql("UPDATE language_variant SET language_id = :parent, region_id = :region, version = version + 1 WHERE id = :id AND version = :version")
                .param("parent", languageId).param("region", regionId).param("id", id).param("version", version).update();
        return changed == 0 ? Optional.empty() : findById(id);
    }

    // Lock coordinates parent deactivation with creation/reassociation. FK alone is insufficient.
    private void requireActiveParent(UUID id) {
        boolean active = jdbc.sql("SELECT active FROM language_base WHERE id = :id FOR SHARE")
                .param("id", id).query(Boolean.class).optional().orElseThrow(() ->
                    new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Language base does not exist."));
        if (!active) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT, "Language base is inactive.");
    }
}
