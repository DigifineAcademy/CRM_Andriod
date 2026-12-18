-- The CSO and CFO (Admin role) see fresh, unassigned leads and assign them. The founder can switch it off per person.
UPDATE `User` SET `canAssignLeads` = true WHERE `role` = 'ADMIN';
