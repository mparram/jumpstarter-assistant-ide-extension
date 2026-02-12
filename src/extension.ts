import * as vscode from 'vscode';
import { loadJumpstarterConfig, setConfigLogChannel } from './config';
import { getMergedCommands } from './cliCommands';
import {
  handleFetchRepositories,
  handleFetchRepositoryTags,
  handleRunPreset
} from './extensionHandlers';
import { buildWebviewHtml } from './webviewHtml';
import { SidebarWebviewProvider } from './sidebarProvider';

const cliChannel = vscode.window.createOutputChannel('Jumpstarter Assistant');

// References to webviews for communication
let panelWebview: vscode.WebviewPanel | null = null;
let sidebarWebview: vscode.WebviewView | null = null;

export async function activate(context: vscode.ExtensionContext) {
  cliChannel.appendLine('Jumpstarter Assistant extension enabled');
  setConfigLogChannel(cliChannel);

  // Register sidebar webview provider
  const sidebarProvider = new SidebarWebviewProvider({
    context,
    cliChannel,
    getPanelWebview: () => panelWebview,
    onSidebarResolved: (view) => {
      sidebarWebview = view;
    }
  });
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(SidebarWebviewProvider.viewType, sidebarProvider)
  );

  const openPanelCmd = vscode.commands.registerCommand('jumpstarter.openPanel', async () => {
    const panel = vscode.window.createWebviewPanel(
      'jumpstarterPanel',
      'Jumpstarter Assistant',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true
      }
    );

    panelWebview = panel;

    const webviewRoot = vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview');
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [webviewRoot, context.extensionUri]
    };

    const assetsDir = vscode.Uri.joinPath(webviewRoot, 'assets');
    let assetsFiles: [string, vscode.FileType][] = [];

    try {
      assetsFiles = await vscode.workspace.fs.readDirectory(assetsDir);
    } catch {
      vscode.window.showErrorMessage(
        'Jumpstarter: webview bundle not found. Run "npm run build:webview" in the extension folder.'
      );
      panel.webview.html = '<html><body><p>Webview bundle not found.</p></body></html>';
      return;
    }

    const jsFile = assetsFiles.find(([name]) => name.endsWith('.js'));
    const cssFile = assetsFiles.find(([name]) => name.endsWith('.css'));

    if (!jsFile) {
      vscode.window.showErrorMessage(
        'Jumpstarter: JS asset for the webview was not found in dist/webview/assets.'
      );
      panel.webview.html = '<html><body><p>Webview JS bundle not found.</p></body></html>';
      return;
    }

    const scriptUri = panel.webview.asWebviewUri(vscode.Uri.joinPath(assetsDir, jsFile[0]));
    const styleUri = cssFile
      ? panel.webview.asWebviewUri(vscode.Uri.joinPath(assetsDir, cssFile[0]))
      : undefined;

    panel.webview.html = buildWebviewHtml(panel, scriptUri, styleUri);

    cliChannel.appendLine('[init] Loading configuration and presets...');
    const config = await loadJumpstarterConfig();

    if (config) {
      cliChannel.appendLine(`[init] Configuration loaded (base.cli.dir: ${config.base?.cli?.dir || 'undefined'})`);
      if (config.commands) {
        cliChannel.appendLine(`[init] Config commands count: ${config.commands.length}`);
      }
    } else {
      cliChannel.appendLine('[init] WARNING: No configuration file found or could not be loaded');
    }

    // Load merged commands (defaults + config overrides/additions)
    const presets = await getMergedCommands(context, config);
    cliChannel.appendLine(`[init] Merged commands loaded: ${presets.length}`);
    if (presets.length === 0) {
      cliChannel.appendLine('No hay comandos predefinidos en config/default-cli-commands.yaml ni en .jmp-ide.yaml');
    } else {
      const defaultCount = presets.filter(cmd => !config?.commands?.some(c => c.id === cmd.id)).length;
      const overrideCount = presets.length - defaultCount;
      cliChannel.appendLine(`[init] Commands breakdown: ${defaultCount} defaults, ${overrideCount} from config`);
    }

    setTimeout(() => {
      panel.webview.postMessage({
        type: 'presetCommands',
        commands: presets
      });
    }, 300);

    panel.webview.onDidReceiveMessage(async (msg) => {
      cliChannel.appendLine(`[webview] Received message type: ${msg.type}`);
      
      if (msg.type === 'requestPresetCommands') {
        panel.webview.postMessage({
          type: 'presetCommands',
          commands: presets
        });
        return;
      }
      
      switch (msg.type) {
        case 'runPreset':
          if (typeof msg.presetId === 'string') {
            await handleRunPreset({
              panel,
              presetId: msg.presetId,
              presets,
              baseConfig: config,
              cliChannel
            });
          }
          break;
        case 'fetchRepositories':
          cliChannel.appendLine('[webview] fetchRepositories message received, calling handleFetchRepositories');
          await handleFetchRepositories({
            panel,
            baseConfig: config,
            cliChannel
          });
          break;
        case 'fetchRepositoryTags':
          if (typeof msg.repositoryName === 'string' && typeof msg.namespace === 'string') {
            cliChannel.appendLine('[webview] fetchRepositoryTags message received');
            await handleFetchRepositoryTags({
              panel,
              repositoryName: msg.repositoryName,
              namespace: msg.namespace,
              cliChannel
            });
          }
          break;
        case 'panelToSidebar':
          // Forward message from panel to sidebar
          if (sidebarWebview) {
            sidebarWebview.webview.postMessage({
              type: 'panelToSidebar',
              ...msg
            });
          }
          break;
        default:
          cliChannel.appendLine(`[webview] Unknown message type: ${msg.type}`);
      }
    });

    // Clean up reference when panel is disposed
    panel.onDidDispose(() => {
      if (panelWebview === panel) {
        panelWebview = null;
      }
    });
  });

  context.subscriptions.push(openPanelCmd, cliChannel);
}

export function deactivate() {
  cliChannel.dispose();
}
