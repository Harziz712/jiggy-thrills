import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jiggy Thrills",
    short_name: "Jiggy Thrills",
    description: "Ten Naija party games. Play a bot, pass the phone, or send a link and play friends live.",
    start_url: "/",
    display: "standalone",
    background_color: "#1d0d33",
    theme_color: "#22103a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
