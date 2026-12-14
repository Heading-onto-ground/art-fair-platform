// next.config.js is CommonJS. The Workflow helper is a require() on purpose.
// Soft-fail if node_modules is incomplete so local diagnosis can continue;
// Production installs must still include the `workflow` package from package.json.
function loadWithWorkflow() {
  try {
    // CommonJS next.config cannot use ESM import for this optional wrapper.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("workflow/next").withWorkflow;
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    console.warn(
      `[next.config] workflow/next unavailable (${code || "load failed"}); building without withWorkflow`
    );
    return (config) => config;
  }
}
const withWorkflow = loadWithWorkflow();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: [
      "@vercel/blob",
      "undici",
      "pdf-lib",
      "@pdf-lib/fontkit",
      // Next 13 reads this list. withWorkflow writes the Next 15+
      // serverExternalPackages key, which 13.5 ignores, and then Webpack
      // tries to parse Workflow's nested undici private fields.
      "@workflow/world-local",
      "@workflow/world-vercel",
      "@workflow/core",
    ],
    outputFileTracingIncludes: {
      "/api/admin/labor-survey/pdf": ["./lib/fonts/**/*"],
    },
  },
  async headers() {
    const rules = [
      {
        // All routes except /embed (embeds must be iframe-able from other sites)
        source: '/((?!embed/).*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
        ],
      },
      {
        source: "/pro/shortlist",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/pro/shortlist",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/pro/shortlist/:artistId",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/pro/notes/:artistId",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/pro/alerts",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/pro/alerts",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/pro/alerts/read-all",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/api/pro/alerts/:id/read",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: '/embed/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Content-Security-Policy', value: 'frame-ancestors *' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Robots-Tag', value: 'noindex' },
        ],
      },
    ];
    if (process.env.VERCEL_ENV === "preview") {
      for (const source of ["/robots.txt", "/sitemap.xml"]) {
        rules.push({
          source,
          headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
        });
      }
    }
    return rules;
  },
  async redirects() {
    return [
      {
        source: "/a-moim-planning-guide.pdf",
        destination: "/api/a-moim/planning-guide",
        permanent: false,
      },
      {
        // Canonical host: non-www. Prevents split indexing between
        // www.rob-roleofbridge.com and rob-roleofbridge.com.
        source: '/:path*',
        has: [{ type: 'host', value: 'www.rob-roleofbridge.com' }],
        destination: 'https://rob-roleofbridge.com/:path*',
        permanent: true,
      },
    ];
  },
};

module.exports = withWorkflow(nextConfig);
