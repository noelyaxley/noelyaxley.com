import type { Metadata } from "next";
import { BRAND_NAME, HOME_TITLE } from "@/lib/site";
import localFont from "next/font/local";
import "./globals.css";

const instrumentSans = localFont({
  src: "./fonts/InstrumentSans-variable.ttf",
  variable: "--font-instrument",
  weight: "400 700",
  display: "swap",
});

const plexMono = localFont({
  src: "./fonts/IBMPlexMono-Medium.ttf",
  variable: "--font-plex-mono",
  weight: "500",
  display: "swap",
});

const siteUrl = "https://noelyaxley.com";

const description =
  "AI Creative by Noel Yaxley builds websites, business software and AI automation in Sydney. Send a brief to get a written scope and fixed price for your first milestone.";

export const metadata: Metadata = {
  title: HOME_TITLE,
  description,
  metadataBase: new URL(siteUrl),
  alternates: { canonical: siteUrl },
  openGraph: {
    title: HOME_TITLE,
    description,
    url: siteUrl,
    siteName: BRAND_NAME,
    locale: "en_AU",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "AI Creative by Noel Yaxley — software and automation",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description,
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU">
      <body className={`${instrumentSans.variable} ${plexMono.variable}`}>
        {children}
      </body>
    </html>
  );
}
