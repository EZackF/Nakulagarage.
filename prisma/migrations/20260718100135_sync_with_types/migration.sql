/*
  Warnings:

  - Added the required column `paymentDetails` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `images` to the `Product` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `Order` ADD COLUMN `paymentDetails` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `Product` ADD COLUMN `images` TEXT NOT NULL;
