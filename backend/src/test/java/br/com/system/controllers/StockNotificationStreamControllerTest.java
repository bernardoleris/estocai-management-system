package br.com.system.controllers;

import br.com.system.support.AbstractIntegrationTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.TestPropertySource;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@TestPropertySource(properties = "app.notifications.stream-timeout-ms=3000")
class StockNotificationStreamControllerTest extends AbstractIntegrationTest {
    private static final HttpClient HTTP_CLIENT = HttpClient.newHttpClient();

    @Test
    void shouldRequireAuthenticationForNotificationStream() {
        given().when().get("/notifications/stream").then().statusCode(401);
    }

    @Test
    @Sql(scripts = {
            "classpath:sql/seed-company-roles.sql",
            "classpath:sql/seed-second-company.sql"
    }, executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldSendAssignedNotificationOnlyToItsActiveCompanyMembership() throws Exception {
        try (NotificationStream owner = openStream(ownerAccessToken());
             NotificationStream assignedAdmin = openStream(accessToken("admin-role", "password"));
             NotificationStream operator = openStream(accessToken("operator-role", "password"));
             NotificationStream otherCompany = openStream(accessToken("owner-empresa-b", "password"))) {
            assertConnected(owner);
            assertConnected(assignedAdmin);
            assertConnected(operator);
            assertConnected(otherCompany);

            CompletableFuture<String> ownerEvent = owner.readNextEventAsync();
            CompletableFuture<String> adminEvent = assignedAdmin.readNextEventAsync();
            CompletableFuture<String> operatorEvent = operator.readNextEventAsync();
            CompletableFuture<String> otherCompanyEvent = otherCompany.readNextEventAsync();

            createAlert("""
                    {
                        "productId": 1,
                        "assignedAdminId": 2,
                        "type": "LOW_STOCK",
                        "minimumQuantity": 20,
                        "message": "Assigned notification"
                    }
                    """)
                    .statusCode(201);

            String deliveredEvent = adminEvent.get(3, TimeUnit.SECONDS);
            assertThat(deliveredEvent).contains("event:notification");
            assertNoEvent(ownerEvent);
            assertNoEvent(operatorEvent);
            assertNoEvent(otherCompanyEvent);

            given().auth().oauth2(accessToken("admin-role", "password"))
                    .when().get("/notifications/unread")
                    .then().statusCode(200).body("size()", org.hamcrest.Matchers.equalTo(1));
            given().auth().oauth2(accessToken("operator-role", "password"))
                    .when().get("/notifications/unread")
                    .then().statusCode(200).body("size()", org.hamcrest.Matchers.equalTo(0));
            given().auth().oauth2(ownerAccessToken())
                    .when().get("/notifications/unread")
                    .then().statusCode(200).body("size()", org.hamcrest.Matchers.equalTo(0));
        }
    }

    @Test
    @Sql(scripts = "classpath:sql/seed-company-roles.sql",
            executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldSendUnassignedNotificationToEveryActiveMembership() throws Exception {
        try (NotificationStream owner = openStream(ownerAccessToken());
             NotificationStream admin = openStream(accessToken("admin-role", "password"));
             NotificationStream operator = openStream(accessToken("operator-role", "password"))) {
            assertConnected(owner);
            assertConnected(admin);
            assertConnected(operator);

            CompletableFuture<String> ownerEvent = owner.readNextEventAsync();
            CompletableFuture<String> adminEvent = admin.readNextEventAsync();
            CompletableFuture<String> operatorEvent = operator.readNextEventAsync();

            createAlert("""
                    {
                        "productId": 1,
                        "type": "LOW_STOCK",
                        "minimumQuantity": 20,
                        "message": "Team notification"
                    }
                    """)
                    .statusCode(201);

            assertThat(ownerEvent.get(3, TimeUnit.SECONDS)).contains("event:notification");
            assertThat(adminEvent.get(3, TimeUnit.SECONDS)).contains("event:notification");
            assertThat(operatorEvent.get(3, TimeUnit.SECONDS)).contains("event:notification");
        }
    }

    private io.restassured.response.ValidatableResponse createAlert(String body) {
        return given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body(body)
                .when()
                .post("/alerts")
                .then()
                .log().ifValidationFails();
    }

    private NotificationStream openStream(String token) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("http://localhost:" + port + "/notifications/stream"))
                .timeout(Duration.ofSeconds(5))
                .header("Authorization", "Bearer " + token)
                .header("Accept", "text/event-stream")
                .GET()
                .build();
        HttpResponse<InputStream> response = HTTP_CLIENT.send(request, HttpResponse.BodyHandlers.ofInputStream());
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("content-type").orElse(""))
                .startsWith("text/event-stream");
        return new NotificationStream(response.body());
    }

    private void assertConnected(NotificationStream stream) throws Exception {
        assertThat(stream.readNextEventAsync().get(3, TimeUnit.SECONDS)).contains("event:connected");
    }

    private void assertNoEvent(CompletableFuture<String> event) {
        assertThrows(TimeoutException.class, () -> event.get(400, TimeUnit.MILLISECONDS));
    }

    private static final class NotificationStream implements AutoCloseable {
        private final InputStream body;
        private final BufferedReader reader;

        private NotificationStream(InputStream body) {
            this.body = body;
            this.reader = new BufferedReader(new InputStreamReader(body, StandardCharsets.UTF_8));
        }

        private CompletableFuture<String> readNextEventAsync() {
            return CompletableFuture.supplyAsync(() -> {
                try {
                    StringBuilder event = new StringBuilder();
                    String line;
                    while ((line = reader.readLine()) != null) {
                        if (line.isEmpty()) {
                            if (!event.isEmpty()) return event.toString();
                        } else {
                            event.append(line).append('\n');
                        }
                    }
                    return event.toString();
                } catch (IOException exception) {
                    throw new IllegalStateException(exception);
                }
            });
        }

        @Override
        public void close() throws IOException {
            body.close();
        }
    }
}
