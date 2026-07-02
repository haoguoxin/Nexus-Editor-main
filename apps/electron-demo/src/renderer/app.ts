import { createState, type AppState } from "./state";
import { createEditorShell, type EditorShell } from "./editor-shell";
import { loadSettings, saveSettings, createSettingsPanel, type EditorSettings } from "./settings";
import { createOutlinePanel, type OutlinePanel } from "./outline-panel";
import { createSearchBar, type SearchBar } from "./search-bar";
import { createVaultPanel, type VaultPanel } from "./vault-panel";
import { LinkIndex, parseAnchor, findAnchorPosition } from "./link-index";
import { createBacklinksPanel, type BacklinksPanel } from "./backlinks-panel";
import { perfStart, perfEnd, installLongTaskWatch } from "./perf";
import { createCommandPalette } from "./command-palette";
import { createTabBar, type Tab } from "./tab-bar";
import { createFindInFiles } from "./find-in-files";

installLongTaskWatch(50);

const state: AppState = createState();
let settings: EditorSettings = loadSettings();
let shell: EditorShell;
let outline: OutlinePanel;
let searchBar: SearchBar;
let vault: VaultPanel;
let backlinks: BacklinksPanel;

const linkIndex = new LinkIndex();
state.linkIndex = linkIndex;

interface DropdownItem {
  label: string;
  icon?: string;
  onClick: () => void;
}

function createDropdownMenu(button: HTMLElement, items: DropdownItem[]): void {
  let menu: HTMLElement | null = null;

  function closeMenu() {
    if (menu) {
      menu.remove();
      menu = null;
    }
    document.removeEventListener("mousedown", handleOutsideClick);
  }

  function handleOutsideClick(e: MouseEvent) {
    if (menu && !menu.contains(e.target as Node) && !button.contains(e.target as Node)) {
      closeMenu();
    }
  }

  function openMenu() {
    closeMenu();

    menu = document.createElement("div");
    menu.className = "toolbar-dropdown";

    items.forEach((item) => {
      const itemEl = document.createElement("button");
      itemEl.className = "toolbar-dropdown-item";
      if (item.icon) {
        const iconEl = document.createElement("span");
        iconEl.textContent = item.icon;
        iconEl.style.marginRight = "8px";
        itemEl.appendChild(iconEl);
      }
      const labelEl = document.createElement("span");
      labelEl.textContent = item.label;
      itemEl.appendChild(labelEl);
      itemEl.addEventListener("click", () => {
        item.onClick();
        closeMenu();
      });
      menu!.appendChild(itemEl);
    });

    const rect = button.getBoundingClientRect();
    menu.style.position = "fixed";
    menu.style.top = `${rect.bottom + 4}px`;
    menu.style.left = `${rect.left}px`;
    menu.style.zIndex = "1000";

    document.body.appendChild(menu);
    document.addEventListener("mousedown", handleOutsideClick);
  }

  button.addEventListener("click", openMenu);
}

function createAppToolbar(): HTMLElement {
  const toolbar = document.createElement("div");
  toolbar.className = "toolbar";

  const fileDropdownBtn = document.createElement("button");
  fileDropdownBtn.textContent = "File ▼";
  fileDropdownBtn.title = "File operations";
  createDropdownMenu(fileDropdownBtn, [
    { label: "Vault", onClick: () => void vault.promptPickVault() },
    { label: "Open", onClick: handleOpen },
    { label: "Save", onClick: handleSave },
    { label: "Save As", onClick: handleSaveAs },
    { label: "New File", onClick: handleNewFile },
    { label: "Rename", icon: "\u270F", onClick: handleRename },
    { label: "Duplicate", icon: "\uD83D\uDCCB", onClick: handleDuplicate },
  ]);

  const spacer = document.createElement("div");
  spacer.style.flex = "1";

  const previewToggleBtn = document.createElement("button");
  previewToggleBtn.textContent = "\uD83D\uDC41";
  previewToggleBtn.title = "Toggle Live Preview";
  previewToggleBtn.style.fontSize = "16px";
  previewToggleBtn.style.opacity = settings.livePreview ? "1" : "0.5";
  previewToggleBtn.addEventListener("click", () => {
    const current = shell?.editor.getLivePreview() ?? true;
    const next = !current;
    shell?.editor.setLivePreview(next);
    previewToggleBtn.style.opacity = next ? "1" : "0.5";
    settings.livePreview = next;
    saveSettings(settings);
  });

  const focusModeBtn = document.createElement("button");
  focusModeBtn.textContent = "\uD83C\uDFAF";
  focusModeBtn.title = "Toggle Focus Mode";
  focusModeBtn.style.fontSize = "16px";
  focusModeBtn.style.opacity = settings.focusMode ? "1" : "0.5";
  focusModeBtn.addEventListener("click", () => {
    const next = !settings.focusMode;
    applyFocusMode(next);
    focusModeBtn.style.opacity = next ? "1" : "0.5";
    settings.focusMode = next;
    saveSettings(settings);
  });

  const exportDropdownBtn = document.createElement("button");
  exportDropdownBtn.textContent = "\uD83D\uDCE4";
  exportDropdownBtn.title = "Export";
  exportDropdownBtn.style.fontSize = "16px";
  createDropdownMenu(exportDropdownBtn, [
    { label: "Export as HTML", onClick: exportAsHTML },
    { label: "Export as PDF", onClick: exportAsPDF },
    { label: "Export as Plain Text", onClick: exportAsPlainText },
  ]);

  const panelDropdownBtn = document.createElement("button");
  panelDropdownBtn.textContent = "Panels ▼";
  panelDropdownBtn.title = "Panel operations";
  createDropdownMenu(panelDropdownBtn, [
    { label: "Toggle vault panel", icon: "\uD83D\uDCD1", onClick: toggleVault },
    { label: "Toggle outline", icon: "\u2630", onClick: toggleOutline },
    { label: "Toggle backlinks", icon: "\uD83D\uDD17", onClick: toggleBacklinks },
    { label: "Search", icon: "\uD83D\uDD0D", onClick: () => searchBar.open() },
    { label: "Settings", icon: "\u2699", onClick: handleSettings },
  ]);

  toolbar.append(fileDropdownBtn, spacer, previewToggleBtn, focusModeBtn, exportDropdownBtn, panelDropdownBtn);
  return toolbar;
}

function createStatusLine(): HTMLElement {
  const status = document.createElement("div");
  status.className = "status-line";
  status.id = "status-line";
  return status;
}

function renderStatus(): void {
  const el = document.getElementById("status-line");
  if (!el) return;

  const pathLabel = state.activeFile ?? state.filePath ?? "Untitled";
  const dirtyMark = state.dirty ? " [modified]" : "";
  const stats = shell?.editor.getDocumentStats();
  const statsText = stats ? ` | ${stats.words} words, ${stats.lines} lines` : "";
  const vaultLabel = state.vaultPath
    ? ` | Vault: ${state.vaultPath.split(/[\\/]/).pop()}`
    : "";
  const errorText = state.error ? ` — Error: ${state.error}` : "";
  el.textContent = `${pathLabel}${dirtyMark}${statsText}${vaultLabel}${errorText}`;
}

async function confirmDiscardIfDirty(): Promise<boolean> {
  if (!state.dirty) return true;
  return window.confirm("You have unsaved changes. Discard them and switch files?");
}

async function handleOpen(): Promise<void> {
  try {
    state.error = null;
    if (!(await confirmDiscardIfDirty())) return;
    const result = await window.nexusDemo.openFile();
    if (!result) return;

    state.filePath = result.path;
    state.activeFile = result.path;
    shell.loadDocument(result.content);
    vault.setActiveFile(result.path);
    backlinks.refresh();
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  renderStatus();
}

async function handleSave(): Promise<void> {
  try {
    state.error = null;
    const targetPath = state.activeFile ?? state.filePath;
    if (targetPath) {
      if (state.vaultPath && targetPath.startsWith(state.vaultPath)) {
        await window.nexusDemo.vault.write(targetPath, state.content);
      } else {
        await window.nexusDemo.saveFile(targetPath, state.content);
      }
      state.dirty = false;
      if (state.activeTabId) {
        const tab = state.tabs.find((t) => t.id === state.activeTabId);
        if (tab) {
          tab.dirty = false;
          tab.content = state.content;
        }
      }
      updateTabBar();
    } else {
      await handleSaveAs();
      return;
    }
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  renderStatus();
}

async function handleSaveAs(): Promise<void> {
  try {
    state.error = null;
    const result = await window.nexusDemo.saveFileAs(state.content);
    if (!result) return;

    state.filePath = result.path;
    state.activeFile = result.path;
    state.dirty = false;
    vault.setActiveFile(result.path);
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  renderStatus();
}

async function handleNewFile(): Promise<void> {
  try {
    state.error = null;

    const vaultPath = state.vaultPath;
    let newPath: string | null = null;

    if (vaultPath) {
      const parent = state.activeFile ? dirname(state.activeFile) : vaultPath;
      const result = await window.nexusDemo.vault.createFile(parent, "untitled.md");
      newPath = result.path;
      await vault.refresh();
    }

    const newTab: Tab = {
      id: `tab-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      path: newPath || "",
      name: newPath ? newPath.split(/[\\/]/).pop() || "Untitled" : "Untitled",
      content: "",
      dirty: false,
    };
    state.tabs.push(newTab);
    state.activeTabId = newTab.id;
    state.filePath = newPath;
    state.activeFile = newPath;
    state.content = "";
    state.dirty = false;

    shell.loadDocument("");
    vault.setActiveFile(newPath);
    backlinks.refresh();
    updateTabBar();
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  renderStatus();
}

async function handleRename(): Promise<void> {
  try {
    state.error = null;
    const activeFile = state.activeFile;
    if (!activeFile) {
      alert("No file is open");
      return;
    }

    if (!state.vaultPath) {
      alert("Rename is only available in Vault mode");
      return;
    }

    const basename = activeFile.split(/[\\/]/).pop() ?? "";
    const nameWithoutExt = basename.replace(/\.[^/.]+$/, "");
    const newName = prompt("Enter new file name:", nameWithoutExt);
    if (!newName || newName.trim() === "") return;

    const finalName = newName.trim().endsWith(".md") ? newName.trim() : `${newName.trim()}.md`;
    if (finalName === basename) return;

    const result = await window.nexusDemo.vault.rename(activeFile, finalName);
    const newPath = result.path;

    state.filePath = newPath;
    state.activeFile = newPath;
    vault.setActiveFile(newPath);
    backlinks.refresh();
    await vault.refresh();
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  renderStatus();
}

async function handleDuplicate(): Promise<void> {
  try {
    state.error = null;
    const activeFile = state.activeFile;
    if (!activeFile) {
      alert("No file is open");
      return;
    }

    if (!state.vaultPath) {
      alert("Duplicate is only available in Vault mode");
      return;
    }

    const content = shell?.editor.getDocument() ?? "";
    const parentDir = dirname(activeFile);
    const basename = activeFile.split(/[\\/]/).pop() ?? "";
    const nameWithoutExt = basename.replace(/\.[^/.]+$/, "");
    const ext = basename.includes(".") ? basename.slice(basename.lastIndexOf(".")) : ".md";

    let newName = `${nameWithoutExt} copy${ext}`;
    let counter = 2;
    while (true) {
      const testPath = `${parentDir}/${newName}`;
      try {
        await window.nexusDemo.vault.read(testPath);
        newName = `${nameWithoutExt} copy ${counter}${ext}`;
        counter++;
      } catch {
        break;
      }
    }

    const result = await window.nexusDemo.vault.createFile(parentDir, newName);
    await window.nexusDemo.vault.write(result.path, content);

    state.filePath = result.path;
    state.activeFile = result.path;
    shell.loadDocument(content);
    vault.setActiveFile(result.path);
    backlinks.refresh();
    await vault.refresh();
    state.dirty = false;
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  renderStatus();
}

function handleSettings(): void {
  createSettingsPanel(settings, (next) => {
    settings = next;
    shell.applySettings(settings);
  });
}

function exportAsHTML(): void {
  const html = shell?.editor.exportHTML();
  if (!html) return;

  const fullHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${state.activeFile?.split(/[\\/]/).pop() ?? "Untitled"}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
      line-height: 1.6;
      color: #24292e;
    }
    h1, h2, h3, h4, h5, h6 {
      font-weight: 600;
      margin-top: 1.5em;
      margin-bottom: 0.5em;
    }
    h1 { font-size: 2em; border-bottom: 1px solid #eee; padding-bottom: 0.3em; }
    h2 { font-size: 1.5em; border-bottom: 1px solid #eee; padding-bottom: 0.3em; }
    h3 { font-size: 1.25em; }
    h4 { font-size: 1em; }
    code {
      background: #f6f8fa;
      padding: 0.2em 0.4em;
      border-radius: 6px;
      font-size: 85%;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    pre {
      background: #f6f8fa;
      padding: 16px;
      border-radius: 6px;
      overflow-x: auto;
    }
    pre code {
      padding: 0;
      background: none;
    }
    blockquote {
      border-left: 0.25em solid #dfe2e5;
      padding: 0 1em;
      color: #6a737d;
      margin: 0;
    }
    a { color: #0366d6; text-decoration: none; }
    a:hover { text-decoration: underline; }
    table {
      border-spacing: 0;
      border-collapse: collapse;
      width: 100%;
    }
    th, td {
      border: 1px solid #dfe2e5;
      padding: 6px 13px;
      text-align: left;
    }
    th { font-weight: 600; background: #f6f8fa; }
    tr:nth-child(2n) { background: #f6f8fa; }
    ul, ol { padding-left: 2em; }
    img { max-width: 100%; }
  </style>
</head>
<body>
${html}
</body>
</html>`;

  const blob = new Blob([fullHtml], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${state.activeFile?.split(/[\\/]/).pop()?.replace(/\.md$/, "") ?? "untitled"}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportAsPlainText(): void {
  const text = shell?.editor.getDocument();
  if (!text) return;

  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${state.activeFile?.split(/[\\/]/).pop()?.replace(/\.md$/, "") ?? "untitled"}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportAsPDF(): void {
  const html = shell?.editor.exportHTML();
  if (!html) return;

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Please allow pop-ups to export PDF");
    return;
  }

  printWindow.document.write(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${state.activeFile?.split(/[\\/]/).pop() ?? "Untitled"}</title>
  <style>
    @media print {
      body { print-color-adjust: exact; }
    }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
      line-height: 1.6;
      color: #24292e;
    }
    h1, h2, h3, h4, h5, h6 {
      font-weight: 600;
      margin-top: 1.5em;
      margin-bottom: 0.5em;
    }
    h1 { font-size: 2em; border-bottom: 1px solid #eee; padding-bottom: 0.3em; }
    h2 { font-size: 1.5em; border-bottom: 1px solid #eee; padding-bottom: 0.3em; }
    h3 { font-size: 1.25em; }
    h4 { font-size: 1em; }
    code {
      background: #f6f8fa;
      padding: 0.2em 0.4em;
      border-radius: 6px;
      font-size: 85%;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    pre {
      background: #f6f8fa;
      padding: 16px;
      border-radius: 6px;
      overflow-x: auto;
    }
    pre code { padding: 0; background: none; }
    blockquote {
      border-left: 0.25em solid #dfe2e5;
      padding: 0 1em;
      color: #6a737d;
      margin: 0;
    }
    a { color: #0366d6; text-decoration: none; }
    table {
      border-spacing: 0;
      border-collapse: collapse;
      width: 100%;
    }
    th, td {
      border: 1px solid #dfe2e5;
      padding: 6px 13px;
      text-align: left;
    }
    th { font-weight: 600; background: #f6f8fa; }
    tr:nth-child(2n) { background: #f6f8fa; }
    ul, ol { padding-left: 2em; }
    img { max-width: 100%; }
  </style>
</head>
<body>
${html}
</body>
</html>`);

  printWindow.document.close();
  printWindow.addEventListener("load", () => {
    printWindow.print();
  });
}

function togglePanel(panel: HTMLElement, onShow?: () => void): void {
  if (panel.style.display === "none") {
    panel.style.display = "";
    onShow?.();
  } else {
    panel.style.display = "none";
  }
}

function toggleOutline(): void {
  togglePanel(outline.element, () => outline.update());
}

function toggleVault(): void {
  togglePanel(vault.element);
}

function toggleBacklinks(): void {
  togglePanel(backlinks.element, () => backlinks.refresh());
}

function applyFocusMode(enabled: boolean): void {
  if (enabled) {
    vault.element.style.display = "none";
    outline.element.style.display = "none";
    backlinks.element.style.display = "none";
  } else {
    vault.element.style.display = "";
    outline.element.style.display = "";
    backlinks.element.style.display = "";
  }
}

async function handleVaultFileOpen(filePath: string): Promise<void> {
  const total = perfStart("open-file", { filePath });
  try {
    state.error = null;

    const existingTab = state.tabs.find((t) => t.path === filePath);
    if (existingTab) {
      state.activeTabId = existingTab.id;
      state.filePath = existingTab.path;
      state.activeFile = existingTab.path;
      state.content = existingTab.content;
      state.dirty = existingTab.dirty;
      shell.loadDocument(existingTab.content);
      vault.setActiveFile(existingTab.path);
      backlinks.refresh();
      updateTabBar();
      renderStatus();
      perfEnd(total);
      return;
    }

    if (!(await confirmDiscardIfDirty())) return;

    const ipc = perfStart("open-file.ipc-read");
    const result = await window.nexusDemo.vault.read(filePath);
    perfEnd(ipc, { bytes: result.content.length });

    const newTab: Tab = {
      id: `tab-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      path: result.path,
      name: result.path.split(/[\\/]/).pop() || "Untitled",
      content: result.content,
      dirty: false,
    };
    state.tabs.push(newTab);
    state.activeTabId = newTab.id;
    state.filePath = newTab.path;
    state.activeFile = newTab.path;
    state.content = newTab.content;
    state.dirty = false;

    const load = perfStart("open-file.loadDocument");
    shell.loadDocument(newTab.content);
    perfEnd(load);

    const setActive = perfStart("open-file.vault.setActiveFile");
    vault.setActiveFile(newTab.path);
    perfEnd(setActive);

    const bl = perfStart("open-file.backlinks.refresh");
    backlinks.refresh();
    perfEnd(bl);

    updateTabBar();
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  renderStatus();
  perfEnd(total);
}

function dirname(p: string): string {
  const norm = p.replace(/\\/g, "/");
  const slash = norm.lastIndexOf("/");
  return slash >= 0 ? norm.slice(0, slash) : "";
}

/** Coalesce repeated re-seeds (e.g. a burst of FS changes) into a single run. */
let seedToken = 0;
async function seedLinkIndex(): Promise<void> {
  const myToken = ++seedToken;
  const total = perfStart("seed-link-index");
  try {
    const ipc = perfStart("seed-link-index.ipc-readAll");
    const files = await window.nexusDemo.vault.readAll();
    const totalBytes = files.reduce((n, f) => n + f.content.length, 0);
    perfEnd(ipc, { files: files.length, bytes: totalBytes });

    if (myToken !== seedToken) {
      perfEnd(total, { superseded: true });
      return;
    }

    const rebuild = perfStart("seed-link-index.rebuildAsync");
    const committed = await linkIndex.rebuildAsync(files, {
      isCancelled: () => myToken !== seedToken,
    });
    perfEnd(rebuild, { files: files.length, committed });
    if (!committed) {
      perfEnd(total, { superseded: true });
      return;
    }
  } catch (err) {
    console.warn("seedLinkIndex failed:", err);
  }
  perfEnd(total);
}

async function handleWikilinkNavigate(target: string, opts: { unresolved: boolean }): Promise<void> {
  try {
    state.error = null;
    // Parse `#heading` / `^blockid` — bare part is what the resolver needs
    // to match a file on disk; the anchor (if any) is used AFTER the file is
    // loaded to scroll the editor to the matching heading / block.
    const { bare, anchor } = parseAnchor(target);
    if (!bare && !anchor) return;

    // `[[#heading]]` with no bare target means "jump inside the current file".
    if (!bare && anchor && state.activeFile) {
      const pos = findAnchorPosition(state.content, anchor);
      if (pos !== null) shell.editor.setSelection(pos);
      return;
    }
    if (!bare) return;

    if (!opts.unresolved) {
      const resolved = linkIndex.resolve(bare, state.activeFile);
      if (resolved) {
        await handleVaultFileOpen(resolved);
        if (anchor) {
          const pos = findAnchorPosition(state.content, anchor);
          if (pos !== null) shell.editor.setSelection(pos);
        }
      }
      return;
    }
    if (!state.vaultPath) {
      state.error = "Open a vault before following wiki links.";
      renderStatus();
      return;
    }
    // Decide the create anchor:
    //   - Target contains `/` → vault-relative path (matches Obsidian semantics
    //     for explicit subpath links). Intermediate folders are auto-created.
    //   - Otherwise → next to the active file.
    const hasSubpath = bare.includes("/") || bare.includes("\\");
    const parent = hasSubpath
      ? state.vaultPath
      : state.activeFile
        ? dirname(state.activeFile)
        : state.vaultPath;
    const name = bare.toLowerCase().endsWith(".md") ? bare : `${bare}.md`;
    const created = await window.nexusDemo.vault.createFile(parent, name);
    await vault.refresh();
    linkIndex.updateFile(created.path, "");
    await handleVaultFileOpen(created.path);
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
    renderStatus();
  }
}

async function tryRestoreLastVault(): Promise<void> {
  try {
    const last = await window.nexusDemo.vault.getLast();
    if (last.lastVault) {
      state.vaultPath = last.lastVault;
      await vault.openVault(last.lastVault);
      renderStatus();
      // Build link index in the background — the editor is usable without it.
      void seedLinkIndex();
    }
  } catch (err) {
    // swallow — missing vault is a normal case
    console.warn("Could not restore last vault:", err);
  }
}

function boot(): void {
  const bootScope = perfStart("boot");
  const root = document.getElementById("app");
  if (!root) throw new Error("Missing #app element");

  const appToolbar = createAppToolbar();
  const statusLine = createStatusLine();

  const mainArea = document.createElement("div");
  mainArea.className = "main-area";

  const editorColumn = document.createElement("div");
  editorColumn.className = "editor-column";

  const editorContainer = document.createElement("div");
  editorContainer.className = "editor-container";

  root.append(appToolbar, mainArea, statusLine);

  shell = createEditorShell({
    container: editorContainer,
    state,
    settings,
    onStateChange: () => {
      if (state.activeTabId) {
        const tab = state.tabs.find((t) => t.id === state.activeTabId);
        if (tab) {
          tab.content = state.content;
          tab.dirty = state.dirty;
        }
      }
      updateTabBar();
      renderStatus();
    },
    resolveWikilink: (name) => linkIndex.resolve(name, state.activeFile),
    suggestWikilinks: (q) => {
      const names = linkIndex.getAllNoteNames();
      if (!q) return names.slice(0, 50);
      const qLower = q.toLowerCase();
      return names.filter((n) => n.toLowerCase().includes(qLower)).slice(0, 50);
    },
    onWikilinkNavigate: (target, opts) => {
      void handleWikilinkNavigate(target, opts);
    },
  });

  vault = createVaultPanel({
    onOpenFile: (filePath) => {
      void handleVaultFileOpen(filePath);
    },
    onError: (message) => {
      state.error = message;
      renderStatus();
    },
    onStatus: (_message) => {
      renderStatus();
    },
  });

  outline = createOutlinePanel(shell.editor);
  searchBar = createSearchBar(shell.editor);
  backlinks = createBacklinksPanel({
    index: linkIndex,
    onOpenFile: (filePath) => void handleVaultFileOpen(filePath),
    getActiveFile: () => state.activeFile,
  });

  const tabBar = createTabBar({
    onTabSelect: async (tabId) => {
      const tab = state.tabs.find((t) => t.id === tabId);
      if (tab) {
        state.activeTabId = tabId;
        state.filePath = tab.path;
        state.activeFile = tab.path;
        state.content = tab.content;
        state.dirty = tab.dirty;
        shell.loadDocument(tab.content);
        vault.setActiveFile(tab.path);
        backlinks.refresh();
        renderStatus();
      }
    },
    onTabClose: async (tabId) => {
      const tab = state.tabs.find((t) => t.id === tabId);
      if (tab && tab.dirty && !(await confirmDiscardIfDirty())) {
        return;
      }
      state.tabs = state.tabs.filter((t) => t.id !== tabId);
      if (state.activeTabId === tabId) {
        const remaining = state.tabs;
        if (remaining.length > 0) {
          const newActive = remaining[0];
          state.activeTabId = newActive.id;
          state.filePath = newActive.path;
          state.activeFile = newActive.path;
          state.content = newActive.content;
          state.dirty = newActive.dirty;
          shell.loadDocument(newActive.content);
          vault.setActiveFile(newActive.path);
          backlinks.refresh();
        } else {
          state.activeTabId = null;
          state.filePath = null;
          state.activeFile = null;
          state.content = "";
          state.dirty = false;
          shell.loadDocument("");
          vault.setActiveFile(null);
          backlinks.refresh();
        }
      }
      tabBar.update(state.tabs, state.activeTabId);
      renderStatus();
    },
    onTabReorder: ([dragTabId, targetTabId]) => {
      const dragIndex = state.tabs.findIndex((t) => t.id === dragTabId);
      const targetIndex = state.tabs.findIndex((t) => t.id === targetTabId);
      if (dragIndex >= 0 && targetIndex >= 0) {
        const newTabs = [...state.tabs];
        const [dragTab] = newTabs.splice(dragIndex, 1);
        newTabs.splice(targetIndex, 0, dragTab);
        state.tabs = newTabs;
        tabBar.update(state.tabs, state.activeTabId);
      }
    },
    onNewTab: () => {
      void handleNewFile();
    },
  });

  function updateTabBar(): void {
    tabBar.update(state.tabs, state.activeTabId);
  }

  const findInFiles = createFindInFiles({
    onOpenFile: (filePath) => {
      void handleVaultFileOpen(filePath);
    },
  });

  window.nexusDemo.vault.onChanged(() => {
    void seedLinkIndex();
  });

  window.addEventListener("message", (event) => {
    if (event.data === "nexus:find-in-files") {
      findInFiles.open();
    }
  });

  editorColumn.append(tabBar.element, searchBar.element, editorContainer);
  mainArea.append(vault.element, editorColumn, outline.element, backlinks.element);
  root.appendChild(findInFiles.element);

  if (settings.focusMode) {
    applyFocusMode(true);
  }

  // External file changes → re-seed the index (cheap for typical vaults).
  window.nexusDemo.vault.onChanged(() => {
    void seedLinkIndex();
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "f") {
      e.preventDefault();
      searchBar.open();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "p") {
      e.preventDefault();
      commandPalette.toggle();
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "F") {
      e.preventDefault();
      findInFiles.open();
    }
  });

  const commandPalette = createCommandPalette({
    files: [],
    tags: [],
    onFileSelect: (filePath) => {
      void handleVaultFileOpen(filePath);
    },
    onCommand: (command) => {
      switch (command) {
        case "new-file":
          void handleNewFile();
          break;
        case "save":
          void handleSave();
          break;
        case "save-as":
          void handleSaveAs();
          break;
        case "toggle-preview":
          const previewBtn = document.querySelector('button[title="Toggle Live Preview"]');
          previewBtn?.click();
          break;
        case "toggle-focus":
          const focusBtn = document.querySelector('button[title="Toggle Focus Mode"]');
          focusBtn?.click();
          break;
        case "settings":
          void handleSettings();
          break;
      }
    },
  });

  function refreshCommandPaletteFiles(): void {
    const files: Array<{ path: string; name: string }> = [];
    const collectFiles = (nodes: Array<{ name: string; path: string; kind: string; children?: any[] }>) => {
      for (const node of nodes) {
        if (node.kind === "file") {
          files.push({ path: node.path, name: node.name });
        } else if (node.children) {
          collectFiles(node.children);
        }
      }
    };
    collectFiles(vault.getTree());
    const newPalette = createCommandPalette({
      files,
      tags: [],
      onFileSelect: (filePath) => {
        void handleVaultFileOpen(filePath);
      },
      onCommand: (command) => {
        switch (command) {
          case "new-file":
            void handleNewFile();
            break;
          case "save":
            void handleSave();
            break;
          case "save-as":
            void handleSaveAs();
            break;
          case "toggle-preview":
            const previewBtn = document.querySelector('button[title="Toggle Live Preview"]');
            previewBtn?.click();
            break;
          case "toggle-focus":
            const focusBtn = document.querySelector('button[title="Toggle Focus Mode"]');
            focusBtn?.click();
            break;
          case "settings":
            void handleSettings();
            break;
        }
      },
    });
    commandPalette.close();
    Object.assign(commandPalette, newPalette);
  }

  const originalOpenVault = vault.openVault;
  vault.openVault = async (nextPath: string) => {
    await originalOpenVault(nextPath);
    state.vaultPath = nextPath;
    renderStatus();
    void seedLinkIndex();
    setTimeout(() => refreshCommandPaletteFiles(), 100);
  };

  renderStatus();
  perfEnd(bootScope);

  // Defer vault restore until after first paint so the window pops open with
  // a usable UI; the vault read + link-index seed then runs while the user
  // is still looking at the empty editor — invisible to them.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        void tryRestoreLastVault();
      }, 0);
    });
  });
}

boot();
