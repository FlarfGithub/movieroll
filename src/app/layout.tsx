import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import SessionProviderWrapper from "@/components/providers/session-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MovieRoll - Vintage Film Discovery",
  description: "Discover your next favorite film with our vintage movie recommendation engine. Spin the camera roll and get personalized movie recommendations.",
  keywords: ["MovieRoll", "movies", "film discovery", "recommendations", "vintage cinema", "movie app"],
  authors: [{ name: "MovieRoll Team" }],
  openGraph: {
    title: "MovieRoll - Vintage Film Discovery",
    description: "Discover your next favorite film with our vintage movie recommendation engine",
    url: "https://movieroll.app",
    siteName: "MovieRoll",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "MovieRoll - Vintage Film Discovery",
    description: "Discover your next favorite film with our vintage movie recommendation engine",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <SessionProviderWrapper>
          {children}
          <Toaster />
        </SessionProviderWrapper>
      </body>
    </html>
  );
}
