ALTER TABLE `User` ADD COLUMN `googleSub` VARCHAR(255) NULL, ADD UNIQUE INDEX `User_googleSub_key` (`googleSub`);
