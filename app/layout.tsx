import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { LangProvider } from "@/components/Lang";
import { getLang } from "@/lib/i18n-server";

const inter = Inter({ subsets: ["latin", "cyrillic", "cyrillic-ext"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "DLS · Пробный ҰБТ", template: "%s · DLS ҰБТ" },
  description: "Divergents Leadership School — пробный ҰБТ платформасы",
  icons: { icon: "/logo.png" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} className={inter.variable}>
      <body className="min-h-dvh font-sans"><LangProvider lang={lang}>{children}</LangProvider></body>
    </html>
  );
}
