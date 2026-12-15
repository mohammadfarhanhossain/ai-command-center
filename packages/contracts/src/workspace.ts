import { z } from "zod";

export const workspaceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  type: z.enum(["managed", "external"]),
  rootPath: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  writeEnabled: z.boolean().optional(),
});

export type Workspace = z.infer<typeof workspaceSchema>;

export const registerExternalWorkspaceSchema = z.object({
  name: z.string().min(1),
  rootPath: z.string().min(1),
});

export type RegisterExternalWorkspace = z.infer<typeof registerExternalWorkspaceSchema>;

export const createManagedWorkspaceSchema = z.object({
  name: z.string().min(1),
});

export type CreateManagedWorkspace = z.infer<typeof createManagedWorkspaceSchema>;
