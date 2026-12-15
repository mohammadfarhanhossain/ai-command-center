import { z } from "zod";

const NUL_FREE_PATH = z.string().min(1).refine((p) => !p.includes("\0"), {
  message: "Path must not contain NUL bytes",
});

export const reviewCodeRequestSchema = z.object({
  path: NUL_FREE_PATH,
  cwd: NUL_FREE_PATH.optional(),
});

export type ReviewCodeRequest = z.infer<typeof reviewCodeRequestSchema>;

export const reviewIssueSchema = z.object({
  file: z.string(),
  line: z.number().int().nonnegative().optional(),
  column: z.number().int().nonnegative().optional(),
  severity: z.enum(["error", "warning", "info"]),
  category: z.enum(["bug", "security", "style", "performance", "maintainability"]),
  message: z.string().min(1),
  suggestion: z.string().optional(),
});

export type ReviewIssue = z.infer<typeof reviewIssueSchema>;

export const reviewCodeResponseSchema = z.object({
  ok: z.boolean(),
  issues: z.array(reviewIssueSchema).default([]),
  summary: z.string(),
  filesReviewed: z.number().int().nonnegative(),
});

export type ReviewCodeResponse = z.infer<typeof reviewCodeResponseSchema>;

export const generateTestsRequestSchema = z.object({
  path: NUL_FREE_PATH,
  cwd: NUL_FREE_PATH.optional(),
  testFramework: z.enum(["jest", "vitest", "mocha", "none"]).default("vitest"),
});

export type GenerateTestsRequest = z.infer<typeof generateTestsRequestSchema>;

export const generateTestsResponseSchema = z.object({
  ok: z.boolean(),
  testPath: z.string(),
  testContent: z.string(),
  summary: z.string(),
});

export type GenerateTestsResponse = z.infer<typeof generateTestsResponseSchema>;

export const runTestsRequestSchema = z.object({
  command: z.string().min(1),
  cwd: z.string().min(1).optional(),
  timeoutMs: z.number().int().positive().max(300000).default(60000),
});

export type RunTestsRequest = z.infer<typeof runTestsRequestSchema>;

export const runTestsResponseSchema = z.object({
  ok: z.boolean(),
  exitCode: z.number().int().nullable(),
  stdout: z.string(),
  stderr: z.string(),
  timedOut: z.boolean(),
  passed: z.number().int().nonnegative().default(0),
  failed: z.number().int().nonnegative().default(0),
});

export type RunTestsResponse = z.infer<typeof runTestsResponseSchema>;

export const fixLoopRequestSchema = z.object({
  path: NUL_FREE_PATH,
  cwd: NUL_FREE_PATH.optional(),
  maxIterations: z.number().int().positive().max(10).default(3),
});

export type FixLoopRequest = z.infer<typeof fixLoopRequestSchema>;

export const fixLoopResponseSchema = z.object({
  ok: z.boolean(),
  iterations: z.number().int().nonnegative(),
  issuesResolved: z.number().int().nonnegative(),
  issuesRemaining: z.number().int().nonnegative(),
  finalSummary: z.string(),
});

export type FixLoopResponse = z.infer<typeof fixLoopResponseSchema>;
