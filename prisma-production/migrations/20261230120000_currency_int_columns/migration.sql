-- Round any existing floating-point values before altering currency columns to INTEGER
UPDATE `Product` SET `price` = ROUND(`price`);
UPDATE `Order` SET `subtotal` = ROUND(`subtotal`), `shippingFee` = ROUND(`shippingFee`), `total` = ROUND(`total`);

-- AlterTable
ALTER TABLE `Product` MODIFY COLUMN `price` INTEGER NOT NULL;

-- AlterTable
ALTER TABLE `Order` MODIFY COLUMN `subtotal` INTEGER NOT NULL;
ALTER TABLE `Order` MODIFY COLUMN `shippingFee` INTEGER NULL;
ALTER TABLE `Order` MODIFY COLUMN `total` INTEGER NOT NULL;
