-- CreateTable
CREATE TABLE `CallList` (
    `id` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `assigneeId` VARCHAR(191) NOT NULL,
    `assignedById` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `order` VARCHAR(191) NOT NULL DEFAULT 'oldest',
    `note` VARCHAR(500) NULL,
    `fromListId` VARCHAR(191) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CallList_organizationId_date_idx`(`organizationId`, `date`),
    INDEX `CallList_assigneeId_date_idx`(`assigneeId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CallListBlock` (
    `id` VARCHAR(191) NOT NULL,
    `callListId` VARCHAR(191) NOT NULL,
    `courseIds` JSON NOT NULL,
    `branchId` VARCHAR(191) NULL,
    `sources` JSON NOT NULL,
    `fromDate` DATE NOT NULL,
    `toDate` DATE NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CallListItem` (
    `id` VARCHAR(191) NOT NULL,
    `callListId` VARCHAR(191) NOT NULL,
    `blockId` VARCHAR(191) NOT NULL,
    `enquiryId` VARCHAR(191) NOT NULL,
    `leadDate` DATE NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `calledAt` DATETIME(3) NULL,
    `connected` BOOLEAN NOT NULL DEFAULT false,
    `outcome` VARCHAR(191) NULL,
    `movedToListId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CallListItem_enquiryId_status_idx`(`enquiryId`, `status`),
    INDEX `CallListItem_callListId_status_idx`(`callListId`, `status`),
    UNIQUE INDEX `CallListItem_callListId_enquiryId_key`(`callListId`, `enquiryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CallListBlock` ADD CONSTRAINT `CallListBlock_callListId_fkey` FOREIGN KEY (`callListId`) REFERENCES `CallList`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CallListItem` ADD CONSTRAINT `CallListItem_callListId_fkey` FOREIGN KEY (`callListId`) REFERENCES `CallList`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CallListItem` ADD CONSTRAINT `CallListItem_blockId_fkey` FOREIGN KEY (`blockId`) REFERENCES `CallListBlock`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
