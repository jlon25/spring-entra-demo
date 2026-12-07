package io.github.jlon25.springentrademo.language;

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
import java.time.Duration;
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
class LanguageApiIT {

    private static final UUID PRE_V4_ID = PostgresIntegrationFixture.PRE_V4_ID;
    private static final String PATH = "/api/languages";
    private static final String READ = "languages.read";
    private static final String WRITE = "languages.write";
    private static final String BOTH = READ + " " + WRITE;
    private static final String ISSUER = "http://language-test.example";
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
    void seedCatalogueMatchesAllSuppliedTranslationsAndSurvivesMigrations() throws Exception {
        assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("10");
        List<?> expected;
        try (var resource = LanguageApiIT.class.getResourceAsStream("/languages-seed.json")) {
            assertThat(resource).isNotNull();
            expected = JSON.readValue(resource, List.class);
        }
        assertThat(expected).hasSize(86);
        Map<String, Map<String, Object>> actual = new LinkedHashMap<>();
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("""
                        SELECT source_id, code, language_tag, label_de, label_fr, label_it
                        FROM auditions.language_variant WHERE source_id IS NOT NULL ORDER BY code
                        """)) {
            while (rows.next()) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("sourceId", rows.getInt("source_id"));
                item.put("code", rows.getString("code"));
                item.put("languageTag", rows.getString("language_tag"));
                item.put("labels", Map.of("de", rows.getString("label_de"),
                        "fr", rows.getString("label_fr"), "it", rows.getString("label_it")));
                actual.put(rows.getString("code"), item);
            }
        }
        assertThat(actual).hasSize(86);
        for (Object item : expected) {
            Map<?, ?> entry = (Map<?, ?>) item;
            assertThat(actual.get(entry.get("code").toString())).isEqualTo(entry);
        }
        assertThat(actual).doesNotContainKey("L044");
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(request("GET", PATH, null, token(READ)).statusCode()).isEqualTo(200);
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
    }

    @Test
    void createReadUpdateAndRepeatedStandardTagsKeepIndependentStableEntries() throws Exception {
        String code = uniqueCode();
        var response = request("POST", PATH, createBody(code, "fr"), token(WRITE));
        assertThat(response.statusCode()).isEqualTo(201);
        Map<?, ?> created = object(response);
        String id = created.get("id").toString();
        assertThat(UUID.fromString(id)).isNotNull();
        assertThat(created.size()).isEqualTo(9);
        assertThat(created.get("code")).isEqualTo(code);
        assertThat(created.get("languageTag")).isEqualTo("fr");
        assertThat(created.get("labels")).isEqualTo(labels());
        assertThat(number(created, "version")).isZero();
        assertThat(response.headers().firstValue("Location")).hasValue(PATH + "/" + id);
        assertThat(object(request("GET", PATH + "/" + id, null, token(READ)))).isEqualTo(created);
        Map<?, ?> other = object(request("POST", PATH, createBody(uniqueCode(), "fr"), token(WRITE)));
        assertThat(other.get("id")).isNotEqualTo(id);

        Map<String, Object> updatedLabels = new LinkedHashMap<>(labels());
        updatedLabels.put("fr", "  Fictitious FR modifié  ");
        Map<String, Object> update = updateBody(updatedLabels, null, 0);
        var changed = request("PUT", PATH + "/" + id, update, token(WRITE));
        assertThat(changed.statusCode()).isEqualTo(200);
        assertThat(object(changed).get("code")).isEqualTo(code);
        assertThat(object(changed).get("languageTag")).isNull();
        assertThat(number(object(changed), "version")).isEqualTo(1);
        assertThat(object(changed).get("labels")).isEqualTo(Map.of(
                "de", "Fictitious DE", "fr", "Fictitious FR modifié", "it", "Fictitious IT"));
        assertThat(object(request("GET", PATH + "/" + other.get("id"), null, token(READ)))).isEqualTo(other);
        List<?> list = JSON.readValue(request("GET", PATH, null, token(READ)).body(), List.class);
        List<String> codes = list.stream().map(Map.class::cast).map(row -> row.get("code").toString()).toList();
        assertThat(codes).isSorted();
        assertThat(codes).contains(code);
        try (Connection connection = appConnection(); var statement = connection.prepareStatement(
                "SELECT code, label_fr, version FROM auditions.language_variant WHERE id = ?")) {
            statement.setObject(1, UUID.fromString(id));
            try (var rows = statement.executeQuery()) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo(code);
                assertThat(rows.getString(2)).isEqualTo("Fictitious FR modifié");
                assertThat(rows.getLong(3)).isEqualTo(1);
            }
        }
    }

    @Test
    void signedJwtAndSeparateReadWriteScopesAreRequiredAndDeletionIsUnavailable() throws Exception {
        var payload = createBody(uniqueCode(), null);
        assertThat(request("GET", PATH, null, null).statusCode()).isEqualTo(401);
        assertThat(request("POST", PATH, payload, null).statusCode()).isEqualTo(401);
        assertThat(request("GET", PATH, null, "not-a-jwt").statusCode()).isEqualTo(401);
        String[] parts = token(READ).split("\\.");
        byte[] signature = Base64.getUrlDecoder().decode(parts[2]); signature[0] ^= 1;
        parts[2] = Base64.getUrlEncoder().withoutPadding().encodeToString(signature);
        assertThat(request("GET", PATH, null, String.join(".", parts)).statusCode()).isEqualTo(401);
        for (String scope : List.of(WRITE, "api.read", "hearing-types.read", "hearing-venues.read")) {
            assertThat(request("GET", PATH, null, token(scope)).statusCode()).isEqualTo(403);
        }
        for (String scope : List.of(READ, "api.read", "hearing-types.write", "hearing-venues.write")) {
            assertThat(request("POST", PATH, payload, token(scope)).statusCode()).isEqualTo(403);
            assertThat(request("PUT", PATH + "/" + UUID.randomUUID(),
                    updateBody(labels(), null, 0), token(scope)).statusCode()).isEqualTo(403);
        }
        String path = PATH + "/" + create().get("id");
        assertThat(request("DELETE", path, null, token(BOTH)).statusCode()).isEqualTo(403);
        assertThat(request("GET", path, null, token(READ)).statusCode()).isEqualTo(200);
    }

    @Test
    void allThreeLabelsAndStrictTypesAreRequiredWithoutChangingData() throws Exception {
        long before = count();
        List<Map<String, Object>> invalid = new ArrayList<>();
        invalid.add(Map.of());
        for (String field : List.of("code", "labels")) {
            var missing = createBody(uniqueCode(), null); missing.remove(field); invalid.add(missing);
            var nil = createBody(uniqueCode(), null); nil.put(field, null); invalid.add(nil);
        }
        for (Object code : List.of("", "lowercase", "A".repeat(33), "A B", 12, true)) {
            var bad = createBody(uniqueCode(), null); bad.put("code", code); invalid.add(bad);
        }
        for (Object tag : List.of("", "FRA", "fr-FR", "f", "four", 12, true)) {
            var bad = createBody(uniqueCode(), null); bad.put("languageTag", tag); invalid.add(bad);
        }
        for (String locale : List.of("de", "fr", "it")) {
            for (Object value : List.of("", "  ", "x".repeat(161), 12, true)) {
                var bad = createBody(uniqueCode(), null);
                var translated = new LinkedHashMap<String, Object>(labels());
                translated.put(locale, value); bad.put("labels", translated); invalid.add(bad);
            }
            var bad = createBody(uniqueCode(), null);
            var translated = new LinkedHashMap<String, Object>(labels()); translated.remove(locale);
            bad.put("labels", translated); invalid.add(bad);
        }
        var unknown = createBody(uniqueCode(), null); unknown.put("sourceId", 1234); invalid.add(unknown);
        var extraLabel = createBody(uniqueCode(), null);
        var translated = new LinkedHashMap<String, Object>(labels()); translated.put("en", "Forbidden");
        extraLabel.put("labels", translated); invalid.add(extraLabel);
        for (int index = 0; index < invalid.size(); index++) {
            var response = request("POST", PATH, invalid.get(index), token(WRITE));
            assertThat(response.statusCode()).as("Invalid catalogue fixture %s", index).isEqualTo(400);
            assertProblem(response, 400);
        }
        assertProblem(rawRequest("POST", PATH, "{", token(WRITE)), 400);
        assertThat(count()).isEqualTo(before);
    }

    @Test
    void duplicateCodeInvalidUpdatesAndMissingResourcesHaveSafeErrors() throws Exception {
        Map<?, ?> created = create();
        String path = PATH + "/" + created.get("id");
        assertProblem(request("POST", PATH, createBody(created.get("code").toString(), null), token(WRITE)), 409);
        assertProblem(request("GET", PATH + "/not-a-uuid", null, token(READ)), 400);
        assertProblem(request("GET", PATH + "/" + UUID.randomUUID(), null, token(READ)), 404);
        assertProblem(request("PUT", PATH + "/" + UUID.randomUUID(), updateBody(labels(), null, 0), token(WRITE)), 404);
        List<Map<String, Object>> invalid = new ArrayList<>();
        var missing = updateBody(labels(), null, 0); missing.remove("version"); invalid.add(missing);
        for (Object version : List.of(-1, "0", 0.5, true)) {
            var bad = updateBody(labels(), null, 0); bad.put("version", version); invalid.add(bad);
        }
        var changeCode = updateBody(labels(), null, 0); changeCode.put("code", "NOT_ALLOWED"); invalid.add(changeCode);
        var sourceId = updateBody(labels(), null, 0); sourceId.put("sourceId", 999); invalid.add(sourceId);
        var noLabels = updateBody(labels(), null, 0); noLabels.remove("labels"); invalid.add(noLabels);
        var badTag = updateBody(labels(), "fr-FR", 0); invalid.add(badTag);
        for (var bad : invalid) assertProblem(request("PUT", path, bad, token(WRITE)), 400);
        assertThat(object(request("GET", path, null, token(READ)))).isEqualTo(created);
    }

    @Test
    void concurrentWritesConsumeOneVersionAndStaleDraftCannotOverwriteIt() throws Exception {
        String path = PATH + "/" + create().get("id");
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        String bearer = token(WRITE);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> concurrentUpdate(path, "First", bearer, ready, start));
            var second = executor.submit(() -> concurrentUpdate(path, "Second", bearer, ready, start));
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue(); start.countDown();
            assertThat(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        var current = object(request("GET", path, null, token(READ)));
        assertThat(number(current, "version")).isEqualTo(1);
        assertThat(((Map<?, ?>) current.get("labels")).get("fr")).isIn("First", "Second");
        assertProblem(request("PUT", path, updateBody(labels(), null, 0), bearer), 409);
        assertThat(object(request("GET", path, null, token(READ)))).isEqualTo(current);
    }

    @Test
    void runtimePrivilegesAreRestrictedAndConstraintsRejectInvalidRows() throws Exception {
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("""
                        SELECT has_table_privilege(current_user, 'auditions.language_variant', 'SELECT'),
                               has_table_privilege(current_user, 'auditions.language_variant', 'INSERT'),
                               has_table_privilege(current_user, 'auditions.language_variant', 'UPDATE'),
                               has_table_privilege(current_user, 'auditions.language_variant', 'DELETE')
                        """)) {
            assertThat(rows.next()).isTrue();
            for (int index = 1; index <= 3; index++) assertThat(rows.getBoolean(index)).isTrue();
            assertThat(rows.getBoolean(4)).isFalse();
        }
        try (Connection connection = appConnection(); var statement = connection.prepareStatement(
                "DELETE FROM auditions.language_variant WHERE id = ?")) {
            statement.setObject(1, UUID.fromString(create().get("id").toString()));
            assertThatThrownBy(statement::executeUpdate).isInstanceOfSatisfying(SQLException.class,
                    error -> assertThat(error.getSQLState()).isEqualTo("42501"));
        }
        try (Connection connection = migratorConnection()) {
            for (String invalidCode : List.of("", "lowercase", "A B")) {
                try (var statement = connection.prepareStatement("""
                        INSERT INTO auditions.language_variant (id, code, label_de, label_fr, label_it)
                        VALUES (?, ?, 'Fictitious', 'Fictitious', 'Fictitious')
                        """)) {
                    statement.setObject(1, UUID.randomUUID()); statement.setString(2, invalidCode);
                    assertThatThrownBy(statement::executeUpdate).isInstanceOf(SQLException.class);
                }
            }
        }
    }

    @Test
    void normalizedReferencesPreserveCustomRowsAndGeographicMeaning() throws Exception {
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("""
                    SELECT v.id, v.code, v.version, b.code AS base_code, v.region_id
                    FROM auditions.language_variant v JOIN auditions.language_base b ON b.id = v.language_id
                    WHERE v.code IN ('CUSTOM_ONE', 'CUSTOM_TWO') ORDER BY v.code
                    """)) {
            assertThat(rows.next()).isTrue();
            assertThat(rows.getString("base_code")).isEqualTo("CFFFFFFFFFFFFFFFFFFFF000000000001");
            assertThat(rows.getLong("version")).isEqualTo(7);
            assertThat(rows.getObject("region_id")).isNull();
            assertThat(rows.next()).isTrue();
            assertThat(rows.getString("base_code")).isEqualTo("CFFFFFFFFFFFFFFFFFFFF000000000002");
            assertThat(rows.getLong("version")).isEqualTo(9);
            assertThat(rows.getObject("region_id")).isNull();
            assertThat(rows.next()).isFalse();
        }
        Map<?, ?> standard = object(request("GET", PATH + "/a504f486-889e-4c3f-95d0-000000000075", null, token(READ)));
        assertThat(standard.get("regionId")).isNull();
        Map<?, ?> amdo = object(request("GET", PATH + "/a504f486-889e-4c3f-95d0-000000000073", null, token(READ)));
        assertThat(amdo.get("languageId")).isEqualTo(standard.get("languageId"));
        assertThat(amdo.get("id")).isNotEqualTo(standard.get("id"));
    }

    @Test
    void parentAndVariantActivationAreIndependentAndVersioned() throws Exception {
        Map<?, ?> variant = create();
        String path = PATH + "/" + variant.get("id");
        String parent = "/api/language-bases/" + variant.get("languageId");
        assertThat(request("PUT", parent + "/status", Map.of("active", false, "version", 0), token(WRITE)).statusCode()).isEqualTo(200);
        Map<?, ?> effective = object(request("GET", path, null, token(READ)));
        assertThat(effective.get("active")).isEqualTo(true);
        assertThat(effective.get("effectiveActive")).isEqualTo(false);
        assertThat(request("PUT", path + "/status", Map.of("active", false, "version", 0), token(WRITE)).statusCode()).isEqualTo(200);
        assertThat(request("PUT", path + "/status", Map.of("active", true, "version", 0), token(WRITE)).statusCode()).isEqualTo(409);
        var draft = new LinkedHashMap<String, Object>(createBody(uniqueCode(), null));
        draft.put("languageId", variant.get("languageId"));
        assertThat(request("POST", PATH, draft, token(WRITE)).statusCode()).isEqualTo(409);
        assertThat(request("PUT", parent + "/status", Map.of("active", true, "version", 1), token(WRITE)).statusCode()).isEqualTo(200);
        effective = object(request("GET", path, null, token(READ)));
        assertThat(effective.get("active")).isEqualTo(false);
        assertThat(effective.get("effectiveActive")).isEqualTo(false);
        assertThat(request("PUT", path + "/status", Map.of("active", true, "version", 1), token(WRITE)).statusCode()).isEqualTo(200);
        assertThat(object(request("GET", path, null, token(READ))).get("effectiveActive")).isEqualTo(true);
        List<?> inactive = JSON.readValue(request("GET", PATH + "?active=false", null, token(READ)).body(), List.class);
        assertThat(inactive.stream().map(Map.class::cast).allMatch(row -> Boolean.FALSE.equals(row.get("effectiveActive")))).isTrue();
    }

    @Test
    void newReferencesRequireLanguageScopesAndValidateLinksAndCas() throws Exception {
        for (String route : List.of("/api/language-bases", "/api/geographic-regions")) {
            assertThat(request("GET", route, null, null).statusCode()).isEqualTo(401);
            assertThat(request("GET", route, null, token(WRITE)).statusCode()).isEqualTo(403);
            assertThat(request("GET", route, null, token(READ)).statusCode()).isEqualTo(200);
            Map<String, Object> body = Map.of("code", uniqueCode(), "labels", labels());
            assertThat(request("POST", route, body, token(READ)).statusCode()).isEqualTo(403);
            var created = request("POST", route, body, token(WRITE));
            assertThat(created.statusCode()).isEqualTo(201);
            String idPath = route + "/" + object(created).get("id");
            assertThat(request("PUT", idPath, Map.of("labels", labels(), "version", 0), token(WRITE)).statusCode()).isEqualTo(200);
            assertThat(request("PUT", idPath, Map.of("labels", labels(), "version", 0), token(WRITE)).statusCode()).isEqualTo(409);
            assertThat(request("DELETE", idPath, null, token(BOTH)).statusCode()).isEqualTo(403);
        }
        Map<?, ?> variant = create();
        String path = PATH + "/" + variant.get("id");
        var association = new LinkedHashMap<String, Object>();
        association.put("languageId", variant.get("languageId")); association.put("version", 0);
        association.put("regionId", UUID.randomUUID().toString());
        assertThat(request("PUT", path + "/association", association, token(WRITE)).statusCode()).isEqualTo(400);
        assertThat(number(object(request("GET", path, null, token(READ))), "version")).isZero();
        association.put("regionId", null);
        assertThat(request("PUT", path + "/association", association, token(WRITE)).statusCode()).isEqualTo(200);
        assertThat(request("PUT", path + "/association", association, token(WRITE)).statusCode()).isEqualTo(409);
        assertThat(request("PUT", path + "/status", Map.of("active", true), token(WRITE)).statusCode()).isEqualTo(400);
        assertThat(request("PUT", path + "/status", Map.of("active", true, "version", 1), token(READ)).statusCode()).isEqualTo(403);
    }

    @Test
    void failedLegacyCreationRollsBackItsBaseAndForeignKeysProtectReferences() throws Exception {
        long before;
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("SELECT count(*) FROM auditions.language_base")) {
            rows.next(); before = rows.getLong(1);
        }
        var draft = new LinkedHashMap<String, Object>(createBody(uniqueCode(), null));
        draft.put("regionId", UUID.randomUUID().toString());
        assertThat(request("POST", PATH, draft, token(WRITE)).statusCode()).isEqualTo(400);
        try (Connection connection = appConnection(); var statement = connection.createStatement();
                var rows = statement.executeQuery("SELECT count(*) FROM auditions.language_base")) {
            rows.next(); assertThat(rows.getLong(1)).isEqualTo(before);
        }
        Map<?, ?> variant = create();
        draft.remove("regionId"); draft.put("languageId", variant.get("languageId"));
        draft.put("code", uniqueCode());
        assertThat(request("POST", PATH, draft, token(WRITE)).statusCode()).isEqualTo(201);
        draft.put("code", uniqueCode());
        assertThat(request("POST", PATH, draft, token(WRITE)).statusCode()).isEqualTo(201);
        try (Connection connection = migratorConnection(); var statement = connection.prepareStatement(
                "DELETE FROM auditions.language_base WHERE id = ?")) {
            statement.setObject(1, UUID.fromString(variant.get("languageId").toString()));
            assertThatThrownBy(statement::executeUpdate).isInstanceOfSatisfying(SQLException.class,
                    error -> assertThat(error.getSQLState()).isEqualTo("23503"));
        }
    }

    private int concurrentUpdate(String path, String label, String bearer,
            CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Race did not start");
        var translations = new LinkedHashMap<String, Object>(labels()); translations.put("fr", label);
        return request("PUT", path, updateBody(translations, "fr", 0), bearer).statusCode();
    }

    private static Map<String, String> labels() {
        return Map.of("de", "Fictitious DE", "fr", "Fictitious FR", "it", "Fictitious IT");
    }

    private static String uniqueCode() {
        return "T_" + UUID.randomUUID().toString().replace("-", "").substring(0, 24).toUpperCase(java.util.Locale.ROOT);
    }

    private static Map<String, Object> createBody(String code, String languageTag) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", code); body.put("languageTag", languageTag);
        body.put("labels", Map.of("de", "  Fictitious DE  ", "fr", "Fictitious FR", "it", "Fictitious IT"));
        return body;
    }

    private static Map<String, Object> updateBody(Map<String, ?> labels, String languageTag, long version) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("languageTag", languageTag); body.put("labels", labels); body.put("version", version);
        return body;
    }

    private Map<?, ?> create() throws Exception {
        var response = request("POST", PATH, createBody(uniqueCode(), null), token(WRITE));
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
                var rows = statement.executeQuery("SELECT count(*) FROM auditions.language_variant")) {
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

