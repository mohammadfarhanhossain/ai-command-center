import { z } from "zod";

const NUL_FREE_PATH = z.string().min(1).refine((p) => !p.includes("\0"), {
  message: "Path must not contain NUL bytes",
});

export const gitStatusRequestSchema = z.object({
  cwd: NUL_FREE_PATH.optional(),
});

export type GitStatusRequest = z.infer<typeof gitStatusRequestSchema>;

export const gitStatusResponseSchema = z.object({
  ok: z.boolean(),
  branch: z.string().nullable(),
  ahead: z.number().int().nonnegative().default(0),
  behind: z.number().int().nonnegative().default(0),
  staged: z.array(z.string()).default([]),
  unstaged: z.array(z.string()).default([]),
  untracked: z.array(z.string()).default([]),
  conflicted: z.array(z.string()).default([]),
  isGitRepo: z.boolean(),
});

export type GitStatusResponse = z.infer<typeof gitStatusResponseSchema>;

export const gitDiffRequestSchema = z.object({
  cwd: NUL_FREE_PATH.optional(),
  cached: z.boolean().default(false),
});

export type GitDiffRequest = z.infer<typeof gitDiffRequestSchema>;

export const gitDiffResponseSchema = z.object({
  ok: z.boolean(),
  diff: z.string(),
  hasChanges: z.boolean(),
});

export type GitDiffResponse = z.infer<typeof gitDiffResponseSchema>;

export const gitCommitRequestSchema = z.object({
  message: z.string().min(1).max(1000),
  cwd: NUL_FREE_PATH.optional(),
  addAll: z.boolean().default(false),
});

export type GitCommitRequest = z.infer<typeof gitCommitRequestSchema>;

export const gitCommitResponseSchema = z.object({
  ok: z.boolean(),
  commitHash: z.string().nullable(),
  message: z.string(),
});

export type GitCommitResponse = z.infer<typeof gitCommitResponseSchema>;

export const gitBranchRequestSchema = z.object({
  name: z.string().min(1).max(255).refine((n) => !n.includes("\0"), {
    message: "Branch name must not contain NUL bytes",
  }),
  cwd: NUL_FREE_PATH.optional(),
  create: z.boolean().default(true),
});

export type GitBranchRequest = z.infer<typeof gitBranchRequestSchema>;

export const gitBranchResponseSchema = z.object({
  ok: z.boolean(),
  branch: z.string(),
  created: z.boolean(),
});

export type GitBranchResponse = z.infer<typeof gitBranchResponseSchema>;

export const gitWorktreeRequestSchema = z.object({
  path: NUL_FREE_PATH,
  branch: z.string().optional(),
  cwd: NUL_FREE_PATH.optional(),
});

export type GitWorktreeRequest = z.infer<typeof gitWorktreeRequestSchema>;

export const gitWorktreeResponseSchema = z.object({
  ok: z.boolean(),
  path: z.string(),
  branch: z.string().nullable(),
});

export type GitWorktreeResponse = z.infer<typeof gitWorktreeResponseSchema>;
