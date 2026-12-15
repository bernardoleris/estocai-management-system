package br.com.system.migrations;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.MySQLContainer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MigrationUpgradeTest {

    @Test
    void upgradesAnExistingVersionElevenSchemaToTheLatestVersion() {
        try (MySQLContainer<?> mysql = new MySQLContainer<>("mysql:8.0")
                .withDatabaseName("stock_upgrade_test")
                .withUsername("root")
                .withPassword("test")) {
            mysql.start();

            Flyway.configure()
                    .dataSource(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword())
                    .target(MigrationVersion.fromVersion("11"))
                    .load()
                    .migrate();

            assertEquals("11", Flyway.configure()
                    .dataSource(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword())
                    .load()
                    .info()
                    .current()
                    .getVersion()
                    .getVersion());

            Flyway upgradedSchema = Flyway.configure()
                    .dataSource(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword())
                    .load();
            upgradedSchema.migrate();

            assertEquals("19", upgradedSchema.info().current().getVersion().getVersion());
            assertTrue(columnExists(mysql, "client", "first_name"));
            assertTrue(columnExists(mysql, "stock_movements", "reverses_movement_id"));
            assertTrue(columnExists(mysql, "sale", "cancellation_reason"));
            assertTrue(columnExists(mysql, "sale", "sale_number"));
            assertTrue(columnExists(mysql, "company", "last_sale_number"));
            assertEquals(255, columnLength(mysql, "product", "description"));
            assertEquals(200, columnLength(mysql, "sale", "notes"));
            assertEquals(255, columnLength(mysql, "sale", "cancellation_reason"));
            assertEquals(255, columnLength(mysql, "stock_movements", "reason"));
            assertEquals(255, columnLength(mysql, "stock_movements", "observation"));
            assertEquals(255, columnLength(mysql, "alert", "message"));
            assertEquals(255, columnLength(mysql, "stock_notification", "message"));
        }
    }

    private boolean columnExists(MySQLContainer<?> mysql, String table, String column) {
        try (var connection = mysql.createConnection("");
             var statement = connection.prepareStatement(
                     "SELECT COUNT(*) FROM information_schema.columns " +
                             "WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?")) {
            statement.setString(1, table);
            statement.setString(2, column);
            try (var result = statement.executeQuery()) {
                return result.next() && result.getInt(1) == 1;
            }
        } catch (Exception exception) {
            throw new IllegalStateException("Could not inspect upgraded schema", exception);
        }
    }

    private int columnLength(MySQLContainer<?> mysql, String table, String column) {
        try (var connection = mysql.createConnection("");
             var statement = connection.prepareStatement(
                     "SELECT character_maximum_length FROM information_schema.columns " +
                             "WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?")) {
            statement.setString(1, table);
            statement.setString(2, column);
            try (var result = statement.executeQuery()) {
                if (!result.next()) throw new IllegalStateException("Column does not exist: " + table + "." + column);
                return result.getInt(1);
            }
        } catch (Exception exception) {
            throw new IllegalStateException("Could not inspect upgraded schema", exception);
        }
    }
}
