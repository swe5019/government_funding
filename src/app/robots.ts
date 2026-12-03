import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/account", "/api/", "/watchlists", "/signin", "/welcome", "/screener?", "/search?", "/digest/confirm/", "/digest/unsubscribe/"],
      },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
