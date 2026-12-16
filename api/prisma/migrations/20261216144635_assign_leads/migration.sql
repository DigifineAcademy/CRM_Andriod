-- AlterTable
ALTER TABLE `User` ADD COLUMN `canAssignLeads` BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey
ALTER TABLE `CallListItem` ADD CONSTRAINT `CallListItem_enquiryId_fkey` FOREIGN KEY (`enquiryId`) REFERENCES `Enquiry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
