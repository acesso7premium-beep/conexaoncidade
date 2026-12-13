import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { siteConfig } from "@/lib/config";
import { getLang } from "@/lib/i18n";
import "./globals.css";
import { Vlibras } from "@/components/article/vlibras";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

/**
 * TIPO BRASIL ROUNDED — tipografia oficial da Agência Brasil (EBC/Gov.br),
 * identificada tecnicamente no CSS do site (pesos 400/600/700/850, OTF).
 * Usada em TODO o texto editorial (títulos, corpo, legendas e metadados).
 */
const tipoBrasil = localFont({
  src: [
    {
      path: "../public/fonts/TipoBrasilRounded-400Regular.otf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../public/fonts/TipoBrasilRounded-600Medium.otf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../public/fonts/TipoBrasilRounded-700SemiBold.otf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../public/fonts/TipoBrasilRounded-850Bold.otf",
      weight: "850",
      style: "normal",
    },
  ],
  variable: "--font-tipo-brasil",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.defaultCity.name} e região`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  authors: [{ name: siteConfig.name }],
  // PWA (Fase 8): favicon + apple-touch-icon (iOS não lê manifest).
  icons: {
    icon: [
      { url: "/brand/favicon/32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/favicon/96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/brand/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: siteConfig.name,
    images: [
      {
        url: "/brand/social/og-default-1200x630.jpg",
        width: 1200,
        height: 630,
        alt: "Conexão na Cidade",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFC20A" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang} suppressHydrationWarning>
      <body className={`${inter.variable} ${tipoBrasil.variable} font-sans antialiased`}>
        <ThemeProvider>{children}</ThemeProvider>
      <Vlibras />
      </body>
    </html>
  );
}
