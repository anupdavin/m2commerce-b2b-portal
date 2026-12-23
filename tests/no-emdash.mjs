import fs from 'node:fs';
import path from 'node:path';

const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', '_site']);
const IGNORE_FILES = new Set(['bun.lock', 'package-lock.json']);
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.woff', '.woff2', '.ttf', '.eot',
]);

const codeDec = String(0x2014);
const codeHex = (0x2014).toString(16);
const EMDASH_CHAR = String.fromCharCode(0x2014);
const EMDASH_PATTERN = new RegExp(
  [
    EMDASH_CHAR,
    `\\\\u${codeHex}`,
    `&${'mdash'};`,
    `&#${codeDec};`,
    `&#x${codeHex};`,
  ].join('|'),
  'gi'
);

const violations = [];

function scanDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name) || IGNORE_FILES.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(fullPath);
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) continue;

    const buf = fs.readFileSync(fullPath);
    if (buf.includes(0)) continue;

    const lines = buf.toString('utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      if (EMDASH_PATTERN.test(line)) {
        violations.push(`${fullPath}:${index + 1}: ${line.trim().slice(0, 120)}`);
      }
      EMDASH_PATTERN.lastIndex = 0;
    });
  }
}

scanDir('.');

if (violations.length > 0) {
  console.error(`Found ${violations.length} emdash violation(s):`);
  for (const v of violations) {
    console.error(`  ${v}`);
  }
  process.exit(1);
}

console.log('No emdashes found.');
