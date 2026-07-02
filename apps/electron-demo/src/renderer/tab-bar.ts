export interface Tab {
  id: string;
  path: string;
  name: string;
  content: string;
  dirty: boolean;
}

interface TabBarCallbacks {
  onTabSelect: (tabId: string) => void;
  onTabClose: (tabId: string) => void;
  onTabReorder: (tabs: Tab[]) => void;
  onNewTab: () => void;
}

export function createTabBar(callbacks: TabBarCallbacks): {
  element: HTMLElement;
  update: (tabs: Tab[], activeTabId: string | null) => void;
} {
  const tabBar = document.createElement("div");
  tabBar.className = "tab-bar";

  function createTabElement(tab: Tab, isActive: boolean): HTMLElement {
    const tabEl = document.createElement("div");
    tabEl.className = `tab ${isActive ? "active" : ""}`;
    tabEl.dataset.tabId = tab.id;
    tabEl.draggable = true;

    const nameEl = document.createElement("span");
    nameEl.className = "tab-name";
    nameEl.textContent = tab.name;

    const dirtyEl = document.createElement("span");
    dirtyEl.className = "tab-dirty";
    dirtyEl.textContent = "*";

    const closeBtn = document.createElement("button");
    closeBtn.className = "tab-close";
    closeBtn.textContent = "×";

    tabEl.appendChild(nameEl);
    if (tab.dirty) {
      tabEl.appendChild(dirtyEl);
    }
    tabEl.appendChild(closeBtn);

    tabEl.addEventListener("click", (e) => {
      if (e.target !== closeBtn) {
        callbacks.onTabSelect(tab.id);
      }
    });

    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      callbacks.onTabClose(tab.id);
    });

    tabEl.addEventListener("dragstart", (e) => {
      tabEl.classList.add("dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", tab.id);
      }
    });

    tabEl.addEventListener("dragend", () => {
      tabEl.classList.remove("dragging");
      tabBar.querySelectorAll(".tab").forEach((t) => t.classList.remove("drag-over"));
    });

    tabEl.addEventListener("dragover", (e) => {
      e.preventDefault();
      tabBar.querySelectorAll(".tab").forEach((t) => t.classList.remove("drag-over"));
      tabEl.classList.add("drag-over");
    });

    tabEl.addEventListener("dragleave", () => {
      tabEl.classList.remove("drag-over");
    });

    tabEl.addEventListener("drop", (e) => {
      e.preventDefault();
      const dragTabId = e.dataTransfer?.getData("text/plain");
      if (dragTabId && dragTabId !== tab.id) {
        callbacks.onTabReorder([dragTabId, tab.id]);
      }
      tabEl.classList.remove("drag-over");
    });

    let tooltip: HTMLElement | null = null;
    tabEl.addEventListener("mouseenter", () => {
      tooltip = document.createElement("div");
      tooltip.className = "tab-tooltip";
      tooltip.textContent = tab.content.substring(0, 200) + (tab.content.length > 200 ? "..." : "");
      const rect = tabEl.getBoundingClientRect();
      tooltip.style.left = `${rect.left}px`;
      tooltip.style.top = `${rect.bottom + 8}px`;
      document.body.appendChild(tooltip);
    });

    tabEl.addEventListener("mouseleave", () => {
      if (tooltip) {
        tooltip.remove();
        tooltip = null;
      }
    });

    return tabEl;
  }

  function render(tabs: Tab[], activeTabId: string | null): void {
    tabBar.innerHTML = "";

    tabs.forEach((tab) => {
      const tabEl = createTabElement(tab, activeTabId === tab.id);
      tabBar.appendChild(tabEl);
    });

    const newTabBtn = document.createElement("button");
    newTabBtn.className = "new-tab-btn";
    newTabBtn.textContent = "+";
    newTabBtn.title = "New Tab";
    newTabBtn.addEventListener("click", () => {
      callbacks.onNewTab();
    });
    tabBar.appendChild(newTabBtn);
  }

  function update(tabs: Tab[], activeTabId: string | null): void {
    render(tabs, activeTabId);
  }

  return {
    element: tabBar,
    update,
  };
}
