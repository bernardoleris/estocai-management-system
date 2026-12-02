ALTER TABLE alert
    ADD COLUMN assigned_admin_id BIGINT NULL,
    ADD CONSTRAINT fk_alert_assigned_administrator
        FOREIGN KEY (assigned_admin_id) REFERENCES administrator (id);

ALTER TABLE alert
    ADD INDEX idx_alert_company_active (company_id, active);

ALTER TABLE alert
    DROP INDEX idx_alert_company_active_read,
    DROP COLUMN read_at,
    DROP COLUMN is_read;

CREATE TABLE stock_notification (
    id BIGINT NOT NULL AUTO_INCREMENT,
    alert_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    company_id BIGINT NOT NULL,
    alert_type VARCHAR(30) NOT NULL,
    minimum_quantity INT NOT NULL,
    message VARCHAR(255) NOT NULL,
    quantity_at_trigger INT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_stock_notification_alert FOREIGN KEY (alert_id) REFERENCES alert (id),
    CONSTRAINT fk_stock_notification_product FOREIGN KEY (product_id) REFERENCES product (id),
    CONSTRAINT fk_stock_notification_company FOREIGN KEY (company_id) REFERENCES company (id),
    INDEX idx_stock_notification_company_created (company_id, created_at),
    INDEX idx_stock_notification_alert_created (alert_id, created_at)
);

CREATE TABLE stock_notification_recipient (
    id BIGINT NOT NULL AUTO_INCREMENT,
    notification_id BIGINT NOT NULL,
    membership_id BIGINT NOT NULL,
    read_at DATETIME(6) NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_notification_recipient_notification
        FOREIGN KEY (notification_id) REFERENCES stock_notification (id),
    CONSTRAINT fk_notification_recipient_membership
        FOREIGN KEY (membership_id) REFERENCES company_membership (id),
    CONSTRAINT uk_notification_recipient_membership
        UNIQUE (notification_id, membership_id),
    INDEX idx_notification_recipient_unread (membership_id, read_at)
);
