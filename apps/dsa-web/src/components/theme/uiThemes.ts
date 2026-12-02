import { Monitor, Moon, TreePine, Sun, Waves } from 'lucide-react';

export const COLOR_THEMES = [
  { id: 'dark', zh: '曜石香槟', en: 'Obsidian Gold', icon: Moon, surface: '#111419', accent: '#ddb96f' },
  { id: 'light', zh: '暖白朱砂', en: 'Porcelain Red', icon: Sun, surface: '#faf7f3', accent: '#ae2539' },
  { id: 'pine', zh: '松墨青玉', en: 'Pine Jade', icon: TreePine, surface: '#101b17', accent: '#9bd3b5' },
  { id: 'mist', zh: '雾白靛青', en: 'Mist Indigo', icon: Waves, surface: '#f2f5fa', accent: '#3e538e' },
] as const;

export const SYSTEM_THEME = { id: 'system', zh: '跟随系统', en: 'Follow system', icon: Monitor } as const;
export const THEME_CHOICES = [...COLOR_THEMES, SYSTEM_THEME] as const;
export const isDarkUiTheme = (theme?: string) => theme === 'dark' || theme === 'pine';
