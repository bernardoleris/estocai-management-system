ALTER TABLE sale
    ADD COLUMN sale_number BIGINT NULL,
    ADD INDEX idx_sale_company_status_date (company_id, status, date);

UPDATE sale s
SET sale_number = s.id
WHERE s.status = 'COMPLETED'
   OR (
       s.status = 'CANCELED'
       AND EXISTS (
           SELECT 1
           FROM stock_movements sm
           WHERE sm.sale_id = s.id
             AND sm.company_id = s.company_id
       )
   );

ALTER TABLE sale
    ADD CONSTRAINT uk_sale_company_sale_number UNIQUE (company_id, sale_number);

ALTER TABLE company
    ADD COLUMN last_sale_number BIGINT NOT NULL DEFAULT 0;

UPDATE company c
SET last_sale_number = COALESCE((
    SELECT MAX(s.sale_number)
    FROM sale s
    WHERE s.company_id = c.id
), 0);

DELETE sale_item
FROM sale_item
INNER JOIN sale ON sale.id = sale_item.sale_id
WHERE sale.status = 'CANCELED'
  AND NOT EXISTS (
      SELECT 1
      FROM stock_movements sm
      WHERE sm.sale_id = sale.id
        AND sm.company_id = sale.company_id
  );

DELETE sale
FROM sale
WHERE sale.status = 'CANCELED'
  AND NOT EXISTS (
      SELECT 1
      FROM stock_movements sm
      WHERE sm.sale_id = sale.id
        AND sm.company_id = sale.company_id
  );
