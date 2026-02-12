import * as vscode from 'vscode';
import { loadJumpstarterConfig } from './config';
import { handleFetchClientConfigs, handleFetchExporters, handleUseClientConfig } from './extensionHandlers';
import { buildSidebarWebviewHtml } from './webviewHtml';

type LogChannel = { appendLine: (msg: string) => void };

interface SidebarWebviewProviderDeps {
  context: vscode.ExtensionContext;
  cliChannel: LogChannel;
  getPanelWebview: () => vscode.WebviewPanel | null;
  onSidebarResolved: (view: vscode.WebviewView) => void;
}

export class SidebarWebviewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'jumpstarterSidebar';

  private readonly context: vscode.ExtensionContext;
  private readonly cliChannel: LogChannel;
  private readonly getPanelWebview: () => vscode.WebviewPanel | null;
  private readonly onSidebarResolved: (view: vscode.WebviewView) => void;

  constructor(deps: SidebarWebviewProviderDeps) {
    this.context = deps.context;
    this.cliChannel = deps.cliChannel;
    this.getPanelWebview = deps.getPanelWebview;
    this.onSidebarResolved = deps.onSidebarResolved;
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    this.onSidebarResolved(webviewView);

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview-sidebar'),
        this.context.extensionUri
      ]
    };

    const webviewRoot = vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview-sidebar');
    const assetsDir = vscode.Uri.joinPath(webviewRoot, 'assets');

    vscode.workspace.fs.readDirectory(assetsDir).then(
      (assetsFiles) => {
        const jsFile = assetsFiles.find(([name]) => name.endsWith('.js'));
        const cssFile = assetsFiles.find(([name]) => name.endsWith('.css'));

        if (!jsFile) {
          this.cliChannel.appendLine('[sidebar] ERROR: JS asset not found');
          webviewView.webview.html = '<html><body><p>Sidebar bundle not found. Run "npm run build:webview:sidebar"</p></body></html>';
          return;
        }

        const scriptUri = webviewView.webview.asWebviewUri(vscode.Uri.joinPath(assetsDir, jsFile[0]));
        const styleUri = cssFile
          ? webviewView.webview.asWebviewUri(vscode.Uri.joinPath(assetsDir, cssFile[0]))
          : undefined;

        webviewView.webview.html = buildSidebarWebviewHtml(webviewView.webview, scriptUri, styleUri);
      },
      () => {
        this.cliChannel.appendLine('[sidebar] WARNING: Assets directory not found');
        webviewView.webview.html = '<html><body><p>Sidebar bundle not found. Run "npm run build:webview:sidebar"</p></body></html>';
      }
    );

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      this.cliChannel.appendLine(`[sidebar] Received message type: ${msg.type}`);

      switch (msg.type) {
        case 'requestExporters': {
          this.cliChannel.appendLine('[sidebar] requestExporters message received, calling handleFetchExporters');
          const config = await loadJumpstarterConfig();
          await handleFetchExporters({
            webview: webviewView.webview,
            baseConfig: config,
            cliChannel: this.cliChannel
          });
          break;
        }
        case 'requestClientConfigs': {
          this.cliChannel.appendLine('[sidebar] requestClientConfigs message received, calling handleFetchClientConfigs');
          const config = await loadJumpstarterConfig();
          await handleFetchClientConfigs({
            webview: webviewView.webview,
            baseConfig: config,
            cliChannel: this.cliChannel
          });
          break;
        }
        case 'requestUseClientConfig': {
          if (typeof msg.alias !== 'string' || msg.alias.trim().length === 0) {
            webviewView.webview.postMessage({
              type: 'clientConfigUseError',
              alias: '',
              message: 'Invalid client config alias'
            });
            break;
          }

          this.cliChannel.appendLine('[sidebar] requestUseClientConfig message received, calling handleUseClientConfig');
          const config = await loadJumpstarterConfig();
          await handleUseClientConfig({
            webview: webviewView.webview,
            baseConfig: config,
            alias: msg.alias,
            cliChannel: this.cliChannel
          });
          break;
        }
        case 'sidebarAction': {
          const panelWebview = this.getPanelWebview();
          if (panelWebview) {
            panelWebview.webview.postMessage({
              type: 'sidebarToPanel',
              action: msg.action,
              data: msg.data
            });
          }
          break;
        }
        case 'sidebarToPanel': {
          const panelWebview = this.getPanelWebview();
          if (panelWebview) {
            panelWebview.webview.postMessage({
              type: 'sidebarToPanel',
              ...msg
            });
          }
          break;
        }
        default:
          this.cliChannel.appendLine(`[sidebar] Unknown message type: ${msg.type}`);
      }
    });

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        this.cliChannel.appendLine('[sidebar] Sidebar became visible');
      }
    });
  }
}

