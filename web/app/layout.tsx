import type { Metadata } from "next";
import { Space_Grotesk, Space_Mono } from "next/font/google";
import "./dashboard.css";

export const metadata: Metadata = {
  title: "Festival Scavenger Hunt",
};

const sans = Space_Grotesk({ subsets: ["latin"], variable: "--font-sans" });
const mono = Space_Mono({ subsets: ["latin"], weight: "400", variable: "--font-mono" });

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
