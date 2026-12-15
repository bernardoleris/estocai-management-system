package br.com.system.controllers;

import br.com.system.support.AbstractIntegrationTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;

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

class ProductControllerTest extends AbstractIntegrationTest {

    @Test
    void shouldPreserveConcurrentStockDecreaseWhenProductIsUpdated() throws Exception {
        String token = ownerAccessToken();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> sale = executor.submit(() -> createCompletedSaleConcurrently(ready, start, token));
            Future<Integer> productUpdate = executor.submit(() -> updateProductConcurrently(ready, start, token));

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(List.of(sale.get(15, TimeUnit.SECONDS), productUpdate.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 200);
        } finally {
            start.countDown();
            executor.shutdownNow();
        }

        given().auth().oauth2(ownerAccessToken()).when().get("/products/{id}", 1)
                .then().statusCode(200)
                .body("name", equalTo("Updated During Sale"))
                .body("quantity", equalTo(6));
    }

    @Test
    void shouldCreateProductWithItsRelationships() {
        createProduct(productBody("New Product", "7890000000002", 8))
                .statusCode(201)
                .body("id", notNullValue())
                .body("name", equalTo("New Product"))
                .body("barcode", equalTo("7890000000002"))
                .body("purchasePrice", equalTo(12.5F))
                .body("salePrice", equalTo(25.0F))
                .body("quantity", equalTo(8))
                .body("active", equalTo(true))
                .body("categoryId", equalTo(1))
                .body("brandId", equalTo(1))
                .body("supplierId", equalTo(1));
    }

    @Test
    void shouldReturn409WhenBarcodeAlreadyExists() {
        createProduct(productBody("Duplicate barcode", "7890000000001", 3))
                .statusCode(409)
                .body("message", equalTo("Barcode already registered!"));
    }

    @Test
    void shouldReturn404WhenProductRelationshipDoesNotExist() {
        createProduct("""
                {
                    "name": "Invalid Product",
                    "purchasePrice": 10.00,
                    "salePrice": 20.00,
                    "quantity": 1,
                    "categoryId": 999,
                    "brandId": 1
                }
                """)
                .statusCode(404)
                .body("message", equalTo("No category found for this ID!"));
    }

    @Test
    void shouldUpdateProductAndKeepItAvailableByBarcode() {
        given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body(productBody("Updated Product", "7890000000009", 25))
                .when()
                .put("/products/{id}", 1)
                .then()
                .statusCode(200)
                .body("name", equalTo("Updated Product"))
                .body("barcode", equalTo("7890000000009"))
                .body("quantity", equalTo(10));

        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .get("/products/barcode/{barcode}", "7890000000009")
                .then()
                .statusCode(200)
                .body("id", equalTo(1))
                .body("name", equalTo("Updated Product"));
    }

    @Test
    void shouldFilterActiveProductsByCategoryBrandAndSupplier() {
        given().auth().oauth2(ownerAccessToken()).when().get("/products/active")
                .then().statusCode(200).body("content.size()", equalTo(1));

        given().auth().oauth2(ownerAccessToken()).when().get("/products/category/{id}", 1)
                .then().statusCode(200).body("content.size()", equalTo(1)).body("content[0].id", equalTo(1));

        given().auth().oauth2(ownerAccessToken()).when().get("/products/brand/{id}", 1)
                .then().statusCode(200).body("content.size()", equalTo(1)).body("content[0].id", equalTo(1));

        given().auth().oauth2(ownerAccessToken()).when().get("/products/supplier/{id}", 1)
                .then().statusCode(200).body("content.size()", equalTo(1)).body("content[0].id", equalTo(1));
    }

    @Test
    void shouldToggleProductAndRemoveItFromActiveLists() {
        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .patch("/products/{id}/toggle-active", 1)
                .then()
                .statusCode(204);

        given().auth().oauth2(ownerAccessToken()).when().get("/products/{id}", 1)
                .then().statusCode(200).body("active", equalTo(false));

        given().auth().oauth2(ownerAccessToken()).when().get("/products/active")
                .then().statusCode(200).body("content.size()", equalTo(0));
    }

    @Test
    void shouldReturn400WhenRequiredProductDataIsMissing() {
        createProduct("""
                {
                    "name": "",
                    "salePrice": 0,
                    "quantity": -1
                }
                """)
                .statusCode(400)
                .body("message", equalTo("Request validation failed."));
    }

    @Test
    void shouldDeleteProductWithoutLinkedRecords() {
        Long productId = createProduct(productBody("Disposable Product", "7890000000003", 0))
                .statusCode(201)
                .extract()
                .jsonPath()
                .getLong("id");

        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .delete("/products/{id}", productId)
                .then()
                .statusCode(204);

        given()
                .auth().oauth2(ownerAccessToken())
                .when()
                .get("/products/{id}", productId)
                .then()
                .statusCode(404);
    }

    @Test
    void shouldRequireAuthenticationForProducts() {
        given()
                .when()
                .get("/products")
                .then()
                .statusCode(401);
    }

    private io.restassured.response.ValidatableResponse createProduct(String body) {
        return given()
                .auth().oauth2(ownerAccessToken())
                .contentType(ContentType.JSON)
                .body(body)
                .when()
                .post("/products")
                .then()
                .log().ifValidationFails();
    }

    private String productBody(String name, String barcode, int quantity) {
        return """
                {
                    "name": "%s",
                    "description": "Product used by integration tests",
                    "barcode": "%s",
                    "purchasePrice": 12.50,
                    "salePrice": 25.00,
                    "quantity": %d,
                    "categoryId": 1,
                    "brandId": 1,
                    "supplierId": 1
                }
                """.formatted(name, barcode, quantity);
    }

    private int createCompletedSaleConcurrently(CountDownLatch ready, CountDownLatch start, String token)
            throws Exception {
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

    private int updateProductConcurrently(CountDownLatch ready, CountDownLatch start, String token)
            throws Exception {
        ready.countDown();
        awaitConcurrentStart(start);
        return given().auth().oauth2(token)
                .contentType(ContentType.JSON)
                .body(productBody("Updated During Sale", "7890000000008", 25))
                .when().put("/products/{id}", 1)
                .then().extract().statusCode();
    }

    private void awaitConcurrentStart(CountDownLatch start) throws InterruptedException {
        if (!start.await(5, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Concurrent product operation did not start in time.");
        }
    }
}
