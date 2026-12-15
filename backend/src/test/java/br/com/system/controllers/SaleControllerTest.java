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
import static org.hamcrest.Matchers.nullValue;

class SaleControllerTest extends AbstractIntegrationTest {

    @Test
    void shouldAllowOnlyOneOfTwoConcurrentSalesWhenStockIsInsufficientForBoth() throws Exception {
        given().auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("""
                        {"type":"ADJUSTMENT","reason":"Prepare concurrency test","items":[{"productId":1,"quantity":5}]}
                        """)
                .when().post("/stock-movements")
                .then().statusCode(201);
        assertProductQuantity(5);

        String token = ownerAccessToken();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> first = executor.submit(() -> createSaleConcurrently(ready, start, token));
            Future<Integer> second = executor.submit(() -> createSaleConcurrently(ready, start, token));

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 422);
        } finally {
            start.countDown();
            executor.shutdownNow();
        }

        assertProductQuantity(1);
        given().auth().oauth2(ownerAccessToken()).when().get("/sales")
                .then().statusCode(200).body("content.size()", equalTo(1));
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/SALE")
                .then().statusCode(200).body("content.size()", equalTo(1));
    }

    @Test
    void shouldCompletePendingSaleOnlyOnceWhenTwoRequestsRace() throws Exception {
        long saleId = createSale("""
                {"status":"PENDING","paymentMethod":"PIX","items":[{"productId":1,"quantity":2}]}
                """).statusCode(201).extract().jsonPath().getLong("id");
        String token = ownerAccessToken();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> first = executor.submit(() -> updateSaleConcurrently(ready, start, token, saleId,
                    "{\"status\":\"COMPLETED\",\"paymentMethod\":\"PIX\",\"items\":[{\"productId\":1,\"quantity\":2}]}"));
            Future<Integer> second = executor.submit(() -> updateSaleConcurrently(ready, start, token, saleId,
                    "{\"status\":\"COMPLETED\",\"paymentMethod\":\"PIX\",\"items\":[{\"productId\":1,\"quantity\":2}]}"));

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        } finally {
            start.countDown();
            executor.shutdownNow();
        }

        given().auth().oauth2(ownerAccessToken()).when().get("/sales/{id}", saleId)
                .then().statusCode(200).body("status", equalTo("COMPLETED")).body("saleNumber", equalTo(1));
        assertProductQuantity(8);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/SALE")
                .then().statusCode(200).body("content.size()", equalTo(1))
                .body("content[0].saleId", equalTo((int) saleId))
                .body("content[0].items[0].quantity", equalTo(2));
    }

    @Test
    void shouldAssignDistinctSequentialNumbersToConcurrentSales() throws Exception {
        long secondProductId = given().auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"name\":\"Second Concurrent Sale Product\",\"purchasePrice\":1.00," +
                        "\"salePrice\":2.00,\"quantity\":10,\"categoryId\":1,\"brandId\":1}")
                .when().post("/products")
                .then().statusCode(201)
                .extract().jsonPath().getLong("id");
        long firstSaleId = createSale("""
                {"status":"PENDING","paymentMethod":"PIX","items":[{"productId":1,"quantity":1}]}
                """).statusCode(201).extract().jsonPath().getLong("id");
        long secondSaleId = createSale("{\"status\":\"PENDING\",\"paymentMethod\":\"PIX\",\"items\":[{" +
                        "\"productId\":" + secondProductId + ",\"quantity\":1}]}")
                .statusCode(201).extract().jsonPath().getLong("id");

        String token = ownerAccessToken();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        String firstUpdate = "{\"status\":\"COMPLETED\",\"paymentMethod\":\"PIX\",\"items\":[{" +
                "\"productId\":1,\"quantity\":1}]}";
        String secondUpdate = "{\"status\":\"COMPLETED\",\"paymentMethod\":\"PIX\",\"items\":[{" +
                "\"productId\":" + secondProductId + ",\"quantity\":1}]}";
        try {
            Future<Integer> first = executor.submit(() -> updateSaleConcurrently(
                    ready, start, token, firstSaleId, firstUpdate));
            Future<Integer> second = executor.submit(() -> updateSaleConcurrently(
                    ready, start, token, secondSaleId, secondUpdate));

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactly(200, 200);
        } finally {
            start.countDown();
            executor.shutdownNow();
        }

        int firstSaleNumber = given().auth().oauth2(ownerAccessToken()).when().get("/sales/{id}", firstSaleId)
                .then().statusCode(200).extract().jsonPath().getInt("saleNumber");
        int secondSaleNumber = given().auth().oauth2(ownerAccessToken()).when().get("/sales/{id}", secondSaleId)
                .then().statusCode(200).extract().jsonPath().getInt("saleNumber");
        assertThat(List.of(firstSaleNumber, secondSaleNumber)).containsExactlyInAnyOrder(1, 2);
        assertProductQuantity(9);
        given().auth().oauth2(ownerAccessToken()).when().get("/products/{id}", secondProductId)
                .then().statusCode(200).body("quantity", equalTo(9));
    }

    @Test
    void shouldCancelCompletedSaleOnlyOnceWhenTwoRequestsRace() throws Exception {
        long saleId = createCompletedSale(4);
        String token = ownerAccessToken();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> first = executor.submit(() -> cancelSaleConcurrently(ready, start, token, saleId));
            Future<Integer> second = executor.submit(() -> cancelSaleConcurrently(ready, start, token, saleId));

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        } finally {
            start.countDown();
            executor.shutdownNow();
        }

        given().auth().oauth2(ownerAccessToken()).when().get("/sales/{id}", saleId)
                .then().statusCode(200).body("status", equalTo("CANCELED"));
        assertProductQuantity(10);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/SALE")
                .then().statusCode(200).body("content.size()", equalTo(1));
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(1))
                .body("content[0].reversesMovementId", notNullValue());
    }

    @Test
    void shouldSerializeSaleCompletionWithConcurrentDraftEdit() throws Exception {
        long saleId = createSale("""
                {"status":"PENDING","paymentMethod":"PIX","items":[{"productId":1,"quantity":1}]}
                """).statusCode(201).extract().jsonPath().getLong("id");
        String token = ownerAccessToken();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> completion = executor.submit(() -> updateSaleConcurrently(ready, start, token, saleId,
                    "{\"status\":\"COMPLETED\",\"paymentMethod\":\"PIX\",\"items\":[{\"productId\":1,\"quantity\":3}]}"));
            Future<Integer> draftEdit = executor.submit(() -> updateSaleConcurrently(ready, start, token, saleId,
                    "{\"status\":\"PENDING\",\"paymentMethod\":\"CASH\",\"items\":[{\"productId\":1,\"quantity\":2}]}"));

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            List<Integer> responseStatuses = List.of(
                    completion.get(15, TimeUnit.SECONDS), draftEdit.get(15, TimeUnit.SECONDS));
            assertThat(responseStatuses).isIn(List.of(200, 200), List.of(200, 409));
        } finally {
            start.countDown();
            executor.shutdownNow();
        }

        given().auth().oauth2(ownerAccessToken()).when().get("/sales/{id}", saleId)
                .then().statusCode(200).body("status", equalTo("COMPLETED"))
                .body("saleNumber", equalTo(1)).body("items[0].quantity", equalTo(3));
        assertProductQuantity(7);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/SALE")
                .then().statusCode(200).body("content.size()", equalTo(1))
                .body("content[0].saleId", equalTo((int) saleId))
                .body("content[0].items[0].quantity", equalTo(3));
    }

    @Test
    void shouldPreserveSaleItemOrderWhenInventoryChangesAreAppliedByProductId() {
        long secondProductId = given().auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"name\":\"Second Ordered Sale Product\",\"purchasePrice\":1.00," +
                        "\"salePrice\":2.00,\"quantity\":10,\"categoryId\":1,\"brandId\":1}")
                .when().post("/products")
                .then().statusCode(201)
                .extract().jsonPath().getLong("id");

        long saleId = createSale("{\"status\":\"COMPLETED\",\"paymentMethod\":\"PIX\",\"items\":[" +
                        "{\"productId\":" + secondProductId + ",\"quantity\":1}," +
                        "{\"productId\":1,\"quantity\":1}]}")
                .statusCode(201)
                .body("items[0].productId", equalTo((int) secondProductId))
                .body("items[1].productId", equalTo(1))
                .extract().jsonPath().getLong("id");

        assertProductQuantity(9);
        given().auth().oauth2(ownerAccessToken()).when().get("/products/{id}", secondProductId)
                .then().statusCode(200).body("quantity", equalTo(9));
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/SALE")
                .then().statusCode(200).body("content.size()", equalTo(1))
                .body("content[0].saleId", equalTo((int) saleId))
                .body("content[0].items[0].productId", equalTo((int) secondProductId))
                .body("content[0].items[1].productId", equalTo(1));
    }

    @Test
    @Sql(scripts = "classpath:sql/seed-second-company.sql", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
    void shouldKeepSaleLifecycleOperationsScopedToActiveCompany() {
        long saleId = createCompletedSale(4);

        given().auth().oauth2(accessToken("owner-empresa-b", "password"))
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Cross-company cancellation\"}")
                .when().patch("/sales/{id}/cancel", saleId)
                .then().statusCode(404);

        given().auth().oauth2(ownerAccessToken()).when().get("/sales/{id}", saleId)
                .then().statusCode(200).body("status", equalTo("COMPLETED"));
        assertProductQuantity(6);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(0));
    }

    @Test
    void shouldCreatePendingSaleWithoutChangingProductQuantity() {
        createSale("""
                {
                    "status": "PENDING",
                    "paymentMethod": "PIX",
                    "discount": 5.00,
                    "clientId": 1,
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 2,
                            "unitPrice": 20.00
                        }
                    ]
                }
                """)
                .statusCode(201)
                .body("id", notNullValue())
                .body("status", equalTo("PENDING"))
                .body("saleNumber", nullValue())
                .body("paymentMethod", equalTo("PIX"))
                .body("discount", equalTo(5.0F))
                .body("totalValue", equalTo(35.0F))
                .body("adminLogin", equalTo("admin"))
                .body("clientId", equalTo(1))
                .body("items[0].productId", equalTo(1))
                .body("items[0].quantity", equalTo(2))
                .body("items[0].subtotal", equalTo(40.0F));

        assertProductQuantity(10);
    }

    @Test
    void shouldCreateCompletedSaleAndDecreaseProductQuantity() {
        Long saleId = createSale("""
                {
                    "status": "COMPLETED",
                    "paymentMethod": "CASH",
                    "clientId": 1,
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 3
                        }
                    ]
                }
                """)
                .statusCode(201)
                .body("id", notNullValue())
                .body("status", equalTo("COMPLETED"))
                .body("saleNumber", equalTo(1))
                .body("paymentMethod", equalTo("CASH"))
                .body("totalValue", equalTo(60.0F))
                .body("items[0].unitPrice", equalTo(20.0F))
                .body("items[0].subtotal", equalTo(60.0F))
                .extract()
                .jsonPath()
                .getLong("id");

        assertProductQuantity(7);

        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .get("/stock-movements/type/SALE")
                .then()
                .statusCode(200)
                .body("content.size()", equalTo(1))
                .body("content[0].saleId", equalTo(saleId.intValue()))
                .body("content[0].items[0].quantity", equalTo(3));
    }

    @Test
    void shouldCancelCompletedSaleWithReasonAndKeepMovementHistory() {
        Long saleId = createCompletedSale(4);

        assertProductQuantity(6);

        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Cliente desistiu da compra\"}")
                .when()
                .patch("/sales/{id}/cancel", saleId)
                .then()
                .statusCode(200)
                .body("id", equalTo(saleId.intValue()))
                .body("status", equalTo("CANCELED"))
                .body("saleNumber", equalTo(1))
                .body("cancellationReason", equalTo("Cliente desistiu da compra"))
                .body("canceledByLogin", notNullValue())
                .body("canceledAt", notNullValue());

        assertProductQuantity(10);
        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .get("/stock-movements/type/SALE")
                .then()
                .statusCode(200)
                .body("content.size()", equalTo(1))
                .body("content[0].saleId", equalTo(saleId.intValue()));
        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .get("/stock-movements/type/REVERSAL")
                .then()
                .statusCode(200)
                .body("content.size()", equalTo(1))
                .body("content[0].reversesMovementId", notNullValue())
                .body("content[0].reason", equalTo("Cliente desistiu da compra"));
    }

    @Test
    void shouldOnlyReverseSaleStockThroughSaleCancellation() {
        Long saleId = createCompletedSale(3);
        Long saleMovementId = given()
                .auth().oauth2(ownerAccessToken())
                .when().get("/stock-movements/type/SALE")
                .then().statusCode(200)
                .extract().jsonPath().getLong("content[0].id");

        assertProductQuantity(7);
        given().auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Tentativa de estorno direto\"}")
                .when().post("/stock-movements/{id}/reverse", saleMovementId)
                .then().statusCode(409)
                .body("code", equalTo("MOVEMENT_NOT_REVERSIBLE"));
        assertProductQuantity(7);

        given().auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Cancelamento autorizado\"}")
                .when().patch("/sales/{id}/cancel", saleId)
                .then().statusCode(200).body("status", equalTo("CANCELED"));
        assertProductQuantity(10);
        given().auth().oauth2(ownerAccessToken()).when().get("/stock-movements/type/REVERSAL")
                .then().statusCode(200).body("content.size()", equalTo(1))
                .body("content[0].reversesMovementId", equalTo(saleMovementId.intValue()));
    }

    @Test
    void shouldRejectBlankReasonAndPendingSaleCancellationWithoutChangingStock() {
        Long completedSaleId = createCompletedSale(4);

        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"   \"}")
                .when()
                .patch("/sales/{id}/cancel", completedSaleId)
                .then()
                .statusCode(400);
        assertProductQuantity(6);

        Long draftId = createSale("""
                {
                    "status": "PENDING",
                    "paymentMethod": "PIX",
                    "items": [{"productId": 1, "quantity": 1}]
                }
                """)
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");

        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Abandono do rascunho\"}")
                .when()
                .patch("/sales/{id}/cancel", draftId)
                .then()
                .statusCode(409);
        assertProductQuantity(6);
    }

    @Test
    void shouldNotApplyCompensationTwiceWhenCompletedSaleIsCanceledRepeatedly() {
        Long saleId = createCompletedSale(4);

        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Cancelamento autorizado\"}")
                .when()
                .patch("/sales/{id}/cancel", saleId)
                .then()
                .statusCode(200);

        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Retry\"}")
                .when()
                .patch("/sales/{id}/cancel", saleId)
                .then()
                .statusCode(409);

        assertProductQuantity(10);
        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .get("/stock-movements/type/REVERSAL")
                .then()
                .statusCode(200)
                .body("content.size()", equalTo(1))
                .body("content[0].reversesMovementId", notNullValue());
    }

    @Test
    void shouldRejectUpdatingCompletedSaleAndKeepProductQuantity() {
        Long saleId = createCompletedSale(4);

        assertProductQuantity(6);

        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("""
                {
                    "status": "COMPLETED",
                    "paymentMethod": "DEBIT_CARD",
                    "clientId": 1,
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 2
                        }
                    ]
                }
                """)
                .when()
                .put("/sales/{id}", saleId)
                .then()
                .statusCode(409);

        assertProductQuantity(6);
    }

    @Test
    void shouldReturn404WhenSaleProductDoesNotExist() {
        createSale("""
                {
                    "status": "COMPLETED",
                    "paymentMethod": "CREDIT_CARD",
                    "clientId": 1,
                    "items": [
                        {
                            "productId": 999,
                            "quantity": 1
                        }
                    ]
                }
                """)
                .statusCode(404);

        assertProductQuantity(10);
    }

    @Test
    void shouldReturn422AndKeepStockWhenCompletedSaleHasInsufficientStock() {
        createSale("""
                {
                    "status": "COMPLETED",
                    "paymentMethod": "PIX",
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
    void shouldCreateSaleWithoutClient() {
        createSale("""
                {
                    "status": "PENDING",
                    "paymentMethod": "PIX",
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 1
                        }
                    ]
                }
                """)
                .statusCode(201)
                .body("clientId", org.hamcrest.Matchers.nullValue())
                .body("totalValue", equalTo(20.0F));
    }

    @Test
    void shouldRejectInactiveClientOnSaleAndKeepHistoricalClientDetails() {
        Long saleId = createSale("""
                {
                    "status": "PENDING",
                    "paymentMethod": "PIX",
                    "clientId": 1,
                    "items": [{"productId": 1, "quantity": 1}]
                }
                """)
                .statusCode(201)
                .body("clientName", equalTo("Client Test"))
                .extract().jsonPath().getLong("id");

        given().auth().oauth2(ownerAccessToken())
                .when().patch("/clients/{id}/toggle-active", 1)
                .then().statusCode(204);

        createSale("""
                {
                    "status": "PENDING",
                    "paymentMethod": "PIX",
                    "clientId": 1,
                    "items": [{"productId": 1, "quantity": 1}]
                }
                """)
                .statusCode(400)
                .body("message", equalTo("Inactive clients cannot be associated with a sale!"));

        given().auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body("""
                        {
                            "status": "PENDING",
                            "paymentMethod": "PIX",
                            "clientId": 1,
                            "items": [{"productId": 1, "quantity": 1}]
                        }
                        """)
                .when().put("/sales/{id}", saleId)
                .then().statusCode(400)
                .body("message", equalTo("Inactive clients cannot be associated with a sale!"));

        given().auth().oauth2(ownerAccessToken())
                .when().get("/sales/{id}", saleId)
                .then().statusCode(200)
                .body("clientId", equalTo(1))
                .body("clientName", equalTo("Client Test"))
                .body("clientDocumentNumber", equalTo("12345678901"));
    }

    @Test
    void shouldReturn400WhenDiscountExceedsItemsTotal() {
        createSale("""
                {
                    "status": "PENDING",
                    "paymentMethod": "PIX",
                    "discount": 21.00,
                    "items": [
                        {
                            "productId": 1,
                            "quantity": 1
                        }
                    ]
                }
                """)
                .statusCode(400);
    }

    private Long createCompletedSale(int quantity) {
        return createSale("""
                {
                    "status": "COMPLETED",
                    "paymentMethod": "PIX",
                    "clientId": 1,
                    "items": [
                        {
                            "productId": 1,
                            "quantity": %d
                        }
                    ]
                }
                """.formatted(quantity))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");
    }

    private io.restassured.response.ValidatableResponse createSale(String body) {
        return given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body(body)
                .when()
                .post("/sales")
                .then()
                .log().ifValidationFails();
    }

    private int createSaleConcurrently(CountDownLatch ready, CountDownLatch start, String token) throws Exception {
        ready.countDown();
        awaitConcurrentStart(start);
        return given().auth().oauth2(token)
                .contentType(ContentType.JSON)
                .body("""
                        {
                            "status": "COMPLETED",
                            "paymentMethod": "PIX",
                            "items": [{"productId": 1, "quantity": 4}]
                        }
                        """)
                .when().post("/sales")
                .then().extract().statusCode();
    }

    private int updateSaleConcurrently(CountDownLatch ready, CountDownLatch start, String token,
                                       long saleId, String body) throws Exception {
        ready.countDown();
        awaitConcurrentStart(start);
        return given().auth().oauth2(token)
                .contentType(ContentType.JSON)
                .body(body)
                .when().put("/sales/{id}", saleId)
                .then().extract().statusCode();
    }

    private int cancelSaleConcurrently(CountDownLatch ready, CountDownLatch start, String token,
                                       long saleId) throws Exception {
        ready.countDown();
        awaitConcurrentStart(start);
        return given().auth().oauth2(token)
                .contentType(ContentType.JSON)
                .body("{\"reason\":\"Concurrent cancellation\"}")
                .when().patch("/sales/{id}/cancel", saleId)
                .then().extract().statusCode();
    }

    private void awaitConcurrentStart(CountDownLatch start) throws InterruptedException {
        if (!start.await(5, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Concurrent sale operation did not start in time.");
        }
    }

    private void assertProductQuantity(int quantity) {
        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .get("/products/{id}", 1)
                .then()
                .statusCode(200)
                .body("quantity", equalTo(quantity));
    }
}
