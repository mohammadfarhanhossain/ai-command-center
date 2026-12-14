import { z } from "zod";

export const appInfoResponseSchema = z.object({
  name: z.string(),
  version: z.string(),
  phase: z.number(),
  // Runtime info (populated by the API server; optional for back-compat).
  host: z.string().optional(),
  port: z.number().optional(),
  dataDir: z.string().optional(),
});

export type AppInfoResponse = z.infer<typeof appInfoResponseSchema>;

export const APP_INFO = {
  name: "SAW AI Command Center",
  version: "0.1.0",
  phase: 1,
} as const satisfies AppInfoResponse;
