Jumpstarter Assistant Extension
===============================

An IDE extension for VS Code to integrate **Jumpstarter** and components from its ecosystem (CLI, OCI registries, observability, ...).  
It provides a modern React + Mantine webview with a left navigation sidebar and focused views for CLI commands and OCI images.

Features
--------

### CLI Commands View

The CLI Commands view allows you to execute Jumpstarter commands in two ways:

- **Preset Commands**: Run predefined commands from:
  - `config/default-cli-commands.yaml` (built-in defaults)
- **Custom / Workspace Commands**: Any additional commands you configure under `commands` in `.jmp-ide.yaml`.

Command results are automatically parsed and displayed in an interactive table with:

- Search box to filter rows by any field.
- Non-wrapping `name` column to keep host names readable.
- Action menu per row for quick operations (e.g. SSH, VNC, set boot image, restart, unlease) — actions are placeholders you can adapt to your workflows.

### OCI Images View

The Images view connects to OCI registries (primarily Quay.io) to display information about container images:

- **Repository listing**:
  - Fetch all repositories for a given `registry`/`organization` (e.g. Quay.io).
  - Or list only explicitly configured images (when `image` is set in `.jmp-ide.yaml`).
- **Tag information**:
  - Tags are fetched **on-demand** when you open the tag dropdown for a repository.
  - Selecting a tag can update the `last_modified` column with a nicely formatted timestamp.
- **Repository details**:
  - Name (namespace/name), description, public/private status, last modified date.
- **Search**:
  - Filter repositories by any field using a search box above the table.

Configuration
-------------

1. **Create a `.jmp-ide.yaml` file** at your workspace root  
   (you can start from `.jmp-ide.yaml.example`).

2. **Configure the CLI path (optional)**:

   ```yaml
   base:
     cli:
       dir: /path/to/jumpstarter   # Optional; defaults to using 'jmp' from PATH
   ```

   - If `base.cli.dir` is set, the extension will look for `jmp` at:
     - `<dir>/bin/jmp`
   - If not set, it will simply invoke `jmp` and rely on your `PATH`.

3. **Configure registries for the Images view**:

   ```yaml
   registries:
     - registry: quay.io
       organization: your-org
       # Optional: specify a specific image instead of fetching all
       # image: specific-image-name
   ```

   - If `image` is **not** set:
     - The extension will query the Quay API for all repositories under the given `organization`.
   - If `image` **is** set:
     - The extension will add that specific `<organization>/<image>` entry without calling the API for the whole org.

4. **Define custom CLI commands (optional)**:

   ```yaml
   commands:
     - id: my_custom_command
       label: "My Custom Command"
       description: "Get exporters in JSON format"
       command: "get"
       args:
         - "exporters"
         - "-ojson"
       output:
         - key: labels
           type: labels
   ```

   These commands will be merged with the defaults from `config/default-cli-commands.yaml`.  
   You can override existing commands by reusing the same `id`.

Basic Usage (Development)
-------------------------

1. **Install dependencies and build**:

   ```bash
   # In the extension root
   npm run install-build
   ```

2. **Run in VS Code (debug mode)**:

   - Open this `extension/` folder in VS Code.
   - Press `F5` to start the **Extension Development Host**.
   - The development host opens `${workspaceFolder}/hack/dev_workspace` (configured in `.vscode/launch.json`), which already includes a sample `.jmp-ide.yaml`.
   - Open the extension "Jumpstarter" from the activity bar.
   - And/or run the command: `Jumpstarter: Open assistant panel`.

Packaging & Installation (VSIX)
-------------------------------

If you want to install the extension locally without running in debug mode:

1. **Build the extension**:

   ```bash
   npm run install-build
   ```

2. **Package as VSIX** (using `vsce`):

   ```bash
   # If you don't have vsce globally:
   npm install -g @vscode/vsce

   # From the extension root:
   vsce package
   # or:
   # npx @vscode/vsce package
   ```

   This will produce a file like:

   ```text
   jumpstarter-assistant-0.0.1.vsix
   ```

3. **Install the VSIX in VS Code**:

   - From the UI:
     - Open the Extensions view.
     - Click the `…` menu > **Install from VSIX…**.
     - Select the generated `.vsix` file.
   - Or from the CLI:

     ```bash
     code --install-extension jumpstarter-assistant-0.0.1.vsix
     ```

Developer Guide
---------------

### Prerequisites

- Node.js (v20 or higher recommended)
- npm
- VS Code with Extension Development Host support
- TypeScript

### Project Structure

```text
extension/
├── src/                           # Extension backend (TypeScript)
│   ├── extension.ts               # Main extension entry point
│   ├── cliCommands.ts             # Default + workspace CLI commands
│   ├── config.ts                  # .jmp-ide.yaml loading and parsing
│   ├── jsonTable.ts               # JSON -> table conversion for CLI output
│   └── registriesCommands.ts      # Quay / OCI registries integration
├── webview/                       # Main panel webview (React + Vite + Mantine)
│   ├── src/
│   ├── vite.config.ts
│   └── package.json
├── webview-sidebar/               # Sidebar webview (React + Vite + Mantine)
│   ├── src/
│   ├── vite.config.ts
│   └── package.json
├── config/                        # Default configuration files
│   └── default-cli-commands.yaml
├── hack/
│   └── dev_workspace/             # Optional local dev workspace helpers
├── out/                           # Compiled backend (generated)
├── dist/                          # Built webviews (generated)
│   ├── webview/
│   └── webview-sidebar/
├── package.json                   # Extension manifest / scripts
└── tsconfig.json
```

### Build and Debug Notes

- For a quick start, use **Basic Usage (Development)** above.
- Build commands are listed in **Available Scripts**.
- The debug launch setup is in `.vscode/launch.json` (`"Extension"` configuration).

### Development Workflow

1. Make changes to the code.
2. Rebuild the affected part:
   - Backend: `npm run compile` (or `npm run watch`)
   - Main webview: `npm run build:webview`
   - Sidebar webview: `npm run build:webview:sidebar`
   - Both webviews: `npm run build:webview:all`
3. Reload the Extension Development Host window (or restart debugging).
4. Test your changes.

### Debugging

- **Backend debugging**:
  - Set breakpoints in `src/*.ts`.
  - The debugger attaches automatically when running in debug mode.
  - Logs are written to the **“Jumpstarter Assistant”** output channel.

- **Webview debugging**:
  - Right-click inside the webview panel > **Inspect** to open DevTools.
  - Use browser DevTools for React/Mantine debugging.

### Available Scripts

- `npm run install-build`  – Install dependencies (root + both webviews) and build everything.
- `npm run build`          – Build backend and both webviews.
- `npm run compile`        – Compile TypeScript backend only.
- `npm run watch`          – Watch mode for TypeScript compilation.
- `npm run build:webview`  – Build the main React webview only.
- `npm run build:webview:sidebar` – Build the sidebar React webview only.
- `npm run build:webview:all` – Build both webviews.
- `npm run vscode:prepublish` – Prepare for publishing (builds everything).

### Testing

Currently, testing is done manually through the Extension Development Host.  
Future improvements may include automated tests.

### Troubleshooting

- **CLI not found**:  
  Ensure `jmp` is in your `PATH` or configure `base.cli.dir` in `.jmp-ide.yaml`.

- **Webview not loading**:  
  Check that the webviews were built successfully and folders exist:
  - `dist/webview`
  - `dist/webview-sidebar`

- **Registry errors**:  
  Verify registry configuration in `.jmp-ide.yaml` and your network connectivity.

- **Build errors**:  
  Ensure all dependencies are installed in root and both webviews (`webview/` and `webview-sidebar/`), or run `npm run install-build`.

