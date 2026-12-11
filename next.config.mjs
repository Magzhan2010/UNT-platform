/** @type {import('next').NextConfig} */
const nextConfig = {
  // Seed JSON is read from disk when Google Sheets is not configured
  outputFileTracingIncludes: { "/**": ["./data/seed/**"] },
  async headers() {
    return [
      {
        source: "/exam/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
export default nextConfig;
