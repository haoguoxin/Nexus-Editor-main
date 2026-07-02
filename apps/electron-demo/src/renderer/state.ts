import type { LinkIndex } from "./link-index";

export interface TabData {
  id: string;
  path: string;
  name: string;
  content: string;
  dirty: boolean;
}

export interface AppState {
  filePath: string | null;
  content: string;
  dirty: boolean;
  error: string | null;
  vaultPath: string | null;
  vaultTree: VaultNode[];
  activeFile: string | null;
  linkIndex: LinkIndex | null;
  tabs: TabData[];
  activeTabId: string | null;
}

export function createState(): AppState {
  return {
    filePath: null,
    content: "",
    dirty: false,
    error: null,
    vaultPath: null,
    vaultTree: [],
    activeFile: null,
    linkIndex: null,
    tabs: [],
    activeTabId: null,
  };
}
