import { describe, expect, it } from 'vitest';

import {
  countToVolume,
  cubicMeters,
  eurosPerTonne,
  isVoxelSizeM,
  kilogramsToTonnes,
  meters,
  squareMeters,
  tonnes,
  voxelVolume,
  volumeToMass,
} from '../src/domain/units';

describe('unità SI e tipi branded', () => {
  it('converte voxel 0,25 m in volume', () => {
    expect(voxelVolume(0.25)).toBeCloseTo(0.015625, 10);
    expect(voxelVolume(1)).toBe(1);
  });

  it('accetta solo le granularità ammesse', () => {
    expect(isVoxelSizeM(0.1)).toBe(true);
    expect(isVoxelSizeM(0.25)).toBe(true);
    expect(isVoxelSizeM(0.5)).toBe(true);
    expect(isVoxelSizeM(1)).toBe(true);
    expect(isVoxelSizeM(0.3)).toBe(false);
  });

  it('calcola massa di un cubo 4x4x4 voxel di calcestruzzo', () => {
    // 64 voxel da 0,25 m => 1 m³; densità segnaposto 2400 kg/m³ => 2,4 t
    const volume = countToVolume(64, 0.25);
    const mass = volumeToMass(volume, 2400);
    expect(volume).toBeCloseTo(1, 10);
    expect(mass).toBeCloseTo(2400, 10);
    expect(kilogramsToTonnes(mass)).toBeCloseTo(2.4, 10);
  });

  it('espone costruttori di tipi senza alterare il valore', () => {
    expect(meters(2)).toBe(2);
    expect(squareMeters(4)).toBe(4);
    expect(cubicMeters(8)).toBe(8);
    expect(tonnes(3)).toBe(3);
    expect(eurosPerTonne(120)).toBe(120);
  });
});
