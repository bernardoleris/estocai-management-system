ALTER TABLE stock_movements
    ADD COLUMN reverses_movement_id BIGINT NULL,
    ADD CONSTRAINT uk_stock_movements_reverses_movement UNIQUE (reverses_movement_id),
    ADD CONSTRAINT fk_stock_movements_reverses_movement
        FOREIGN KEY (reverses_movement_id) REFERENCES stock_movements (id)
        ON DELETE RESTRICT,
    ADD CONSTRAINT chk_stock_movement_reversal_reference
        CHECK (movement_type <> 'REVERSAL' OR reverses_movement_id IS NOT NULL),
    ADD CONSTRAINT chk_stock_movement_reversal_reason
        CHECK (movement_type <> 'REVERSAL' OR (reason IS NOT NULL AND CHAR_LENGTH(TRIM(reason)) > 0));
