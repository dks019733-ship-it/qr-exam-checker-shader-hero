import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  // Keep Google OAuth popup flows compatible while isolating unrelated browsing contexts.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/student/assignments/[assignmentId]/worksheet": ["./public/fonts/**/*"],
    "/api/student/assignments/[assignmentId]/worksheet/pdf": ["./public/fonts/**/*"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" }
    ]
  },
  async headers() {
    return [
      // The isolated homepage reference is embedded only by this same-origin app.
      // Keep SAMEORIGIN here; the iframe itself remains sandboxed without allow-same-origin.
      {
        source: "/homepage-reference.html",
        headers: [
          ...securityHeaders,
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
      // Apply the non-embeddable default everywhere except the explicitly allowed homepage iframe.
      {
        source: "/((?!homepage-reference\\.html$).*)",
        headers: [
          ...securityHeaders,
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
