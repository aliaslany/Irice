import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: [
    "*.lhr.life",
    "*.pinggy.net",
    "*.pinggy-free.link",
    "*.trycloudflare.com",
    "*.loca.lt",
    "localhost:3000",
  ],
  // The catalog is read-mostly and revalidated per page; no image CDN yet.
  experimental: {},
};

export default config;
