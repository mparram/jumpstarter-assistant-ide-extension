export interface PresetCommand {
  id: string;
  label: string;
  description?: string;
}

export interface TableMessage {
  title?: string;
  columns: string[];
  headers: string[];
  rows: (string | number | boolean | null)[][];
}

export interface TagInfo {
  name: string;
  last_modified: string;
}

export type IncomingMessage =
  | { type: 'presetCommands'; commands: PresetCommand[] }
  | ({ type: 'cliTable' } & TableMessage)
  | { type: 'cliError'; message: string }
  | { type: 'cliResult'; command: string; output: string; error?: string; fromPreset?: boolean }
  | ({ type: 'registryTable' } & TableMessage)
  | { type: 'registryError'; message: string }
  | { type: 'repositoryTags'; repositoryName: string; namespace: string; tags: TagInfo[] }
  | { type: 'repositoryTagsError'; repositoryName: string; namespace: string; message: string };

