import { Geist, Geist_Mono } from "next/font/google";

import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "sonner";
import type { Metadata, Viewport } from "next";
import { THEME_BOOTSTRAP_SCRIPT } from "@/lib/theme";

const title = "Pathshift — Android Vector Animation";
const description =
  "Create and animate Android vector icons in your browser. Draw paths, refine morphs and keyframes, and export native VectorDrawable and AnimatedVectorDrawable XML.";
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL &&
    `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
  (process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`);

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl || "http://localhost:3000"),
  applicationName: "Pathshift",
  title,
  description,
  ...(siteUrl && { alternates: { canonical: "/" } }),
  icons: {
    icon: [
      { url: "/favicon.ico?v=pathshift", type: "image/x-icon" },
      { url: "/pathshift.png", sizes: "48x48", type: "image/png" },
      { url: "/icon.svg?v=pathshift", sizes: "any", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.ico?v=pathshift",
    apple: { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
  openGraph: {
    ...(siteUrl && { url: "/" }),
    locale: "en_US",
    title,
    description,
    siteName: "Pathshift",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

// Canvas gestures are handled locally; the page keeps accessible browser zoom.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("dark antialiased", fontMono.variable, "font-sans", geist.variable)}
      style={{ colorScheme: "dark" }}
    >
      <head>
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <ThemeProvider>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster
            position="top-center"
            offset={56}
            mobileOffset={{ top: 56, left: 12, right: 12 }}
            gap={8}
            style={{ width: "min(420px, calc(100vw - 24px))" }}
            toastOptions={{
              classNames: {
                toast:
                  "!w-full !max-w-full !rounded-lg !border-border !bg-popover !px-3 !py-2.5 !text-[13px] !text-popover-foreground !shadow-md !gap-2.5 [&_[data-content]]:min-w-0 [&_[data-content]]:flex-1",
                title: "!font-medium !whitespace-normal [overflow-wrap:anywhere]",
                description:
                  "!text-[12px] !text-muted-foreground !whitespace-normal [overflow-wrap:anywhere]",
                icon: "!size-4 !shrink-0",
                error: "[&_[data-icon]]:!text-red-400",
                success: "[&_[data-icon]]:!text-emerald-400",
                warning: "[&_[data-icon]]:!text-amber-400",
                actionButton: "!shrink-0 !bg-primary !text-primary-foreground !rounded-md",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
