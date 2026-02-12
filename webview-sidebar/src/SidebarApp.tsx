import { useEffect, useState, useMemo } from 'react';
import { Stack, Button, Text, Select, Accordion, Chip, Group, Autocomplete, NumberInput, ActionIcon, Loader } from '@mantine/core';
import {
  Terminal,
  Cog,
  Window,
  Search,
  Plus,
  Minus
} from '@boxicons/react';
import classes from './sidebar.module.css';
import { Logo } from './Logo';
declare function acquireVsCodeApi(): { postMessage(message: unknown): void };

interface ActionButton {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
  action: string;
}

const actionButtons: ActionButton[] = [
  { id: 'config', label: 'Config', icon: Cog, action: 'config' },
  { id: 'open-assistant', label: 'Open Assistant webview', icon: Window, action: 'openAssistant' },
  { id: 'cli', label: 'CLI', icon: Terminal, action: 'cli' }
];

const defaultEnvironments = [
  { value: 'none', label: '-' }
];

interface Exporter {
  namespace: string;
  name: string;
  labels: Record<string, string>;
  lease: any;
}

function SidebarApp() {
  const [vscode, setVscode] = useState<{ postMessage(message: unknown): void } | null>(null);
  const [selectedEnvironment, setSelectedEnvironment] = useState<string>('none');
  const [activeEnvironment, setActiveEnvironment] = useState<string | null>(null);
  const [environmentOptions, setEnvironmentOptions] = useState<Array<{ value: string; label: string }>>(
    defaultEnvironments
  );
  const [environmentSwitching, setEnvironmentSwitching] = useState<boolean>(false);
  const [showInUse] = useState<boolean>(false);
  const [searchValue, setSearchValue] = useState<string>('');
  const [exporters, setExporters] = useState<Exporter[]>([]);
  const [exportersLoading, setExportersLoading] = useState<boolean>(true);
  const [accordionValue, setAccordionValue] = useState<string | null>(null);
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  const [selectedExporter, setSelectedExporter] = useState<string | null>(null);
  const [hours, setHours] = useState<number>(2);
  const isEnvironmentLoading = environmentOptions.length === 1 && environmentOptions[0].value === 'none';

  useEffect(() => {
    const api = typeof acquireVsCodeApi !== 'undefined' ? acquireVsCodeApi() : null;
    setVscode(api);
    
    // Request exporters when sidebar opens
    if (api) {
      setExportersLoading(true);
      api.postMessage({ type: 'requestExporters' });
      api.postMessage({ type: 'requestClientConfigs' });
    }
  }, []);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data;
      switch (msg.type) {
        case 'clientConfigsData': {
          const environments = Array.isArray(msg.environments)
            ? msg.environments.filter((env: unknown) => typeof env === 'string')
            : [];
          const options = environments.map((alias: string) => ({ value: alias, label: alias }));

          if (options.length > 0) {
            setEnvironmentOptions(options);
          }

          const currentConfig = typeof msg.currentConfig === 'string' ? msg.currentConfig : null;
          if (currentConfig && options.some((option: { value: string; label: string }) => option.value === currentConfig)) {
            setActiveEnvironment(currentConfig);
            setSelectedEnvironment(currentConfig);
          } else if (options.length > 0 && selectedEnvironment === 'none') {
            setSelectedEnvironment(options[0].value);
          }
          break;
        }
        case 'clientConfigsError':
          console.error('[sidebar] Error fetching client configs:', msg.message);
          break;
        case 'clientConfigUseSuccess': {
          const alias = typeof msg.alias === 'string' ? msg.alias : null;
          if (alias) {
            setActiveEnvironment(alias);
            setSelectedEnvironment(alias);
          }
          setEnvironmentSwitching(false);

          // Reload exporters for the newly active config
          setExportersLoading(true);
          setExporters([]);
          setSelectedLabels([]);
          setSearchValue('');
          setSelectedExporter(null);
          if (vscode) {
            vscode.postMessage({ type: 'requestExporters' });
            vscode.postMessage({
              type: 'sidebarAction',
              action: 'environmentChange',
              data: { environment: alias }
            });
          }
          break;
        }
        case 'clientConfigUseError':
          console.error('[sidebar] Error setting active client config:', msg.message);
          setEnvironmentSwitching(false);
          if (activeEnvironment) {
            setSelectedEnvironment(activeEnvironment);
          }
          break;
        case 'exportersData':
          console.log('[sidebar] Received exporters data:', msg.exporters?.length || 0, 'items');
          setExporters(msg.exporters || []);
          setExportersLoading(false);
          break;
        case 'exportersError':
          console.error('[sidebar] Error fetching exporters:', msg.message);
          setExporters([]);
          setExportersLoading(false);
          break;
        case 'panelToSidebar':
          // Handle messages from panel
          console.log('[sidebar] Received from panel:', msg);
          break;
        case 'sidebarStateUpdate':
          // Handle state updates
          console.log('[sidebar] State update:', msg);
          break;
        default:
          console.log('[sidebar] Unknown message:', msg);
      }
    };

    window.addEventListener('message', handler);
    return () => {
      window.removeEventListener('message', handler);
    };
  }, [vscode, activeEnvironment, selectedEnvironment]);

  const handleAction = (action: string) => {
    if (!vscode) {
      return;
    }

    vscode.postMessage({
      type: 'sidebarAction',
      action,
      data: { environment: selectedEnvironment }
    });

    // Also send to panel if needed
    vscode.postMessage({
      type: 'sidebarToPanel',
      action,
      data: { environment: selectedEnvironment }
    });
  };

  const handleEnvironmentChange = (value: string | null) => {
    if (!value || !vscode) {
      return;
    }

    // No-op if selecting the already active config
    if (value === activeEnvironment) {
      setSelectedEnvironment(value);
      return;
    }

    setSelectedEnvironment(value);
    setEnvironmentSwitching(true);
    vscode.postMessage({
      type: 'requestUseClientConfig',
      alias: value
    });
  };

  const handleAccordionChange = (value: string | null) => {
    setAccordionValue(value);
    // Reset filters when accordion is closed
    if (value !== 'request-lease') {
      setSelectedLabels([]);
      setSearchValue('');
      setSelectedExporter(null);
    }
  };

  const handleExporterSelect = (exporterName: string) => {
    // If clicking the same exporter, deselect it
    if (selectedExporter === exporterName) {
      setSelectedExporter(null);
    } else {
      // Select the new exporter (deselects the previous one automatically)
      setSelectedExporter(exporterName);
    }
  };

  const handleHoursDecrease = () => {
    setHours((prev) => Math.max(0, prev - 1));
  };

  const handleHoursIncrease = () => {
    setHours((prev) => Math.min(99, prev + 1));
  };

  const handleHoursChange = (value: string | number) => {
    const numValue = typeof value === 'string' ? parseInt(value, 10) || 0 : value;
    const clampedValue = Math.max(0, Math.min(99, numValue));
    setHours(clampedValue);
  };

  // Get labels from selected exporter
  const selectedExporterLabels = useMemo(() => {
    if (!selectedExporter) {
      return [];
    }
    const exporter = exporters.find((e) => e.name === selectedExporter);
    if (!exporter || !exporter.labels) {
      return [];
    }
    return Object.entries(exporter.labels).map(([key, value]) => `${key}=${String(value)}`);
  }, [selectedExporter, exporters]);

  // Get available labels from selected exporter that are not already selected
  const availableExporterLabels = useMemo(() => {
    return selectedExporterLabels.filter((label) => !selectedLabels.includes(label));
  }, [selectedExporterLabels, selectedLabels]);

  const handleRequestLease = () => {
    if (!vscode || !selectedExporter) {
      return;
    }
    // Send request lease message to backend
    vscode.postMessage({
      type: 'requestLease',
      exporter: selectedExporter,
      hours: hours,
      labels: selectedLabels
    });
  };

  // First, filter exporters by selected labels (for suggestions, we don't consider showInUse)
  const exportersForSuggestions = useMemo(() => {
    if (selectedLabels.length === 0) {
      return exporters;
    }
    return exporters.filter((exporter) => {
      return selectedLabels.every((labelFilter) => {
        const [key, value] = labelFilter.split('=');
        // Convert both to string for comparison, as labels can be strings, numbers, or booleans
        const exporterValue = String(exporter.labels?.[key] ?? '');
        return exporterValue === value;
      });
    });
  }, [exporters, selectedLabels]);

  // Extract unique labels from filtered exporters in format "key=value"
  // This ensures suggestions are progressively narrowed down
  const availableLabels = useMemo(() => {
    const labelSet = new Set<string>();
    exportersForSuggestions.forEach((exporter) => {
      Object.entries(exporter.labels || {}).forEach(([key, value]) => {
        // Convert value to string for consistency
        labelSet.add(`${key}=${String(value)}`);
      });
    });
    return Array.from(labelSet).sort();
  }, [exportersForSuggestions]);

  // Filter labels based on search input
  const filteredLabelSuggestions = useMemo(() => {
    if (!searchValue.trim()) {
      return availableLabels.filter((label) => !selectedLabels.includes(label));
    }
    const lowerQuery = searchValue.toLowerCase();
    return availableLabels
      .filter((label) => !selectedLabels.includes(label))
      .filter((label) => label.toLowerCase().includes(lowerQuery));
  }, [searchValue, availableLabels, selectedLabels]);

  // Filter exporters based on selected labels and showInUse
  const filteredExporters = useMemo(() => {
    let filtered = exportersForSuggestions;

    // Filter by showInUse checkbox
    if (!showInUse) {
      filtered = filtered.filter((exporter) => !exporter.lease);
    }

    return filtered;
  }, [exportersForSuggestions, showInUse]);

  // Deselect exporter and clean up when exporters list is hidden (>10)
  useEffect(() => {
    if (filteredExporters.length > 10 && selectedExporter) {
      setSelectedExporter(null);
    }
  }, [filteredExporters.length, selectedExporter]);

  const handleLabelSelect = (label: string) => {
    if (!selectedLabels.includes(label)) {
      setSelectedLabels([...selectedLabels, label]);
      setSearchValue(''); // Clear search input
    }
  };

  const handleLabelRemove = (label: string) => {
    setSelectedLabels(selectedLabels.filter((l) => l !== label));
  };

  const handleAutocompleteChange = (value: string) => {
    setSearchValue(value);
    // If the value matches exactly a suggestion, select it
    const exactMatch = filteredLabelSuggestions.find(
      (label) => label.toLowerCase() === value.toLowerCase()
    );
    if (exactMatch) {
      handleLabelSelect(exactMatch);
    }
  };

  return (
    <div className={classes.container}>
      <Stack gap={4} p={4}>
        <Logo />
        <Stack gap={4}>
          <Text size="xs" fw={500}>
            Environment
          </Text>
          <Select
            size="xs"
            data={environmentOptions}
            value={selectedEnvironment}
            onChange={handleEnvironmentChange}
            disabled={isEnvironmentLoading || environmentSwitching}
            styles={{
              input: { fontSize: '11px' }
            }}
          />
        </Stack>

        <Stack gap={4}>
          {actionButtons.map((action) => {
            const Icon = action.icon;
            return (
              <Button
                key={action.id}
                size="xs"
                variant="light"
                fullWidth
                style={{ 
                  minHeight: '28px', 
                  padding: '4px 8px', 
                  justifyContent: 'flex-start',
                  textAlign: 'left'
                }}
                onClick={() => handleAction(action.action)}
                leftSection={<Icon size={14} style={{ marginRight: '6px' }} />}
                styles={{
                  inner: {
                    justifyContent: 'flex-start',
                    width: '100%'
                  },
                  label: {
                    width: '100%',
                    textAlign: 'left'
                  }
                }}
              >
                {action.label}
              </Button>
            );
          })}
        </Stack>

        <Accordion 
          value={accordionValue} 
          onChange={handleAccordionChange}
          styles={{ content: { padding: '8px' } }}
        >
          <Accordion.Item value="request-lease">
            <Accordion.Control>
              <Text size="xs">Request exporter lease</Text>
            </Accordion.Control>
            <Accordion.Panel>
              <Stack gap="xs">
                {exportersLoading && (
                  <Group gap={6} align="center">
                    <Loader size="xs" />
                    <Text size="xs" c="dimmed">
                      Loading exporters...
                    </Text>
                  </Group>
                )}
                
                {(selectedLabels.length > 0 || availableExporterLabels.length > 0) && (
                  <Group gap={4}>
                    {/* Selected labels */}
                    {selectedLabels.map((label) => (
                      <Chip
                        key={label}
                        size="xs"
                        variant="outline"
                        checked={true}
                        onClick={() => handleLabelRemove(label)}
                        styles={{
                          label: {
                            cursor: 'pointer',
                            padding: '2px 8px'
                          }
                        }}
                      >
                        {label}
                      </Chip>
                    ))}
                    {/* Available labels from selected exporter */}
                    {availableExporterLabels.map((label) => (
                      <Chip
                        key={label}
                        size="xs"
                        variant="light"
                        checked={false}
                        onClick={() => handleLabelSelect(label)}
                        styles={{
                          label: {
                            cursor: 'pointer',
                            padding: '2px 8px'
                          }
                        }}
                      >
                        {label}
                      </Chip>
                    ))}
                  </Group>
                )}

                <Autocomplete
                  size="xs"
                  placeholder="Search labels (e.g., location=bos2)"
                  value={searchValue}
                  onChange={handleAutocompleteChange}
                  data={filteredLabelSuggestions}
                  leftSection={<Search style={{ width: 14, height: 14 }} />}
                  onOptionSubmit={handleLabelSelect}
                  limit={10}
                />

                {exporters.length > 0 && (
                  <Text size="xs" c="dimmed">
                    {filteredExporters.length} of {exporters.length} exporters
                  </Text>
                )}

                {filteredExporters.length > 0 && filteredExporters.length <= 10 && (
                  <Stack gap={4}>
                    <Group gap={4}>
                      {filteredExporters.map((exporter) => (
                        <Chip
                          key={exporter.name}
                          size="xs"
                          variant="light"
                          checked={selectedExporter === exporter.name}
                          onClick={() => handleExporterSelect(exporter.name)}
                          styles={{
                            label: {
                              cursor: 'pointer',
                              padding: '2px 8px'
                            }
                          }}
                        >
                          {exporter.name}
                        </Chip>
                      ))}
                    </Group>
                  </Stack>
                )}

                {selectedExporter && (
                  <Stack gap={4}>
                    <Text size="xs" fw={500}>
                      Duration (hours):
                    </Text>
                    <Group gap={4} align="center">
                      <ActionIcon
                        size="xs"
                        variant="light"
                        onClick={handleHoursDecrease}
                        disabled={hours <= 0}
                      >
                        <Minus style={{ width: 14, height: 14 }} />
                      </ActionIcon>
                      <NumberInput
                        size="xs"
                        value={hours}
                        onChange={handleHoursChange}
                        min={0}
                        max={99}
                        w={50}
                        styles={{
                          input: {
                            textAlign: 'center',
                            fontSize: '11px',
                            padding: '2px 4px'
                          }
                        }}
                        hideControls
                      />
                      <ActionIcon
                        size="xs"
                        variant="light"
                        onClick={handleHoursIncrease}
                        disabled={hours >= 99}
                      >
                        <Plus style={{ width: 14, height: 14 }} />
                      </ActionIcon>
                    </Group>
                    <Button
                      size="xs"
                      variant="filled"
                      onClick={handleRequestLease}
                      fullWidth
                    >
                      Request lease
                    </Button>
                  </Stack>
                )}
              </Stack>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Stack>
    </div>
  );
}

export default SidebarApp;

