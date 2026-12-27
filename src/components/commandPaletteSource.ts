import { MENU_REGISTRY, flattenMenuRegistry } from '../engine/menuRegistry';

export interface MenuCommandEntry {
  id: string;
  menu: string;
  pathLabel: string;
  label: string;
  shortcut?: string;
}

export const FLATTENED_MENU_COMMANDS_LIST: MenuCommandEntry[] = flattenMenuRegistry(MENU_REGISTRY).map(
  (item) => ({
    id: item.id,
    menu: item.menu,
    pathLabel: item.pathLabel,
    label: item.label,
    shortcut: item.shortcut,
  })
);
