/** The API is served by this same Next.js app at /api/* (server/). NEXT_PUBLIC_API_URL can point elsewhere if needed. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

export const api = (path: string, init?: RequestInit) => fetch(`${API_URL}${path}`, init);
