import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Runix Forge",
    short_name: "RunixForge",
    description:
      "Autonomous bare-metal systems engineering, Android automation bridge, self-healing telemetry, and AI governance console for Android Termux and Ubuntu Linux.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#000000",
    theme_color: "#020502",
    categories: ["developer tools", "utilities", "productivity"],
    icons: [
      {
        src: "/pwa-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Android Automation",
        short_name: "Automate",
        description: "Open Tasker, MacroDroid, ADB & Shizuku automation bridge",
        url: "/?tab=automation",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Termux Terminal",
        short_name: "Terminal",
        description: "Open bare-metal POSIX terminal with extra touch keys",
        url: "/?tab=terminal",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Invariants Linter",
        short_name: "Lint",
        description: "Validate scripts against POSIX and Termux invariants",
        url: "/?tab=validator",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "System Telemetry",
        short_name: "Telemetry",
        description: "Monitor Snapdragon 8 Gen 2 thermal and CPU metrics",
        url: "/?tab=telemetry",
        icons: [{ src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
    share_target: {
      action: "/",
      method: "GET",
      params: {
        title: "shared_title",
        text: "shared_text",
        url: "shared_url",
      },
    },
  };
}
