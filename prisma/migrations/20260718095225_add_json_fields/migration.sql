/*
  Warnings:

  - Added the required column `items` to the `Order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `trackingHistory` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `Order` ADD COLUMN `items` TEXT NOT NULL,
    ADD COLUMN `trackingHistory` TEXT NOT NULL;
