-- Preserve customer IDs and leave existing credentials and Google bindings intact.
INSERT INTO `BetterAuthAccount`
  (`id`, `accountId`, `providerId`, `userId`, `password`, `createdAt`, `updatedAt`)
SELECT UUID(), u.`id`, 'credential', u.`id`, u.`password`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `User` u
WHERE u.`password` IS NOT NULL AND u.`password` <> ''
  AND NOT EXISTS (
    SELECT 1 FROM `BetterAuthAccount` a
    WHERE a.`providerId` = 'credential' AND a.`accountId` = u.`id` AND a.`userId` = u.`id`
  )
UNION ALL
SELECT UUID(), u.`googleSub`, 'google', u.`id`, NULL, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `User` u
WHERE u.`googleSub` IS NOT NULL AND u.`googleSub` <> ''
  AND NOT EXISTS (
    SELECT 1 FROM `BetterAuthAccount` a
    WHERE a.`providerId` = 'google' AND a.`accountId` = u.`googleSub` AND a.`userId` = u.`id`
  );
