package io.github.jlon25.springentrademo.venue;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import org.flywaydb.core.Flyway;
import io.github.jlon25.springentrademo.support.PostgresIntegrationFixture;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Real HTTP, signed JWT/JWKS and PostgreSQL; run against an isolated DB with -Ppostgres-it. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("postgres")
@Import(HearingVenueApiIT.FixedClockConfiguration.class)
class HearingVenueApiIT {

    private static final UUID PRE_V4_ID = PostgresIntegrationFixture.PRE_V4_ID;
    private static final LocalDate TODAY = LocalDate.of(2030, 3, 31);
    private static final String PATH = "/api/hearing-venues";
    private static final String READ = "hearing-venues.read";
    private static final String WRITE = "hearing-venues.write";
    private static final String BOTH = READ + " " + WRITE;
    private static final String ISSUER = "http://hearing-venue-test.example";
    private static final String AUDIENCE = "spring-entra-demo";
    private static final RSAKey KEY = key();
    private static final HttpServer JWKS = startJwks();
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @LocalServerPort
    private int port;

    @Autowired
    private Flyway flyway;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresIntegrationFixture.prepareVersionThree();
        registry.add("app.security.jwt.issuer", () -> ISSUER);
        registry.add("app.security.jwt.audience", () -> AUDIENCE);
        registry.add("app.security.jwt.jwk-set-uri",
                () -> "http://127.0.0.1:" + JWKS.getAddress().getPort() + "/jwks");
        registry.add("spring.datasource.url", () -> required("TEST_DB_URL"));
        registry.add("spring.datasource.username", () -> "auditions_app");
        registry.add("spring.datasource.password", () -> required("TEST_DB_APP_PASSWORD"));
        registry.add("spring.flyway.url", () -> required("TEST_DB_URL"));
        registry.add("spring.flyway.user", () -> "auditions_migrator");
        registry.add("spring.flyway.password", () -> required("TEST_DB_MIGRATION_PASSWORD"));
    }

    @AfterAll
    static void stopJwks() {
        JWKS.stop(0);
    }

    @Test
    void createReadUpdateListAndDuplicateLabelsPersistWithDistinctIds() throws Exception {
        String label = "Fictitious-" + UUID.randomUUID();
        HttpResponse<String> response = request("POST", PATH, Map.of("label", "  " + label + "  "), token(WRITE));
        assertThat(response.statusCode()).isEqualTo(201);
        Map<?, ?> created = object(response);
        String id = created.get("id").toString();
        assertThat(UUID.fromString(id)).isNotNull();
        assertThat(created.size()).isEqualTo(5);
        assertThat(created.get("active")).isEqualTo(true);
        assertThat(created.get("statusChanges")).isEqualTo(List.of());
        assertThat(created.get("label")).isEqualTo(label);
        assertThat(number(created, "version")).isZero();
        assertThat(response.headers().firstValue("Location")).hasValue(PATH + "/" + id);
        Map<?, ?> duplicate = object(request("POST", PATH, Map.of("label", label), token(WRITE)));
        assertThat(duplicate.get("id")).isNotEqualTo(id);
        assertThat(object(request("GET", PATH + "/" + id, null, token(READ)))).isEqualTo(created);
        HttpResponse<String> updated = request("PUT", PATH + "/" + id,
                Map.of("label", "  " + label + " updated  ", "version", 0), token(WRITE));
        assertThat(updated.statusCode()).isEqualTo(200);
        assertThat(number(object(updated), "version")).isEqualTo(1);
        assertThat(object(updated).get("label")).isEqualTo(label + " updated");
        try (Connection connection = appConnection(); var statement = connection.prepareStatement(
                "SELECT label, version FROM auditions.hearing_venue WHERE id = ?")) {
            statement.setObject(1, UUID.fromString(id));
            try (var rows = statement.executeQuery()) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo(label + " updated");
                assertThat(rows.getLong(2)).isEqualTo(1);
            }
        }
        HttpResponse<String> list = request("GET", PATH, null, token(READ));
        assertThat(list.statusCode()).isEqualTo(200);
        List<?> rows = JSON.readValue(list.body(), List.class);
        assertThat(rows.stream().filter(Map.class::isInstance).map(Map.class::cast)
                .anyMatch(row -> id.equals(row.get("id")))).isTrue();
    }

    @Test
    void signedBearerAndSeparateScopesAreRequiredForAllOperations() throws Exception {
        assertThat(request("GET", PATH, null, null).statusCode()).isEqualTo(401);
        assertThat(request("POST", PATH, Map.of("label", "Fictitious"), null).statusCode()).isEqualTo(401);
        assertThat(request("GET", PATH, null, "not-a-jwt").statusCode()).isEqualTo(401);
        String[] parts = token(READ).split("\\.");
        byte[] signature = Base64.getUrlDecoder().decode(parts[2]);
        signature[0] ^= 1;
        parts[2] = Base64.getUrlEncoder().withoutPadding().encodeToString(signature);
        assertThat(request("GET", PATH, null, String.join(".", parts)).statusCode()).isEqualTo(401);
        for (String scope : List.of("api.read", "hearing-types.read", WRITE)) {
            assertThat(request("GET", PATH, null, token(scope)).statusCode()).isEqualTo(403);
        }
        for (String scope : List.of("api.read", READ, "hearing-types.write")) {
            assertThat(request("POST", PATH, Map.of("label", "Fictitious"), token(scope)).statusCode()).isEqualTo(403);
            assertThat(request("PUT", PATH + "/" + UUID.randomUUID(),
                    Map.of("label", "Fictitious", "version", 0), token(scope)).statusCode()).isEqualTo(403);
        }
        String id = create().get("id").toString();
        assertThat(request("DELETE", PATH + "/" + id + "?version=0", null, token(READ)).statusCode()).isEqualTo(403);
        assertThat(request("GET", PATH + "/" + id, null, token(READ)).statusCode()).isEqualTo(200);
    }

    @Test
    void invalidBodiesUnknownAddressAndInvalidVersionsDoNotChangeData() throws Exception {
        long before = count();
        List<Map<String, Object>> invalid = new ArrayList<>();
        invalid.add(Map.of());
        Map<String, Object> nullLabel = new LinkedHashMap<>();
        nullLabel.put("label", null);
        invalid.add(nullLabel);
        for (Object label : List.of("", "   ", "x".repeat(121), 12, true)) {
            invalid.add(Map.of("label", label));
        }
        invalid.add(Map.of("label", "Fictitious", "address", "Forbidden"));
        invalid.add(Map.of("label", "Fictitious", "version", 0));
        for (Map<String, Object> payload : invalid) {
            assertProblem(request("POST", PATH, payload, token(WRITE)), 400);
        }
        assertProblem(rawRequest("POST", PATH, "{", token(WRITE)), 400);
        assertThat(count()).isEqualTo(before);
        HttpResponse<String> fieldError = request("POST", PATH, Map.of("label", " "), token(WRITE));
        assertThat(object(fieldError).get("errors")).isInstanceOf(List.class);
        assertThat(fieldError.body()).doesNotContain("rejectedValue");

        Map<?, ?> created = create();
        String path = PATH + "/" + created.get("id");
        assertProblem(request("PUT", path, Map.of("label", "Fictitious"), token(WRITE)), 400);
        for (Object version : List.of(-1, 0.5, "0", true)) {
            assertProblem(request("PUT", path, Map.of("label", "Fictitious", "version", version), token(WRITE)), 400);
        }
        Map<String, Object> nullVersion = new LinkedHashMap<>(Map.of("label", "Fictitious"));
        nullVersion.put("version", null);
        assertProblem(request("PUT", path, nullVersion, token(WRITE)), 400);
        assertProblem(request("PUT", path,
                Map.of("label", "Fictitious", "version", 0, "address", "Forbidden"), token(WRITE)), 400);
        assertThat(object(request("GET", path, null, token(READ)))).isEqualTo(created);
        assertProblem(request("GET", PATH + "/not-a-uuid", null, token(READ)), 400);
        assertProblem(request("GET", PATH + "/" + UUID.randomUUID(), null, token(READ)), 404);
        assertProblem(request("PUT", PATH + "/" + UUID.randomUUID(),
                Map.of("label", "Fictitious", "version", 0), token(WRITE)), 404);
    }

    @Test
    void staleAndConcurrentUpdatesCannotOverwriteNewerVersions() throws Exception {
        String path = PATH + "/" + create().get("id");
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        String bearer = token(WRITE);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> concurrentUpdate(path, "Fictitious-first", bearer, ready, start));
            var second = executor.submit(() -> concurrentUpdate(path, "Fictitious-second", bearer, ready, start));
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        Map<?, ?> current = object(request("GET", path, null, token(READ)));
        assertThat(number(current, "version")).isEqualTo(1);
        assertThat(current.get("label")).isIn("Fictitious-first", "Fictitious-second");
        assertProblem(request("PUT", path, Map.of("label", "Fictitious-stale", "version", 0), bearer), 409);
        assertThat(object(request("GET", path, null, token(READ)))).isEqualTo(current);
    }

    @Test
    void migrationPreservesOldTypesAndProvidesOnlyMinimalColumnsAndRuntimePrivileges() throws Exception {
        assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("""
                        SELECT column_name FROM information_schema.columns
                        WHERE table_schema = 'auditions' AND table_name = 'hearing_venue'
                        ORDER BY ordinal_position
                        """)) {
            List<String> columns = new ArrayList<>();
            while (rows.next()) columns.add(rows.getString(1));
            assertThat(columns).containsExactly("id", "label", "version");
        }
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("""
                        SELECT has_table_privilege(current_user, 'auditions.hearing_venue', 'SELECT'),
                               has_table_privilege(current_user, 'auditions.hearing_venue', 'INSERT'),
                               has_table_privilege(current_user, 'auditions.hearing_venue', 'UPDATE'),
                               has_table_privilege(current_user, 'auditions.hearing_venue', 'DELETE')
                        """)) {
            assertThat(rows.next()).isTrue();
            for (int index = 1; index <= 3; index++) assertThat(rows.getBoolean(index)).isTrue();
            assertThat(rows.getBoolean(4)).isFalse();
        }
        try (Connection connection = appConnection(); var statement = connection.prepareStatement(
                "SELECT label, active, version FROM auditions.hearing_type WHERE id = ?")) {
            statement.setObject(1, PRE_V4_ID);
            try (var rows = statement.executeQuery()) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo("Fictitious-pre-V4");
                assertThat(rows.getBoolean(2)).isTrue();
                assertThat(rows.getLong(3)).isEqualTo(7);
            }
        }
        try (Connection connection = migratorConnection()) {
            for (Object[] values : List.of(new Object[] {"", 0L}, new Object[] {"   ", 0L},
                    new Object[] {"Fictitious", -1L}, new Object[] {null, 0L},
                    new Object[] {"x".repeat(121), 0L})) {
                try (var statement = connection.prepareStatement(
                        "INSERT INTO auditions.hearing_venue (id, label, version) VALUES (?, ?, ?)")) {
                    statement.setObject(1, UUID.randomUUID());
                    statement.setObject(2, values[0]);
                    statement.setObject(3, values[1]);
                    assertThatThrownBy(statement::executeUpdate).isInstanceOf(SQLException.class);
                }
            }
        }
    }

    @Test
    void versionSixSeedsMissingLocationsWithoutChangingExistingRowsOrDuplicates() throws Exception {
        Map<String, List<Map<String, Object>>> locations = venueSnapshot();
        for (String label : List.of("Altstätten", "Basel", "Bern", "Boudry", "Chiasso", "Wabern", "Zürich")) {
            assertThat(locations).containsKey(label);
            assertThat(locations.get(label)).hasSize(label.equals("Altstätten") ? 2 : 1);
        }
        assertThat(locations.get("Altstätten")).containsExactlyInAnyOrder(
                Map.of("id", PostgresIntegrationFixture.PRE_V6_VENUE_ID, "version", 8L),
                Map.of("id", PostgresIntegrationFixture.PRE_V6_DUPLICATE_VENUE_ID, "version", 3L));
        assertThat(locations.get("Fictitious-customized-venue")).containsExactly(
                Map.of("id", PostgresIntegrationFixture.PRE_V6_CUSTOM_VENUE_ID, "version", 11L));
        List<String> added = List.of("Basel", "Bern", "Boudry", "Chiasso", "Wabern", "Zürich");
        for (int index = 0; index < added.size(); index++) {
            UUID expected = UUID.fromString("e8095afd-60eb-44f0-83a5-32dfba76910" + (index + 2));
            assertThat(locations.get(added.get(index))).containsExactly(Map.of("id", expected, "version", 0L));
        }
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("10");
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(venueSnapshot()).isEqualTo(locations);
    }

    @Test
    void physicalDeletionIsDeniedEvenWithWriteScopeAndApplicationSqlCannotDelete() throws Exception {
        String id = create().get("id").toString();
        String path = PATH + "/" + id;
        assertThat(request("DELETE", path + "?version=0", null, null).statusCode()).isEqualTo(401);
        for (String scopes : List.of(READ, WRITE, BOTH)) {
            assertThat(request("DELETE", path + "?version=0", null, token(scopes)).statusCode()).isEqualTo(403);
        }
        try (Connection connection = appConnection(); var statement = connection.prepareStatement(
                "DELETE FROM auditions.hearing_venue WHERE id = ?")) {
            statement.setObject(1, UUID.fromString(id));
            assertThatThrownBy(statement::executeUpdate).isInstanceOfSatisfying(SQLException.class,
                    error -> assertThat(error.getSQLState()).isEqualTo("42501"));
        }
        assertThat(request("GET", path, null, token(READ)).statusCode()).isEqualTo(200);
    }

    @Test
    void datedDeactivationAndReactivationAreInclusiveWithoutAJobOrDeletingReferences() throws Exception {
        Map<?, ?> created = create();
        String id = created.get("id").toString();
        String path = PATH + "/" + id;
        LocalDate stop = TODAY.plusDays(2);
        LocalDate resume = stop.plusDays(3);
        HttpResponse<String> stopped = status(path, false, stop, 0, token(WRITE));
        assertThat(stopped.statusCode()).isEqualTo(200);
        assertThat(object(stopped).get("active")).isEqualTo(true);
        assertThat(number(object(stopped), "version")).isEqualTo(1);
        assertThat(status(path, true, resume, 1, token(WRITE)).statusCode()).isEqualTo(200);

        assertActiveAt(path, stop.minusDays(1), true);
        assertActiveAt(path, stop, false);
        assertActiveAt(path, resume.minusDays(1), false);
        assertActiveAt(path, resume, true);
        assertActiveAt(path, resume.plusDays(1), true);
        assertListedAt(id, stop, false);
        assertListedAt(id, resume, true);
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertActiveAt(path, stop, false); // Persisted dates determine state after migration/reload.
        assertThat(object(request("GET", path, null, token(READ))).get("statusChanges"))
                .isEqualTo(List.of(Map.of("effectiveDate", stop.toString(), "active", false),
                        Map.of("effectiveDate", resume.toString(), "active", true)));
        try (Connection connection = appConnection(); var statement = connection.prepareStatement(
                "SELECT id FROM auditions.hearing_venue WHERE id = ?")) {
            statement.setObject(1, UUID.fromString(id));
            try (var rows = statement.executeQuery()) { assertThat(rows.next()).isTrue(); }
        }
    }

    @Test
    void todayInZurichAndPastValidationAreDeterministicAcrossTheClockBoundary() throws Exception {
        // The fixed instant is still March 30 UTC, but March 31 in Europe/Zurich.
        String path = PATH + "/" + create().get("id");
        assertThat(status(path, false, TODAY.minusDays(1), 0, token(WRITE)).statusCode()).isEqualTo(400);
        assertThat(status(path, false, TODAY, 0, token(WRITE)).statusCode()).isEqualTo(200);
        assertThat(object(request("GET", path, null, token(READ))).get("active")).isEqualTo(false);
        assertActiveAt(path, TODAY.minusDays(1), true);
        assertActiveAt(path, TODAY, false);
    }

    @Test
    void sameDayReplacementAndFurtherCyclesPreserveOtherDatesAndLabelEditsPreserveTheTimeline() throws Exception {
        String path = PATH + "/" + create().get("id");
        LocalDate stop = TODAY.plusDays(1);
        LocalDate resume = TODAY.plusDays(2);
        LocalDate later = TODAY.plusDays(4);
        assertThat(status(path, false, stop, 0, token(WRITE)).statusCode()).isEqualTo(200);
        assertThat(status(path, true, resume, 1, token(WRITE)).statusCode()).isEqualTo(200);
        assertThat(status(path, false, later, 2, token(WRITE)).statusCode()).isEqualTo(200);
        assertThat(status(path, true, stop, 3, token(WRITE)).statusCode()).isEqualTo(200);
        assertActiveAt(path, stop, true);
        assertActiveAt(path, later, false);
        Map<?, ?> current = object(request("GET", path, null, token(READ)));
        assertThat(((List<?>) current.get("statusChanges")).size()).isEqualTo(3);
        HttpResponse<String> edited = request("PUT", path, Map.of("label", "Fictitious-retained", "version", 4), token(WRITE));
        assertThat(edited.statusCode()).isEqualTo(200);
        assertThat(object(edited).get("statusChanges")).isEqualTo(current.get("statusChanges"));
        assertThat(number(object(edited), "version")).isEqualTo(5);
        assertProblem(status(path, false, stop, 3, token(WRITE)), 409);
    }

    @Test
    void schedulingRequiresWriteScopeAndStrictValidatedDatesValuesAndVersions() throws Exception {
        String path = PATH + "/" + create().get("id");
        Map<String, Object> valid = Map.of("active", false, "effectiveDate", TODAY.toString(), "version", 0);
        assertThat(request("PUT", path + "/status", valid, null).statusCode()).isEqualTo(401);
        for (String scope : List.of(READ, "api.read", "hearing-types.write")) {
            assertThat(request("PUT", path + "/status", valid, token(scope)).statusCode()).isEqualTo(403);
        }
        List<Map<String, Object>> invalid = new ArrayList<>();
        invalid.add(Map.of());
        for (String field : List.of("active", "effectiveDate", "version")) {
            Map<String, Object> missing = new LinkedHashMap<>(valid); missing.remove(field); invalid.add(missing);
            Map<String, Object> nil = new LinkedHashMap<>(valid); nil.put(field, null); invalid.add(nil);
        }
        for (Object date : List.of("", "not-a-date", "2030-02-30", "31.03.2030", "2030-3-31",
                "2030-03-31T00:00:00Z", " 2030-03-31", "2030-03-31 ",
                "0000-01-01", "+10000-01-01", 20300331, List.of(2030, 3, 31))) {
            Map<String, Object> payload = new LinkedHashMap<>(valid); payload.put("effectiveDate", date); invalid.add(payload);
        }
        for (Object active : List.of("false", 0)) {
            Map<String, Object> payload = new LinkedHashMap<>(valid); payload.put("active", active); invalid.add(payload);
        }
        for (Object version : List.of(-1, "0", 0.5, true)) {
            Map<String, Object> payload = new LinkedHashMap<>(valid); payload.put("version", version); invalid.add(payload);
        }
        Map<String, Object> extra = new LinkedHashMap<>(valid); extra.put("label", "Forbidden"); invalid.add(extra);
        for (int fixtureIndex = 0; fixtureIndex < invalid.size(); fixtureIndex++) {
            HttpResponse<String> response = request("PUT", path + "/status", invalid.get(fixtureIndex), token(WRITE));
            // Only fixture index, not payload values, is included in diagnostic failures.
            assertThat(response.statusCode()).as("Invalid scheduling fixture %s", fixtureIndex).isEqualTo(400);
            assertProblem(response, 400);
        }
        assertProblem(request("PUT", PATH + "/not-a-uuid/status", valid, token(WRITE)), 400);
        assertProblem(request("PUT", PATH + "/" + UUID.randomUUID() + "/status", valid, token(WRITE)), 404);
        for (String invalidDate : List.of("2030-02-30", "2030-3-31", "2030-03-31T00:00:00Z",
                "0000-01-01", "2030-03-31%20", "")) {
            assertProblem(request("GET", path + "?onDate=" + invalidDate, null, token(READ)), 400);
            assertProblem(request("GET", PATH + "?onDate=" + invalidDate, null, token(READ)), 400);
        }
        assertProblem(request("GET", PATH + "?active=not-boolean", null, token(READ)), 400);
        assertThat(number(object(request("GET", path, null, token(READ))), "version")).isZero();
        assertThat(object(request("GET", path, null, token(READ))).get("statusChanges")).isEqualTo(List.of());
    }

    @Test
    void concurrentLabelAndStateChangesCannotBothConsumeOneVersion() throws Exception {
        String path = PATH + "/" + create().get("id");
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        String bearer = token(WRITE);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var state = executor.submit(() -> {
                ready.countDown();
                if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Race did not start");
                return status(path, false, TODAY, 0, bearer).statusCode();
            });
            var label = executor.submit(() -> concurrentUpdate(path, "Fictitious-race", bearer, ready, start));
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(state.get(20, TimeUnit.SECONDS), label.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        assertThat(number(object(request("GET", path, null, token(READ))), "version")).isEqualTo(1);
    }

    @Test
    void concurrentStateChangesCannotBothConsumeOneVersion() throws Exception {
        String path = PATH + "/" + create().get("id");
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        String bearer = token(WRITE);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> {
                ready.countDown(); start.await(10, TimeUnit.SECONDS);
                return status(path, false, TODAY, 0, bearer).statusCode();
            });
            var second = executor.submit(() -> {
                ready.countDown(); start.await(10, TimeUnit.SECONDS);
                return status(path, true, TODAY.plusDays(1), 0, bearer).statusCode();
            });
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue(); start.countDown();
            assertThat(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        Map<?, ?> current = object(request("GET", path, null, token(READ)));
        assertThat(number(current, "version")).isEqualTo(1);
        assertThat((List<?>) current.get("statusChanges")).hasSize(1);
    }

    @Test
    void stateTableHasNoDeletePrivilegeAndAReferencedVenueCanStillBeDeactivated() throws Exception {
        String id = create().get("id").toString();
        String path = PATH + "/" + id;
        String fixture = "auditions.venue_reference_" + UUID.randomUUID().toString().replace("-", "");
        try (Connection connection = migratorConnection(); var statement = connection.createStatement()) {
            statement.execute("CREATE TABLE " + fixture
                    + " (venue_id uuid NOT NULL REFERENCES auditions.hearing_venue(id) ON DELETE RESTRICT)");
            try {
                try (var insert = connection.prepareStatement("INSERT INTO " + fixture + " (venue_id) VALUES (?)")) {
                    insert.setObject(1, UUID.fromString(id)); insert.executeUpdate();
                }
                assertThat(status(path, false, TODAY, 0, token(WRITE)).statusCode()).isEqualTo(200);
                assertThat(request("GET", path, null, token(READ)).statusCode()).isEqualTo(200);
                try (var rows = statement.executeQuery("SELECT count(*) FROM " + fixture)) {
                    assertThat(rows.next()).isTrue(); assertThat(rows.getLong(1)).isEqualTo(1);
                }
            }
            finally { statement.execute("DROP TABLE " + fixture); }
        }
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("""
                        SELECT has_table_privilege(current_user, 'auditions.hearing_venue_status', 'SELECT'),
                               has_table_privilege(current_user, 'auditions.hearing_venue_status', 'INSERT'),
                               has_table_privilege(current_user, 'auditions.hearing_venue_status', 'UPDATE'),
                               has_table_privilege(current_user, 'auditions.hearing_venue_status', 'DELETE')
                        """)) {
            assertThat(rows.next()).isTrue();
            for (int index = 1; index <= 3; index++) assertThat(rows.getBoolean(index)).isTrue();
            assertThat(rows.getBoolean(4)).isFalse();
        }
        try (Connection connection = appConnection(); var statement = connection.prepareStatement(
                "INSERT INTO auditions.hearing_venue_status (venue_id, effective_date, active) VALUES (?, ?, true)")) {
            statement.setObject(1, UUID.randomUUID()); statement.setObject(2, TODAY);
            assertThatThrownBy(statement::executeUpdate).isInstanceOfSatisfying(SQLException.class,
                    error -> assertThat(error.getSQLState()).isEqualTo("23503"));
        }
    }

    private HttpResponse<String> status(String path, boolean active, LocalDate date, long version,
            String bearer) throws Exception {
        return request("PUT", path + "/status",
                Map.of("active", active, "effectiveDate", date.toString(), "version", version), bearer);
    }

    private void assertActiveAt(String path, LocalDate date, boolean active) throws Exception {
        HttpResponse<String> response = request("GET", path + "?onDate=" + date, null, token(READ));
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(object(response).get("active")).isEqualTo(active);
    }

    private void assertListedAt(String id, LocalDate date, boolean active) throws Exception {
        List<?> matching = JSON.readValue(request("GET", PATH + "?active=" + active + "&onDate=" + date,
                null, token(READ)).body(), List.class);
        assertThat(matching.stream().filter(Map.class::isInstance).map(Map.class::cast)
                .anyMatch(row -> id.equals(row.get("id")))).isTrue();
        List<?> opposite = JSON.readValue(request("GET", PATH + "?active=" + !active + "&onDate=" + date,
                null, token(READ)).body(), List.class);
        assertThat(opposite.stream().filter(Map.class::isInstance).map(Map.class::cast)
                .anyMatch(row -> id.equals(row.get("id")))).isFalse();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedClockConfiguration {
        @Bean
        @Primary
        Clock fixedVenueClock() {
            return Clock.fixed(Instant.parse("2030-03-30T23:30:00Z"), ZoneId.of("UTC"));
        }
    }

    private static Map<String, List<Map<String, Object>>> venueSnapshot() throws SQLException {
        Map<String, List<Map<String, Object>>> snapshot = new LinkedHashMap<>();
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("SELECT id, label, version FROM auditions.hearing_venue ORDER BY label, id")) {
            while (rows.next()) {
                snapshot.computeIfAbsent(rows.getString("label"), ignored -> new ArrayList<>())
                        .add(Map.of("id", rows.getObject("id", UUID.class), "version", rows.getLong("version")));
            }
        }
        return snapshot;
    }

    private int concurrentUpdate(String path, String label, String bearer,
            CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Race did not start");
        return request("PUT", path, Map.of("label", label, "version", 0), bearer).statusCode();
    }

    private Map<?, ?> create() throws Exception {
        HttpResponse<String> response = request("POST", PATH,
                Map.of("label", "Fictitious-" + UUID.randomUUID()), token(WRITE));
        assertThat(response.statusCode()).isEqualTo(201);
        return object(response);
    }

    private void assertProblem(HttpResponse<String> response, int status) throws Exception {
        assertThat(response.statusCode()).isEqualTo(status);
        assertThat(response.headers().firstValue("Content-Type"))
                .hasValueSatisfying(value -> assertThat(value).startsWith("application/problem+json"));
        assertThat(number(object(response), "status")).isEqualTo(status);
        for (String forbidden : List.of("exception", "trace", "stackTrace", "rejectedValue")) {
            assertThat(object(response).containsKey(forbidden)).isFalse();
        }
    }

    private HttpResponse<String> request(String method, String path, Object body, String bearer) throws Exception {
        return rawRequest(method, path, body == null ? null : JSON.writeValueAsString(body), bearer);
    }

    private HttpResponse<String> rawRequest(String method, String path, String body, String bearer) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(10));
        request.method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
        if (body != null) {
            request.header("Content-Type", "application/json");
        }
        if (bearer != null) {
            request.header("Authorization", "Bearer " + bearer);
        }
        try (HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build()) {
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }
    }

    private static Map<?, ?> object(HttpResponse<String> response) throws Exception {
        return JSON.readValue(response.body(), Map.class);
    }

    private static long number(Map<?, ?> resource, String name) {
        return ((Number) resource.get(name)).longValue();
    }

    private static Connection appConnection() throws SQLException {
        return DriverManager.getConnection(required("TEST_DB_URL"), "auditions_app", required("TEST_DB_APP_PASSWORD"));
    }

    private static Connection migratorConnection() throws SQLException {
        return DriverManager.getConnection(required("TEST_DB_URL"), "auditions_migrator",
                required("TEST_DB_MIGRATION_PASSWORD"));
    }

    private static long count() throws SQLException {
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("SELECT count(*) FROM auditions.hearing_venue")) {
            rows.next();
            return rows.getLong(1);
        }
    }

    private static String required(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            throw new IllegalStateException("Missing isolated integration-test setting: " + name);
        }
        return value;
    }

    private static String token(String scopes) throws JOSEException {
        Instant now = Instant.now();
        JWTClaimsSet claims = new JWTClaimsSet.Builder().issuer(ISSUER).audience(AUDIENCE)
                .subject("fictitious-test-user").issueTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(300))).claim("scope", scopes).build();
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(KEY.getKeyID()).build(), claims);
        jwt.sign(new RSASSASigner(KEY));
        return jwt.serialize();
    }

    private static RSAKey key() {
        try {
            return new RSAKeyGenerator(2048).keyID("ephemeral-hearing-test").generate();
        }
        catch (JOSEException error) {
            throw new ExceptionInInitializerError("Cannot generate ephemeral integration-test key");
        }
    }

    private static HttpServer startJwks() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            byte[] publicKeys = new JWKSet(KEY.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
            server.createContext("/jwks", exchange -> {
                try (exchange) {
                    exchange.getResponseHeaders().set("Content-Type", "application/json");
                    exchange.sendResponseHeaders(200, publicKeys.length);
                    exchange.getResponseBody().write(publicKeys);
                }
            });
            server.start();
            return server;
        }
        catch (IOException error) {
            throw new ExceptionInInitializerError("Cannot start local integration-test JWKS");
        }
    }
}

