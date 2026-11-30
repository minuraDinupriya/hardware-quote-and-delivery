/** @type {import('next').NextConfig} */
const config = {
  trailingSlash: true,
  poweredByHeader: false,
  ...(process.env.NODE_ENV === "production"
    ? { output: "export" }
    : {
        async rewrites() {
          return [{ source: "/api/:path*", destination: "http://127.0.0.1:8080/api/:path*" }];
        },
      }),
};
export default config;
