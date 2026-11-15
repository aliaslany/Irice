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
  async redirects() {
    return [
      // Legacy guides redirects
      {
        source: "/guides/shipping-and-delivery",
        destination: "/guides/shipping-methods-and-pickup",
        permanent: true,
      },
      {
        source: "/guides/storing-rice",
        destination: "/guides/complete-iranian-rice-guide",
        permanent: true,
      },
      {
        source: "/guides/cooking-rice",
        destination: "/guides/complete-iranian-rice-guide",
        permanent: true,
      },
      {
        source: "/guides/choosing-rice",
        destination: "/guides/complete-iranian-rice-guide",
        permanent: true,
      },
      {
        source: "/guides/rice-passport",
        destination: "/guides/complete-iranian-rice-guide",
        permanent: true,
      },
      {
        source: "/guides/ordering-and-payment",
        destination: "/guides/complete-iranian-rice-guide",
        permanent: true,
      },
      {
        source: "/guides/returns-and-refunds",
        destination: "/guides/shipping-methods-and-pickup",
        permanent: true,
      },
      {
        source: "/guides/login-and-account",
        destination: "/support",
        permanent: true,
      },

      // Retired product varieties redirects
      {
        source: "/rice/demo-domsiah",
        destination: "/rice/domsiah",
        permanent: true,
      },
      {
        source: "/rice/tarom-hashemi",
        destination: "/rice/domsiah",
        permanent: true,
      },
      {
        source: "/rice/demo-tarom-hashemi",
        destination: "/rice/domsiah",
        permanent: true,
      },
      {
        source: "/rice/hashemi",
        destination: "/rice/domsiah",
        permanent: true,
      },
      {
        source: "/rice/demo-hashemi",
        destination: "/rice/domsiah",
        permanent: true,
      },
      {
        source: "/rice/demo-fajr",
        destination: "/rice/fajr-sort-1405",
        permanent: true,
      },

      // Legacy certificate PDF URLs
      {
        source: "/certificates/HSH-1405-02-lab.pdf",
        destination: "/",
        permanent: true,
      },
      {
        source: "/certificates/THM-1405-03-origin.pdf",
        destination: "/",
        permanent: true,
      },
      {
        source: "/certificates/THM-1405-03-lab.pdf",
        destination: "/",
        permanent: true,
      },
      {
        source: "/certificates/:file(DEMO-.*)",
        destination: "/",
        permanent: true,
      },
    ];
  },
};

export default config;
