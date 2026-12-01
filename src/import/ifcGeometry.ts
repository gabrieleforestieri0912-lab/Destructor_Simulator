export interface IfcMesh {
  readonly vertices: readonly [number, number, number][];
  readonly triangles: readonly [number, number, number][];
}

export interface IfcGeometry {
  readonly mesh: IfcMesh;
  /** Numero di solidi estrusi riconosciuti. */
  readonly solids: number;
  /** Numero di facce B-rep riconosciute. */
  readonly faces: number;
}

type Vec3 = [number, number, number];
type Vec2 = [number, number];

type Mat4 = readonly [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

interface StepEntity {
  readonly type: string;
  readonly args: string;
}

interface Profile {
  readonly loops: readonly (readonly Vec2[])[];
}

interface Counters {
  solids: number;
  faces: number;
}

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const CIRCLE_SEGMENTS = 32;
const MAX_DEPTH = 12;
const EPSILON = 1e-9;

const REF_PATTERN = /^#(\d+)$/;

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

function isTypeChar(char: string): boolean {
  return (char >= 'A' && char <= 'Z') || isDigit(char) || char === '_';
}

function isWhitespace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r';
}

/** Rimuove i commenti di blocco STEP, che possono contenere parentesi. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ');
}

function findClosingParen(text: string, openIndex: number): number {
  let depth = 0;
  let inString = false;
  for (let i = openIndex; i < text.length; i++) {
    const char = text.charAt(i);
    if (inString) {
      if (char === "'") {
        if (text.charAt(i + 1) === "'") i++;
        else inString = false;
      }
      continue;
    }
    if (char === "'") inString = true;
    else if (char === '(') depth++;
    else if (char === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseStepEntities(text: string): Map<number, StepEntity> {
  const entities = new Map<number, StepEntity>();
  const source = stripComments(text);
  let index = 0;

  while (index < source.length) {
    const hash = source.indexOf('#', index);
    if (hash < 0) break;
    let cursor = hash + 1;
    while (cursor < source.length && isDigit(source.charAt(cursor))) cursor++;
    if (cursor === hash + 1) {
      index = hash + 1;
      continue;
    }
    const id = Number(source.slice(hash + 1, cursor));
    while (cursor < source.length && isWhitespace(source.charAt(cursor))) cursor++;
    if (source.charAt(cursor) !== '=') {
      index = cursor;
      continue;
    }
    cursor++;
    while (cursor < source.length && isWhitespace(source.charAt(cursor))) cursor++;
    const typeStart = cursor;
    while (cursor < source.length && isTypeChar(source.charAt(cursor))) cursor++;
    const type = source.slice(typeStart, cursor);
    if (type.length === 0) {
      index = cursor;
      continue;
    }
    while (cursor < source.length && isWhitespace(source.charAt(cursor))) cursor++;
    if (source.charAt(cursor) !== '(') {
      index = cursor;
      continue;
    }
    const close = findClosingParen(source, cursor);
    if (close < 0) break;
    entities.set(id, { type, args: source.slice(cursor + 1, close) });
    index = close + 1;
  }

  return entities;
}

function splitTopLevel(text: string): string[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) return [];
  const parts: string[] = [];
  let depth = 0;
  let inString = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    if (inString) {
      if (char === "'") {
        if (text.charAt(i + 1) === "'") i++;
        else inString = false;
      }
      continue;
    }
    if (char === "'") inString = true;
    else if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (char === ',' && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

function refOf(token: string | undefined): number | null {
  if (token === undefined) return null;
  const match = REF_PATTERN.exec(token.trim());
  if (match === null || match[1] === undefined) return null;
  return Number(match[1]);
}

function numberOf(token: string | undefined): number | null {
  if (token === undefined) return null;
  const trimmed = token.trim();
  if (trimmed.length === 0 || trimmed === '$' || trimmed === '*') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function tuple(token: string | undefined): string[] {
  if (token === undefined) return [];
  const trimmed = token.trim();
  if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return [];
  return splitTopLevel(trimmed.slice(1, -1));
}

function listOfRefs(token: string | undefined): number[] {
  const refs: number[] = [];
  for (const entry of tuple(token)) {
    const ref = refOf(entry);
    if (ref !== null) refs.push(ref);
  }
  return refs;
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function scale(a: Vec3, factor: number): Vec3 {
  return [a[0] * factor, a[1] * factor, a[2] * factor];
}

function lengthOf(a: Vec3): number {
  return Math.sqrt(dot(a, a));
}

function normalize(a: Vec3): Vec3 {
  const length = lengthOf(a);
  if (length < EPSILON) return [0, 0, 0];
  return scale(a, 1 / length);
}

function perpendicular(a: Vec3): Vec3 {
  const reference: Vec3 = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  return normalize(cross(a, reference));
}

function basisMatrix(origin: Vec3, axis: Vec3, reference: Vec3): Mat4 {
  let z = normalize(axis);
  if (lengthOf(z) < EPSILON) z = [0, 0, 1];
  let x = subtract(reference, scale(z, dot(reference, z)));
  if (lengthOf(x) < EPSILON) x = perpendicular(z);
  x = normalize(x);
  const y = cross(z, x);
  return [
    x[0], y[0], z[0], origin[0],
    x[1], y[1], z[1], origin[1],
    x[2], y[2], z[2], origin[2],
    0, 0, 0, 1,
  ];
}

function multiply(a: Mat4, b: Mat4): Mat4 {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const b00 = b[0], b01 = b[1], b02 = b[2], b03 = b[3];
  const b10 = b[4], b11 = b[5], b12 = b[6], b13 = b[7];
  const b20 = b[8], b21 = b[9], b22 = b[10], b23 = b[11];
  const b30 = b[12], b31 = b[13], b32 = b[14], b33 = b[15];
  return [
    a00 * b00 + a01 * b10 + a02 * b20 + a03 * b30,
    a00 * b01 + a01 * b11 + a02 * b21 + a03 * b31,
    a00 * b02 + a01 * b12 + a02 * b22 + a03 * b32,
    a00 * b03 + a01 * b13 + a02 * b23 + a03 * b33,
    a10 * b00 + a11 * b10 + a12 * b20 + a13 * b30,
    a10 * b01 + a11 * b11 + a12 * b21 + a13 * b31,
    a10 * b02 + a11 * b12 + a12 * b22 + a13 * b32,
    a10 * b03 + a11 * b13 + a12 * b23 + a13 * b33,
    a20 * b00 + a21 * b10 + a22 * b20 + a23 * b30,
    a20 * b01 + a21 * b11 + a22 * b21 + a23 * b31,
    a20 * b02 + a21 * b12 + a22 * b22 + a23 * b32,
    a20 * b03 + a21 * b13 + a22 * b23 + a23 * b33,
    0, 0, 0, 1,
  ];
}

function applyPoint(matrix: Mat4, point: Vec3): Vec3 {
  return [
    matrix[0] * point[0] + matrix[1] * point[1] + matrix[2] * point[2] + matrix[3],
    matrix[4] * point[0] + matrix[5] * point[1] + matrix[6] * point[2] + matrix[7],
    matrix[8] * point[0] + matrix[9] * point[1] + matrix[10] * point[2] + matrix[11],
  ];
}

/** Inversa rigida (rotazione + traslazione) usata per le origini dei mapped item. */
function inverseRigid(m: Mat4): Mat4 {
  const r00 = m[0], r01 = m[1], r02 = m[2];
  const r10 = m[4], r11 = m[5], r12 = m[6];
  const r20 = m[8], r21 = m[9], r22 = m[10];
  const tx = m[3], ty = m[7], tz = m[11];
  return [
    r00, r10, r20, -(r00 * tx + r10 * ty + r20 * tz),
    r01, r11, r21, -(r01 * tx + r11 * ty + r21 * tz),
    r02, r12, r22, -(r02 * tx + r12 * ty + r22 * tz),
    0, 0, 0, 1,
  ];
}

function pointCoordinates(entity: StepEntity | undefined): Vec3 | null {
  if (entity === undefined || entity.type !== 'IFCCARTESIANPOINT') return null;
  const values = tuple(splitTopLevel(entity.args)[0]);
  if (values.length < 2) return null;
  return [
    numberOf(values[0]) ?? 0,
    numberOf(values[1]) ?? 0,
    numberOf(values[2]) ?? 0,
  ];
}

function directionCoordinates(entity: StepEntity | undefined): Vec3 | null {
  if (entity === undefined || entity.type !== 'IFCDIRECTION') return null;
  const values = tuple(splitTopLevel(entity.args)[0]);
  if (values.length < 2) return null;
  return normalize([
    numberOf(values[0]) ?? 0,
    numberOf(values[1]) ?? 0,
    numberOf(values[2]) ?? 0,
  ]);
}

function entityOf(entities: Map<number, StepEntity>, id: number | null): StepEntity | undefined {
  return id === null ? undefined : entities.get(id);
}

function axisPlacementMatrix(entities: Map<number, StepEntity>, id: number | null): Mat4 {
  const entity = entityOf(entities, id);
  if (entity === undefined || entity.type !== 'IFCAXIS2PLACEMENT3D') return IDENTITY;
  const args = splitTopLevel(entity.args);
  const origin = pointCoordinates(entityOf(entities, refOf(args[0]))) ?? [0, 0, 0];
  const axis = directionCoordinates(entityOf(entities, refOf(args[1]))) ?? [0, 0, 1];
  const reference = directionCoordinates(entityOf(entities, refOf(args[2]))) ?? [1, 0, 0];
  return basisMatrix(origin, axis, reference);
}

function axis2Matrix(entities: Map<number, StepEntity>, id: number | null): Mat4 {
  const entity = entityOf(entities, id);
  if (entity === undefined || entity.type !== 'IFCAXIS2PLACEMENT2D') return IDENTITY;
  const args = splitTopLevel(entity.args);
  const origin = pointCoordinates(entityOf(entities, refOf(args[0]))) ?? [0, 0, 0];
  const direction = directionCoordinates(entityOf(entities, refOf(args[1]))) ?? [1, 0, 0];
  const x = normalize([direction[0], direction[1], 0]);
  const y: Vec3 = [-x[1], x[0], 0];
  return [
    x[0], y[0], 0, origin[0],
    x[1], y[1], 0, origin[1],
    0, 0, 1, origin[2],
    0, 0, 0, 1,
  ];
}

function transformPoint2(matrix: Mat4, point: Vec2): Vec2 {
  const result = applyPoint(matrix, [point[0], point[1], 0]);
  return [result[0], result[1]];
}

function transformationMatrix(
  entities: Map<number, StepEntity>,
  entity: StepEntity | undefined,
): Mat4 {
  if (entity === undefined) return IDENTITY;
  if (
    entity.type !== 'IFCCARTESIANTRANSFORMATIONOPERATOR3D' &&
    entity.type !== 'IFCCARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM'
  ) {
    return IDENTITY;
  }
  const args = splitTopLevel(entity.args);
  const xAxis = directionCoordinates(entityOf(entities, refOf(args[0]))) ?? [1, 0, 0];
  const yAxis = directionCoordinates(entityOf(entities, refOf(args[1]))) ?? [0, 1, 0];
  const zAxis = directionCoordinates(entityOf(entities, refOf(args[2]))) ?? [0, 0, 1];
  const origin = pointCoordinates(entityOf(entities, refOf(args[3]))) ?? [0, 0, 0];
  const uniform = numberOf(args[4]) ?? 1;
  const scaleY = numberOf(args[5]) ?? uniform;
  const scaleZ = numberOf(args[6]) ?? uniform;
  return [
    xAxis[0] * uniform, yAxis[0] * scaleY, zAxis[0] * scaleZ, origin[0],
    xAxis[1] * uniform, yAxis[1] * scaleY, zAxis[1] * scaleZ, origin[1],
    xAxis[2] * uniform, yAxis[2] * scaleY, zAxis[2] * scaleZ, origin[2],
    0, 0, 0, 1,
  ];
}

function point2Of(entities: Map<number, StepEntity>, id: number): Vec2 | null {
  const point = pointCoordinates(entities.get(id));
  if (point === null) return null;
  return [point[0], point[1]];
}

function pointList2d(entities: Map<number, StepEntity>, id: number | null): Vec2[] {
  const entity = entityOf(entities, id);
  if (entity === undefined || entity.type !== 'IFCCARTESIANPOINTLIST2D') return [];
  const points: Vec2[] = [];
  for (const entry of tuple(splitTopLevel(entity.args)[0])) {
    const values = tuple(entry);
    const x = numberOf(values[0]);
    const y = numberOf(values[1]);
    if (x !== null && y !== null) points.push([x, y]);
  }
  return points;
}

function curveLoop(entities: Map<number, StepEntity>, id: number | null): Vec2[] {
  const entity = entityOf(entities, id);
  if (entity === undefined) return [];
  const args = splitTopLevel(entity.args);
  if (entity.type === 'IFCPOLYLINE') {
    const points: Vec2[] = [];
    for (const ref of listOfRefs(args[0])) {
      const point = point2Of(entities, ref);
      if (point !== null) points.push(point);
    }
    return points;
  }
  if (entity.type === 'IFCINDEXEDPOLYCURVE') {
    return pointList2d(entities, refOf(args[0]));
  }
  return [];
}

function profileOf(entities: Map<number, StepEntity>, id: number | null): Profile | null {
  const entity = entityOf(entities, id);
  if (entity === undefined) return null;
  const args = splitTopLevel(entity.args);

  if (entity.type === 'IFCRECTANGLEPROFILEDEF') {
    const position = axis2Matrix(entities, refOf(args[2]));
    const width = numberOf(args[3]) ?? 0;
    const height = numberOf(args[4]) ?? 0;
    if (width <= 0 || height <= 0) return null;
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const corners: readonly Vec2[] = [
      [-halfWidth, -halfHeight],
      [halfWidth, -halfHeight],
      [halfWidth, halfHeight],
      [-halfWidth, halfHeight],
    ];
    const loop: Vec2[] = corners.map((point) => transformPoint2(position, point));
    return { loops: [loop] };
  }

  if (entity.type === 'IFCCIRCLEPROFILEDEF') {
    const position = axis2Matrix(entities, refOf(args[2]));
    const radius = numberOf(args[3]) ?? 0;
    if (radius <= 0) return null;
    const loop: Vec2[] = [];
    for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
      const angle = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
      loop.push(transformPoint2(position, [Math.cos(angle) * radius, Math.sin(angle) * radius]));
    }
    return { loops: [loop] };
  }

  if (entity.type === 'IFCARBITRARYCLOSEDPROFILEDEF') {
    const loop = curveLoop(entities, refOf(args[2]));
    return loop.length >= 3 ? { loops: [loop] } : null;
  }

  if (entity.type === 'IFCARBITRARYPROFILEDEFWITHVOIDS') {
    const loop = curveLoop(entities, refOf(args[2]));
    return loop.length >= 3 ? { loops: [loop] } : null;
  }

  if (entity.type === 'IFCCOMPOSITEPROFILEDEF') {
    const loops: (readonly Vec2[])[] = [];
    for (const profileId of listOfRefs(args[2])) {
      const profile = profileOf(entities, profileId);
      if (profile !== null) loops.push(...profile.loops);
    }
    return loops.length > 0 ? { loops } : null;
  }

  return null;
}

class MeshBuilder {
  private readonly positions: Vec3[] = [];
  private readonly tris: [number, number, number][] = [];

  addTriangle(a: Vec3, b: Vec3, c: Vec3): void {
    const first = this.positions.length;
    this.positions.push(a, b, c);
    this.tris.push([first, first + 1, first + 2]);
  }

  addQuad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
    this.addTriangle(a, b, c);
    this.addTriangle(a, c, d);
  }

  addFan(points: readonly Vec3[]): void {
    if (points.length < 3) return;
    const first = points[0];
    if (first === undefined) return;
    for (let i = 1; i < points.length - 1; i++) {
      const second = points[i];
      const third = points[i + 1];
      if (second !== undefined && third !== undefined) this.addTriangle(first, second, third);
    }
  }

  toMesh(): IfcMesh {
    return { vertices: [...this.positions], triangles: [...this.tris] };
  }
}

function addExtrudedSolid(
  builder: MeshBuilder,
  entities: Map<number, StepEntity>,
  entity: StepEntity,
  transform: Mat4,
  counters: Counters,
): boolean {
  const args = splitTopLevel(entity.args);
  const profile = profileOf(entities, refOf(args[0]));
  if (profile === null) return false;
  const position = axisPlacementMatrix(entities, refOf(args[1]));
  const direction = directionCoordinates(entityOf(entities, refOf(args[2]))) ?? [0, 0, 1];
  const depth = numberOf(args[3]) ?? 0;
  if (depth <= 0) return false;

  const base = multiply(transform, position);
  const extrusion = scale(direction, depth);

  for (const loop of profile.loops) {
    if (loop.length < 3) continue;
    const bottom = loop.map((point) => applyPoint(base, [point[0], point[1], 0]));
    const top = loop.map((point) =>
      applyPoint(base, [
        point[0] + extrusion[0],
        point[1] + extrusion[1],
        extrusion[2],
      ]),
    );

    for (let i = 0; i < loop.length; i++) {
      const next = (i + 1) % loop.length;
      const b0 = bottom[i];
      const b1 = bottom[next];
      const t0 = top[i];
      const t1 = top[next];
      if (b0 === undefined || b1 === undefined || t0 === undefined || t1 === undefined) continue;
      builder.addQuad(b0, b1, t1, t0);
    }

    builder.addFan([...bottom].reverse());
    builder.addFan(top);
  }

  counters.solids++;
  return true;
}

function addFacetedBrep(
  builder: MeshBuilder,
  entities: Map<number, StepEntity>,
  entity: StepEntity,
  transform: Mat4,
  counters: Counters,
): boolean {
  const args = splitTopLevel(entity.args);
  const shell = entityOf(entities, refOf(args[0]));
  if (shell === undefined) return false;
  const faceIds = listOfRefs(splitTopLevel(shell.args)[0]);
  let added = false;

  for (const faceId of faceIds) {
    const face = entities.get(faceId);
    if (face === undefined) continue;
    const boundIds = listOfRefs(splitTopLevel(face.args)[0]);
    const boundId = boundIds[0];
    if (boundId === undefined) continue;
    const bound = entities.get(boundId);
    if (bound === undefined) continue;
    const loop = entityOf(entities, refOf(splitTopLevel(bound.args)[0]));
    if (loop === undefined) continue;
    const points: Vec3[] = [];
    for (const pointId of listOfRefs(splitTopLevel(loop.args)[0])) {
      const point = pointCoordinates(entities.get(pointId));
      if (point !== null) points.push(applyPoint(transform, point));
    }
    if (points.length < 3) continue;
    builder.addFan(points);
    counters.faces++;
    added = true;
  }

  return added;
}

function shapeItems(representation: StepEntity | undefined): number[] {
  if (representation === undefined || representation.type !== 'IFCSHAPEREPRESENTATION') return [];
  const args = splitTopLevel(representation.args);
  return listOfRefs(args[3]);
}

function addMappedItem(
  builder: MeshBuilder,
  entities: Map<number, StepEntity>,
  entity: StepEntity,
  transform: Mat4,
  depth: number,
  counters: Counters,
): boolean {
  const args = splitTopLevel(entity.args);
  const map = entityOf(entities, refOf(args[0]));
  if (map === undefined || map.type !== 'IFCREPRESENTATIONMAP') return false;
  const mapArgs = splitTopLevel(map.args);
  const origin = axisPlacementMatrix(entities, refOf(mapArgs[0]));
  const representation = entityOf(entities, refOf(mapArgs[1]));
  const target = transformationMatrix(entities, entityOf(entities, refOf(args[1])));
  const local = multiply(target, inverseRigid(origin));
  const combined = multiply(transform, local);

  let added = false;
  for (const itemId of shapeItems(representation)) {
    if (resolveItem(builder, entities, itemId, combined, depth + 1, counters)) added = true;
  }
  return added;
}

function resolveItem(
  builder: MeshBuilder,
  entities: Map<number, StepEntity>,
  id: number,
  transform: Mat4,
  depth: number,
  counters: Counters,
): boolean {
  if (depth > MAX_DEPTH) return false;
  const entity = entities.get(id);
  if (entity === undefined) return false;

  switch (entity.type) {
    case 'IFCEXTRUDEDAREASOLID':
      return addExtrudedSolid(builder, entities, entity, transform, counters);
    case 'IFCFACETEDBREP':
      return addFacetedBrep(builder, entities, entity, transform, counters);
    case 'IFCMAPPEDITEM':
      return addMappedItem(builder, entities, entity, transform, depth, counters);
    case 'IFCBOOLEANCLIPPINGRESULT':
    case 'IFCBOOLEANRESULT': {
      const args = splitTopLevel(entity.args);
      const first = refOf(args[0]);
      return first === null ? false : resolveItem(builder, entities, first, transform, depth + 1, counters);
    }
    default:
      return false;
  }
}

function findRefOfType(
  entities: Map<number, StepEntity>,
  args: readonly string[],
  type: string,
): number | null {
  for (const arg of args) {
    const ref = refOf(arg);
    if (ref === null) continue;
    if (entities.get(ref)?.type === type) return ref;
  }
  return null;
}

function localPlacementMatrix(
  entities: Map<number, StepEntity>,
  id: number | null,
  visited: Set<number>,
  depth: number,
): Mat4 {
  if (id === null || depth > MAX_DEPTH || visited.has(id)) return IDENTITY;
  const entity = entities.get(id);
  if (entity === undefined || entity.type !== 'IFCLOCALPLACEMENT') return IDENTITY;
  visited.add(id);
  const args = splitTopLevel(entity.args);
  const parent = localPlacementMatrix(entities, refOf(args[0]), visited, depth + 1);
  const relative = axisPlacementMatrix(entities, refOf(args[1]));
  return multiply(parent, relative);
}

function addProductGeometry(
  builder: MeshBuilder,
  entities: Map<number, StepEntity>,
  counters: Counters,
): boolean {
  let added = false;
  for (const entity of entities.values()) {
    if (entity.type === 'IFCPRODUCTDEFINITIONSHAPE' || entity.type === 'IFCLOCALPLACEMENT') continue;
    const args = splitTopLevel(entity.args);
    const shapeId = findRefOfType(entities, args, 'IFCPRODUCTDEFINITIONSHAPE');
    const placementId = findRefOfType(entities, args, 'IFCLOCALPLACEMENT');
    if (shapeId === null || placementId === null) continue;
    const shape = entities.get(shapeId);
    if (shape === undefined) continue;
    const placement = localPlacementMatrix(entities, placementId, new Set(), 0);
    const representations = listOfRefs(splitTopLevel(shape.args)[2]);
    for (const representationId of representations) {
      for (const itemId of shapeItems(entities.get(representationId))) {
        if (resolveItem(builder, entities, itemId, placement, 0, counters)) added = true;
      }
    }
  }
  return added;
}

const GEOMETRY_TYPES: ReadonlySet<string> = new Set([
  'IFCEXTRUDEDAREASOLID',
  'IFCFACETEDBREP',
  'IFCMAPPEDITEM',
  'IFCBOOLEANRESULT',
  'IFCBOOLEANCLIPPINGRESULT',
]);

/** Raccoglie gli ID referenziati da altri elementi geometrici, per evitare duplicati. */
function referencedGeometryIds(entities: Map<number, StepEntity>): Set<number> {
  const referenced = new Set<number>();
  for (const entity of entities.values()) {
    if (entity.type === 'IFCREPRESENTATIONMAP') {
      const mapped = refOf(splitTopLevel(entity.args)[1]);
      if (mapped !== null) referenced.add(mapped);
      continue;
    }
    if (!GEOMETRY_TYPES.has(entity.type)) continue;
    for (const arg of splitTopLevel(entity.args)) {
      const ref = refOf(arg);
      if (ref !== null) referenced.add(ref);
    }
  }
  return referenced;
}

function addGeometryRoots(
  builder: MeshBuilder,
  entities: Map<number, StepEntity>,
  counters: Counters,
): boolean {
  const referenced = referencedGeometryIds(entities);
  let added = false;
  for (const [id, entity] of entities) {
    if (!GEOMETRY_TYPES.has(entity.type) || referenced.has(id)) continue;
    if (resolveItem(builder, entities, id, IDENTITY, 0, counters)) added = true;
  }
  return added;
}

/**
 * Estrae la geometria voxelizzabile da un file IFC (STEP).
 * Supporta profili estrusi, B-rep sfaccettati, mapped item e placement dei prodotti.
 * Le operazioni booleane e i profili non riconosciuti vengono ignorati in modo prudente.
 */
export function parseIfcGeometry(text: string): IfcGeometry {
  const entities = parseStepEntities(text);
  const builder = new MeshBuilder();
  const counters: Counters = { solids: 0, faces: 0 };

  let added = addProductGeometry(builder, entities, counters);
  if (!added) addGeometryRoots(builder, entities, counters);

  return { mesh: builder.toMesh(), solids: counters.solids, faces: counters.faces };
}
