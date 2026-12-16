import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://jiggy-thrills.vercel.app"),
  applicationName: "Jiggy Thrills",
  appleWebApp: { capable: true, title: "Jiggy Thrills", statusBarStyle: "black-translucent" },
  title: "Jiggy Thrills · Naija party games",
  description: "Ten party games: Four in a Row, Ludo, Shape Up cards, Naija Trivia, Wahala, Ayo, Draughts and more. Play a bot, pass the phone, or send a link and play friends live.",
  openGraph: { title: "Jiggy Thrills", description: "Ten Naija party games. Send a link and play your friends live." },
};
export const viewport: Viewport = { themeColor: "#22103a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Lilita+One&family=Nunito:wght@500;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
