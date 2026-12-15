import { z } from "zod";

const NUL_FREE_PATH = z.string().min(1).refine((p) => !p.includes("\0"), {
  message: "Path must not contain NUL bytes",
});

export const executeCommandRequestSchema = z.object({
  command: z.string().min(1).max(10000),
  cwd: NUL_FREE_PATH.optional(),
  timeoutMs: z.number().int().positive().max(300000).default(30000),
});

export type ExecuteCommandRequest = z.infer<typeof executeCommandRequestSchema>;

export const executeCommandResponseSchema = z.object({
  ok: z.boolean(),
  exitCode: z.number().int().nullable(),
  stdout: z.string(),
  stderr: z.string(),
  timedOut: z.boolean(),
  command: z.string(),
});

export type ExecuteCommandResponse = z.infer<typeof executeCommandResponseSchema>;
