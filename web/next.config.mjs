import { configuredShopOrigin } from "./lib/shop-origin.mjs";

/** @type {import('next').NextConfig} */
const config = {
  trailingSlash: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_SHOP_ORIGIN: configuredShopOrigin(process.env.NEXT_PUBLIC_SHOP_ORIGIN) },
  ...(process.env.NODE_ENV === "production"
    ? { output: "export" }
    : {
        async rewrites() {
          return [{ source: "/api/:path*", destination: "http://127.0.0.1:8080/api/:path*" }];
        },
      }),
};
export default config;
