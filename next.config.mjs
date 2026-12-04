/** @type {import('next').NextConfig} */
const isVercel = Boolean(process.env.VERCEL);
const isProd = process.env.NODE_ENV === "production";
const basePath = !isVercel && isProd ? "/selfbuyer" : "";

const nextConfig = {
  ...(isVercel ? {} : { output: "export" }),
  outputFileTracing: false,
  basePath: basePath,
  assetPrefix: basePath ? `${basePath}/` : undefined,
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
};

export default nextConfig;
