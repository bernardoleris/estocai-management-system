CREATE TEMPORARY TABLE sale_number_resequence AS
SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY sale_number, id) AS new_sale_number
FROM sale
WHERE sale_number IS NOT NULL;

UPDATE sale
SET sale_number = NULL
WHERE sale_number IS NOT NULL;

UPDATE sale s
INNER JOIN sale_number_resequence r ON r.id = s.id
SET s.sale_number = r.new_sale_number;

UPDATE company c
SET c.last_sale_number = COALESCE((
    SELECT MAX(s.sale_number)
    FROM sale s
    WHERE s.company_id = c.id
), 0);

DROP TEMPORARY TABLE sale_number_resequence;
