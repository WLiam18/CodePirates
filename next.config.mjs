const nextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 2 },
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "query", key: "challenge" }],
        destination: "/practice",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default nextConfig;
