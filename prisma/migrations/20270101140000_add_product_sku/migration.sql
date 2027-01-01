-- DropIndex (conditional so local pushed DBs and fresh migration replays both succeed)
SET @drop_pn_idx = (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'Product'
        AND INDEX_NAME = 'Product_partNumber_key'
    ),
    'DROP INDEX `Product_partNumber_key` ON `Product`',
    'SELECT 1'
  )
);
PREPARE stmt_drop_pn_idx FROM @drop_pn_idx;
EXECUTE stmt_drop_pn_idx;
DEALLOCATE PREPARE stmt_drop_pn_idx;

-- AlterTable
ALTER TABLE `Product` MODIFY `partNumber` VARCHAR(100) NOT NULL DEFAULT '-';

-- AlterTable
ALTER TABLE `Product` ADD COLUMN `sku` VARCHAR(100) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Product_sku_key` ON `Product`(`sku`);
