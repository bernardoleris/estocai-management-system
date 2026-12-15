package br.com.system.controllers;

import br.com.system.support.AbstractIntegrationTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.hamcrest.Matchers.equalTo;

class TextLimitsControllerTest extends AbstractIntegrationTest {

    @Test
    void shouldAcceptProductDescriptionAtUtf16LimitAndRejectOneUnitOver() {
        String atLimit = "a".repeat(253) + "😀";
        String overLimit = "a".repeat(254) + "😀";

        createProduct(atLimit).statusCode(201).body("description", equalTo(atLimit));
        createProduct(overLimit).statusCode(400).body("message", equalTo("Request validation failed."));
    }

    @Test
    void shouldAcceptSaleNotesAtLimitAndRejectOneCharacterOver() {
        String atLimit = "n".repeat(200);
        String overLimit = "n".repeat(201);

        createSale(atLimit).statusCode(201).body("notes", equalTo(atLimit));
        createSale(overLimit).statusCode(400).body("message", equalTo("Request validation failed."));
    }

    @Test
    void shouldAcceptCancellationReasonAtLimitAndRejectOneOverWithoutChangingStock() {
        long tooLongSaleId = createCompletedSale();
        long validSaleId = createCompletedSale();
        String atLimit = "r".repeat(255);

        cancelSale(tooLongSaleId, atLimit + "x")
                .statusCode(400).body("message", equalTo("Request validation failed."));
        cancelSale(validSaleId, atLimit)
                .statusCode(200).body("cancellationReason", equalTo(atLimit));

        assertProductQuantity(9);
    }

    @Test
    void shouldAcceptMovementReasonAndObservationAtLimitAndRejectOneOver() {
        String atLimit = "m".repeat(255);
        String overLimit = "m".repeat(256);

        createMovement(atLimit, atLimit).statusCode(201)
                .body("reason", equalTo(atLimit)).body("observation", equalTo(atLimit));
        createMovement(overLimit, null).statusCode(400)
                .body("message", equalTo("Request validation failed."));
        createMovement(null, overLimit).statusCode(400)
                .body("message", equalTo("Request validation failed."));

        assertProductQuantity(11);
    }

    @Test
    void shouldAcceptReversalReasonAtLimitAndRejectOneOver() {
        String atLimit = "v".repeat(255);
        long validSource = createMovement(null, null).statusCode(201).extract().jsonPath().getLong("id");
        long invalidSource = createMovement(null, null).statusCode(201).extract().jsonPath().getLong("id");

        reverseMovement(validSource, atLimit).statusCode(201).body("reason", equalTo(atLimit));
        reverseMovement(invalidSource, atLimit + "x").statusCode(400)
                .body("message", equalTo("Request validation failed."));
    }

    @Test
    void shouldAcceptAlertMessageAtLimitAndRejectOneOver() {
        String atLimit = "a".repeat(255);
        String overLimit = "a".repeat(256);

        createAlert(atLimit).statusCode(201).body("message", equalTo(atLimit));
        createAlert(overLimit).statusCode(400).body("message", equalTo("Request validation failed."));
    }

    @Test
    void shouldPublishApprovedLimitsInOpenApiSchemas() {
        Map<String, Map<String, Map<String, Object>>> schemas = given()
                .when().get("/api-docs")
                .then().statusCode(200)
                .extract().jsonPath().getMap("components.schemas");

        assertSchemaMaxLength(schemas, "ProductRequestDTO", "description", 255);
        assertSchemaMaxLength(schemas, "SaleRequestDTO", "notes", 200);
        assertSchemaMaxLength(schemas, "SaleCancellationRequestDTO", "reason", 255);
        assertSchemaMaxLength(schemas, "StockMovementRequestDTO", "reason", 255);
        assertSchemaMaxLength(schemas, "StockMovementRequestDTO", "observation", 255);
        assertSchemaMaxLength(schemas, "StockMovementReversalRequestDTO", "reason", 255);
        assertSchemaMaxLength(schemas, "AlertRequestDTO", "message", 255);
    }

    private void assertSchemaMaxLength(
            Map<String, Map<String, Map<String, Object>>> schemas,
            String schemaName,
            String propertyName,
            int expectedMaxLength
    ) {
        Map<String, Object> properties = schemas.get(schemaName).get("properties");
        Map<String, Object> property = (Map<String, Object>) properties.get(propertyName);
        assertEquals(expectedMaxLength, ((Number) property.get("maxLength")).intValue(),
                schemaName + "." + propertyName + " maxLength");
    }

    private io.restassured.response.ValidatableResponse createProduct(String description) {
        return given().auth().oauth2(ownerAccessToken()).contentType(ContentType.JSON)
                .body("""
                        {"name":"Text limit product","description":"%s","purchasePrice":1.00,
                         "salePrice":2.00,"quantity":10,"categoryId":1,"brandId":1}
                        """.formatted(description))
                .when().post("/products").then();
    }

    private io.restassured.response.ValidatableResponse createSale(String notes) {
        return given().auth().oauth2(ownerAccessToken()).contentType(ContentType.JSON)
                .body("""
                        {"status":"PENDING","paymentMethod":"PIX","notes":"%s",
                         "items":[{"productId":1,"quantity":1}]}
                        """.formatted(notes))
                .when().post("/sales").then();
    }

    private long createCompletedSale() {
        return given().auth().oauth2(ownerAccessToken()).contentType(ContentType.JSON)
                .body("""
                        {"status":"COMPLETED","paymentMethod":"PIX","items":[{"productId":1,"quantity":1}]}
                        """)
                .when().post("/sales").then().statusCode(201).extract().jsonPath().getLong("id");
    }

    private io.restassured.response.ValidatableResponse cancelSale(long saleId, String reason) {
        return given().auth().oauth2(ownerAccessToken()).contentType(ContentType.JSON)
                .body("""
                        {"reason":"%s"}
                        """.formatted(reason))
                .when().patch("/sales/{id}/cancel", saleId).then();
    }

    private io.restassured.response.ValidatableResponse createMovement(String reason, String observation) {
        String reasonField = reason == null ? "" : "\"reason\":\"" + reason + "\", " ;
        String observationField = observation == null ? "" : "\"observation\":\"" + observation + "\", " ;
        return given().auth().oauth2(ownerAccessToken()).contentType(ContentType.JSON)
                .body("{" + reasonField + observationField
                        + "\"type\":\"ENTRY\",\"items\":[{\"productId\":1,\"quantity\":1}]}")
                .when().post("/stock-movements").then();
    }

    private io.restassured.response.ValidatableResponse reverseMovement(long id, String reason) {
        return given().auth().oauth2(ownerAccessToken()).contentType(ContentType.JSON)
                .body("""
                        {"reason":"%s"}
                        """.formatted(reason))
                .when().post("/stock-movements/{id}/reverse", id).then();
    }

    private io.restassured.response.ValidatableResponse createAlert(String message) {
        return given().auth().oauth2(ownerAccessToken()).contentType(ContentType.JSON)
                .body("""
                        {"productId":1,"type":"LOW_STOCK","minimumQuantity":5,"message":"%s"}
                        """.formatted(message))
                .when().post("/alerts").then();
    }

    private void assertProductQuantity(int expected) {
        given().auth().oauth2(ownerAccessToken()).when().get("/products/{id}", 1)
                .then().statusCode(200).body("quantity", equalTo(expected));
    }
}
