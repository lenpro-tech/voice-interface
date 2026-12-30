import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import MarkdownIt from "markdown-it";
import { html } from "./layout.mjs";
const root = import.meta.dirname;
export function config(lang) {
  const guide = readFileSync(resolve(root, "docs", lang + ".md"), "utf8");
  return {
    root,
    server: { proxy: { "/api/voice-table": "http://127.0.0.1:8291" } },
    preview: { proxy: { "/api/voice-table": "http://127.0.0.1:8291" } },
    build: {
      assetsInlineLimit: 0,
      outDir: "dist/" + lang,
      emptyOutDir: true,
      rollupOptions: {
        input: [
          resolve(root, "index.html"),
          resolve(root, "docs/index.html"),
          resolve(root, "server.html"),
        ],
      },
    },
    plugins: [
      {
        name: "localized-pages",
        transformIndexHtml: {
          order: "pre",
          handler(_, context) {
            return html(
              lang,
              context.filename.endsWith("/docs/index.html")
                ? new MarkdownIt().render(guide)
                : null,
              context.filename.endsWith("/server.html"),
            );
          },
        },
      },
    ],
  };
}
export default defineConfig(
  config(process.env.SITE_LANG === "en" ? "en" : "ru"),
);
