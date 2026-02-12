import React from 'react';
import ReactDOM from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import SidebarApp from './SidebarApp';

function detectVsCodeColorScheme(): 'light' | 'dark' {
  const body = document.body;
  if (body.classList.contains('vscode-dark') || body.classList.contains('vscode-high-contrast')) {
    return 'dark';
  }
  return 'light';
}

const colorScheme = detectVsCodeColorScheme();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <MantineProvider defaultColorScheme={colorScheme}>
      <SidebarApp />
    </MantineProvider>
  </React.StrictMode>
);




