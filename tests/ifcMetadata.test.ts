import { describe, expect, it } from 'vitest';

import { ifcMetadataToText, parseIfcMetadata } from '../src/import/ifcMetadata';

describe('metadati IFC', () => {
  const sample = `
#1=IFCPROJECT('123',$,'Progetto Test',$,$,$,$,$,$);
#2=IFCSITE('456',$,'Sito A',$,$,#3,$,$,.ELEMENT.,$);
#3=IFCBUILDING('789',$,'Edificio 1',$,$,#4,$,$,.ELEMENT.,$,$,$);
#4=IFCWALL('a',$,'Muro 1',$,$,#5,#6,$,$);
#5=IFCWALL('b',$,'Muro 2',$,$,#6,#7,$,$);
#6=IFCSLAB('c',$,'Solaio 1',$,$,#7,#8,$,$);
#7=IFCCOLUMN('d',$,'Colonna 1',$,$,#8,#9,$,$);
#8=IFCBEAM('e',$,'Trave 1',$,$,#9,#10,$,$);
`;

  it('conta le entità per tipo', () => {
    const metadata = parseIfcMetadata(sample, 'test.ifc');
    expect(metadata.totalEntities).toBe(8);
    expect(metadata.entityCounts.find((e) => e.type === 'IFCWALL')?.count).toBe(2);
    expect(metadata.entityCounts.find((e) => e.type === 'IFCSLAB')?.count).toBe(1);
  });

  it('estrae nomi di progetto, sito ed edificio', () => {
    const metadata = parseIfcMetadata(sample, 'test.ifc');
    expect(metadata.projectNames).toEqual(['Progetto Test']);
    expect(metadata.siteNames).toEqual(['Sito A']);
    expect(metadata.buildingNames).toEqual(['Edificio 1']);
  });

  it('gestisce entità multilinea', () => {
    const text = `#1=IFCPROJECT('x',$,'Progetto Multi',\n$,$,$,$,$,$);\n`;
    const metadata = parseIfcMetadata(text, 'multi.ifc');
    expect(metadata.projectNames).toEqual(['Progetto Multi']);
  });

  it('produce un riepilogo testuale', () => {
    const metadata = parseIfcMetadata(sample, 'test.ifc');
    const text = ifcMetadataToText(metadata);
    expect(text).toContain('File: test.ifc');
    expect(text).toContain('Entità totali: 8');
    expect(text).toContain('IFCWALL: 2');
  });
});
