-- AlterTable
ALTER TABLE `AuditLog` ADD COLUMN `detail` JSON NULL,
    ADD COLUMN `device` VARCHAR(200) NULL,
    ADD COLUMN `organizationId` VARCHAR(191) NULL,
    ADD COLUMN `sessionId` VARCHAR(191) NULL,
    ADD COLUMN `summary` VARCHAR(500) NULL;

-- AlterTable
ALTER TABLE `User` ADD COLUMN `canAssignCalls` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `canImport` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `canInactivityReport` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `canMarkCancellations` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `canRecordEmi` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `canViewHistory` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `emailVerifiedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `LoginSession` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `ip` VARCHAR(191) NULL,
    `device` VARCHAR(200) NULL,
    `userAgent` VARCHAR(400) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `endedAt` DATETIME(3) NULL,
    `endReason` VARCHAR(191) NULL,

    INDEX `LoginSession_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LoginChallenge` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `codeHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `sends` INTEGER NOT NULL DEFAULT 1,
    `lastSentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `verifiedAt` DATETIME(3) NULL,
    `ip` VARCHAR(191) NULL,
    `device` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LoginChallenge_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `AuditLog_userId_createdAt_idx` ON `AuditLog`(`userId`, `createdAt`);

-- CreateIndex
CREATE INDEX `AuditLog_createdAt_idx` ON `AuditLog`(`createdAt`);

-- AddForeignKey
ALTER TABLE `LoginSession` ADD CONSTRAINT `LoginSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LoginChallenge` ADD CONSTRAINT `LoginChallenge_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Calling duty is on by default for Founder, CSO/Admin, Sales Head/Manager and Sales Lead.
UPDATE `User` SET `canAssignCalls` = true WHERE `role` IN ('SUPER_ADMIN', 'ADMIN', 'SALES_MANAGER', 'SALES_LEAD');
