-- AlterTable
ALTER TABLE `Contact` ADD COLUMN `college` VARCHAR(191) NULL,
    ADD COLUMN `dateOfBirth` DATE NULL;

-- AlterTable
ALTER TABLE `Conversion` ADD COLUMN `confirmationEmailAt` DATETIME(3) NULL,
    ADD COLUMN `confirmationEmailStatus` VARCHAR(191) NULL,
    ADD COLUMN `confirmationEmailTo` VARCHAR(191) NULL,
    ADD COLUMN `enrolmentOfficerId` VARCHAR(191) NULL,
    ADD COLUMN `financePartner` VARCHAR(191) NULL,
    ADD COLUMN `loanStatus` VARCHAR(191) NULL,
    ADD COLUMN `registrationMode` VARCHAR(191) NULL,
    ADD COLUMN `salesRepId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `VisitorForm` (
    `id` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(191) NOT NULL,
    `branchId` VARCHAR(191) NULL,
    `channel` VARCHAR(191) NOT NULL,
    `filledBy` VARCHAR(191) NOT NULL,
    `firstName` VARCHAR(191) NOT NULL,
    `lastName` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NOT NULL,
    `altPhone` VARCHAR(191) NULL,
    `place` VARCHAR(191) NULL,
    `qualification` VARCHAR(191) NULL,
    `college` VARCHAR(191) NULL,
    `dateOfBirth` DATE NULL,
    `courseIds` JSON NOT NULL,
    `enquiryIds` JSON NOT NULL,
    `salesRepId` VARCHAR(191) NULL,
    `counsellorId` VARCHAR(191) NULL,
    `visitDate` DATE NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `ip` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `VisitorForm_organizationId_visitDate_idx`(`organizationId`, `visitDate`),
    INDEX `VisitorForm_contactId_idx`(`contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `VisitorForm` ADD CONSTRAINT `VisitorForm_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `Contact`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
