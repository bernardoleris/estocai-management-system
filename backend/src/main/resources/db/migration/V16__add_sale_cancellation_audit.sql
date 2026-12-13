ALTER TABLE sale
    ADD COLUMN canceled_at DATETIME(6) NULL,
    ADD COLUMN canceled_by BIGINT NULL,
    ADD COLUMN cancellation_reason VARCHAR(255) NULL,
    ADD CONSTRAINT fk_sale_canceled_by
        FOREIGN KEY (canceled_by) REFERENCES administrator (id)
        ON DELETE RESTRICT;
