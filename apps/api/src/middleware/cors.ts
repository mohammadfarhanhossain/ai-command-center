import { cors } from "hono/cors";

const ALLOWED_ORIGINS = ["http://127.0.0.1:1420", "http://localhost:5173"];

export const corsMiddleware = cors({
  origin: (_origin, c) => {
    const origin = c.req.header("origin");
    if (origin === undefined || origin === null) {
      return null;
    }
    return ALLOWED_ORIGINS.includes(origin) ? origin : null;
  },
  allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
  allowHeaders: ["Authorization", "Content-Type"],
  credentials: true,
});
