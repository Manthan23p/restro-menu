import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/**
 * The browser only ever talks to this Next.js app. API and uploaded images are proxied
 * to the ASP.NET Core backend, so the admin session cookie stays same-origin (HttpOnly, SameSite=Strict).
 * API_URL is read when the server starts / the app is built.
 */
const API_URL = (process.env.API_URL ?? "http://localhost:5080").replace(/\/$/, "");

/**
 * This computer's IPv4 addresses. `next dev` only serves its scripts to pages opened on localhost unless the address
 * is listed, so without this a phone opening a table QR code (http://192.168.x.x:3000/t/...) would never finish
 * loading. Read when the dev server starts; restart it if the computer's address changes. No effect on `next start`.
 */
const thisComputer = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((i) => i.family === "IPv4" && !i.internal)
  .map((i) => i.address);

const nextConfig: NextConfig = {
  allowedDevOrigins: thisComputer,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_URL}/api/:path*` },
      { source: "/uploads/:path*", destination: `${API_URL}/uploads/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Never leak URLs (including the admin token URL) to other sites.
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
