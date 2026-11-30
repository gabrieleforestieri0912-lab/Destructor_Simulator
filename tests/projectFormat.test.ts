import { describe, expect, it } from 'vitest';

import {
  crc32,
  decodeProject,
  describeDecodeError,
  encodeProject,
  isProjectFile,
  type DecodeResult,
  type EncodeOptions,
} from '../src/domain/projectFormat';

const options: EncodeOptions = {
  grid: { sx: 4, sy: 2, sz: 3, chunk: 16, voxelSizeM: 0.25 },
  groundLevel: 1,
  target: { x0: 1, x1: 3, z0: 0, z1: 2 },
};

function sampleData(): Uint8Array {
  const data = new Uint8Array(options.grid.sx * options.grid.sy * options.grid.sz);
  for (let i = 0; i < data.length; i++) {
    data[i] = i % 5 === 0 ? 4 : i % 3 === 0 ? 9 : 0;
  }
  return data;
}

function withCrc(bytes: Uint8Array): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  view.setUint32(bytes.length - 4, crc32(bytes.subarray(40, bytes.length - 4)), true);
  return bytes;
}

describe('formato progetto .demoplan', () => {
  it('usa il vettore CRC-32 di riferimento', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('fa il round-trip dei voxel e dell\'header', () => {
    const data = sampleData();
    const file = encodeProject(data, options);
    expect(isProjectFile(file)).toBe(true);

    const result = decodeProject(file);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.project.header.version).toBe(1);
    expect(result.project.header.grid).toEqual(options.grid);
    expect(result.project.header.groundLevel).toBe(1);
    expect(result.project.header.target).toEqual(options.target);
    expect(result.project.header.voxelCount).toBe(data.length);
    expect(result.project.header.metadata).toBeNull();
    expect(Array.from(result.project.data)).toEqual(Array.from(data));
  });

  it('salva e rilegge i metadati professionali in versione 2', () => {
    const data = sampleData();
    const metadata = { projectName: 'Cantiere È Nord', designLevelM: 1.5 };
    const file = encodeProject(data, { ...options, metadata });
    const result = decodeProject(file);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.project.header.version).toBe(2);
    expect(result.project.header.metadata).toEqual(metadata);
    expect(Array.from(result.project.data)).toEqual(Array.from(data));

    const metadataLength = new DataView(file.buffer, file.byteOffset, file.byteLength).getUint32(36, true);
    const expectedJson = JSON.stringify(metadata);
    expect(metadataLength).toBe(new TextEncoder().encode(expectedJson).length);
  });

  it('comprime lunghe sequenze con RLE', () => {
    const data = new Uint8Array(options.grid.sx * options.grid.sy * options.grid.sz);
    data.fill(7);
    const file = encodeProject(data, options);
    expect(file.length).toBe(40 + 3 + 4);
  });

  it('rifiuta un file troppo breve o con magic errato', () => {
    expect(decodeProject(new Uint8Array(10))).toEqual({ ok: false, error: 'too-short' });
    const file = encodeProject(sampleData(), options);
    const broken = file.slice();
    broken[0] = 0x58;
    expect(decodeProject(broken)).toEqual({ ok: false, error: 'bad-magic' });
    expect(isProjectFile(broken)).toBe(false);
  });

  it('rifiuta versione, griglia e area di lavoro non valide', () => {
    const base = encodeProject(sampleData(), options);
    const version = base.slice();
    new DataView(version.buffer).setUint16(8, 3, true);
    expect(decodeProject(version)).toEqual({ ok: false, error: 'unsupported-version' });

    const grid = base.slice();
    new DataView(grid.buffer).setUint16(14, 3, true);
    expect(decodeProject(grid)).toEqual({ ok: false, error: 'size-mismatch' });

    const target = base.slice();
    new DataView(target.buffer).setUint16(26, 9, true);
    expect(decodeProject(withCrc(target))).toEqual({ ok: false, error: 'invalid-target' });
  });

  it('rifiuta metadati non validi senza lanciare eccezioni', () => {
    const withMetadata = encodeProject(sampleData(), {
      ...options,
      metadata: { projectName: 'Cantiere Nord', designLevelM: 0.5 },
    });
    const view = new DataView(withMetadata.buffer, withMetadata.byteOffset, withMetadata.byteLength);
    const bodyStart = 40 + view.getUint32(36, true);

    const broken = withMetadata.slice();
    broken.fill(0x20, 40, bodyStart);
    broken[40] = 0x7b;
    new DataView(broken.buffer).setUint32(broken.length - 4, crc32(broken.subarray(40, broken.length - 4)), true);
    expect(decodeProject(broken)).toEqual({ ok: false, error: 'invalid-metadata' });

    const tooLong = withMetadata.slice();
    new DataView(tooLong.buffer).setUint32(36, 100000, true);
    expect(decodeProject(tooLong)).toEqual({ ok: false, error: 'invalid-metadata' });

    const truncated = withMetadata.slice();
    new DataView(truncated.buffer).setUint32(36, truncated.length, true);
    expect(decodeProject(truncated)).toEqual({ ok: false, error: 'invalid-metadata' });

    const legacyWithMetadata = encodeProject(sampleData(), options).slice();
    new DataView(legacyWithMetadata.buffer).setUint32(36, 4, true);
    expect(decodeProject(legacyWithMetadata)).toEqual({ ok: false, error: 'invalid-metadata' });
  });

  it('valida nome e quota di progetto in scrittura', () => {
    expect(() =>
      encodeProject(sampleData(), { ...options, metadata: { projectName: '   ', designLevelM: 0 } }),
    ).toThrow(/nome progetto/);
    expect(() =>
      encodeProject(sampleData(), {
        ...options,
        metadata: { projectName: 'Cantiere', designLevelM: Number.NaN },
      }),
    ).toThrow(/quota di progetto/);
    expect(() =>
      encodeProject(sampleData(), {
        ...options,
        metadata: { projectName: 'Cantiere', designLevelM: -1 },
      }),
    ).toThrow(/quota di progetto/);
  });

  it('rileva la CRC e le corse RLE non valide', () => {
    const base = encodeProject(sampleData(), options);
    const damaged = base.slice();
    damaged[45] = (damaged[45] ?? 0) ^ 0xff;
    expect(decodeProject(damaged)).toEqual({ ok: false, error: 'crc-mismatch' });

    const badRun = base.slice();
    new DataView(badRun.buffer).setUint16(41, 0, true);
    withCrc(badRun);
    expect(decodeProject(badRun)).toEqual({ ok: false, error: 'invalid-rle' });
  });

  it('valida i parametri in fase di codifica', () => {
    expect(() => encodeProject(new Uint8Array(5), options)).toThrow(/coerente/);
    expect(() =>
      encodeProject(sampleData(), {
        ...options,
        grid: { ...options.grid, voxelSizeM: 0.3 },
      }),
    ).toThrow(/voxel/);
  });

  it('fornisce messaggi italiani per gli errori', () => {
    const result: DecodeResult = { ok: false, error: 'crc-mismatch' };
    if (result.ok) throw new Error('risultato inatteso');
    expect(describeDecodeError(result.error)).toBe('FILE PROGETTO DANNEGGIATO');
  });
});
