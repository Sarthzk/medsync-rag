import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MedSync",
    short_name: "MedSync",
    description: "Your private health document library, with AI answers from your own reports.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FDFDFB",
    theme_color: "#1B4332",
    icons: [
      { src: "/pwa-icon?size=192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon?size=512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon?size=512&maskable=1", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
