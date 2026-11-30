declare const brand: unique symbol;

export type Branded<T, B extends string> = T & { readonly [brand]: B };

export type Meters = Branded<number, 'Meters'>;
export type CubicMeters = Branded<number, 'CubicMeters'>;
export type Tonnes = Branded<number, 'Tonnes'>;
export type Kilograms = Branded<number, 'Kilograms'>;
export type SquareMeters = Branded<number, 'SquareMeters'>;
export type EurosPerTonne = Branded<number, 'EurosPerTonne'>;
export type Euros = Branded<number, 'Euros'>;

export type VoxelSizeM = 0.1 | 0.25 | 0.5 | 1;

export const VOXEL_SIZES: readonly VoxelSizeM[] = [0.1, 0.25, 0.5, 1];

export function isVoxelSizeM(value: number): value is VoxelSizeM {
  return VOXEL_SIZES.includes(value as VoxelSizeM);
}

export function meters(value: number): Meters {
  return value as Meters;
}

export function squareMeters(value: number): SquareMeters {
  return value as SquareMeters;
}

export function cubicMeters(value: number): CubicMeters {
  return value as CubicMeters;
}

export function kilograms(value: number): Kilograms {
  return value as Kilograms;
}

export function tonnes(value: number): Tonnes {
  return value as Tonnes;
}

export function eurosPerTonne(value: number): EurosPerTonne {
  return value as EurosPerTonne;
}

export function euros(value: number): Euros {
  return value as Euros;
}

export function voxelVolume(voxelSizeM: VoxelSizeM): CubicMeters {
  return cubicMeters(voxelSizeM * voxelSizeM * voxelSizeM);
}

export function countToVolume(count: number, voxelSizeM: VoxelSizeM): CubicMeters {
  return cubicMeters(count * voxelSizeM * voxelSizeM * voxelSizeM);
}

export function volumeToMass(volume: CubicMeters, densityKgM3: number): Kilograms {
  return kilograms(volume * densityKgM3);
}

export function kilogramsToTonnes(mass: Kilograms): Tonnes {
  return tonnes(mass / 1000);
}
