import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page here is per-request (cookies, auth, live scan state), so the
  // plain dynamic model is simpler than Cache Components. See README.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
