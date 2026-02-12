import { useEffect, useState } from 'react';
import {
  Select,
  Button,
  Table,
  Text,
  Group,
  Stack,
  Alert,
  ScrollArea,
  Menu,
  TextInput
} from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import cx from 'clsx';
import classes from '../extension.module.css';
import type { PresetCommand, TableMessage, IncomingMessage } from '../types';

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

interface CliViewProps {
  vscode: { postMessage(message: unknown): void } | null;
}

export function CliView({ vscode }: CliViewProps) {
  const [presets, setPresets] = useState<PresetCommand[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [table, setTable] = useState<TableMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handler = (event: MessageEvent<IncomingMessage>) => {
      const msg = event.data;
      switch (msg.type) {
        case 'presetCommands':
          setPresets(msg.commands);
          setSelectedPresetId((current) => {
            if (!current && msg.commands.length > 0) {
              return msg.commands[0].id;
            }
            return current;
          });
          break;
        case 'cliTable':
          setTable({
            title: msg.title,
            columns: msg.columns,
            headers: msg.headers,
            rows: msg.rows
          });
          setError(null);
          setLoading(false);
          break;
        case 'cliError':
          setError(msg.message);
          setLoading(false);
          break;
        case 'cliResult':
          setLoading(false);
          break;
      }
    };

    window.addEventListener('message', handler as any);
    
    if (vscode) {
      vscode.postMessage({ type: 'requestPresetCommands' });
    }
    
    return () => {
      window.removeEventListener('message', handler as any);
    };
  }, [vscode]);

  const runPreset = () => {
    if (!vscode || !selectedPresetId) {
      return;
    }
    setLoading(true);
    setError(null);
    vscode.postMessage({
      type: 'runPreset',
      presetId: selectedPresetId
    });
  };

  const presetOptions = presets.map((p) => ({
    value: p.id,
    label: p.label || p.id
  }));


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
      <Text size="xl" fw={600}>CLI Commands</Text>
      <Group align="flex-end" gap="xs" justify="space-between">
        <Group align="flex-end" gap="xs">
          <Select
            label="Preset command"
            placeholder={presetOptions.length === 0 ? "No commands available" : "Select a command"}
            data={presetOptions}
            value={selectedPresetId}
            onChange={(value) => {
              // Only update if a different value is selected
              if (value && value !== selectedPresetId) {
                setSelectedPresetId(value);
              }
            }}
            size="xs"
            w={320}
            disabled={presetOptions.length === 0}
            clearable={false}
            allowDeselect={false}
          />
          <Button
            onClick={runPreset}
            loading={loading}
            disabled={!selectedPresetId}
            size="xs"
          >
            Run
          </Button>
        </Group>
        {table && (
          <TextInput
            placeholder="Search by any field"
            size="xs"
            w={200}
            leftSection={<IconSearch size={16} stroke={1.5} />}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        )}
      </Group>

      {error && (
        <Alert color="red" title="Error" variant="light" radius="sm">
          {error}
        </Alert>
      )}

      {table && (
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
                  {table.headers.map((header, hIdx) => {
                    const colKey = table.columns[hIdx];
                    const headerStyle =
                      colKey === 'name'
                        ? { whiteSpace: 'nowrap' as const, minWidth: '200px' }
                        : undefined;
                    return (
                      <Table.Th key={header} style={headerStyle}>{header}</Table.Th>
                    );
                  })}
                  <Table.Th style={{ width: 40 }}></Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filteredRows.length > 0 ? (
                  filteredRows.map(({ row, originalIndex }) => (
                    <Table.Tr key={originalIndex}>
                      {row.map((cell, cIdx) => {
                        const colKey = table.columns[cIdx];
                        const cellStyle =
                          colKey === 'name'
                            ? { whiteSpace: 'nowrap' as const, minWidth: '200px' }
                            : colKey === 'namespace'
                            ? { whiteSpace: 'nowrap' as const }
                            : undefined;
                        return (
                          <Table.Td key={cIdx} style={cellStyle}>
                            {cell as any}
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
                            <Menu.Item>SSH</Menu.Item>
                            <Menu.Item>VNC</Menu.Item>
                            <Menu.Item>Set boot image</Menu.Item>
                            <Menu.Item>Restart</Menu.Item>
                            <Menu.Item>Unlease</Menu.Item>
                          </Menu.Dropdown>
                        </Menu>
                      </Table.Td>
                    </Table.Tr>
                  ))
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

      {!table && !error && (
        <Text size="xs" c="dimmed">
          Run a command to see the results.
        </Text>
      )}

      {loading && (
        <Text size="xs" c="dimmed">
          Running command...
        </Text>
      )}
    </Stack>
  );
}
