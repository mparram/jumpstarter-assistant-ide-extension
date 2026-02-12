import { CliCommandDef, OutputFieldDef } from './cliCommands';

export interface TableResult {
  columns: string[];
  headers: string[];
  rows: (string | number | boolean | null)[][];
}

type TransformHandler = (value: unknown, def: OutputFieldDef) => string;

const transformHandlers: Record<'labels' | 'child', TransformHandler> = {
  labels: (value) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.entries(value)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ');
    }
    return '';
  },
  child: (value, def) => {
    if (value && typeof value === 'object' && def.child) {
      const childValue = (value as any)[def.child];
      return childValue !== undefined && childValue !== null ? String(childValue) : '';
    }
    return '';
  }
};

/**
 * Finds the array of objects inside the parsed JSON.
 * Looks in:
 * - Root array: [{...}, {...}]
 * - Object with `items` property: { items: [{...}, {...}] }
 * - Object with any property that is an array: { exporters: [{...}, {...}] }
 */
function findRows(node: unknown, logChannel?: { appendLine: (msg: string) => void }): any[] | null {
  if (Array.isArray(node) && node.length > 0 && typeof node[0] === 'object') {
    return node as any[];
  }

  if (node && typeof node === 'object') {
    const anyObj = node as any;

    // Common pattern: { items: [...] }
    if (Array.isArray(anyObj.items) && anyObj.items.length > 0 && typeof anyObj.items[0] === 'object') {
      return anyObj.items as any[];
    }

    // Look for any property that is an array of objects
    // This covers cases like { exporters: [...] }, { devices: [...] }, etc.
    for (const value of Object.values(anyObj)) {
      if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object') {
        return value as any[];
      }
    }
  }
  return null;
}

function buildOutputMap(output?: OutputFieldDef[]) {
  const map = new Map<string, OutputFieldDef>();

  if (!output) {
    return map;
  }

  for (const def of output) {
    map.set(def.key, def);
  }

  return map;
}

/**
 * Builds a table from an already parsed object/array.
 * Applies the transformations defined in `preset.output`.
 */
function buildTableFromParsed(
  preset: CliCommandDef,
  parsed: unknown,
  logChannel?: { appendLine: (msg: string) => void }
): TableResult | null {
  if (!parsed) {
    logChannel?.appendLine('[parser] Parsed JSON is null/undefined');
    return null;
  }

  const rowsForTable = findRows(parsed, logChannel);
  if (!rowsForTable || rowsForTable.length === 0 || typeof rowsForTable[0] !== 'object') {
    logChannel?.appendLine(`[parser] Could not find an array of objects. Type: ${typeof parsed}`);
    return null;
  }

  logChannel?.appendLine(`[parser] Found array with ${rowsForTable.length} elements`);

  const allKeys = new Set<string>();
  for (const row of rowsForTable) {
    Object.keys(row || {}).forEach((k) => allKeys.add(k));
  }

  let columns = Array.from(allKeys.values());

  // Always put the "name" column first when present
  const nameIndex = columns.indexOf('name');
  if (nameIndex > 0) {
    columns.splice(nameIndex, 1);
    columns = ['name', ...columns];
  }

  const outputMap = buildOutputMap(preset.output);

  const rows = rowsForTable.map((row) =>
    columns.map((col) => {
      const outputDef = outputMap.get(col);
      const rawValue = row && (row as any)[col];

      if (outputDef) {
        const handler = transformHandlers[outputDef.type];
        if (handler) {
          return handler(rawValue, outputDef);
        }
      }

      if (rawValue === undefined || rawValue === null) {
        return '';
      }

      if (typeof rawValue === 'object') {
        try {
          return JSON.stringify(rawValue);
        } catch {
          return '';
        }
      }

      return String(rawValue);
    })
  );

  const headers = columns.map((col) => {
    const def = outputMap.get(col);
    return def?.rename || col;
  });

  return {
    columns,
    headers,
    rows
  };
}

/**
 * Parses JSON from CLI stdout and builds a table.
 * Applies the transformations defined in `preset.output`.
 */
export function buildTableFromJson(
  preset: CliCommandDef,
  stdout: string,
  logChannel?: { appendLine: (msg: string) => void }
): TableResult | null {
  let parsed: unknown;

  try {
    // Strip ANSI color codes if present
    const cleaned = stdout.replace(/\x1b\[[0-9;]*m/g, '').trim();
    parsed = JSON.parse(cleaned);
    
    // If the parsed result is a string, try parsing it again (double-encoded JSON)
    if (typeof parsed === 'string') {
      logChannel?.appendLine('[parser] JSON was double-encoded, parsing again...');
      try {
        parsed = JSON.parse(parsed);
      } catch (e2) {
        logChannel?.appendLine(`[parser] Error parsing double-encoded JSON: ${e2 instanceof Error ? e2.message : String(e2)}`);
        return null;
      }
    }
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : String(e);
    logChannel?.appendLine(`[parser] Error parsing JSON: ${errorMsg}`);
    return null;
  }

  return buildTableFromParsed(preset, parsed, logChannel);
}

