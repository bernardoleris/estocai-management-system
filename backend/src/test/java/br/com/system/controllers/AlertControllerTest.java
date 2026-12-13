package br.com.system.controllers;

import br.com.system.support.AbstractIntegrationTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.jdbc.Sql;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.notNullValue;

class AlertControllerTest extends AbstractIntegrationTest {

    @Test
    void shouldCreateActiveAlertRuleForProduct() {
        createAlert(alertBody("LOW_STOCK", 5, "Product stock is low"))
                .statusCode(201)
                .body("id", notNullValue())
                .body("type", equalTo("LOW_STOCK"))
                .body("minimumQuantity", equalTo(5))
                .body("message", equalTo("Product stock is low"))
                .body("productId", equalTo(1))
                .body("productName", equalTo("Test Product"))
                .body("createdByAdminId", equalTo(1))
                .body("createdByAdminLogin", equalTo("admin"))
                .body("active", equalTo(true));
    }

    @Test
    void shouldUpdateAlertData() {
        Long alertId = createAlert(alertBody("LOW_STOCK", 5, "Initial message"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");

        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body(alertBody("OUT_OF_STOCK", 1, "Product is out of stock"))
                .when()
                .put("/alerts/{id}", alertId)
                .then()
                .statusCode(200)
                .body("id", equalTo(alertId.intValue()))
                .body("type", equalTo("OUT_OF_STOCK"))
                .body("minimumQuantity", equalTo(1))
                .body("message", equalTo("Product is out of stock"));
    }

    @Test
    void shouldCreateAndReadNotificationForCurrentMembership() {
        createAlert(alertBody("LOW_STOCK", 20, "Unread alert"))
                .statusCode(201);

        Long notificationId = given().auth().oauth2(ownerAccessToken()).when().get("/notifications/unread")
                .then().statusCode(200).body("size()", equalTo(1))
                .extract().jsonPath().getLong("[0].id");

        given().auth().oauth2(ownerAccessToken())
                .when().patch("/notifications/{id}/read", notificationId)
                .then().statusCode(200).body("readAt", notNullValue());

        given().auth().oauth2(ownerAccessToken()).when().get("/notifications/unread")
                .then().statusCode(200).body("size()", equalTo(0));
    }

    @Test
    void shouldFindActiveAlertByAdministratorAndProduct() {
        createAlert(alertBody("LOW_STOCK", 5, "Filtered alert")).statusCode(201);

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/active")
                .then().statusCode(200).body("size()", equalTo(1));

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/admin/{id}", 1)
                .then().statusCode(200).body("size()", equalTo(1)).body("[0].createdByAdminId", equalTo(1));

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/product/{id}", 1)
                .then().statusCode(200).body("size()", equalTo(1)).body("[0].productId", equalTo(1));
    }

    @Test
    void shouldDeactivateAlertWithoutRemovingItsRuleOrNotificationHistory() {
        Long alertId = createAlert(alertBody("LOW_STOCK", 5, "Alert to deactivate"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");

        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .patch("/alerts/{id}/deactivate", alertId)
                .then()
                .statusCode(204);

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/{id}", alertId)
                .then().statusCode(200).body("active", equalTo(false));

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts")
                .then().statusCode(200).body("size()", equalTo(1));

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/active")
                .then().statusCode(200).body("size()", equalTo(0));
    }

    @Test
    void shouldReactivateAlertAndEvaluateItsCurrentStockCondition() {
        Long alertId = createAlert(alertBody("LOW_STOCK", 10, "Stock is low"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");

        given().auth().oauth2(ownerAccessToken()).when().get("/notifications/unread")
                .then().statusCode(200).body("size()", equalTo(1));
        given().auth().oauth2(ownerAccessToken()).when().patch("/alerts/{id}/deactivate", alertId)
                .then().statusCode(204);

        given().auth().oauth2(ownerAccessToken())
                .when().patch("/alerts/{id}/activate", alertId)
                .then().statusCode(200)
                .body("id", equalTo(alertId.intValue()))
                .body("active", equalTo(true));

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/active")
                .then().statusCode(200).body("size()", equalTo(1));
        given().auth().oauth2(ownerAccessToken()).when().get("/notifications/unread")
                .then().statusCode(200).body("size()", equalTo(2));
    }

    @Test
    void shouldNotCreateDuplicateNotificationsForConcurrentReactivation() throws Exception {
        Long alertId = createAlert(alertBody("LOW_STOCK", 10, "Stock is low"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");
        given().auth().oauth2(ownerAccessToken()).when().patch("/alerts/{id}/deactivate", alertId)
                .then().statusCode(204);
        String token = ownerAccessToken();

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            var activate = (java.util.concurrent.Callable<Boolean>) () -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Concurrent activation did not start in time.");
                }
                return given().auth().oauth2(token)
                        .when().patch("/alerts/{id}/activate", alertId)
                        .then().statusCode(200)
                        .extract().jsonPath().getBoolean("active");
            };
            Future<Boolean> first = executor.submit(activate);
            Future<Boolean> second = executor.submit(activate);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();

            assertThat(first.get(15, TimeUnit.SECONDS)).isTrue();
            assertThat(second.get(15, TimeUnit.SECONDS)).isTrue();
        } finally {
            executor.shutdownNow();
        }

        given().auth().oauth2(token).when().get("/notifications/unread")
                .then().statusCode(200).body("size()", equalTo(2));
    }

    @Test
    @Sql(scripts = "classpath:sql/seed-company-roles.sql",
            executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldRestrictReactivationToOwnersAndAdministrators() {
        Long alertId = createAlert(alertBody("LOW_STOCK", 5, "Alert to reactivate"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");
        given().auth().oauth2(ownerAccessToken()).when().patch("/alerts/{id}/deactivate", alertId)
                .then().statusCode(204);

        given().auth().oauth2(accessToken("operator-role", "password"))
                .when().patch("/alerts/{id}/activate", alertId)
                .then().statusCode(403);
        given().auth().oauth2(accessToken("admin-role", "password"))
                .when().patch("/alerts/{id}/activate", alertId)
                .then().statusCode(200)
                .body("active", equalTo(true));
    }

    @Test
    @Sql(scripts = "classpath:sql/seed-second-company.sql",
            executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldNotReactivateAlertFromAnotherCompany() {
        Long alertId = createAlert(alertBody("LOW_STOCK", 5, "Company scoped alert"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");
        given().auth().oauth2(ownerAccessToken()).when().patch("/alerts/{id}/deactivate", alertId)
                .then().statusCode(204);

        given().auth().oauth2(accessToken("owner-empresa-b", "password"))
                .when().patch("/alerts/{id}/activate", alertId)
                .then().statusCode(404);
        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/{id}", alertId)
                .then().statusCode(200).body("active", equalTo(false));
    }

    @Test
    void shouldPermanentlyDeleteRuleAndPreserveNotificationsAndReadState() {
        Long alertId = createAlert(alertBody("LOW_STOCK", 10, "Historical stock alert"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");

        given().auth().oauth2(ownerAccessToken()).when().delete("/alerts/{id}", alertId)
                .then().statusCode(204);

        given().auth().oauth2(ownerAccessToken()).when().get("/alerts/{id}", alertId)
                .then().statusCode(404);
        given().auth().oauth2(ownerAccessToken()).when().get("/alerts")
                .then().statusCode(200).body("size()", equalTo(0));

        Long notificationId = given().auth().oauth2(ownerAccessToken()).when().get("/notifications/unread")
                .then().statusCode(200)
                .body("size()", equalTo(1))
                .body("[0].alertId", equalTo(null))
                .body("[0].productName", equalTo("Test Product"))
                .body("[0].message", equalTo("Historical stock alert"))
                .body("[0].quantityAtTrigger", equalTo(10))
                .extract().jsonPath().getLong("[0].id");

        given().auth().oauth2(ownerAccessToken()).when().patch("/notifications/{id}/read", notificationId)
                .then().statusCode(200).body("alertId", equalTo(null)).body("readAt", notNullValue());
        given().auth().oauth2(ownerAccessToken()).when().get("/notifications/unread")
                .then().statusCode(200).body("size()", equalTo(0));
    }

    @Test
    @Sql(scripts = "classpath:sql/seed-company-roles.sql",
            executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldRestrictPermanentDeletionToOwnersAndAdministrators() {
        Long alertId = createAlert(alertBody("LOW_STOCK", 5, "Rule to delete"))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");

        given().auth().oauth2(accessToken("operator-role", "password"))
                .when().delete("/alerts/{id}", alertId)
                .then().statusCode(403);
        given().auth().oauth2(accessToken("admin-role", "password"))
                .when().delete("/alerts/{id}", alertId)
                .then().statusCode(204);
    }

    @Test
    void shouldReturn400WhenAlertDataIsInvalid() {
        createAlert("""
                {
                    "type": "LOW_STOCK",
                    "minimumQuantity": 0,
                    "message": ""
                }
                """)
                .statusCode(400)
                .body("message", equalTo("Request validation failed."));
    }

    @Test
    void shouldReturn404WhenAlertProductDoesNotExist() {
        createAlert("""
                {
                    "productId": 999,
                    "type": "LOW_STOCK",
                    "minimumQuantity": 5,
                    "message": "Unknown product"
                }
                """)
                .statusCode(404)
                .body("message", equalTo("No product found for this ID!"));
    }

    @Test
    void shouldRequireAuthenticationForAlerts() {
        given()
                .when()
                .get("/alerts")
                .then()
                .statusCode(401);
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

    private String alertBody(String type, int minimumQuantity, String message) {
        return """
                {
                    "productId": 1,
                    "type": "%s",
                    "minimumQuantity": %d,
                    "message": "%s"
                }
                """.formatted(type, minimumQuantity, message);
    }
}
