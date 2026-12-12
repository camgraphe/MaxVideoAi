#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['.git', 'node_modules', '.next', '.cache', 'dist', 'build']);
const VALID_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.md', '.mdx', '.json']);
const NON_CANONICAL = /https?:\/\/www\.maxvideoai\.com|http:\/\/maxvideoai\.com/gi;
const ATTRIBUTION_ROUTE = path.join(ROOT, 'app/api/analytics/openai-registration/route.ts');
const ATTRIBUTION_ORIGIN = "req.headers.get('origin') !== 'https://www.maxvideoai.com'";

let hits = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir)) {
    if (IGNORE_DIRS.has(entry)) continue;
    const absolute = path.join(dir, entry);
    const stats = fs.statSync(absolute);
    if (stats.isDirectory()) {
      walk(absolute);
    } else if (VALID_EXTENSIONS.has(path.extname(entry))) {
      inspectFile(absolute);
    }
  }
}

function inspectFile(filePath) {
  const original = fs.readFileSync(filePath, 'utf8');
  // A request origin is an exact protocol value, not an outbound link.
  // Exempt that comparison only. Keep checking links even in the same route.
  const normalize = (text) => text.replace(NON_CANONICAL, 'https://maxvideoai.com');
  const next = filePath === ATTRIBUTION_ROUTE
    ? original.split('\n').map((line) => line.trim() === ATTRIBUTION_ORIGIN ? line : normalize(line)).join('\n')
    : normalize(original);

  if (next !== original) {
    console.log(`Non-canonical link -> ${filePath}`);
    hits += 1;
    fs.writeFileSync(filePath, next, 'utf8');
  }
}

walk(ROOT);

if (hits > 0) {
  console.log(`seo-guard: ${hits} fichier(s) corrigé(s).`);
  process.exit(1);
}

console.log('seo-guard: OK (aucun lien non canonique trouvé).');
