-- AlterTable
ALTER TABLE `Conversion` ADD COLUMN `refundAmount` INTEGER NULL,
    ADD COLUMN `refundDate` DATE NULL,
    ADD COLUMN `status` VARCHAR(191) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN `statusAt` DATETIME(3) NULL,
    ADD COLUMN `statusById` VARCHAR(191) NULL,
    ADD COLUMN `statusDate` DATE NULL,
    ADD COLUMN `statusNote` TEXT NULL,
    ADD COLUMN `statusReason` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Installment` ADD COLUMN `overdueAlertAt` DATETIME(3) NULL,
    ADD COLUMN `paidById` VARCHAR(191) NULL,
    ADD COLUMN `paidMode` VARCHAR(191) NULL,
    ADD COLUMN `reminderSentAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `InstallmentChange` (
    `id` VARCHAR(191) NOT NULL,
    `installmentId` VARCHAR(191) NOT NULL,
    `fromDate` DATETIME(3) NULL,
    `toDate` DATETIME(3) NULL,
    `fromAmount` INTEGER NULL,
    `toAmount` INTEGER NULL,
    `reason` VARCHAR(500) NULL,
    `byId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Installment_status_dueDate_idx` ON `Installment`(`status`, `dueDate`);

-- AddForeignKey
ALTER TABLE `InstallmentChange` ADD CONSTRAINT `InstallmentChange_installmentId_fkey` FOREIGN KEY (`installmentId`) REFERENCES `Installment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
