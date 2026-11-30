-- Property Management: give existing Reception accounts access to the Property Management
-- modules. New / re-saved accounts get it from lib/permissions.ts (applyRolePermissions).
INSERT INTO "Permission" ("id", "userId", "module", "action", "createdAt")
SELECT gen_random_uuid()::text, u."id", m.module, a.action::"PermissionAction", NOW()
FROM "User" u
CROSS JOIN (VALUES ('pm-directory'), ('pm-properties'), ('pm-availability-lists'), ('pm-documents'), ('pm-requirements'), ('pm-commissions')) AS m(module)
CROSS JOIN (VALUES ('VIEW'), ('CREATE'), ('EDIT'), ('DELETE'), ('EXPORT')) AS a(action)
WHERE u."role" = 'RECEPTION'
ON CONFLICT ("userId", "module", "action") DO NOTHING;
