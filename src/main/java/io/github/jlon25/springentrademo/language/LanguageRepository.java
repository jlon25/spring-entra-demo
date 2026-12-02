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
    private static final String COLUMNS = "id, code, language_tag, label_de, label_fr, label_it, version";
    private static final RowMapper<Language> MAPPER = (rs, row) -> new Language(
            rs.getObject("id", UUID.class), rs.getString("code"), rs.getString("language_tag"),
            new Language.Labels(rs.getString("label_de"), rs.getString("label_fr"), rs.getString("label_it")),
            rs.getLong("version"));
    private final JdbcClient jdbc;

    public LanguageRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Language> findAll() {
        return jdbc.sql("SELECT " + COLUMNS + " FROM language_ref ORDER BY code, id").query(MAPPER).list();
    }

    public Optional<Language> findById(UUID id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM language_ref WHERE id = :id")
                .param("id", id).query(MAPPER).optional();
    }

    public Language create(String code, String languageTag, Language.Labels labels) {
        return jdbc.sql("""
                INSERT INTO language_ref (id, code, language_tag, label_de, label_fr, label_it, version)
                VALUES (:id, :code, :tag, :de, :fr, :it, 0)
                """ + " RETURNING " + COLUMNS)
                .param("id", UUID.randomUUID()).param("code", code).param("tag", languageTag)
                .param("de", labels.de()).param("fr", labels.fr()).param("it", labels.it())
                .query(MAPPER).single();
    }

    public Optional<Language> update(UUID id, String languageTag, Language.Labels labels, long version) {
        return jdbc.sql("""
                UPDATE language_ref SET language_tag = :tag, label_de = :de, label_fr = :fr,
                    label_it = :it, version = version + 1
                WHERE id = :id AND version = :version
                """ + " RETURNING " + COLUMNS)
                .param("id", id).param("tag", languageTag).param("de", labels.de()).param("fr", labels.fr())
                .param("it", labels.it()).param("version", version).query(MAPPER).optional();
    }
}
