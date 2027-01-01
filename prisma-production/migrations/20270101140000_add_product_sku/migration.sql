-- DropIndex
DROP INDEX `Product_partNumber_key` ON `Product`;

-- AlterTable
ALTER TABLE `Product` MODIFY `partNumber` VARCHAR(100) NOT NULL DEFAULT '-';

-- AlterTable
ALTER TABLE `Product` ADD COLUMN `sku` VARCHAR(100) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Product_sku_key` ON `Product`(`sku`);

-- Normalize missing or legacy placeholder part numbers to '-'
UPDATE `Product`
SET `partNumber` = '-'
WHERE `partNumber` = '' OR UPPER(TRIM(`partNumber`)) = 'N/A' OR `partNumber` LIKE 'NG-LOCAL-%';
