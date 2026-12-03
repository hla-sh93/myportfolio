import type { MetadataRoute } from "next";

/** Name, colours and icons for home-screen installs and browser UI. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hla Shindeah — UI/UX Designer & Front-End Developer",
    short_name: "Hla",
    description: "Portfolio of Hla Shindeah: product and web design, front-end builds, brand identity and motion.",
    start_url: "/ar",
    display: "browser",
    background_color: "#F5F8FC",
    theme_color: "#081120",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
