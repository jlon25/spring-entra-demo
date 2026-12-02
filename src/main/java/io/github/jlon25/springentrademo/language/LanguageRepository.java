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
    private static final String COLUMNS = "v.id, v.code, v.language_tag, v.label_de, v.label_fr, v.label_it, v.version, v.language_id, v.region_id, v.active, (v.active AND b.active) AS effective_active";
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
        return jdbc.sql("SELECT " + COLUMNS + " FROM language_variant v JOIN language_base b ON b.id = v.language_id ORDER BY v.code, v.id").query(MAPPER).list();
    }

    public Optional<Language> findById(UUID id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM language_variant v JOIN language_base b ON b.id = v.language_id WHERE v.id = :id")
                .param("id", id).query(MAPPER).optional();
    }

    @org.springframework.transaction.annotation.Transactional
    public Language create(String code, String languageTag, Language.Labels labels, UUID languageId, UUID regionId) {
        UUID id = UUID.randomUUID();
        if (languageId == null) {
            languageId = UUID.randomUUID();
            jdbc.sql("INSERT INTO language_base (id, code, label_de, label_fr, label_it) VALUES (:id, :code, :de, :fr, :it)")
                    .param("id", languageId).param("code", "C" + id.toString().replace("-", "").toUpperCase(java.util.Locale.ROOT))
                    .param("de", labels.de()).param("fr", labels.fr()).param("it", labels.it()).update();
        }
        requireActiveParent(languageId);
        jdbc.sql("""
                INSERT INTO language_variant (id, code, language_tag, label_de, label_fr, label_it, language_id, region_id)
                VALUES (:id, :code, :tag, :de, :fr, :it, :parent, :region)
                """).param("id", id).param("code", code).param("tag", languageTag)
                .param("de", labels.de()).param("fr", labels.fr()).param("it", labels.it())
                .param("parent", languageId).param("region", regionId).update();
        return findById(id).orElseThrow();
    }

    @org.springframework.transaction.annotation.Transactional
    public Optional<Language> update(UUID id, String languageTag, Language.Labels labels, long version) {
        int changed = jdbc.sql("""
                UPDATE language_variant SET language_tag = :tag, label_de = :de, label_fr = :fr,
                    label_it = :it, version = version + 1
                WHERE id = :id AND version = :version
                """).param("id", id).param("tag", languageTag).param("de", labels.de()).param("fr", labels.fr())
                .param("it", labels.it()).param("version", version).update();
        return changed == 0 ? Optional.empty() : findById(id);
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
