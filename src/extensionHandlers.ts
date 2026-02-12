import * as vscode from 'vscode';
import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { loadJumpstarterConfig, JumpstarterConfig } from './config';
import { CliCommandDef } from './cliCommands';
import { buildTableFromJson } from './jsonTable';
import { fetchAllRepositories, fetchRepositoryTagsFull, repositoriesToTable } from './registriesCommands';

const execFileAsync = promisify(execFile);

type LogChannel = { appendLine: (msg: string) => void };

interface BaseHandlerParams {
  cliChannel: LogChannel;
}

interface RunPresetParams extends BaseHandlerParams {
  panel: vscode.WebviewPanel;
  presetId: string;
  presets: CliCommandDef[];
  baseConfig: JumpstarterConfig | null;
}

interface FetchExportersParams extends BaseHandlerParams {
  webview: vscode.Webview;
  baseConfig: JumpstarterConfig | null;
}

interface FetchClientConfigsParams extends BaseHandlerParams {
  webview: vscode.Webview;
  baseConfig: JumpstarterConfig | null;
}

interface UseClientConfigParams extends BaseHandlerParams {
  webview: vscode.Webview;
  baseConfig: JumpstarterConfig | null;
  alias: string;
}

interface FetchRepositoriesParams extends BaseHandlerParams {
  panel: vscode.WebviewPanel;
  baseConfig: JumpstarterConfig | null;
}

interface FetchRepositoryTagsParams extends BaseHandlerParams {
  panel: vscode.WebviewPanel;
  repositoryName: string;
  namespace: string;
}

async function resolveCliPath(
  config: JumpstarterConfig | null,
  cliChannel: LogChannel
): Promise<string> {
  const cliDir = config?.base?.cli?.dir;
  cliChannel.appendLine(`[cli] Resolving CLI path (base.cli.dir: ${cliDir || 'not set'})`);

  if (!cliDir) {
    cliChannel.appendLine("[cli] No cliDir in config, using 'jmp' from PATH");
    return 'jmp';
  }

  let resolvedDir = cliDir;
  if (cliDir.startsWith('~')) {
    const homeDir = os.homedir();
    const restOfPath = cliDir.slice(1);
    resolvedDir = path.join(homeDir, restOfPath);
    cliChannel.appendLine(`[cli] Expanded ~${restOfPath} to: ${resolvedDir}`);
  } else if (!path.isAbsolute(cliDir)) {
    const folders = vscode.workspace.workspaceFolders;
    if (folders && folders.length > 0) {
      resolvedDir = path.join(folders[0].uri.fsPath, cliDir);
      cliChannel.appendLine(`[cli] Resolved relative path ${cliDir} to: ${resolvedDir}`);
    } else {
      cliChannel.appendLine('[cli] WARNING: No workspace folder found for relative path');
    }
  } else {
    cliChannel.appendLine(`[cli] Using absolute path as-is: ${cliDir}`);
  }

  const cliPath = path.join(resolvedDir, 'bin', 'jmp');
  if (!fs.existsSync(resolvedDir)) {
    cliChannel.appendLine(`[cli] CLI directory does not exist: ${resolvedDir}. Falling back to PATH`);
    return 'jmp';
  }

  if (!fs.existsSync(cliPath)) {
    cliChannel.appendLine(`[cli] CLI executable not found at: ${cliPath}. Falling back to PATH`);
    return 'jmp';
  }

  cliChannel.appendLine(`[cli] ✓ CLI executable found at: ${cliPath}`);
  try {
    fs.accessSync(cliPath, fs.constants.F_OK | fs.constants.X_OK);
  } catch {
    cliChannel.appendLine('[cli] WARNING: CLI executable exists but may not be executable');
  }

  return cliPath;
}

async function resolveCliForAction(
  action: 'preset' | 'exporters' | 'clientConfigs' | 'useClientConfig',
  baseConfig: JumpstarterConfig | null,
  cliChannel: LogChannel
): Promise<{ cliPath: string }> {
  let config = baseConfig;
  if (!config) {
    config = await loadJumpstarterConfig();
  }

  if (config) {
    cliChannel.appendLine(`[${action}] Config base.cli.dir: ${config.base?.cli?.dir || 'undefined'}`);
  } else {
    cliChannel.appendLine(`[${action}] WARNING: No configuration available, will try to use 'jmp' from PATH`);
  }

  const cliPath = await resolveCliPath(config, cliChannel);
  cliChannel.appendLine(`[${action}] Using CLI path: ${cliPath}`);
  return { cliPath };
}

function ensureCliPathAvailable(
  action: 'preset' | 'exporters' | 'clientConfigs' | 'useClientConfig',
  cliPath: string,
  postError: (message: string) => void,
  showWindowError: boolean,
  cliChannel: LogChannel
): boolean {
  if (cliPath === 'jmp') {
    cliChannel.appendLine(`[${action}] Using 'jmp' from PATH - make sure it's available`);
    return true;
  }

  if (!fs.existsSync(cliPath)) {
    const errorMsg = `CLI executable not found at: ${cliPath}`;
    cliChannel.appendLine(`[${action}] ERROR: ${errorMsg}`);
    postError(errorMsg);
    if (showWindowError) {
      vscode.window.showErrorMessage(`Jumpstarter Assistant: ${errorMsg}`);
    }
    return false;
  }

  cliChannel.appendLine(`[${action}] CLI executable verified at: ${cliPath}`);
  return true;
}

function parsePossiblyDoubleEncodedJson(raw: string): unknown {
  const first = JSON.parse(raw);
  return typeof first === 'string' ? JSON.parse(first) : first;
}

function extractObjectArray(node: unknown): any[] {
  if (Array.isArray(node)) {
    return node;
  }

  if (node && typeof node === 'object') {
    const anyObj = node as Record<string, unknown>;
    if (Array.isArray(anyObj.exporters)) {
      return anyObj.exporters as any[];
    }

    for (const value of Object.values(anyObj)) {
      if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object') {
        return value as any[];
      }
    }
  }

  return [];
}

export async function handleRunPreset(params: RunPresetParams) {
  const { panel, presetId, presets, baseConfig, cliChannel } = params;
  const preset = presets.find((c) => c.id === presetId);
  if (!preset) {
    panel.webview.postMessage({
      type: 'cliError',
      message: `Preset command "${presetId}" not found`
    });
    return;
  }

  cliChannel.appendLine(`[preset] Running preset: ${preset.label || preset.id} (${presetId})`);
  const { cliPath } = await resolveCliForAction('preset', baseConfig, cliChannel);

  if (
    !ensureCliPathAvailable(
      'preset',
      cliPath,
      (message) => panel.webview.postMessage({ type: 'cliError', message }),
      true,
      cliChannel
    )
  ) {
    return;
  }

  const rawArgs = preset.args || [];
  const args: string[] = [];
  for (const arg of rawArgs) {
    if (arg.includes(' ') && !arg.startsWith('"') && !arg.startsWith("'")) {
      args.push(...arg.split(/\s+/));
    } else {
      args.push(arg);
    }
  }

  try {
    const { stdout, stderr } = await execFileAsync(cliPath, [preset.command, ...args], {
      maxBuffer: 4 * 1024 * 1024
    });
    cliChannel.appendLine(`[preset] Command finished (stdout: ${stdout.length} chars, stderr: ${stderr.length} chars)`);

    if ((preset.args || []).includes('-ojson') && stdout && !stderr) {
      const table = buildTableFromJson(preset as CliCommandDef, stdout, cliChannel);
      if (table) {
        cliChannel.appendLine(
          `[table] Generated table with ${table.rows.length} rows and ${table.columns.length} columns`
        );
        panel.webview.postMessage({
          type: 'cliTable',
          title: preset.label || preset.id,
          columns: table.columns,
          headers: table.headers,
          rows: table.rows
        });
      } else {
        cliChannel.appendLine('[table] Could not generate table from JSON output');
      }
    }

    panel.webview.postMessage({
      type: 'cliResult',
      command: preset.command,
      output: stdout,
      error: stderr,
      fromPreset: true
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error executing the CLI';
    cliChannel.appendLine(`[preset] ERROR executing command: ${message}`);

    let userMessage = message;
    if (message.includes('ENOENT') || message.includes('spawn')) {
      userMessage = `CLI executable not found: ${cliPath}. Please check your configuration in .jmp-ide.yaml or ensure 'jmp' is in your PATH.`;
      cliChannel.appendLine(`[preset] Enhanced error message: ${userMessage}`);
    }

    panel.webview.postMessage({
      type: 'cliError',
      message: userMessage
    });
    vscode.window.showErrorMessage(`Jumpstarter Assistant: ${userMessage}`);
  }
}

export async function handleFetchExporters(params: FetchExportersParams) {
  const { webview, baseConfig, cliChannel } = params;
  cliChannel.appendLine('[exporters] Fetching exporters from CLI');
  const { cliPath } = await resolveCliForAction('exporters', baseConfig, cliChannel);

  if (
    !ensureCliPathAvailable(
      'exporters',
      cliPath,
      (message) => webview.postMessage({ type: 'exportersError', message }),
      false,
      cliChannel
    )
  ) {
    return;
  }

  try {
    const { stdout, stderr } = await execFileAsync(cliPath, ['get', 'exporters', '--with', 'leases', '-ojson'], {
      maxBuffer: 4 * 1024 * 1024
    });
    cliChannel.appendLine(`[exporters] Command finished (stdout: ${stdout.length} chars, stderr: ${stderr.length} chars)`);

    if (stderr) {
      cliChannel.appendLine(`[exporters] WARNING: stderr output: ${stderr}`);
    }

    if (!stdout) {
      cliChannel.appendLine('[exporters] ERROR: No output from command');
      webview.postMessage({
        type: 'exportersError',
        message: 'No output from exporters command'
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = parsePossiblyDoubleEncodedJson(stdout);
    } catch (parseError) {
      cliChannel.appendLine(`[exporters] ERROR: Failed to parse JSON: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`);
      webview.postMessage({
        type: 'exportersError',
        message: 'Failed to parse JSON response from exporters command'
      });
      return;
    }

    const exporters = extractObjectArray(parsed);

    if (exporters.length === 0) {
      cliChannel.appendLine('[exporters] No exporters found in response');
    } else {
      cliChannel.appendLine(`[exporters] Found ${exporters.length} exporters`);
    }

    webview.postMessage({
      type: 'exportersData',
      exporters
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error executing the CLI';
    cliChannel.appendLine(`[exporters] ERROR executing command: ${message}`);

    let userMessage = message;
    if (message.includes('ENOENT') || message.includes('spawn')) {
      userMessage = `CLI executable not found: ${cliPath}. Please check your configuration in .jmp-ide.yaml or ensure 'jmp' is in your PATH.`;
      cliChannel.appendLine(`[exporters] Enhanced error message: ${userMessage}`);
    }

    webview.postMessage({
      type: 'exportersError',
      message: userMessage
    });
  }
}

export async function handleFetchClientConfigs(params: FetchClientConfigsParams) {
  const { webview, baseConfig, cliChannel } = params;
  cliChannel.appendLine('[clientConfigs] Fetching client configs from CLI');
  const { cliPath } = await resolveCliForAction('clientConfigs', baseConfig, cliChannel);

  if (
    !ensureCliPathAvailable(
      'clientConfigs',
      cliPath,
      (message) => webview.postMessage({ type: 'clientConfigsError', message }),
      false,
      cliChannel
    )
  ) {
    return;
  }

  try {
    const { stdout, stderr } = await execFileAsync(cliPath, ['config', 'client', 'list', '-ojson'], {
      maxBuffer: 4 * 1024 * 1024
    });
    cliChannel.appendLine(
      `[clientConfigs] Command finished (stdout: ${stdout.length} chars, stderr: ${stderr.length} chars)`
    );

    if (stderr) {
      cliChannel.appendLine(`[clientConfigs] WARNING: stderr output: ${stderr}`);
    }

    if (!stdout) {
      webview.postMessage({
        type: 'clientConfigsError',
        message: 'No output from client config list command'
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = parsePossiblyDoubleEncodedJson(stdout);
    } catch (parseError) {
      cliChannel.appendLine(
        `[clientConfigs] ERROR: Failed to parse JSON: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`
      );
      webview.postMessage({
        type: 'clientConfigsError',
        message: 'Failed to parse JSON response from client config list command'
      });
      return;
    }

    const root = parsed as { items?: Array<{ alias?: unknown }>; currentConfig?: unknown };
    const environments = Array.isArray(root?.items)
      ? root.items
          .map((item) => (typeof item?.alias === 'string' ? item.alias : null))
          .filter((alias): alias is string => Boolean(alias))
      : [];

    const uniqueEnvironments = Array.from(new Set(environments));
    const currentConfig = typeof root?.currentConfig === 'string' ? root.currentConfig : null;

    cliChannel.appendLine(
      `[clientConfigs] Found ${uniqueEnvironments.length} environment aliases` +
        (currentConfig ? ` (current: ${currentConfig})` : '')
    );

    webview.postMessage({
      type: 'clientConfigsData',
      environments: uniqueEnvironments,
      currentConfig
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error executing the CLI';
    cliChannel.appendLine(`[clientConfigs] ERROR executing command: ${message}`);

    let userMessage = message;
    if (message.includes('ENOENT') || message.includes('spawn')) {
      userMessage = `CLI executable not found: ${cliPath}. Please check your configuration in .jmp-ide.yaml or ensure 'jmp' is in your PATH.`;
      cliChannel.appendLine(`[clientConfigs] Enhanced error message: ${userMessage}`);
    }

    webview.postMessage({
      type: 'clientConfigsError',
      message: userMessage
    });
  }
}

export async function handleUseClientConfig(params: UseClientConfigParams) {
  const { webview, baseConfig, alias, cliChannel } = params;
  cliChannel.appendLine(`[clientConfigUse] Setting active client config: ${alias}`);
  const { cliPath } = await resolveCliForAction('useClientConfig', baseConfig, cliChannel);

  if (
    !ensureCliPathAvailable(
      'useClientConfig',
      cliPath,
      (message) => webview.postMessage({ type: 'clientConfigUseError', message, alias }),
      false,
      cliChannel
    )
  ) {
    return;
  }

  try {
    const { stdout, stderr } = await execFileAsync(cliPath, ['config', 'client', 'use', alias], {
      maxBuffer: 4 * 1024 * 1024
    });
    cliChannel.appendLine(
      `[clientConfigUse] Command finished for ${alias} (stdout: ${stdout.length} chars, stderr: ${stderr.length} chars)`
    );

    if (stderr) {
      cliChannel.appendLine(`[clientConfigUse] WARNING: stderr output: ${stderr}`);
    }

    webview.postMessage({
      type: 'clientConfigUseSuccess',
      alias
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error executing the CLI';
    cliChannel.appendLine(`[clientConfigUse] ERROR executing command: ${message}`);

    let userMessage = message;
    if (message.includes('ENOENT') || message.includes('spawn')) {
      userMessage = `CLI executable not found: ${cliPath}. Please check your configuration in .jmp-ide.yaml or ensure 'jmp' is in your PATH.`;
      cliChannel.appendLine(`[clientConfigUse] Enhanced error message: ${userMessage}`);
    }

    webview.postMessage({
      type: 'clientConfigUseError',
      message: userMessage,
      alias
    });
  }
}

export async function handleFetchRepositories(params: FetchRepositoriesParams) {
  const { panel, baseConfig, cliChannel } = params;
  const currentConfig = baseConfig ?? (await loadJumpstarterConfig());

  if (currentConfig) {
    cliChannel.appendLine(`[registry] Config registries count: ${currentConfig.registries?.length || 0}`);
    if (!currentConfig.registries) {
      cliChannel.appendLine('[registry] WARNING: No registries configured in .jmp-ide.yaml');
      panel.webview.postMessage({
        type: 'registryTable',
        title: 'Quay.io Repositories',
        columns: [],
        headers: [],
        rows: []
      });
      return;
    }
  } else {
    cliChannel.appendLine('[registry] ERROR: No configuration available');
    panel.webview.postMessage({
      type: 'registryError',
      message: 'No configuration file found. Please create .jmp-ide.yaml in your workspace root.'
    });
    return;
  }

  try {
    const repositories = await fetchAllRepositories(currentConfig, cliChannel);
    cliChannel.appendLine(`[registry] fetchAllRepositories completed with ${repositories.length} repositories`);

    if (repositories.length === 0) {
      panel.webview.postMessage({
        type: 'registryTable',
        title: 'Quay.io Repositories',
        columns: [],
        headers: [],
        rows: []
      });
      return;
    }

    const table = repositoriesToTable(repositories, cliChannel);
    cliChannel.appendLine(
      `[registry] Table generated: ${table.rows.length} rows, ${table.columns.length} columns`
    );
    panel.webview.postMessage({
      type: 'registryTable',
      title: 'Quay.io Repositories',
      columns: table.columns,
      headers: table.headers,
      rows: table.rows
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching repositories';
    cliChannel.appendLine(`[registry] ERROR in handleFetchRepositories: ${message}`);
    panel.webview.postMessage({
      type: 'registryError',
      message
    });
  }
}

export async function handleFetchRepositoryTags(params: FetchRepositoryTagsParams) {
  const { panel, repositoryName, namespace, cliChannel } = params;
  cliChannel.appendLine(`[registry] Fetching tags for ${namespace}/${repositoryName}`);

  try {
    const tags = await fetchRepositoryTagsFull(namespace, repositoryName, cliChannel);
    cliChannel.appendLine(`[registry] Fetched ${tags.length} tags for ${namespace}/${repositoryName}`);

    const tagInfos = tags.map((tag) => ({
      name: tag.name,
      last_modified: tag.last_modified
    }));

    panel.webview.postMessage({
      type: 'repositoryTags' as const,
      repositoryName: String(repositoryName),
      namespace: String(namespace),
      tags: tagInfos
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching tags';
    cliChannel.appendLine(`[registry] ERROR fetching tags: ${message}`);
    panel.webview.postMessage({
      type: 'repositoryTagsError',
      repositoryName,
      namespace,
      message
    });
  }
}

