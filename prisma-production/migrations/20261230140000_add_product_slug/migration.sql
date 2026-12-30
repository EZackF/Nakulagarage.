-- AlterTable
ALTER TABLE `Product` ADD COLUMN `slug` VARCHAR(255) NULL;

-- Backfill readable unique slugs for existing products
UPDATE `Product`
SET `slug` = LEFT(LOWER(TRIM(BOTH '-' FROM CONCAT(
  TRIM(BOTH '-' FROM REGEXP_REPLACE(
    CONCAT(`name`, IF(`partNumber` IS NOT NULL AND `partNumber` <> '' AND `partNumber` <> 'N/A', CONCAT('-', `partNumber`), '')),
    '[^a-zA-Z0-9]+',
    '-'
  )),
  '-',
  LEFT(REPLACE(`id`, '-', ''), 6)
))), 255)
WHERE `slug` IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Product_slug_key` ON `Product`(`slug`);
