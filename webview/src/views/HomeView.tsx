import { Italic } from '@boxicons/react';
import { Text, Stack, Anchor, Divider } from '@mantine/core';

export function HomeView() {
  return (
    <Stack gap="md" p="md">
      <Text size="xl" fw={600}>Welcome to Jumpstarter Assistant</Text>
      
      <Text size="md" c="dimmed">
        A VS Code extension that provides an interactive panel to run Jumpstarter CLI commands 
        and visualize OCI registry information. This extension is currently under active development.
      </Text>

      <Divider />

      <Stack gap="xs">
        <Text size="md" fw={500}>Jumpstarter Project</Text>
        <Text size="md" c="dimmed">
          Learn more about the Jumpstarter project at{' '}
          <Anchor href="https://jumpstarter.dev" target="_blank" rel="noopener noreferrer">
            jumpstarter.dev
          </Anchor>
        </Text>
      </Stack>

      <Divider />

      <Stack gap="xs">
        <Text size="md" fw={500}>
          Features <Text component="span" fw={700} fs="italic">WIP</Text>
        </Text>
        <Stack gap="md" pl="md">
          <Text size="md" c="dimmed">
            • <strong>CLI Commands</strong>: Execute preset and custom Jumpstarter CLI commands with interactive table results
          </Text>
          <Text size="md" c="dimmed">
            • <strong>OCI Images</strong>:
          </Text>
          <Stack gap="xs" pl="lg">
            <Text size="md" c="dimmed">
              - Query all images from Quay repository/organization via API
            </Text>
            <Text size="md" c="dimmed">
              - Query images from any standard OCI Registry
            </Text>
          </Stack>
        </Stack>
      </Stack>

      <Divider />

      <Text size="sm" c="dimmed" fs="italic">
        This extension is in active development. Features and functionality may change.
      </Text>
    </Stack>
  );
}

