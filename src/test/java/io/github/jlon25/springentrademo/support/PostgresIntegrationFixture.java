package io.github.jlon25.springentrademo.support;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;

/** Shared staged upgrade fixture: V3 data, then V5 data, before Spring applies later migrations. */
public final class PostgresIntegrationFixture {
    public static final UUID PRE_V4_ID = UUID.randomUUID();
    public static final UUID PRE_V6_VENUE_ID = UUID.randomUUID();
    public static final UUID PRE_V6_DUPLICATE_VENUE_ID = UUID.randomUUID();
    public static final UUID PRE_V6_CUSTOM_VENUE_ID = UUID.randomUUID();
    private static boolean prepared;

    private PostgresIntegrationFixture() {
    }

    public static synchronized void prepareVersionThree() {
        if (prepared) return;
        // This class requires the disposable CI/test DB. Never downgrade or reset an existing schema.
        Flyway previous = Flyway.configure()
                .dataSource(required("TEST_DB_URL"), "auditions_migrator", required("TEST_DB_MIGRATION_PASSWORD"))
                .schemas("auditions").defaultSchema("auditions").createSchemas(false)
                .cleanDisabled(true).target("3").load();
        var current = previous.info().current();
        if (current != null && current.getVersion().compareTo(MigrationVersion.fromVersion("3")) > 0) {
            throw new IllegalStateException("Use a fresh isolated database for the API migration tests.");
        }
        previous.migrate();
        try (Connection connection = migratorConnection(); var statement = connection.prepareStatement("""
                INSERT INTO auditions.hearing_type
                    (id, label, duration_minutes, pause_minutes, defender_required, version)
                VALUES (?, 'Fictitious-pre-V4', 90, 0, true, 7)
                """)) {
            statement.setObject(1, PRE_V4_ID);
            statement.executeUpdate();
        }
        catch (SQLException error) {
            throw new IllegalStateException("Cannot prepare the isolated pre-V4 fixture.", error);
        }

        Flyway.configure()
                .dataSource(required("TEST_DB_URL"), "auditions_migrator", required("TEST_DB_MIGRATION_PASSWORD"))
                .schemas("auditions").defaultSchema("auditions").createSchemas(false)
                .cleanDisabled(true).target("5").load().migrate();
        try (Connection connection = migratorConnection(); var statement = connection.prepareStatement("""
                INSERT INTO auditions.hearing_venue (id, label, version) VALUES (?, ?, ?)
                """)) {
            statement.setObject(1, PRE_V6_VENUE_ID);
            statement.setString(2, "Altstätten");
            statement.setLong(3, 8);
            statement.executeUpdate();
            statement.setObject(1, PRE_V6_DUPLICATE_VENUE_ID);
            statement.setString(2, "Altstätten");
            statement.setLong(3, 3);
            statement.executeUpdate();
            statement.setObject(1, PRE_V6_CUSTOM_VENUE_ID);
            statement.setString(2, "Fictitious-customized-venue");
            statement.setLong(3, 11);
            statement.executeUpdate();

        }
        catch (SQLException error) {
            throw new IllegalStateException("Cannot prepare the isolated pre-V6 fixture.", error);
        }
        Flyway v9 = Flyway.configure()
                .dataSource(required("TEST_DB_URL"), "auditions_migrator", required("TEST_DB_MIGRATION_PASSWORD"))
                .schemas("auditions").defaultSchema("auditions").createSchemas(false).cleanDisabled(true).target("9").load();
        v9.migrate();
        try (Connection connection = migratorConnection(); var statement = connection.createStatement()) {
            // Mutable source values deliberately contradict the initial catalogue.
            statement.executeUpdate("UPDATE auditions.language_ref SET code = 'EDITED_SOURCE', language_tag = 'zz', label_fr = 'Modified without geography', version = 19 WHERE source_id = 1");
            statement.executeUpdate("INSERT INTO auditions.language_ref (id, code, label_de, label_fr, label_it, version) VALUES ('ffffffff-ffff-ffff-ffff-000000000001', 'CUSTOM_ONE', 'Custom DE', 'Custom FR', 'Custom IT', 7), ('ffffffff-ffff-ffff-ffff-000000000002', 'CUSTOM_TWO', 'Other DE', 'Other FR', 'Other IT', 9)");
            var before = new java.util.LinkedHashMap<UUID, String>();
            try (var rows = statement.executeQuery("SELECT id, to_jsonb(v)::text FROM auditions.language_ref v")) {
                while (rows.next()) before.put(rows.getObject(1, UUID.class), rows.getString(2));
            }
            Flyway.configure()
                    .dataSource(required("TEST_DB_URL"), "auditions_migrator", required("TEST_DB_MIGRATION_PASSWORD"))
                    .schemas("auditions").defaultSchema("auditions").createSchemas(false).cleanDisabled(true).load().migrate();
            var after = new java.util.LinkedHashMap<UUID, String>();
            try (var rows = statement.executeQuery("SELECT id, (to_jsonb(v) - 'language_id' - 'region_id' - 'active')::text FROM auditions.language_variant v")) {
                while (rows.next()) after.put(rows.getObject(1, UUID.class), rows.getString(2));
            }
            if (!before.equals(after)) throw new IllegalStateException("V10 changed legacy identities or mutable values.");
            try (var rows = statement.executeQuery("SELECT language_id::text, region_id::text FROM auditions.language_variant WHERE source_id = 1")) {
                if (!rows.next() || !"b604f486-889e-4c3f-95d0-000000000001".equals(rows.getString(1))
                        || rows.getString(2) == null) throw new IllegalStateException("Mapping must use source identity.");
            }
            // Restore the known seed only after proving the upgrade; custom rows remain for API assertions.
            statement.executeUpdate("UPDATE auditions.language_variant SET code = 'L001', language_tag = 'sq', label_fr = 'Albanais (Kosovo)', version = 0 WHERE source_id = 1");
            prepared = true;
        } catch (SQLException error) {
            throw new IllegalStateException("Cannot verify isolated V9 to V10 upgrade.", error);
        }

    }


    private static Connection migratorConnection() throws SQLException {
        return DriverManager.getConnection(required("TEST_DB_URL"), "auditions_migrator",
                required("TEST_DB_MIGRATION_PASSWORD"));
    }

    private static String required(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            throw new IllegalStateException("Missing isolated integration-test setting: " + name);
        }
        return value;
    }
}

