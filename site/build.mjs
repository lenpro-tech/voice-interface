import { build } from "vite";
import { config } from "./vite.config.mjs";
import { sites } from "./copy.js";
import { writeFile, readFile, copyFile } from "node:fs/promises";
for (const [lang, site] of Object.entries(sites)) {
  const out = "site/dist/" + lang;
  await build({ ...config(lang), configFile: false });
  const guide = await readFile("site/docs/" + lang + ".md", "utf8");
  const agents = await readFile(
    lang === "ru" ? "AGENTS.ru.md" : "AGENTS.md",
    "utf8",
  );
  await writeFile(out + "/AGENTS.md", agents);
  await writeFile(
    out + "/llms.txt",
    `# Voice Interface

> ${site.description}

- [${site.guide}](${site.host}/docs/)
- [${site.agents}](${site.host}/AGENTS.md)
- [${site.docs} · Markdown](${site.host}/llms-full.txt)
- [GitHub](https://github.com/lenpro-tech/voice-interface)
`,
  );
  await writeFile(out + "/llms-full.txt", guide + "\n\n" + agents);
  await copyFile("LICENSE", out + "/LICENSE.txt");
  await writeFile(
    out + "/robots.txt",
    "User-agent: *\nAllow: /\nSitemap: " + site.host + "/sitemap.xml\n",
  );
  await writeFile(
    out + "/sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site.host}/</loc></url><url><loc>${site.host}/docs/</loc></url><url><loc>${site.host}/server.html</loc></url></urlset>`,
  );
}
