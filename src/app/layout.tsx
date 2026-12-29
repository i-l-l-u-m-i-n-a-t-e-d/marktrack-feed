import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import { fontVariables } from "@/fonts";
import { appOrigins } from "@/lib/auth/origins";
import { bootScript } from "@/lib/theme";
import "./globals.css";

const description = "A shared feed where anyone can edit any post. Every change is signed, and every change can be undone.";

export const metadata: Metadata = {
  metadataBase: new URL(appOrigins()[0] ?? "http://localhost:3000"),
  title: { default: "Palimpsest", template: "%s · Palimpsest" },
  description,
  applicationName: "Palimpsest",
  openGraph: { title: "Palimpsest", description, siteName: "Palimpsest", type: "website" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fffcf0" }, { media: "(prefers-color-scheme: dark)", color: "#100f0f" }],
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body>
        {/* First in <body>, not in <head>: Netlify adds text to <head>, and React would then reject the whole page. */}
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
        <a href="#content" className="fixed top-2 left-2 z-[110] -translate-y-20 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:translate-y-0">Skip to content</a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
