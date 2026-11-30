import { describe, expect, it } from 'vitest';

import {
  CATALOG_DISCLAIMER,
  DEFAULT_MATERIAL_CATALOG,
  MATERIAL_CATALOG_MAP,
  catalogIdForVoxel,
  materialById,
  materialForVoxel,
} from '../src/domain/materialCatalog';
import { MAT } from '../src/world/materials';

describe('catalogo materiali', () => {
  it('usa valori segnaposto marcati e non dati normativi', () => {
    for (const record of DEFAULT_MATERIAL_CATALOG) {
      expect(record.name.length).toBeGreaterThan(0);
      expect(record.densityKgM3).toBeGreaterThan(0);
      expect(record.recyclablePct).toBeGreaterThanOrEqual(0);
      expect(record.recyclablePct).toBeLessThanOrEqual(100);
      expect(record.wasteCode).toBe('');
      expect(record.source).toBe(CATALOG_DISCLAIMER);
      expect(record.disposalCostPerTonne).toBe(0);
      expect(record.recoveryRevenuePerTonne).toBe(0);
      expect(record.co2FactorKgPerTonne).toBe(0);
    }
  });

  it('mappa in modo esplicito ogni ID voxel a una categoria', () => {
    const voxelIds: number[] = Object.values(MAT).filter((value) => typeof value === 'number');

    for (const voxelId of voxelIds) {
      const catalogId = MATERIAL_CATALOG_MAP[voxelId];
      expect(catalogId).toBeDefined();
      if (voxelId === MAT.AIR) {
        expect(catalogId).toBe(0);
      } else {
        expect(catalogId ?? 0).toBeGreaterThan(0);
        expect(materialById(catalogId ?? -1)).toBeDefined();
      }
    }
  });

  it('associa i materiali principali alle categorie attese', () => {
    expect(catalogIdForVoxel(MAT.CONCRETE)).toBe(4);
    expect(catalogIdForVoxel(MAT.BRICK)).toBe(5);
    expect(catalogIdForVoxel(MAT.WOOD)).toBe(7);
    expect(catalogIdForVoxel(MAT.GLASS)).toBe(8);
    expect(catalogIdForVoxel(MAT.METAL)).toBe(9);
    expect(materialForVoxel(MAT.CONCRETE)?.name).toBe('Calcestruzzo');
  });

  it('associa i materiali decorativi a categorie di rifiuto', () => {
    expect(catalogIdForVoxel(MAT.CARPET)).toBe(12);
    expect(catalogIdForVoxel(MAT.FABRIC)).toBe(12);
    expect(catalogIdForVoxel(MAT.LAMP)).toBe(15);
    expect(catalogIdForVoxel(MAT.SOLAR)).toBe(14);
    expect(materialForVoxel(MAT.TRUNK)?.name).toBe('Legno');
  });

  it('restituisce nessuna categoria per ID sconosciuto', () => {
    expect(catalogIdForVoxel(999)).toBe(0);
    expect(materialForVoxel(999)).toBeUndefined();
  });
});
