const nextConfig = {
  ...(process.env.PROOFLOOP_STANDALONE === "1" ? { output: "standalone" } : {}),
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 2 },
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "query", key: "challenge" }],
        destination: "/assessments",
        permanent: false,
      },
      {
        source: "/practice",
        has: [{ type: "query", key: "challenge" }],
        destination: "/assessments",
        permanent: false,
      },
    ];
  },
  async headers() {
    const staticAssets = [
      "/home/:asset",
      "/doodles/:asset",
      "/mail/:asset",
      "/avatars/:asset",
      "/labs/:asset(.*\\.webp)",
      "/game/solstice/:asset",
      "/monaco/vs/:asset*",
      "/proctor/:asset*",
    ];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      ...staticAssets.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      })),
    ];
  },
};
export default nextConfig;
