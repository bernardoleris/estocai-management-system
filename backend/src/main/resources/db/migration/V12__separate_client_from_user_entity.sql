ALTER TABLE client
    ADD COLUMN first_name VARCHAR(80) NULL,
    ADD COLUMN last_name VARCHAR(80) NULL,
    ADD COLUMN email VARCHAR(50) NULL,
    ADD COLUMN phone VARCHAR(20) NULL,
    ADD COLUMN active BOOLEAN NULL;

UPDATE client
INNER JOIN tb_user ON tb_user.id = client.user_id
SET client.first_name = tb_user.first_name,
    client.last_name = tb_user.last_name,
    client.email = tb_user.email,
    client.phone = tb_user.phone,
    client.active = tb_user.active;

ALTER TABLE client
    MODIFY COLUMN first_name VARCHAR(80) NOT NULL,
    MODIFY COLUMN last_name VARCHAR(80) NOT NULL,
    MODIFY COLUMN email VARCHAR(50) NOT NULL,
    MODIFY COLUMN active BOOLEAN NOT NULL,
    ADD CONSTRAINT uk_client_company_email UNIQUE (company_id, email);

SET @legacy_fk = (
    SELECT constraint_name
    FROM information_schema.key_column_usage
    WHERE table_schema = DATABASE()
      AND table_name = 'client'
      AND column_name = 'user_id'
      AND referenced_table_name = 'tb_user'
    LIMIT 1
);
SET @ddl = IF(@legacy_fk IS NULL, 'SELECT 1', CONCAT('ALTER TABLE client DROP FOREIGN KEY `', @legacy_fk, '`'));
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @legacy_index = (
    SELECT index_name
    FROM information_schema.statistics
    WHERE table_schema = DATABASE()
      AND table_name = 'client'
      AND column_name = 'user_id'
      AND seq_in_index = 1
      AND non_unique = 0
      AND index_name <> 'PRIMARY'
    LIMIT 1
);
SET @ddl = IF(@legacy_index IS NULL, 'SELECT 1', CONCAT('ALTER TABLE client DROP INDEX `', @legacy_index, '`'));
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

ALTER TABLE client DROP COLUMN user_id;
