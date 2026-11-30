import type { Metadata } from "next";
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

const allura = localFont({
  src: "./fonts/Allura-wordmark-latin.woff2",
  variable: "--font-allura",
  weight: "400",
  display: "swap",
  fallback: ["cursive"],
});

const siteUrl = "https://noelyaxley.com";

const title = "AI automation, websites & software in Sydney | Noel Yaxley";
const description =
  "Noel Yaxley builds websites, business software and AI automation for repetitive work in Sydney. Start with one fixed-price milestone.";

export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL(siteUrl),
  alternates: { canonical: siteUrl },
  openGraph: {
    title,
    description,
    url: siteUrl,
    siteName: "Noel Yaxley",
    locale: "en_AU",
    images: [
      {
        url: "/proof/upscale-web.png",
        width: 1600,
        height: 900,
        alt: "UpScale.Build project workspace using fictional demonstration data",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/proof/upscale-web.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU">
      <body className={`${instrumentSans.variable} ${plexMono.variable} ${allura.variable}`}>
        {children}
      </body>
    </html>
  );
}
