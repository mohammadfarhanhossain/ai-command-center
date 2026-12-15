import { z } from "zod";

const NUL_FREE_STRING = z.string().min(1).refine((p) => !p.includes("\0"), {
  message: "Value must not contain NUL bytes",
});

export const auditLogEntrySchema = z.object({
  id: z.string().uuid(),
  timestamp: z.string().datetime(),
  workspaceId: z.string().uuid().nullable(),
  action: NUL_FREE_STRING,
  target: NUL_FREE_STRING.nullable().optional(),
  status: z.enum(["success", "failure", "denied"]),
  details: z.string().nullable().optional(),
  ip: z.string().min(1).refine((p) => !p.includes("\0"), {
    message: "IP must not contain NUL bytes",
  }).nullable().optional(),
});

export type AuditLogEntry = z.infer<typeof auditLogEntrySchema>;

export const auditLogQuerySchema = z.object({
  workspaceId: z.string().uuid().optional(),
  action: NUL_FREE_STRING.optional(),
  status: z.enum(["success", "failure", "denied"]).optional(),
  limit: z.coerce.number().int().positive().max(1000).default(100),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

export const auditLogResponseSchema = z.object({
  entries: z.array(auditLogEntrySchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
  offset: z.number().int().nonnegative(),
});

export type AuditLogResponse = z.infer<typeof auditLogResponseSchema>;
