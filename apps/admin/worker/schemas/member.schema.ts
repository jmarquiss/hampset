import { schema } from '@club/db';
import { z } from '@hono/zod-openapi';

export const memberRoleSchema = z.enum(schema.roles);
export const memberActionSchema = z.enum(['approve', 'disable', 'enable']);
export const memberStatusSchema = z.enum(['active', 'disabled', 'pending']);

export const memberSchema = z.object({
  adminEmails: z.boolean(),
  createdAt: z.iso.datetime(),
  email: z.string(),
  id: z.string(),
  name: z.string(),
  roles: z.array(memberRoleSchema),
  status: memberStatusSchema,
});

export const memberIdParamsSchema = z.object({ id: z.string() });
export const memberActionParamsSchema = memberIdParamsSchema.extend({
  action: memberActionSchema,
});

export const updateMemberRolesSchema = z.object({
  roles: z.array(memberRoleSchema),
});

export const updateMemberSettingsSchema = z
  .object({
    adminEmails: z.boolean().optional(),
    roles: z.array(memberRoleSchema).optional(),
  })
  .refine((settings) => settings.adminEmails !== undefined || settings.roles !== undefined);

export type Member = z.infer<typeof memberSchema>;
export type MemberSettings = z.infer<typeof updateMemberSettingsSchema>;
export type MemberAction = z.infer<typeof memberActionSchema>;
export type MemberStatusValue = z.infer<typeof memberStatusSchema>;
