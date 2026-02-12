import { useMantineColorScheme } from '@mantine/core';
// @ts-ignore
import LogoSvgLight from './assets/jumpstarter-logo-light.svg?react';
// @ts-ignore
import LogoSvgDark from './assets/jumpstarter-logo-dark.svg?react';

export function Logo() {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === 'dark';
  const LogoSvg: any = isDark ? LogoSvgDark : LogoSvgLight;

  return (
    <div style={{ display: 'flex', alignItems: 'center', height: '100%', padding: '10px 0' }}>
      <LogoSvg
        width={undefined}
        height={undefined}
        style={{ height: '100%', width: 'auto', flexShrink: 0 }}
      />
    </div>
  );
}
