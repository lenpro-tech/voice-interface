import { readFile, readdir, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { sites } from "./copy.js";
import assert from "node:assert/strict";

const live = process.argv.includes("--live");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function files(dir) {
  const paths = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = dir + "/" + entry.name;
    if (entry.isDirectory()) paths.push(...(await files(path)));
    else paths.push(path);
  }
  return paths;
}
for (const [lang, site] of Object.entries(sites)) {
  const dir = "site/dist/" + lang;
  const paths = await files(dir);
  for (const file of [
    "index.html",
    "docs/index.html",
    "server.html",
    "AGENTS.md",
    "llms.txt",
    "llms-full.txt",
    "asr/tinyasr.wasm",
    "asr/en-ru-uk.tzf.gz",
    "asr/silero_vad.onnx.gz",
  ])
    await stat(dir + "/" + file);
  for (const path of paths) {
    const local = await readFile(path);
    const name = path.slice(dir.length);
    if (name.endsWith(".html")) {
      const html = local.toString();
      assert.ok(html.includes('lang="' + lang + '"'));
      assert.ok(html.includes(site.host));
      for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
        await stat(dir + link + (link.endsWith("/") ? "index.html" : ""));
      }
    }
    if (live) {
      const url = site.host + name.replace(/index\.html$/, "");
      const response = await fetch(url, {
        signal: AbortSignal.timeout(60000),
        headers: { "Cache-Control": "no-cache" },
      });
      assert.equal(response.status, 200, url);
      const mime = response.headers.get("content-type");
      if (name.endsWith(".html")) assert.match(mime, /text\/html/, url);
      if (name.endsWith(".js")) assert.match(mime, /javascript/, url);
      if (name.endsWith(".css")) assert.match(mime, /text\/css/, url);
      if (name.endsWith(".wasm")) assert.match(mime, /application\/wasm/, url);
      assert.equal(
        hash(Buffer.from(await response.arrayBuffer())),
        hash(local),
        url,
      );
    }
  }
  if (live) {
    const api = site.host + "/api/voice-table/";
    const metadata = await fetch(api + "metadata?lang=" + lang);
    assert.equal(metadata.status, 200);
    const description = await metadata.json();
    assert.equal(description.language, lang);
    const search = description.columns.find((c) => c.searchable);
    const response = await fetch(api + "search?lang=" + lang, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        search: search.example,
        sort: { id: "price", direction: "desc" },
        page: 2,
        pageSize: 6,
      }),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.total, 20);
    assert.equal(result.rows.length, 6);
    assert.ok(
      result.rows.every(
        (row, i) => !i || row.price <= result.rows[i - 1].price,
      ),
    );
  }
  console.log(
    lang,
    paths.length,
    "files verified",
    live ? "on " + site.host : "locally",
  );
}
