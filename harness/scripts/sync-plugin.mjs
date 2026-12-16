// Copies the Cindy plugin runtime (main.js, ghost.json, skills) into harness/plugin
// so the npm package is self-contained. In the repo the host falls back to ../paperos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, '..', 'paperos');
const dst = path.join(root, 'plugin');

function copyDir(a, b) {
  fs.mkdirSync(b, { recursive: true });
  for (const d of fs.readdirSync(a, { withFileTypes: true })) {
    if (d.name === '__pycache__') continue;
    d.isDirectory() ? copyDir(path.join(a, d.name), path.join(b, d.name)) : fs.copyFileSync(path.join(a, d.name), path.join(b, d.name));
  }
}

fs.rmSync(dst, { recursive: true, force: true });
fs.mkdirSync(dst, { recursive: true });
for (const f of ['main.js', 'ghost.json']) fs.copyFileSync(path.join(src, f), path.join(dst, f));
copyDir(path.join(src, 'skills'), path.join(dst, 'skills'));
console.log('synced plugin runtime ->', dst);
