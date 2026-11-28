import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function ogImagePlugin(gameUrl?: string): Plugin {
  return {
    name: "og-image-url",
    transformIndexHtml(html) {
      let imageUrl = "./og-image.png";
      if (gameUrl) {
        try {
          const base = gameUrl.endsWith("/") ? gameUrl : `${gameUrl}/`;
          imageUrl = new URL("og-image.png", base).toString();
        } catch {
          // Keep the relative fallback if VITE_GAME_URL is malformed.
        }
      }
      return html.replaceAll("%OG_IMAGE_URL%", imageUrl);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    base: "./",
    plugins: [react(), ogImagePlugin(env.VITE_GAME_URL?.trim())],
    build: {
      target: "es2022",
    },
  };
});
