import { useState, useMemo } from 'react';
import {
  AppShell,
  Container,
  Text,
  Group,
  Stack,
  Button
} from '@mantine/core';
import {
  Home,
  Cog,
  Server,
  CompareAlt,
  PlugConnect,
  Container as ContainerIcon,
  ChartWaterfall,
  Terminal,
  HelpCircle
} from '@boxicons/react';
import classes from './extension.module.css';
import { HomeView } from './views/HomeView';
import { PlatformView } from './views/PlatformView';
import { LeasesView } from './views/LeasesView';
import { ExportersView } from './views/ExportersView';
import { ImagesView } from './views/ImagesView';
import { TelemetryView } from './views/TelemetryView';
import { ConfigView } from './views/ConfigView';
import { HelpView } from './views/HelpView';
import { CliView } from './views/CliView';
import { Logo } from './Logo';

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };

interface MenuItem {
  id: string;
  label: string;
  icon: React.ComponentType<any>;
}

const menuItems: MenuItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'platform', label: 'Platform', icon: Server },
  { id: 'exporters', label: 'Exporters', icon: PlugConnect },
  { id: 'leases', label: 'Leases', icon: CompareAlt },
  { id: 'images', label: 'Images', icon: ContainerIcon },
  { id: 'cli', label: 'CLI', icon: Terminal },
  { id: 'telemetry', label: 'Telemetry', icon: ChartWaterfall },
  { id: 'configuration', label: 'Config', icon: Cog },
  { id: 'help', label: 'Help', icon: HelpCircle },
];

function AppContent() {
  const [activeMenu, setActiveMenu] = useState<string>('home');
  
  // Initialize vscode API once and share it with all tabs
  const vscode = useMemo(() => {
    try {
      return acquireVsCodeApi();
    } catch {
      return null;
    }
  }, []);

  const renderView = () => {
    switch (activeMenu) {
      case 'home':
        return <HomeView />;
      case 'platform':
        return <PlatformView />;
      case 'exporters':
        return <ExportersView />;
      case 'leases':
        return <LeasesView />;
      case 'images':
        return <ImagesView vscode={vscode} />;
      case 'cli':
        return <CliView vscode={vscode} />;
      case 'telemetry':
        return <TelemetryView />;
      case 'configuration':
        return <ConfigView />;
      case 'help':
        return <HelpView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 90, breakpoint: 'sm' }}
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Logo />
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="s">
        <Stack gap={0} align="stretch">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.id}
                variant={activeMenu === item.id ? 'filled' : 'subtle'}
                color="gray"
                className={classes.menuButton}
                onClick={() => setActiveMenu(item.id)}
              >
                <div style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  gap: '8px',
                  width: '100%'
                }}>
                  <Icon/>
                  <Text size="s" style={{ textAlign: 'center', lineHeight: 1, width: '100%' }}>
                    {item.label}
                  </Text>
                </div>
              </Button>
            );
          })}
        </Stack>
      </AppShell.Navbar>
      <AppShell.Main>
        <Container fluid py="xs" style={{ height: '100%' }}>
          {renderView()}
        </Container>
      </AppShell.Main>
    </AppShell>
  );
}

export default function App() {
  return <AppContent />;
}


