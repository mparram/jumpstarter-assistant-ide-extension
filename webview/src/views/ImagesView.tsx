import { useEffect, useState } from 'react';
import {
  Table,
  Text,
  Stack,
  Alert,
  ScrollArea,
  Menu,
  TextInput,
  Button,
  Select
} from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import cx from 'clsx';
import classes from '../extension.module.css';
import type { TableMessage, IncomingMessage } from '../types';

interface ThreeDotsIconProps extends React.ComponentPropsWithoutRef<'svg'> {
  size?: number | string;
}

function ThreeDotsIcon({ size = 16, style, ...others }: ThreeDotsIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 192 512"
      fill="currentColor"
      aria-hidden="true"
      role="img"
      style={{ width: size, height: size, ...style }}
      {...others}
    >
      <path d="M96 184c39.8 0 72 32.2 72 72s-32.2 72-72 72-72-32.2-72-72 32.2-72 72-72zM24 80c0 39.8 32.2 72 72 72s72-32.2 72-72S135.8 8 96 8 24 40.2 24 80zm0 352c0 39.8 32.2 72 72 72s72-32.2 72-72-32.2-72-72-72-72 32.2-72 72z"></path>
    </svg>
  );
}

interface ImagesViewProps {
  vscode: { postMessage(message: unknown): void } | null;
}

export function ImagesView({ vscode }: ImagesViewProps) {
  const [table, setTable] = useState<TableMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [repositoryTags, setRepositoryTags] = useState<Record<string, Array<{ name: string; last_modified: string }>>>({});
  const [loadingTags, setLoadingTags] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (vscode) {
      setLoading(true);
      setError(null);
      setTable(null);
      
      setTimeout(() => {
        vscode.postMessage({
          type: 'fetchRepositories'
        });
      }, 100);
    } else {
      setError('VS Code API not available');
      setLoading(false);
    }
  }, [vscode]);

  useEffect(() => {
    const handler = (event: MessageEvent<IncomingMessage>) => {
      const msg = event.data;
      
      switch (msg.type) {
        case 'registryTable':
          setTable({
            title: msg.title,
            columns: msg.columns,
            headers: msg.headers,
            rows: msg.rows
          });
          setError(null);
          setLoading(false);
          break;
        case 'registryError':
          setError(msg.message);
          setLoading(false);
          break;
        case 'repositoryTags':
          const repoKey = `${msg.namespace}/${msg.repositoryName}`;
          setRepositoryTags((prev) => ({
            ...prev,
            [repoKey]: msg.tags
          }));
          setLoadingTags((prev) => {
            const next = new Set(prev);
            next.delete(repoKey);
            return next;
          });
          break;
        case 'repositoryTagsError':
          const errorRepoKey = `${msg.namespace}/${msg.repositoryName}`;
          setLoadingTags((prev) => {
            const next = new Set(prev);
            next.delete(errorRepoKey);
            return next;
          });
          break;
      }
    };

    window.addEventListener('message', handler as any);
    return () => {
      window.removeEventListener('message', handler as any);
    };
  }, []);

  const filterData = (
    rows: (string | number | boolean | null)[][],
    query: string
  ): Array<{ row: (string | number | boolean | null)[]; originalIndex: number }> => {
    if (!query.trim()) {
      return rows.map((row, idx) => ({ row, originalIndex: idx }));
    }
    const lowerQuery = query.toLowerCase().trim();
    return rows
      .map((row, idx) => ({ row, originalIndex: idx }))
      .filter(({ row }) =>
        row.some((cell) => String(cell || '').toLowerCase().includes(lowerQuery))
      );
  };

  const filteredRows = table ? filterData(table.rows, search) : [];

  return (
    <Stack gap="md" p="md">
      <Text size="xl" fw={600}>OCI Images</Text>
      {table && table.rows.length > 0 && (
        <TextInput
          placeholder="Search by any field"
          size="xs"
          w={200}
          leftSection={<IconSearch size={16} stroke={1.5} />}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      )}

      {error && (
        <Alert color="red" title="Error" variant="light" radius="sm">
          {error}
        </Alert>
      )}

      {loading && (
        <Stack gap="xs">
          <Text size="xs" c="dimmed">
            Loading repositories...
          </Text>
        </Stack>
      )}

      {!loading && !table && !error && (
        <Text size="xs" c="dimmed">
          Loading repositories...
        </Text>
      )}

      {table && table.rows.length > 0 && (
        <Stack gap="xs">
          {table.title && (
            <Text fw={500} size="xs">
              {table.title}
            </Text>
          )}
          <ScrollArea
            h={600}
            onScrollPositionChange={({ y }) => setScrolled(y !== 0)}
          >
            <Table
              miw={700}
              striped
              highlightOnHover
              withTableBorder
              withColumnBorders
              verticalSpacing="xs"
              horizontalSpacing="xs"
              style={{ width: '100%' }}
            >
              <Table.Thead className={cx(classes.header, { [classes.scrolled]: scrolled })}>
                <Table.Tr>
                  {table.headers.map((header) => (
                    <Table.Th key={header}>{header}</Table.Th>
                  ))}
                  <Table.Th style={{ width: 40 }}></Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filteredRows.length > 0 ? (
                  filteredRows.map(({ row, originalIndex }) => {
                    const fullName = row[table.columns.indexOf('name')] as string;
                    const parts = fullName.split('/');
                    const namespace = parts.length > 1 ? parts[0] : '';
                    const repoName = parts.length > 1 ? parts.slice(1).join('/') : fullName;
                    
                    return (
                      <Table.Tr key={originalIndex}>
                        {row.map((cell, cIdx) => {
                        const colKey = table.columns[cIdx];
                        const cellStyle =
                          colKey === 'name'
                            ? { whiteSpace: 'nowrap' as const }
                            : undefined;

                        if (colKey === 'tags') {
                          const fullName = row[table.columns.indexOf('name')] as string;
                          const parts = fullName.split('/');
                          const namespace = parts.length > 1 ? parts[0] : '';
                          const repoName = parts.length > 1 ? parts.slice(1).join('/') : fullName;
                          const repoKey = namespace && repoName ? `${namespace}/${repoName}` : fullName;
                          const tags = repositoryTags[repoKey] || [];
                          const isLoading = loadingTags.has(repoKey);
                          const tagNames = tags.map(t => t.name);

                          return (
                            <Table.Td key={cIdx} style={cellStyle}>
                              <Select
                                placeholder={isLoading ? "Loading tags..." : "Select tag"}
                                data={tagNames}
                                size="xs"
                                searchable
                                disabled={isLoading}
                                onDropdownOpen={() => {
                                  if (!repositoryTags[repoKey] && !isLoading && vscode) {
                                    setLoadingTags((prev) => new Set(prev).add(repoKey));
                                    vscode.postMessage({
                                      type: 'fetchRepositoryTags',
                                      repositoryName: repoName,
                                      namespace: namespace
                                    });
                                  }
                                }}
                                onChange={(value) => {
                                  if (value && table) {
                                    const selectedTag = tags.find(t => t.name === value);
                                    if (selectedTag && selectedTag.last_modified) {
                                      const lastModifiedIndex = table.columns.indexOf('last_modified');
                                      if (lastModifiedIndex >= 0) {
                                        setTable((prevTable) => {
                                          if (!prevTable) return prevTable;
                                          const updatedRows = prevTable.rows.map((r, idx) => {
                                            if (idx === originalIndex) {
                                              const newRow = [...r];
                                              const date = new Date(selectedTag.last_modified);
                                              if (!isNaN(date.getTime())) {
                                                newRow[lastModifiedIndex] = date.toLocaleString();
                                              } else {
                                                newRow[lastModifiedIndex] = selectedTag.last_modified;
                                              }
                                              return newRow;
                                            }
                                            return r;
                                          });
                                          return {
                                            ...prevTable,
                                            rows: updatedRows
                                          };
                                        });
                                      }
                                    }
                                  }
                                }}
                                style={{ minWidth: 150 }}
                              />
                            </Table.Td>
                          );
                        }

                        return (
                          <Table.Td key={cIdx} style={cellStyle}>
                            {cell !== null ? String(cell) : ''}
                          </Table.Td>
                        );
                      })}
                      <Table.Td>
                        <Menu
                          transitionProps={{ transition: 'pop' }}
                          position="bottom-end"
                          withinPortal
                        >
                          <Menu.Target>
                            <Button
                              variant="subtle"
                              size="xs"
                              style={{ padding: 4 }}
                              aria-label="Actions"
                            >
                              <ThreeDotsIcon size={16} />
                            </Button>
                          </Menu.Target>
                          <Menu.Dropdown>
                            <Menu.Item>Pull Image</Menu.Item>
                            <Menu.Item>View Details</Menu.Item>
                            <Menu.Item>Copy URL</Menu.Item>
                          </Menu.Dropdown>
                        </Menu>
                      </Table.Td>
                    </Table.Tr>
                  );
                })
                ) : (
                  <Table.Tr>
                    <Table.Td colSpan={table.headers.length + 1}>
                      <Text fw={500} ta="center" size="xs">
                        Nothing found
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                )}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Stack>
      )}

      {!loading && table && table.rows.length === 0 && !error && (
        <Text size="xs" c="dimmed">
          No repositories found.
        </Text>
      )}
    </Stack>
  );
}
