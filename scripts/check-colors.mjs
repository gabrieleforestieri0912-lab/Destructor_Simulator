import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const root = resolve(process.cwd());
const allowed = new Set(['src/ui/theme.css', 'src/ui/theme.ts']);
const tokens = [
  { label: '#000000', pattern: /#(?:000000|000)\b/i },
  { label: '#FF8000', pattern: /#(?:ff8000|f80)\b/i },
];

function listFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      files.push(...listFiles(full));
    } else if (/\.(ts|css|js|html)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

const targets = [...listFiles(join(root, 'src')), join(root, 'index.html')];
const violations = [];

for (const file of targets) {
  const path = relative(root, file).split(sep).join('/');
  if (allowed.has(path)) continue;
  const content = readFileSync(file, 'utf8');
  for (const token of tokens) {
    if (token.pattern.test(content)) {
      violations.push(`${path}: ${token.label} non consentito fuori dai file del tema`);
    }
  }
}

for (const path of allowed) {
  const content = readFileSync(join(root, path), 'utf8');
  for (const token of tokens) {
    if (!token.pattern.test(content)) {
      violations.push(`${path}: manca la definizione di ${token.label}`);
    }
  }
}

if (violations.length > 0) {
  console.error('check:colors: palette non conforme');
  for (const violation of violations) console.error(`  - ${violation}`);
  process.exitCode = 1;
} else {
  console.log('check:colors: palette conforme (nero e arancione solo nei file del tema)');
}
