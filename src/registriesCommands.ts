import * as vscode from 'vscode';
import { JumpstarterConfig, RegistryConfig } from './config';

export interface QuayRepository {
  name: string;
  namespace: string;
  description?: string;
  is_public: boolean;
  is_starred: boolean;
  is_organization: boolean;
  last_modified?: number;
  popularity?: number;
  tags?: string[]; // Tags fetched separately
  [key: string]: any;
}

export interface QuayTag {
  name: string;
  reversion: boolean;
  start_ts: number;
  manifest_digest: string;
  is_manifest_list: boolean;
  size: number | null;
  last_modified: string;
  end_ts?: number;
  expiration?: string;
}

export interface QuayTagsResponse {
  tags: QuayTag[];
  page: number;
  has_additional: boolean;
}

export interface QuayApiResponse {
  repositories: QuayRepository[];
}

/**
 * Fetches repositories from Quay.io API for a given registry configuration.
 */
export async function fetchQuayRepositories(
  registry: RegistryConfig,
  logChannel?: { appendLine: (msg: string) => void }
): Promise<QuayRepository[]> {
  const { registry: registryUrl, organization } = registry;

  // Build the API URL
  // For quay.io, the format is: https://quay.io/api/v1/repository?namespace={organization}&public=true
  let apiUrl: string;
  
  if (registryUrl.includes('quay.io')) {
    apiUrl = `https://quay.io/api/v1/repository?namespace=${encodeURIComponent(organization)}&public=true`;
  } else {
    // For other registries, we might need different URL formats
    // For now, we'll assume a similar structure
    apiUrl = `https://${registryUrl}/api/v1/repository?namespace=${encodeURIComponent(organization)}&public=true`;
  }

  logChannel?.appendLine(`[registry] Fetching repositories from ${apiUrl}`);

  try {
    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    });

    logChannel?.appendLine(`[registry] HTTP response status: ${response.status} ${response.statusText}`);
    
    if (!response.ok) {
      await response.text().catch(() => 'Unable to read error response');
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const responseText = await response.text();
    const data: QuayApiResponse = JSON.parse(responseText);
    logChannel?.appendLine(`[registry] Fetched ${data.repositories?.length || 0} repositories`);
    
    return data.repositories || [];
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching repositories';
    logChannel?.appendLine(`[registry] Error: ${message}`);
    throw error;
  }
}

/**
 * Fetches information for a specific repository from Quay.io API.
 */
export async function fetchQuayRepository(
  organization: string,
  repositoryName: string,
  logChannel?: { appendLine: (msg: string) => void }
): Promise<QuayRepository | null> {
  const apiUrl = `https://quay.io/api/v1/repository/${encodeURIComponent(organization)}/${encodeURIComponent(repositoryName)}`;
  
  logChannel?.appendLine(`[registry] Fetching repository info from ${apiUrl}`);
  
  try {
    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    });

    logChannel?.appendLine(`[registry] Repository info HTTP response status: ${response.status} ${response.statusText}`);
    
    if (!response.ok) {
      await response.text().catch(() => 'Unable to read error response');
      logChannel?.appendLine(`[registry] Failed to fetch repository info for ${repositoryName}`);
      return null;
    }

    const responseText = await response.text();
    const data: QuayRepository = JSON.parse(responseText);
    logChannel?.appendLine(`[registry] Repository metadata fetched for ${data.name}`);
    
    return data;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logChannel?.appendLine(`[registry] Error fetching repository info for ${repositoryName}: ${message}`);
    return null;
  }
}

/**
 * Fetches tags with full information for a specific repository from Quay.io API.
 */
export async function fetchRepositoryTagsFull(
  organization: string,
  repositoryName: string,
  logChannel?: { appendLine: (msg: string) => void }
): Promise<QuayTag[]> {
  const apiUrl = `https://quay.io/api/v1/repository/${encodeURIComponent(organization)}/${encodeURIComponent(repositoryName)}/tag/?onlyActiveTags=true`;
  
  logChannel?.appendLine(`[registry] Fetching tags from ${apiUrl}`);
  
  try {
    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    });

    logChannel?.appendLine(`[registry] Tags HTTP response status: ${response.status} ${response.statusText}`);
    
    if (!response.ok) {
      await response.text().catch(() => 'Unable to read error response');
      logChannel?.appendLine(`[registry] Failed to fetch tags for ${repositoryName}, continuing without tags`);
      return [];
    }

    const responseText = await response.text();
    const data: QuayTagsResponse = JSON.parse(responseText);
    logChannel?.appendLine(`[registry] Found ${data.tags?.length || 0} tags for ${repositoryName}`);
    
    if (data.tags && data.tags.length > 0) {
      // Filter out sha256- tags
      const filteredTags = data.tags.filter(tag => tag.name && !tag.name.startsWith('sha256-'));
      
      // Remove duplicates by name, keeping the first occurrence
      const uniqueTags = filteredTags.filter((tag, index, array) => 
        array.findIndex(t => t.name === tag.name) === index
      );
      
      logChannel?.appendLine(`[registry] Returning ${uniqueTags.length} unique tags for ${repositoryName}`);
      return uniqueTags;
    }
    
    return [];
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logChannel?.appendLine(`[registry] Error fetching tags for ${repositoryName}: ${message}`);
    return [];
  }
}

/**
 * Fetches tags for a specific repository from Quay.io API.
 */
export async function fetchRepositoryTags(
  organization: string,
  repositoryName: string,
  logChannel?: { appendLine: (msg: string) => void }
): Promise<string[]> {
  const tags = await fetchRepositoryTagsFull(organization, repositoryName, logChannel);
  return tags.map(tag => tag.name);
}

/**
 * Fetches repositories from all configured registries and returns them as a table structure.
 */
export async function fetchAllRepositories(
  config: JumpstarterConfig | null,
  logChannel?: { appendLine: (msg: string) => void }
): Promise<QuayRepository[]> {
  logChannel?.appendLine(`[registry] fetchAllRepositories called`);
  logChannel?.appendLine(`[registry] Config is ${config ? 'present' : 'null'}`);
  
  if (!config?.registries || config.registries.length === 0) {
    logChannel?.appendLine('[registry] No registries configured');
    return [];
  }

  logChannel?.appendLine(`[registry] Found ${config.registries.length} registry configuration(s)`);
  const allRepositories: QuayRepository[] = [];

  for (let i = 0; i < config.registries.length; i++) {
    const registry = config.registries[i];
    logChannel?.appendLine(`[registry] Processing registry ${i + 1}/${config.registries.length}: ${registry.registry}/${registry.organization}`);
    
    try {
      // Si hay una imagen explícita definida, añadirla al listado sin consultar la API
      if (registry.image) {
        logChannel?.appendLine(`[registry] Image explicitly defined: ${registry.image}, adding to list`);
        const basicRepo: QuayRepository = {
          name: registry.image,
          namespace: registry.organization,
          description: undefined,
          is_public: true,
          is_starred: false,
          is_organization: false
        };
        allRepositories.push(basicRepo);
        logChannel?.appendLine(`[registry] Added explicit image: ${registry.organization}/${registry.image}`);
      } else {
        // Comportamiento original: consultar todas las imágenes de la organización
        if (registry.registry.includes('quay.io')) {
          logChannel?.appendLine(`[registry] Detected Quay.io registry, fetching...`);
          const repos = await fetchQuayRepositories(registry, logChannel);
          logChannel?.appendLine(`[registry] Successfully fetched ${repos.length} repositories from ${registry.registry}`);
          allRepositories.push(...repos);
        } else {
          logChannel?.appendLine(`[registry] Unsupported registry: ${registry.registry}`);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      logChannel?.appendLine(`[registry] Failed to fetch from ${registry.registry}: ${message}`);
      if (error instanceof Error && error.stack) {
        logChannel?.appendLine(`[registry] Error stack: ${error.stack}`);
      }
    }
  }

  logChannel?.appendLine(`[registry] Total repositories collected: ${allRepositories.length}`);
  logChannel?.appendLine(`[registry] NOTE: Tags will NOT be fetched automatically. They will be fetched on-demand when user opens the dropdown.`);
  
  // Tags will be fetched on-demand when user opens the dropdown
  // DO NOT fetch tags here - they will be requested individually via handleFetchRepositoryTags
  return allRepositories;
}

/**
 * Converts repositories to table format compatible with the webview.
 */
export function repositoriesToTable(
  repositories: QuayRepository[],
  logChannel?: { appendLine: (msg: string) => void }
): {
  columns: string[];
  headers: string[];
  rows: (string | number | boolean | null)[][];
} {
  logChannel?.appendLine(`[registry] Converting ${repositories.length} repositories to table format`);
  
  const columns = ['name', 'description', 'is_public', 'tags', 'last_modified'];
  const headers = ['Name', 'Description', 'Public', 'Tags', 'Last Modified'];

  const rows = repositories.map((repo, index) => {
    // Combine namespace and name for the Name column
    const fullName = repo.namespace && repo.name 
      ? `${repo.namespace}/${repo.name}`
      : repo.name || repo.namespace || '';
    
    // Tags column will be handled by the UI with a Select component
    // We pass the repository name and namespace so the UI can request tags on demand
    const row = [
      fullName,
      repo.description || '-',
      repo.is_public ? 'Yes' : 'No',
      null, // Tags will be handled by Select component in UI
      repo.last_modified
        ? new Date(repo.last_modified * 1000).toLocaleString()
        : '-'
    ];
    
    if (index === 0) {
      logChannel?.appendLine(`[registry] First row generated for ${fullName}`);
    }
    
    return row;
  });

  logChannel?.appendLine(`[registry] Generated ${rows.length} table rows`);
  return { columns, headers, rows };
}

