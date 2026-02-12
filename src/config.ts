import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';

let logChannel: { appendLine: (msg: string) => void } | undefined;

export function setConfigLogChannel(channel: { appendLine: (msg: string) => void }) {
  logChannel = channel;
}

export interface RegistryConfig {
  registry: string;
  organization: string;
  image?: string;
}

export interface JumpstarterConfig {
  base?: {
    cli?: {
      dir?: string;
    };
  };
  commands?: Array<{
    id: string;
    label: string;
    description?: string;
    command: string;
    args?: string[];
  }>;
  registries?: RegistryConfig[];
}

function log(msg: string) {
  if (logChannel) {
    logChannel.appendLine(msg);
  } else {
    console.log(msg);
  }
}

export async function loadJumpstarterConfig(): Promise<JumpstarterConfig | null> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    log('[config] No workspace folders found');
    return null;
  }

  const root = folders[0].uri.fsPath;
  const cfgPath = path.join(root, '.jmp-ide.yaml');
  if (!fs.existsSync(cfgPath)) {
    log('[config] .jmp-ide.yaml not found');
    return null;
  }

  try {
    const content = await fs.promises.readFile(cfgPath, 'utf8');
    const parsed = yaml.load(content);

    if (!parsed || typeof parsed !== 'object') {
      log('[config] Parsed config is not an object');
      return null;
    }

    const config = parsed as JumpstarterConfig;
    log(`[config] Loaded config from ${cfgPath}`);
    return config;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(`[config] Failed to load .jmp-ide.yaml: ${message}`);
    return null;
  }
}
