package io.github.jlon25.springentrademo.language;

import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
@Profile("postgres")
public class LanguageBaseRepository {
    public record Item(UUID id, String code, Language.Labels labels, long version, boolean active) {}
    private static final RowMapper<Item> MAPPER = (rs, row) -> new Item(rs.getObject("id", UUID.class),
            rs.getString("code"), new Language.Labels(rs.getString("label_de"), rs.getString("label_fr"), rs.getString("label_it")), rs.getLong("version"), rs.getBoolean("active"));
    private final JdbcClient jdbc;
    public LanguageBaseRepository(JdbcClient jdbc) { this.jdbc = jdbc; }
    public List<Item> list() { return jdbc.sql("SELECT * FROM language_base ORDER BY code, id").query(MAPPER).list(); }
    public Item get(UUID id) { return jdbc.sql("SELECT * FROM language_base WHERE id = :id")
            .param("id", id).query(MAPPER).optional().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reference not found.")); }
    public Item create(String code, Language.Labels labels) {
        Item item = jdbc.sql("INSERT INTO language_base (id, code, label_de, label_fr, label_it) VALUES (:id, :code, :de, :fr, :it) RETURNING *")
                .param("id", UUID.randomUUID()).param("code", code).param("de", labels.de())
                .param("fr", labels.fr()).param("it", labels.it()).query(MAPPER).single();
        return item;
    }
    @Transactional
    public Item update(UUID id, Language.Labels labels, long version) {
        int count = jdbc.sql("UPDATE language_base SET label_de = :de, label_fr = :fr, label_it = :it, version = version + 1 WHERE id = :id AND version = :version")
                .param("id", id).param("version", version).param("de", labels.de())
                .param("fr", labels.fr()).param("it", labels.it()).update();
        Item item = get(id);
        if (count == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Reference was modified. Reload before saving.");
        return item;
    }
    @Transactional
    public Item status(UUID id, boolean active, long version) {
        int count = jdbc.sql("UPDATE language_base SET active = :active, version = version + 1 WHERE id = :id AND version = :version")
                .param("id", id).param("version", version).param("active", active).update();
        Item item = get(id);
        if (count == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Reference was modified. Reload before saving.");
        return item;
    }
}
