-- User history can only be added to: the database itself refuses changes and deletions.
CREATE TRIGGER `AuditLog_no_update` BEFORE UPDATE ON `AuditLog` FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User history cannot be changed';
CREATE TRIGGER `AuditLog_no_delete` BEFORE DELETE ON `AuditLog` FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'User history cannot be deleted';
