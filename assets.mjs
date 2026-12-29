#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const base =
  "https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/";
const files = {
  "web/tinyasr.wasm":
    "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7",
  "models/en-ru-uk.tzf.gz":
    "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53",
  "models/silero_vad.onnx.gz":
    "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13",
};
const directory = process.argv[2] ?? "public/asr";
await mkdir(directory, { recursive: true });
for (const [path, hash] of Object.entries(files)) {
  const response = await fetch(base + path);
  if (!response.ok) throw Error(path + " HTTP " + response.status);
  const data = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(data).digest("hex") !== hash)
    throw Error("SHA256 mismatch: " + path);
  await writeFile(directory + "/" + path.split("/").pop(), data);
}
