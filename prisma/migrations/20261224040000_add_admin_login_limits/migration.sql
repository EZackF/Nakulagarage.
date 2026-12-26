CREATE TABLE `AdminLoginLimit` (
    `bucket` VARCHAR(64) NOT NULL,
    `attempts` INTEGER NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `AdminLoginLimit_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`bucket`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
