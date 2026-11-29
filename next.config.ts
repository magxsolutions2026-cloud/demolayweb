import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Email/PDF helpers read the letterhead logos from /public at runtime.
  outputFileTracingIncludes: {
    "/api/**": ["./public/icon-192.png", "./public/isabela-masonic-lodge-60-logo.jpg"],
  },
};

export default nextConfig;
