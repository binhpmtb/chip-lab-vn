export default {
  output: process.env.VERCEL ? "export" : "standalone",
  trailingSlash: true,
  images: { unoptimized: true },
};
