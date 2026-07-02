export interface SearchResult {
  path: string;
  line: number;
  column: number;
  match: string;
  context: string;
}

interface FindInFilesCallbacks {
  onOpenFile: (filePath: string) => void;
}

export function createFindInFiles(callbacks: FindInFilesCallbacks): {
  element: HTMLElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
} {
  const panel = document.createElement("div");
  panel.className = "find-in-files-panel";
  panel.style.cssText = `
    display: none;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 1000;
    align-items: center;
    justify-content: center;
    padding: 20px;
  `;

  const dialog = document.createElement("div");
  dialog.style.cssText = `
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
    width: 90%;
    max-width: 900px;
    max-height: 80vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  `;

  const header = document.createElement("div");
  header.style.cssText = `
    padding: 16px 20px;
    background: #f5f5f5;
    border-bottom: 1px solid #ddd;
    display: flex;
    align-items: center;
    justify-content: space-between;
  `;

  const title = document.createElement("h2");
  title.textContent = "Find in Files";
  title.style.cssText = `
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: #333;
  `;

  const closeBtn = document.createElement("button");
  closeBtn.innerHTML = "&times;";
  closeBtn.style.cssText = `
    background: none;
    border: none;
    font-size: 20px;
    cursor: pointer;
    color: #888;
    padding: 0 8px;
  `;

  header.append(title, closeBtn);

  const inputArea = document.createElement("div");
  inputArea.style.cssText = `
    padding: 16px 20px;
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    align-items: center;
    border-bottom: 1px solid #eee;
  `;

  const findInput = document.createElement("input");
  findInput.type = "text";
  findInput.placeholder = "Find...";
  findInput.style.cssText = `
    padding: 8px 12px;
    border: 1px solid #ddd;
    border-radius: 4px;
    font-size: 14px;
    width: 250px;
  `;

  const replaceInput = document.createElement("input");
  replaceInput.type = "text";
  replaceInput.placeholder = "Replace with...";
  replaceInput.style.cssText = `
    padding: 8px 12px;
    border: 1px solid #ddd;
    border-radius: 4px;
    font-size: 14px;
    width: 200px;
  `;

  const regexCheckbox = document.createElement("label");
  regexCheckbox.style.cssText = `
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: #666;
    cursor: pointer;
  `;

  const regexInput = document.createElement("input");
  regexInput.type = "checkbox";
  regexCheckbox.appendChild(regexInput);
  regexCheckbox.appendChild(document.createTextNode("Regex"));

  const searchBtn = document.createElement("button");
  searchBtn.textContent = "Search";
  searchBtn.style.cssText = `
    padding: 8px 20px;
    background: #2563eb;
    color: #fff;
    border: none;
    border-radius: 4px;
    font-size: 13px;
    cursor: pointer;
    font-weight: 500;
  `;

  inputArea.append(findInput, replaceInput, regexCheckbox, searchBtn);

  const resultsArea = document.createElement("div");
  resultsArea.style.cssText = `
    flex: 1;
    overflow-y: auto;
    padding: 8px 0;
    min-height: 200px;
  `;

  const resultsList = document.createElement("div");
  resultsList.style.cssText = `
    padding: 0;
  `;

  resultsArea.appendChild(resultsList);

  const footer = document.createElement("div");
  footer.style.cssText = `
    padding: 12px 20px;
    background: #f5f5f5;
    border-top: 1px solid #ddd;
    display: flex;
    justify-content: space-between;
    align-items: center;
  `;

  const statusText = document.createElement("span");
  statusText.style.cssText = `
    font-size: 13px;
    color: #666;
  `;
  statusText.textContent = "Ready";

  const replaceBtn = document.createElement("button");
  replaceBtn.textContent = "Replace All";
  replaceBtn.style.cssText = `
    padding: 8px 20px;
    background: #d33682;
    color: #fff;
    border: none;
    border-radius: 4px;
    font-size: 13px;
    cursor: pointer;
    font-weight: 500;
  `;
  replaceBtn.disabled = true;

  footer.append(statusText, replaceBtn);

  dialog.append(header, inputArea, resultsArea, footer);
  panel.appendChild(dialog);

  let visible = false;
  let currentResults: SearchResult[] = [];

  function renderResults(results: SearchResult[]): void {
    resultsList.innerHTML = "";
    currentResults = results;

    if (results.length === 0) {
      const empty = document.createElement("div");
      empty.style.cssText = `
        padding: 40px 20px;
        text-align: center;
        color: #999;
        font-size: 14px;
      `;
      empty.textContent = "No results found";
      resultsList.appendChild(empty);
      replaceBtn.disabled = true;
      return;
    }

    const fileGroups = new Map<string, SearchResult[]>();
    results.forEach((r) => {
      const list = fileGroups.get(r.path) || [];
      list.push(r);
      fileGroups.set(r.path, list);
    });

    fileGroups.forEach((matches, filePath) => {
      const fileHeader = document.createElement("div");
      fileHeader.style.cssText = `
        padding: 8px 20px;
        background: #f8fafc;
        font-weight: 600;
        font-size: 13px;
        color: #374151;
      `;
      fileHeader.textContent = filePath.split(/[\\/]/).pop() || filePath;
      resultsList.appendChild(fileHeader);

      matches.forEach((match) => {
        const item = document.createElement("div");
        item.style.cssText = `
          padding: 8px 20px 8px 40px;
          border-bottom: 1px solid #f3f4f6;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
        `;

        const lineNum = document.createElement("span");
        lineNum.style.cssText = `
          font-size: 12px;
          color: #9ca3af;
          min-width: 40px;
        `;
        lineNum.textContent = `Line ${match.line}`;

        const context = document.createElement("span");
        context.style.cssText = `
          font-size: 13px;
          color: #374151;
          flex: 1;
        `;
        context.textContent = match.context;

        item.appendChild(lineNum);
        item.appendChild(context);

        item.addEventListener("click", () => {
          callbacks.onOpenFile(match.path);
          close();
        });

        resultsList.appendChild(item);
      });
    });

    replaceBtn.disabled = false;
  }

  async function doSearch(): Promise<void> {
    const query = findInput.value.trim();
    if (!query) return;

    statusText.textContent = "Searching...";
    replaceBtn.disabled = true;

    try {
      console.log("[find-in-files] Searching for:", query, "regex:", regexInput.checked);
      const results = await window.nexusDemo.vault.search(query, regexInput.checked);
      console.log("[find-in-files] Results:", results.length);
      if (results.length === 0) {
        statusText.textContent = "No results found. Make sure you have opened a vault.";
      } else {
        statusText.textContent = `${results.length} result(s) found`;
      }
      renderResults(results);
    } catch (err) {
      console.error("[find-in-files] Search error:", err);
      statusText.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
      renderResults([]);
    }
  }

  async function doReplaceAll(): Promise<void> {
    const query = findInput.value.trim();
    const replaceWith = replaceInput.value;
    if (!query || currentResults.length === 0) return;

    const files = [...new Set(currentResults.map((r) => r.path))];
    statusText.textContent = "Replacing...";

    try {
      const result = await window.nexusDemo.vault.replace(query, replaceWith, regexInput.checked, files);
      statusText.textContent = `${result.replaced} replacement(s) made`;
      await doSearch();
    } catch (err) {
      statusText.textContent = "Replace failed";
    }
  }

  function open(): void {
    visible = true;
    panel.style.display = "flex";
    findInput.focus();
  }

  function close(): void {
    visible = false;
    panel.style.display = "none";
    findInput.value = "";
    replaceInput.value = "";
    regexInput.checked = false;
    renderResults([]);
    statusText.textContent = "Ready";
  }

  closeBtn.addEventListener("click", close);
  panel.addEventListener("click", (e) => {
    if (e.target === panel) close();
  });
  searchBtn.addEventListener("click", doSearch);
  replaceBtn.addEventListener("click", doReplaceAll);
  findInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      doSearch();
    }
    if (e.key === "Escape") {
      close();
    }
  });

  return {
    element: panel,
    open,
    close,
    isOpen: () => visible,
  };
}
