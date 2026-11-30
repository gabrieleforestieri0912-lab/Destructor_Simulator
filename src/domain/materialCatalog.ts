import type { EurosPerTonne } from './units';
import { eurosPerTonne } from './units';

export const CATALOG_DISCLAIMER = 'valori predefiniti, da verificare';

export interface MaterialRecord {
  readonly id: number;
  readonly name: string;
  readonly densityKgM3: number;
  readonly wasteCode: string;
  readonly recyclablePct: number;
  readonly disposalCostPerTonne: EurosPerTonne;
  readonly recoveryRevenuePerTonne: EurosPerTonne;
  readonly co2FactorKgPerTonne: number;
  readonly source: string;
}

const placeholder = (value: number): EurosPerTonne => eurosPerTonne(value);

/**
 * Valori segnaposto plausibili, non autoritativi e non normativi.
 * `wasteCode` e i costi devono essere compilati/verificati dall'operatore.
 */
export const DEFAULT_MATERIAL_CATALOG: readonly MaterialRecord[] = [
  { id: 1, name: 'Erba / terra vegetale', densityKgM3: 1600, wasteCode: '', recyclablePct: 100, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 2, name: 'Terra', densityKgM3: 1800, wasteCode: '', recyclablePct: 100, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 3, name: 'Pietra', densityKgM3: 2600, wasteCode: '', recyclablePct: 80, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 4, name: 'Calcestruzzo', densityKgM3: 2400, wasteCode: '', recyclablePct: 85, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 5, name: 'Laterizio', densityKgM3: 1800, wasteCode: '', recyclablePct: 70, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 6, name: 'Intonaco', densityKgM3: 1600, wasteCode: '', recyclablePct: 40, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 7, name: 'Legno', densityKgM3: 600, wasteCode: '', recyclablePct: 90, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 8, name: 'Vetro', densityKgM3: 2500, wasteCode: '', recyclablePct: 90, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 9, name: 'Metallo', densityKgM3: 7850, wasteCode: '', recyclablePct: 95, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 10, name: 'Copertura', densityKgM3: 2000, wasteCode: '', recyclablePct: 60, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 11, name: 'Foglie / verde', densityKgM3: 300, wasteCode: '', recyclablePct: 100, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 12, name: 'Tessuti e moquette', densityKgM3: 300, wasteCode: '', recyclablePct: 40, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 13, name: 'Asfalto', densityKgM3: 2300, wasteCode: '', recyclablePct: 70, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 14, name: 'Pannelli solari', densityKgM3: 2500, wasteCode: '', recyclablePct: 60, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
  { id: 15, name: 'Apparecchiature elettriche', densityKgM3: 2000, wasteCode: '', recyclablePct: 50, disposalCostPerTonne: placeholder(0), recoveryRevenuePerTonne: placeholder(0), co2FactorKgPerTonne: 0, source: CATALOG_DISCLAIMER },
];

/**
 * Mapping esplicito ID voxel (MAT) -> ID catalogo. 0 = aria, nessun rifiuto.
 * I materiali decorativi sono associati a categorie di rifiuto plausibili;
 * la scelta finale resta verificabile dall'operatore.
 */
export const MATERIAL_CATALOG_MAP: Readonly<Record<number, number>> = Object.freeze({
  0: 0,
  1: 1,   // GRASS
  2: 2,   // DIRT
  3: 3,   // STONE
  4: 4,   // CONCRETE
  5: 5,   // BRICK
  6: 6,   // PLASTER
  7: 7,   // WOOD
  8: 8,   // GLASS
  9: 9,   // METAL
  10: 10, // ROOF
  11: 11, // LEAVES
  12: 7,  // TRUNK -> legno
  13: 12, // CARPET -> tessuti
  14: 4,  // TILE -> calcestruzzo/ceramica
  15: 12, // FABRIC -> tessuti
  16: 9,  // DARK -> metallo
  17: 6,  // WHITE -> intonaco
  18: 12, // RED -> tessuti
  19: 12, // BLUE -> tessuti
  20: 11, // GREEN -> verde
  21: 9,  // GOLD -> metallo
  22: 13, // ASPHALT -> asfalto
  23: 15, // LAMP -> apparecchiature elettriche
  24: 12, // FABRIC_BLUE -> tessuti
  25: 12, // FABRIC_RED -> tessuti
  26: 7,  // WOOD_DARK -> legno
  27: 3,  // MARBLE -> pietra
  28: 14, // SOLAR -> pannelli solari
});

export function catalogIdForVoxel(voxelMaterialId: number): number {
  return MATERIAL_CATALOG_MAP[voxelMaterialId] ?? 0;
}

export function materialById(id: number): MaterialRecord | undefined {
  return DEFAULT_MATERIAL_CATALOG.find((m) => m.id === id);
}

export function materialForVoxel(voxelMaterialId: number): MaterialRecord | undefined {
  return materialById(catalogIdForVoxel(voxelMaterialId));
}
