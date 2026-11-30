import { describe, expect, it } from 'vitest';

import { BRAND, documentTitle } from '../src/app/brand';

describe('brand DemoPlan', () => {
  it('usa il nome provvisorio configurabile', () => {
    expect(BRAND.name).toBe('DemoPlan');
    expect(BRAND.provisional).toBe(true);
    expect(BRAND.disclaimer).toContain('provvisorio');
  });

  it('compone il titolo del documento nelle due lingue', () => {
    expect(documentTitle('it')).toBe('DemoPlan — Pianificazione demolizioni, audit rifiuti e formazione');
    expect(documentTitle('en')).toBe('DemoPlan — Demolition planning, waste audits and training');
  });
});
