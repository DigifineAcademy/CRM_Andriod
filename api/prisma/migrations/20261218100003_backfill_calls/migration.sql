-- Calls logged before call records existed: one record each, from the lead's activity ("Call 3: NO_ANSWER").
INSERT INTO `Call` (`id`, `enquiryId`, `userId`, `outcome`, `createdAt`)
SELECT UUID(), a.`enquiryId`, a.`userId`, SUBSTRING_INDEX(SUBSTRING_INDEX(a.`summary`, ': ', -1), ' ', 1), a.`createdAt`
FROM `Activity` a
WHERE a.`type` = 'call' AND a.`userId` IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `Call` c WHERE c.`enquiryId` = a.`enquiryId` AND c.`createdAt` = a.`createdAt`);
