import { mkdirSync, rmSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, "dist-chrome");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, "content"), { recursive: true });
mkdirSync(join(outDir, "icons"), { recursive: true });

copyFileSync(join(root, "manifest.chrome.json"), join(outDir, "manifest.json"));

const files = [
  "background.js",
  "sidebar.html",
  "sidebar_boot.js",
  "LICENSE",
  "content/styles_helper.js",
  "content/color_picker.js",
  "content/shadow_editor.js",
  "content/dom_tree.js",
  "content/annotator.js",
  "icons/icon-48.png",
  "icons/icon-96.png",
  "icons/icon-128.png",
  "icons/icon-256.png",
  "icons/icon.svg",
];

for (const rel of files) {
  copyFileSync(join(root, rel), join(outDir, rel));
}

console.log(`Built Chrome MV3 unpacked extension at: ${outDir}`);
