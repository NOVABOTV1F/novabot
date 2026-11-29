import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "sad_ai • by Sudio_sad",
  description: "Professional AI Assistant with music & 30 slots",
  themeColor: "#0D0D0D",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="dark">
      <body className={`${inter.className} antialiased bg-background text-white`}>
        {children}
      </body>
    </html>
  );
}
