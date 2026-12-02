import type React from 'react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { COLOR_THEMES } from './uiThemes';

const themes = COLOR_THEMES.map(theme => theme.id);

type ThemeProviderProps = {
  children: React.ReactNode;
};

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      themes={themes}
      enableColorScheme={false}
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
};
