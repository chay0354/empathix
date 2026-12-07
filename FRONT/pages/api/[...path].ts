import type { NextApiRequest, NextApiResponse } from "next";
import app from "@/server/app";

/** Every /api/* request is handled by the Express app in server/ (same origin as the site). */
export const config = { api: { bodyParser: false, externalResolver: true, responseLimit: false } };

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return app(req as never, res as never);
}
