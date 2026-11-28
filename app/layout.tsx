import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const outfit = localFont({ src: "./fonts/outfit_variable.ttf", variable: "--font-head", weight: "100 900" });
const jakarta = localFont({ src: "./fonts/plus_jakarta_sans_variable.ttf", variable: "--font-body", weight: "200 800" });
const grotesk = localFont({ src: "./fonts/space_grotesk_variable.ttf", variable: "--font-num", weight: "300 700" });

export const metadata: Metadata = {
  title: "Kharcha-Paani",
  description: "Say it once: expenses and splits, reviewed and saved. Hinglish, typed or spoken.",
};

export const viewport: Viewport = { themeColor: "#0E0D0C", width: "device-width", initialScale: 1, interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${outfit.variable} ${jakarta.variable} ${grotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
