import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
  // Keep the standalone deploy package lean: exclude non-runtime project folders
  // that file tracing would otherwise drag into .next/standalone (the platform
  // deploy package has a 400 MB unpacked budget).
  outputFileTracingExcludes: {
    "*": [
      "upload/**",
      "skills/**",
      "docs/**",
      "tests/**",
      "examples/**",
      "tool-results/**",
      "download/**",
      "agent-ctx/**",
      "mini-services/**",
      "screenshot-*.png",
      "worklog.md",
      "dev.log",
    ],
  },
};

export default nextConfig;
