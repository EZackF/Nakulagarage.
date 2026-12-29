CREATE TABLE `CustomerSession` (
  `tokenHash` CHAR(64) NOT NULL PRIMARY KEY,
  `userId` VARCHAR(191) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  INDEX `CustomerSession_userId_idx` (`userId`),
  INDEX `CustomerSession_expiresAt_idx` (`expiresAt`),
  CONSTRAINT `CustomerSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
