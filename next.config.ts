import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Email/PDF helpers read the letterhead logos from /public at runtime.
  outputFileTracingIncludes: {
    "/api/**": ["./public/icon-192.png", "./public/isabela-masonic-lodge-60-logo.jpg"],
  },
  // Basic security headers on every page and API response.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Only this site may show its pages in a frame (stops click-tricking from other sites).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Browsers must trust the declared file type, never guess it.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Other sites see only our domain, not full page addresses.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // The site never uses the camera, microphone or location.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
