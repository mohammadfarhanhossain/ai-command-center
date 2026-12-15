import { z } from "zod";

export const browseEntrySchema = z.object({
  name: z.string().min(1),
  type: z.enum(["file", "directory"]),
  size: z.number().int().nonnegative().optional(),
});

export type BrowseEntry = z.infer<typeof browseEntrySchema>;

export const browseResponseSchema = z.object({
  workspaceId: z.string().uuid(),
  path: z.string(),
  entries: z.array(browseEntrySchema),
});

export type BrowseResponse = z.infer<typeof browseResponseSchema>;

export const browseQuerySchema = z.object({
  path: z.string().default(""),
});

export type BrowseQuery = z.infer<typeof browseQuerySchema>;
