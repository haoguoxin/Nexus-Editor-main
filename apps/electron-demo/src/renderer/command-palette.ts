interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon?: string;
  category: "file" | "command" | "tag";
  action: () => void;
}

interface CommandPaletteOptions {
  files: Array<{ path: string; name: string }>;
  tags: string[];
  onFileSelect: (path: string) => void;
  onCommand: (command: string) => void;
}

export function createCommandPalette(options: CommandPaletteOptions): {
  open: () => void;
  close: () => void;
  toggle: () => void;
} {
  let container: HTMLElement | null = null;
  let input: HTMLInputElement | null = null;
  let list: HTMLElement | null = null;
  let items: CommandItem[] = [];
  let filteredItems: CommandItem[] = [];
  let selectedIndex = 0;

  function buildItems(): void {
    items = [];

    items.push(
      { id: "new-file", label: "New File", description: "Create a new file", icon: "📄", category: "command", action: () => options.onCommand("new-file") },
      { id: "save", label: "Save", description: "Save current file", icon: "💾", category: "command", action: () => options.onCommand("save") },
      { id: "save-as", label: "Save As", description: "Save file with new name", icon: "📝", category: "command", action: () => options.onCommand("save-as") },
      { id: "toggle-preview", label: "Toggle Live Preview", description: "Switch between edit and preview", icon: "👁", category: "command", action: () => options.onCommand("toggle-preview") },
      { id: "toggle-focus", label: "Toggle Focus Mode", description: "Hide all side panels", icon: "🎯", category: "command", action: () => options.onCommand("toggle-focus") },
      { id: "settings", label: "Settings", description: "Open settings panel", icon: "⚙", category: "command", action: () => options.onCommand("settings") },
    );

    options.files.forEach((file) => {
      items.push({
        id: `file-${file.path}`,
        label: file.name,
        description: file.path,
        icon: "📄",
        category: "file",
        action: () => options.onFileSelect(file.path),
      });
    });

    options.tags.forEach((tag) => {
      items.push({
        id: `tag-${tag}`,
        label: `#${tag}`,
        description: `Search notes with tag ${tag}`,
        icon: "🏷",
        category: "tag",
        action: () => options.onCommand(`search-tag:${tag}`),
      });
    });

    filteredItems = [...items];
  }

  function fuzzySearch(query: string): CommandItem[] {
    if (!query.trim()) return items;
    const lowerQuery = query.toLowerCase();
    return items.filter((item) => {
      const labelMatch = item.label.toLowerCase().includes(lowerQuery);
      const descMatch = item.description?.toLowerCase().includes(lowerQuery);
      return labelMatch || descMatch;
    });
  }

  function render(): void {
    if (!list || !filteredItems) return;

    list.innerHTML = "";

    filteredItems.forEach((item, index) => {
      const el = document.createElement("div");
      el.className = `command-item ${index === selectedIndex ? "selected" : ""}`;

      const iconEl = document.createElement("span");
      iconEl.className = "command-icon";
      iconEl.textContent = item.icon || "•";

      const contentEl = document.createElement("div");
      contentEl.className = "command-content";

      const labelEl = document.createElement("div");
      labelEl.className = "command-label";
      labelEl.textContent = item.label;

      const descEl = document.createElement("div");
      descEl.className = "command-desc";
      descEl.textContent = item.description || "";

      contentEl.appendChild(labelEl);
      contentEl.appendChild(descEl);

      const categoryEl = document.createElement("span");
      categoryEl.className = `command-category ${item.category}`;
      categoryEl.textContent = item.category === "file" ? "File" : item.category === "command" ? "Command" : "Tag";

      el.appendChild(iconEl);
      el.appendChild(contentEl);
      el.appendChild(categoryEl);

      el.addEventListener("click", () => {
        item.action();
        close();
      });

      el.addEventListener("mouseenter", () => {
        selectedIndex = index;
        render();
      });

      list.appendChild(el);
    });

    const selectedEl = list.querySelector(".command-item.selected");
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: "nearest" });
    }
  }

  function handleInput(e: Event): void {
    const target = e.target as HTMLInputElement;
    const query = target.value;
    filteredItems = fuzzySearch(query);
    selectedIndex = 0;
    render();
  }

  function handleKeyDown(e: KeyboardEvent): void {
    if (!filteredItems.length) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        selectedIndex = Math.min(selectedIndex + 1, filteredItems.length - 1);
        render();
        break;
      case "ArrowUp":
        e.preventDefault();
        selectedIndex = Math.max(selectedIndex - 1, 0);
        render();
        break;
      case "Enter":
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          filteredItems[selectedIndex].action();
          close();
        }
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
    }
  }

  function handleOutsideClick(e: MouseEvent): void {
    if (container && !container.contains(e.target as Node)) {
      close();
    }
  }

  function open(): void {
    if (container) return;

    buildItems();
    selectedIndex = 0;

    container = document.createElement("div");
    container.className = "command-palette";

    const header = document.createElement("div");
    header.className = "command-header";

    input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Search files, commands... (Cmd+P)";
    input.className = "command-input";

    header.appendChild(input);
    container.appendChild(header);

    list = document.createElement("div");
    list.className = "command-list";
    container.appendChild(list);

    document.body.appendChild(container);

    input.addEventListener("input", handleInput);
    input.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);

    input.focus();
    render();
  }

  function close(): void {
    if (!container) return;

    input?.removeEventListener("input", handleInput);
    input?.removeEventListener("keydown", handleKeyDown);
    document.removeEventListener("mousedown", handleOutsideClick);

    container.remove();
    container = null;
    input = null;
    list = null;
  }

  function toggle(): void {
    if (container) {
      close();
    } else {
      open();
    }
  }

  return { open, close, toggle };
}
