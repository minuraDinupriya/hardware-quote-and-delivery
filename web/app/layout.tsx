import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./interaction.css";

export const metadata: Metadata = {
  title: { default: "Wasantha Hardware | Building materials delivered", template: "%s | Wasantha Hardware" },
  description: "Request a delivered price for bricks, sand and cement from Wasantha Hardware.",
  icons: { icon: "/favicon.png" }, referrer: "no-referrer",
};
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><a className="skip-link" href="#main">Skip to content</a>{children}</body></html>;
}
