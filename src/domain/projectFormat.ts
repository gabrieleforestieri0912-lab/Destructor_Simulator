/**
 * Formato progetto binario `.demoplan`, versionato e con CRC.
 * Il corpo è codificato a run-length (materiale: u8, conteggio: u16 LE).
 * Nessuna dipendenza dal DOM: può essere usato in worker e nei test.
 */

const MAGIC = 'DEMOPLN1';
const FORMAT_VERSION = 1;
const METADATA_FORMAT_VERSION = 2;
const HEADER_BYTES = 40;
const CRC_BYTES = 4;
const RUN_BYTES = 3;
const MAX_RUN = 0xffff;
const MAX_METADATA_BYTES = 64 * 1024;
const MAX_PROJECT_NAME_LENGTH = 120;
const MAX_DESIGN_LEVEL_M = 10000;
const ALLOWED_VOXEL_MM: readonly number[] = Object.freeze([100, 250, 500, 1000]);

export interface ProjectGrid {
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly chunk: number;
  readonly voxelSizeM: number;
}

export interface ProjectArea {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export interface ProjectHeader {
  readonly version: number;
  readonly grid: ProjectGrid;
  readonly groundLevel: number;
  readonly target: ProjectArea;
  readonly voxelCount: number;
  readonly metadata: ProjectMetadata | null;
}

/** Dati professionali salvati accanto ai voxel; assenti nei file v1. */
export interface ProjectMetadata {
  readonly projectName: string;
  readonly designLevelM: number;
}

export interface ProjectFile {
  readonly header: ProjectHeader;
  readonly data: Uint8Array;
}

export type DecodeErrorCode =
  | 'too-short'
  | 'bad-magic'
  | 'unsupported-version'
  | 'invalid-grid'
  | 'invalid-voxel-size'
  | 'invalid-target'
  | 'size-mismatch'
  | 'invalid-rle'
  | 'invalid-metadata'
  | 'crc-mismatch';

export const DECODE_ERROR_MESSAGES: Readonly<Record<DecodeErrorCode, string>> = Object.freeze({
  'too-short': 'FILE TROPO BREVE',
  'bad-magic': 'FORMATO PROGETTO NON VALIDO',
  'unsupported-version': 'VERSIONE PROGETTO NON SUPPORTATA',
  'invalid-grid': 'GRIGLIA PROGETTO NON VALIDA',
  'invalid-voxel-size': 'DIMENSIONE VOXEL NON VALIDA',
  'invalid-target': 'AREA DI LAVORO NON VALIDA',
  'size-mismatch': 'DIMENSIONI PROGETTO NON VALIDE',
  'invalid-rle': 'DATI VOXEL NON VALIDI',
  'invalid-metadata': 'METADATI PROGETTO NON VALIDI',
  'crc-mismatch': 'FILE PROGETTO DANNEGGIATO',
});

export type DecodeResult =
  | { readonly ok: true; readonly project: ProjectFile }
  | { readonly ok: false; readonly error: DecodeErrorCode };

export interface EncodeOptions {
  readonly grid: ProjectGrid;
  readonly groundLevel: number;
  readonly target: ProjectArea;
  /** Se presente, il file usa la versione 2 con metadati professionali. */
  readonly metadata?: ProjectMetadata;
}

class ByteWriter {
  private bytes = new Uint8Array(1024);
  private length = 0;
  private view = new DataView(this.bytes.buffer);

  private ensure(extra: number): void {
    if (this.length + extra <= this.bytes.length) return;
    let capacity = this.bytes.length * 2;
    while (capacity < this.length + extra) capacity *= 2;
    const next = new Uint8Array(capacity);
    next.set(this.bytes.subarray(0, this.length));
    this.bytes = next;
    this.view = new DataView(next.buffer);
  }

  u8(value: number): void {
    this.ensure(1);
    this.view.setUint8(this.length, value);
    this.length += 1;
  }

  u16(value: number): void {
    this.ensure(2);
    this.view.setUint16(this.length, value, true);
    this.length += 2;
  }

  u32(value: number): void {
    this.ensure(4);
    this.view.setUint32(this.length, value, true);
    this.length += 4;
  }

  ascii(value: string): void {
    this.ensure(value.length);
    for (let i = 0; i < value.length; i++) {
      this.view.setUint8(this.length + i, value.charCodeAt(i));
    }
    this.length += value.length;
  }

  raw(value: Uint8Array): void {
    this.ensure(value.length);
    this.bytes.set(value, this.length);
    this.length += value.length;
  }

  toUint8Array(): Uint8Array {
    return this.bytes.slice(0, this.length);
  }
}

let crcTable: Uint32Array | null = null;

function getCrcTable(): Uint32Array {
  if (crcTable !== null) return crcTable;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }
  crcTable = table;
  return table;
}

/** CRC-32 IEEE, usato per rilevare file troncati o danneggiati. */
export function crc32(bytes: Uint8Array): number {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (table[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function requireU16(value: number, field: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
    throw new RangeError(`${field} fuori intervallo`);
  }
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

function normalizeMetadata(metadata: ProjectMetadata): ProjectMetadata {
  const projectName = metadata.projectName.trim();
  if (projectName.length === 0 || projectName.length > MAX_PROJECT_NAME_LENGTH) {
    throw new RangeError('nome progetto non valido');
  }
  if (hasControlChars(projectName)) {
    throw new RangeError('nome progetto non valido');
  }
  if (
    !Number.isFinite(metadata.designLevelM) ||
    metadata.designLevelM < 0 ||
    metadata.designLevelM > MAX_DESIGN_LEVEL_M
  ) {
    throw new RangeError('quota di progetto non valida');
  }
  return { projectName, designLevelM: metadata.designLevelM };
}

function metadataBytesFor(metadata: ProjectMetadata | undefined): Uint8Array {
  if (metadata === undefined) return new Uint8Array(0);
  const normalized = normalizeMetadata(metadata);
  const bytes = new TextEncoder().encode(JSON.stringify(normalized));
  if (bytes.length > MAX_METADATA_BYTES) throw new RangeError('metadati progetto troppo estesi');
  return bytes;
}

/** Codifica i voxel in un file `.demoplan`. Lancia solo errori di validazione. */
export function encodeProject(data: Uint8Array, options: EncodeOptions): Uint8Array<ArrayBuffer> {
  const { grid, target } = options;
  requireU16(grid.sx, 'griglia.sx');
  requireU16(grid.sy, 'griglia.sy');
  requireU16(grid.sz, 'griglia.sz');
  requireU16(grid.chunk, 'griglia.chunk');
  requireU16(options.groundLevel, 'groundLevel');
  requireU16(target.x0, 'target.x0');
  requireU16(target.x1, 'target.x1');
  requireU16(target.z0, 'target.z0');
  requireU16(target.z1, 'target.z1');

  const voxelSizeMm = Math.round(grid.voxelSizeM * 1000);
  if (!ALLOWED_VOXEL_MM.some((allowed) => allowed === voxelSizeMm)) {
    throw new RangeError('dimensione voxel non ammessa');
  }
  if (target.x0 > target.x1 || target.z0 > target.z1 || target.x1 >= grid.sx || target.z1 >= grid.sz) {
    throw new RangeError('area di lavoro non valida');
  }
  const expected = grid.sx * grid.sy * grid.sz;
  if (data.length !== expected) {
    throw new RangeError('numero di voxel non coerente con la griglia');
  }
  const metadataBytes = metadataBytesFor(options.metadata);
  const version = metadataBytes.length === 0 ? FORMAT_VERSION : METADATA_FORMAT_VERSION;

  const writer = new ByteWriter();
  writer.ascii(MAGIC);
  writer.u16(version);
  writer.u16(0); // flag riservati
  writer.u16(grid.sx);
  writer.u16(grid.sy);
  writer.u16(grid.sz);
  writer.u16(grid.chunk);
  writer.u16(voxelSizeMm);
  writer.u16(options.groundLevel);
  writer.u16(target.x0);
  writer.u16(target.x1);
  writer.u16(target.z0);
  writer.u16(target.z1);
  writer.u32(data.length);
  writer.u32(metadataBytes.length);
  writer.raw(metadataBytes);

  let index = 0;
  while (index < data.length) {
    const material = data[index] ?? 0;
    let run = 1;
    while (
      index + run < data.length &&
      run < MAX_RUN &&
      (data[index + run] ?? 0) === material
    ) {
      run += 1;
    }
    writer.u8(material);
    writer.u16(run);
    index += run;
  }

  const withoutCrc = writer.toUint8Array();
  const checksum = crc32(withoutCrc.subarray(HEADER_BYTES));
  const file = new Uint8Array(withoutCrc.length + CRC_BYTES);
  file.set(withoutCrc);
  new DataView(file.buffer).setUint32(withoutCrc.length, checksum, true);
  return file;
}

/** Rileva il formato binario senza decodificarlo: serve a scegliere tra .demoplan e JSON legacy. */
export function isProjectFile(bytes: Uint8Array): boolean {
  if (bytes.length < MAGIC.length) return false;
  for (let i = 0; i < MAGIC.length; i++) {
    if ((bytes[i] ?? 0) !== MAGIC.charCodeAt(i)) return false;
  }
  return true;
}

function failure(error: DecodeErrorCode): DecodeResult {
  return { ok: false, error };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function decodeMetadata(bytes: Uint8Array): ProjectMetadata | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const projectName = parsed.projectName;
  const designLevelM = parsed.designLevelM;
  if (
    typeof projectName !== 'string' ||
    projectName.length === 0 ||
    projectName.length > MAX_PROJECT_NAME_LENGTH ||
    hasControlChars(projectName) ||
    typeof designLevelM !== 'number' ||
    !Number.isFinite(designLevelM) ||
    designLevelM < 0 ||
    designLevelM > MAX_DESIGN_LEVEL_M
  ) {
    return null;
  }
  return { projectName, designLevelM };
}

/** Decodifica e valida un file `.demoplan`. Non lancia eccezioni sui dati utente. */
export function decodeProject(bytes: Uint8Array): DecodeResult {
  if (bytes.length < HEADER_BYTES + CRC_BYTES) return failure('too-short');
  if (!isProjectFile(bytes)) return failure('bad-magic');

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint16(8, true);
  if (version !== FORMAT_VERSION && version !== METADATA_FORMAT_VERSION) {
    return failure('unsupported-version');
  }

  const sx = view.getUint16(12, true);
  const sy = view.getUint16(14, true);
  const sz = view.getUint16(16, true);
  const chunk = view.getUint16(18, true);
  const voxelSizeMm = view.getUint16(20, true);
  const groundLevel = view.getUint16(22, true);
  const x0 = view.getUint16(24, true);
  const x1 = view.getUint16(26, true);
  const z0 = view.getUint16(28, true);
  const z1 = view.getUint16(30, true);
  const voxelCount = view.getUint32(32, true);
  const metadataLength = view.getUint32(36, true);

  if (sx === 0 || sy === 0 || sz === 0 || chunk === 0) return failure('invalid-grid');
  if (!ALLOWED_VOXEL_MM.some((allowed) => allowed === voxelSizeMm)) return failure('invalid-voxel-size');
  if (x0 > x1 || z0 > z1 || x1 >= sx || z1 >= sz) return failure('invalid-target');
  if (voxelCount !== sx * sy * sz) return failure('size-mismatch');

  const bodyEnd = bytes.length - CRC_BYTES;
  const bodyStart = HEADER_BYTES + metadataLength;
  if (
    (version === FORMAT_VERSION && metadataLength !== 0) ||
    metadataLength > MAX_METADATA_BYTES ||
    bodyStart > bodyEnd
  ) {
    return failure('invalid-metadata');
  }

  const storedCrc = view.getUint32(bodyEnd, true);
  if (crc32(bytes.subarray(HEADER_BYTES, bodyEnd)) !== storedCrc) return failure('crc-mismatch');

  const metadata = version === METADATA_FORMAT_VERSION
    ? decodeMetadata(bytes.subarray(HEADER_BYTES, bodyStart))
    : null;
  if (version === METADATA_FORMAT_VERSION && metadata === null) return failure('invalid-metadata');

  const data = new Uint8Array(voxelCount);
  let written = 0;
  let cursor = bodyStart;
  while (cursor < bodyEnd) {
    if (cursor + RUN_BYTES > bodyEnd) return failure('invalid-rle');
    const material = bytes[cursor] ?? 0;
    const run = view.getUint16(cursor + 1, true);
    if (run === 0 || written + run > voxelCount) return failure('invalid-rle');
    data.fill(material, written, written + run);
    written += run;
    cursor += RUN_BYTES;
  }
  if (written !== voxelCount) return failure('invalid-rle');

  return {
    ok: true,
    project: {
      header: {
        version,
        grid: { sx, sy, sz, chunk, voxelSizeM: voxelSizeMm / 1000 },
        groundLevel,
        target: { x0, x1, z0, z1 },
        voxelCount,
        metadata,
      },
      data,
    },
  };
}

/** Messaggio italiano per un errore di decodifica. */
export function describeDecodeError(error: DecodeErrorCode): string {
  return DECODE_ERROR_MESSAGES[error];
}
