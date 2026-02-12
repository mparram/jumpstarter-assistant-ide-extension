import { Text, Stack } from '@mantine/core';
export function TelemetryView() {
  return (
    <Stack gap="md" p="md">
      <Text size="xl" fw={600}>Telemetry</Text>
      <Text c="dimmed">Metrics, logs and traces view</Text>
    </Stack>
  );
}
