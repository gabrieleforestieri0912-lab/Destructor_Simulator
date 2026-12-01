export interface IfcEntityCount {
  readonly type: string;
  readonly count: number;
}

export interface IfcMetadata {
  readonly fileName: string;
  readonly entityCounts: readonly IfcEntityCount[];
  readonly totalEntities: number;
  readonly projectNames: readonly string[];
  readonly siteNames: readonly string[];
  readonly buildingNames: readonly string[];
}

const ENTITY_PATTERN = /^#(\d+)\s*=\s*([A-Z][A-Z0-9_]*)\s*\(/;

function extractName(rest: string): string {
  const matches = rest.match(/'([^']*)'/g);
  if (matches === null || matches.length < 2) return '';
  const second = matches[1];
  if (second === undefined) return '';
  return second.slice(1, -1);
}

export function parseIfcMetadata(text: string, fileName: string): IfcMetadata {
  const counts = new Map<string, number>();
  const projectNames: string[] = [];
  const siteNames: string[] = [];
  const buildingNames: string[] = [];
  let totalEntities = 0;

  const lines = text.split(/\r?\n/);
  let currentEntity = '';
  let currentType = '';
  let currentRest = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length === 0) continue;

    if (currentEntity.length === 0) {
      const match = line.match(ENTITY_PATTERN);
      if (match !== null && match[2] !== undefined) {
        currentEntity = match[1] ?? '';
        currentType = match[2];
        currentRest = line.slice(line.indexOf('('));
        if (line.endsWith(';')) {
          processEntity(currentType, currentRest, projectNames, siteNames, buildingNames, counts);
          totalEntities += 1;
          currentEntity = '';
          currentType = '';
          currentRest = '';
        }
      }
    } else {
      currentRest += ' ' + line;
      if (line.endsWith(';')) {
        processEntity(currentType, currentRest, projectNames, siteNames, buildingNames, counts);
        totalEntities += 1;
        currentEntity = '';
        currentType = '';
        currentRest = '';
      }
    }
  }

  const entityCounts: IfcEntityCount[] = Array.from(counts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  return {
    fileName,
    entityCounts,
    totalEntities,
    projectNames,
    siteNames,
    buildingNames,
  };
}

function processEntity(
  type: string,
  rest: string,
  projectNames: string[],
  siteNames: string[],
  buildingNames: string[],
  counts: Map<string, number>,
): void {
  counts.set(type, (counts.get(type) ?? 0) + 1);
  const name = extractName(rest);
  if (type === 'IFCPROJECT' && name.length > 0) projectNames.push(name);
  else if (type === 'IFCSITE' && name.length > 0) siteNames.push(name);
  else if (type === 'IFCBUILDING' && name.length > 0) buildingNames.push(name);
}

export function ifcMetadataToText(metadata: IfcMetadata): string {
  const lines: string[] = [];
  lines.push(`File: ${metadata.fileName}`);
  lines.push(`Entità totali: ${metadata.totalEntities}`);
  if (metadata.projectNames.length > 0) lines.push(`Progetti: ${metadata.projectNames.join(', ')}`);
  if (metadata.siteNames.length > 0) lines.push(`Siti: ${metadata.siteNames.join(', ')}`);
  if (metadata.buildingNames.length > 0) lines.push(`Edifici: ${metadata.buildingNames.join(', ')}`);
  lines.push('');
  lines.push('Conteggio per tipo:');
  for (const entry of metadata.entityCounts.slice(0, 30)) {
    lines.push(`  ${entry.type}: ${entry.count}`);
  }
  return lines.join('\n');
}
