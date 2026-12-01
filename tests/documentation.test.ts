import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const DOCS_DIR = join(ROOT, 'docs');

function readMarkdown(): { readonly name: string; readonly text: string }[] {
  const files = readdirSync(DOCS_DIR).filter((name) => name.endsWith('.md'));
  const documents = files.map((name) => ({
    name: `docs/${name}`,
    text: readFileSync(join(DOCS_DIR, name), 'utf8'),
  }));
  documents.push({ name: 'README.md', text: readFileSync(join(ROOT, 'README.md'), 'utf8') });
  documents.push({ name: 'CHANGELOG.md', text: readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8') });
  return documents;
}

describe('documentazione', () => {
  it('non contiene sequenze di a capo codificate per errore', () => {
    const offenders = readMarkdown()
      .filter((document) => document.text.includes('\\n'))
      .map((document) => document.name);
    expect(offenders).toEqual([]);
  });

  it('il README usa terminologia professionale', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    expect(readme).not.toMatch(/\bgame\b/i);
    expect(readme).not.toMatch(/gioc/i);
    expect(readme).not.toMatch(/videogioc/i);
  });
});
