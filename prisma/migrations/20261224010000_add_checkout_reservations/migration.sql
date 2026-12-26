ALTER TABLE `Order`
    ADD COLUMN `checkoutKey` VARCHAR(36) NULL,
    ADD COLUMN `checkoutFingerprint` CHAR(64) NULL,
    ADD COLUMN `paymentDueAt` DATETIME(3) NULL,
    ADD UNIQUE INDEX `Order_checkoutKey_key` (`checkoutKey`),
    ADD INDEX `Order_status_paymentDueAt_idx` (`status`, `paymentDueAt`);
