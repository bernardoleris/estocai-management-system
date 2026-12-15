package br.com.system.controllers;

import br.com.system.support.AbstractIntegrationTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.jdbc.Sql;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.notNullValue;

class StockMovementControllerTest extends AbstractIntegrationTest {

    @Test
    void shouldIncreaseProductQuantityWhenEntryMovementIsCreated() {
        createStockMovement("""
                {
                    "type": "ENTRY",
                    "supplierId": 1,
                    "observation": "Integration test entry",
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 5
                        }
                    ]
                }
                """)
                .statusCode(201)
                .body("id", notNullValue())
                .body("type", equalTo("ENTRY"))
                .body("adminLogin", equalTo("admin"))
                .body("supplierId", equalTo(1))
                .body("items[0].productId", equalTo(1))
                .body("items[0].quantity", equalTo(5));

        assertProductQuantity(15);
    }

    @Test
    void shouldDecreaseProductQuantityWhenExitMovementIsCreated() {
        createStockMovement("""
                {
                    "type": "EXIT",
                    "exitReason": "DAMAGED",
                    "observation": "Integration test exit",
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 4
                        }
                    ]
                }
                """)
                .statusCode(201)
                .body("id", notNullValue())
                .body("type", equalTo("EXIT"))
                .body("exitReason", equalTo("DAMAGED"))
                .body("items[0].quantity", equalTo(4));

        assertProductQuantity(6);
    }

    @Test
    void shouldSetProductQuantityWhenAdjustmentMovementIsCreated() {
        createStockMovement("""
                {
                    "type": "ADJUSTMENT",
                    "reason": "Inventory count",
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 7
                        }
                    ]
                }
                """)
                .statusCode(201)
                .body("id", notNullValue())
                .body("type", equalTo("ADJUSTMENT"))
                .body("reason", equalTo("Inventory count"))
                .body("items[0].quantity", equalTo(7))
                .body("items[0].quantityBefore", equalTo(10))
                .body("items[0].quantityDifference", equalTo(-3));

        assertProductQuantity(7);
    }

    @Test
    void shouldReturn422WhenExitMovementHasInsufficientStock() {
        createStockMovement("""
                {
                    "type": "EXIT",
                    "exitReason": "LOST",
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 11
                        }
                    ]
                }
                """)
                .statusCode(422);

        assertProductQuantity(10);
    }

    @Test
    void shouldReturn400WhenMovementTypeIsSale() {
        createStockMovement("""
                {
                    "type": "SALE",
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 1
                        }
                    ]
                }
                """)
                .statusCode(400);

        assertProductQuantity(10);
    }

    @Test
    void shouldReverseEntryAndKeepOriginalMovementInHistory() {
        long sourceId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":4}]}
                """);
        assertProductQuantity(14);

        long reversalId = reverseMovement(sourceId, "Lançamento de entrada incorreto")
                .statusCode(201)
                .body("type", equalTo("REVERSAL"))
                .body("reason", equalTo("Lançamento de entrada incorreto"))
                .body("adminLogin", equalTo("admin"))
                .body("reversesMovementId", equalTo((int) sourceId))
                .body("items[0].quantityDifference", equalTo(-4))
                .extract().jsonPath().getLong("id");

        assertProductQuantity(10);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/ENTRY")
                .then().statusCode(200).body("content.size()", equalTo(1))
                .body("content[0].id", equalTo((int) sourceId))
                .body("content[0].reversalMovementId", equalTo((int) reversalId));
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(1))
                .body("content[0].id", equalTo((int) reversalId));

        reverseMovement(sourceId, "Tentativa duplicada")
                .statusCode(409)
                .body("code", equalTo("MOVEMENT_ALREADY_REVERSED"));
        reverseMovement(reversalId, "Estorno do estorno")
                .statusCode(409)
                .body("code", equalTo("MOVEMENT_NOT_REVERSIBLE"));
        assertProductQuantity(10);
    }

    @Test
    void shouldReverseAdjustmentByItsRecordedDeltaAndPreserveLaterMovements() {
        long adjustmentId = createMovementAndGetId("""
                {"type":"ADJUSTMENT","reason":"Contagem incorreta","items":[{"productId":1,"quantity":7}]}
                """);
        assertProductQuantity(7);

        createStockMovement("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":2}]}
                """).statusCode(201);
        assertProductQuantity(9);

        reverseMovement(adjustmentId, "Ajuste lançado por engano")
                .statusCode(201)
                .body("items[0].quantityBefore", equalTo(9))
                .body("items[0].quantityDifference", equalTo(3));

        assertProductQuantity(12);
    }

    @Test
    void shouldRejectInvalidReversalReasonsWithoutChangingStock() {
        long sourceId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":2}]}
                """);
        assertProductQuantity(12);

        reverseMovement(sourceId, "   ").statusCode(400).body("code", equalTo("VALIDATION_FAILED"));
        String longReason = "A".repeat(256);
        reverseMovement(sourceId, longReason).statusCode(400).body("code", equalTo("VALIDATION_FAILED"));

        assertProductQuantity(12);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(0));
    }

    @Test
    void shouldRollbackReversalWhenItWouldMakeStockNegative() {
        long entryId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":2}]}
                """);
        createStockMovement("""
                {"type":"EXIT","exitReason":"OTHER","items":[{"productId":1,"quantity":12}]}
                """).statusCode(201);
        assertProductQuantity(0);

        reverseMovement(entryId, "Entrada que já foi consumida")
                .statusCode(422);

        assertProductQuantity(0);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/ENTRY")
                .then().statusCode(200).body("content.size()", equalTo(1));
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(0));
    }

    @Test
    void shouldRollbackEarlierProductUpdatesWhenLaterReversalItemWouldGoNegative() {
        long secondProductId = given().auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("""
                        {"name":"Second Test Product","purchasePrice":1.00,"salePrice":2.00,"quantity":0,"categoryId":1,"brandId":1}
                        """)
                .when().post("/products")
                .then().statusCode(201)
                .extract().jsonPath().getLong("id");

        long entryId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":2},{"productId":%d,"quantity":2}]}
                """.formatted(secondProductId));
        createStockMovement("""
                {"type":"EXIT","exitReason":"OTHER","items":[{"productId":%d,"quantity":2}]}
                """.formatted(secondProductId)).statusCode(201);

        assertProductQuantity(12);
        assertProductQuantity(secondProductId, 0);
        reverseMovement(entryId, "Entrada parcialmente consumida").statusCode(422);

        assertProductQuantity(12);
        assertProductQuantity(secondProductId, 0);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(0));
    }

    @Test
    void shouldNoLongerExposePhysicalMovementDeletion() {
        long sourceId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":2}]}
                """);

        given().auth().oauth2(ownerAccessToken()).when().delete("/stock-movements/{id}", sourceId)
                .then().statusCode(405);

        assertProductQuantity(12);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/{id}", sourceId)
                .then().statusCode(200).body("id", equalTo((int) sourceId));
    }

    @Test
    @Sql(scripts = "classpath:sql/seed-company-roles.sql", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldRejectReversalForOperatorWithoutChangingStock() {
        long sourceId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":2}]}
                """);

        given().auth().oauth2(accessToken("operator-role", "password"))
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Not authorized\"}")
                .when().post("/stock-movements/{id}/reverse", sourceId)
                .then().statusCode(403);

        assertProductQuantity(12);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(0));
    }

    @Test
    @Sql(scripts = "classpath:sql/seed-second-company.sql", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldNotReverseMovementFromAnotherCompany() {
        long sourceId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":2}]}
                """);

        given().auth().oauth2(accessToken("owner-empresa-b", "password"))
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Cross-company attempt\"}")
                .when().post("/stock-movements/{id}/reverse", sourceId)
                .then().statusCode(404);

        assertProductQuantity(12);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(0));
    }

    @Test
    void shouldSerializeConcurrentRequestsAndCreateOnlyOneReversal() throws Exception {
        long sourceId = createMovementAndGetId("""
                {"type":"ENTRY","items":[{"productId":1,"quantity":3}]}
                """);
        String token = ownerAccessToken();
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> first = executor.submit(() -> concurrentReverse(start, token, sourceId));
            Future<Integer> second = executor.submit(() -> concurrentReverse(start, token, sourceId));
            start.countDown();

            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 409);
        } finally {
            executor.shutdownNow();
        }

        assertProductQuantity(10);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(1));
    }

    private io.restassured.response.ValidatableResponse createStockMovement(String body) {
        return given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body(body)
                .when()
                .post("/stock-movements")
                .then()
                .log().ifValidationFails();
    }

    private long createMovementAndGetId(String body) {
        return createStockMovement(body).statusCode(201).extract().jsonPath().getLong("id");
    }

    private io.restassured.response.ValidatableResponse reverseMovement(long id, String reason) {
        return given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"" + reason + "\"}")
                .when()
                .post("/stock-movements/{id}/reverse", id)
                .then()
                .log().ifValidationFails();
    }

    private int concurrentReverse(CountDownLatch start, String token, long id) throws Exception {
        if (!start.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Concurrent start timed out.");
        return given().auth().oauth2(token)
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Concurrent test reversal\"}")
                .when().post("/stock-movements/{id}/reverse", id)
                .then().extract().statusCode();
    }

    private void assertProductQuantity(int quantity) {
        assertProductQuantity(1L, quantity);
    }

    private void assertProductQuantity(long productId, int quantity) {
        given()
                .auth().oauth2(ownerAccessToken())
                .when().get("/products/{id}", productId)
                .then()
                .statusCode(200)
                .body("quantity", equalTo(quantity));
    }
}
