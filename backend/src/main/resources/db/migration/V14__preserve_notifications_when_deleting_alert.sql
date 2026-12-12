ALTER TABLE stock_notification
    DROP FOREIGN KEY fk_stock_notification_alert;

ALTER TABLE stock_notification
    MODIFY COLUMN alert_id BIGINT NULL;

ALTER TABLE stock_notification
    ADD CONSTRAINT fk_stock_notification_alert
        FOREIGN KEY (alert_id) REFERENCES alert (id) ON DELETE SET NULL;
