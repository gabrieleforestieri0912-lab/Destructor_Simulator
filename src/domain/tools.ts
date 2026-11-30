import type { TranslationKey } from '../i18n';
import { meters, type Meters } from './units';

/**
 * Strumenti tecnici neutri. Non sono "armi" o "poteri": ogni strumento
 * corrisponde a un'operazione osservabile e registrabile.
 */
export const TOOL_IDS = ['inspect', 'demolish', 'place'] as const;

export type ToolId = typeof TOOL_IDS[number];

export interface ToolDefinition {
  readonly id: ToolId;
  readonly labelKey: TranslationKey;
  readonly descriptionKey: TranslationKey;
  readonly shortcut: string;
  /** Portata massima in metri; `VoxelWorld.raycast` la interpreta in unità SI. */
  readonly reachM: Meters;
  readonly destructive: boolean;
}

/** Portata operativa predefinita, in metri. */
export const TOOL_REACH_M = meters(6);

/** Portata del posizionamento: eredita il comportamento legacy del progetto. */
export const PLACE_REACH_M = meters(30);

export const TOOLS: readonly ToolDefinition[] = Object.freeze([
  {
    id: 'inspect',
    labelKey: 'tool.inspect',
    descriptionKey: 'tool.inspect.description',
    shortcut: '1',
    reachM: TOOL_REACH_M,
    destructive: false,
  },
  {
    id: 'demolish',
    labelKey: 'tool.demolish',
    descriptionKey: 'tool.demolish.description',
    shortcut: '2',
    reachM: TOOL_REACH_M,
    destructive: true,
  },
  {
    id: 'place',
    labelKey: 'tool.place',
    descriptionKey: 'tool.place.description',
    shortcut: '3',
    reachM: PLACE_REACH_M,
    destructive: true,
  },
]);

export const DEFAULT_TOOL: ToolId = 'inspect';

export function isToolId(value: string): value is ToolId {
  return (TOOL_IDS as readonly string[]).includes(value);
}

export function toolById(id: ToolId): ToolDefinition {
  const tool = TOOLS.find((candidate) => candidate.id === id);
  // TOOLS è completo per costruzione: l'indice è coperto dal tipo ToolId.
  if (tool === undefined) throw new Error(`Strumento sconosciuto: ${id}`);
  return tool;
}

export function toolByShortcut(shortcut: string): ToolDefinition | undefined {
  return TOOLS.find((tool) => tool.shortcut === shortcut);
}
