import { z } from "zod";

const NUL_FREE_PATH = z.string().min(1).refine((p) => !p.includes("\0"), {
  message: "Path must not contain NUL bytes",
});

export const writeFileRequestSchema = z.object({
  path: NUL_FREE_PATH,
  content: z.string(),
});

export type WriteFileRequest = z.infer<typeof writeFileRequestSchema>;

export const writeFileResponseSchema = z.object({
  ok: z.boolean(),
  path: z.string(),
  size: z.number().int().nonnegative(),
});

export type WriteFileResponse = z.infer<typeof writeFileResponseSchema>;

export const deleteFileRequestSchema = z.object({
  path: NUL_FREE_PATH,
});

export type DeleteFileRequest = z.infer<typeof deleteFileRequestSchema>;

export const deleteFileResponseSchema = z.object({
  ok: z.boolean(),
  path: z.string(),
});

export type DeleteFileResponse = z.infer<typeof deleteFileResponseSchema>;

export const createDirectoryRequestSchema = z.object({
  path: NUL_FREE_PATH,
});

export type CreateDirectoryRequest = z.infer<typeof createDirectoryRequestSchema>;

export const directoryResponseSchema = z.object({
  ok: z.boolean(),
  path: z.string(),
});

export type DirectoryResponse = z.infer<typeof directoryResponseSchema>;
