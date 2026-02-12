import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { JumpstarterConfig } from './config';

export type OutputFieldType = 'labels' | 'child';

export interface OutputFieldDef {
  key: string;
  type: OutputFieldType;
  child?: string;
  rename?: string;
}

export interface CliCommandDef {
  id: string;
  label: string;
  description?: string;
  command: string;
  args?: string[];
  output?: OutputFieldDef[];
}

/**
 * Loads default CLI commands defined in config/default-cli-commands.yaml.
 */
export async function loadDefaultCommands(
  context: vscode.ExtensionContext
): Promise<CliCommandDef[]> {
  const defaultPath = context.asAbsolutePath(path.join('config', 'default-cli-commands.yaml'));

  try {
    if (!fs.existsSync(defaultPath)) {
      return [];
    }

    const content = await fs.promises.readFile(defaultPath, 'utf8');
    const parsed = yaml.load(content) as any;

    if (parsed && Array.isArray(parsed.commands)) {
      return parsed.commands as CliCommandDef[];
    }

    return [];
  } catch (error) {
    console.warn('Jumpstarter: could not load default CLI commands', error);
    return [];
  }
}

/**
 * Merges default commands with project-level overrides when present.
 */
export function mergeCommands(
    defaults: CliCommandDef[],
    overrides: CliCommandDef[] | undefined
): CliCommandDef[] {
    if (!overrides || overrides.length === 0) {
        return defaults;
    }

    const byId = new Map<string, CliCommandDef>();

  defaults.forEach((cmd) => byId.set(cmd.id, cmd));
  overrides.forEach((cmd) => byId.set(cmd.id, cmd));

    return Array.from(byId.values());
}

export async function getMergedCommands(
    context: vscode.ExtensionContext,
    config: JumpstarterConfig | null
): Promise<CliCommandDef[]> {
    const defaults = await loadDefaultCommands(context);
    const overrides = config?.commands;
    return mergeCommands(defaults, overrides);
}

