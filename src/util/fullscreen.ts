import { App, MarkdownView } from "obsidian";

/** "Workspace fullscreen": hides both sidebars and the ribbon, or brings them back. */
export function workplacefullscreenMode(app: App) {
  const { leftSplit, rightSplit, leftRibbon } = app.workspace;
  const body = activeDocument.body;

  if (leftSplit.collapsed && rightSplit.collapsed) {
    rightSplit.expand();
    leftSplit.expand();
    leftRibbon.show?.();
    body.classList.remove("auto-hide-header");
  } else {
    body.classList.add("auto-hide-header");
    leftRibbon.hide?.();
    if (!leftSplit.collapsed) leftSplit.collapse();
    if (!rightSplit.collapsed) rightSplit.collapse();
  }
}

/** Shows the tab area of the active markdown view in browser fullscreen, or leaves fullscreen. */
export function fullscreenMode(app: App) {
  const view = app.workspace.getActiveViewOfType(MarkdownView);
  if (!view) return;

  const doc = view.containerEl.ownerDocument;
  // The tab area that contains the view (works in the main window and in pop-out windows).
  const root = view.containerEl.closest<HTMLElement>(".workspace-tab-container");
  if (!root) return;

  if (doc.fullscreenElement === root) {
    void doc.exitFullscreen();
    return;
  }

  // Menus, modals and notices are appended to <body>, which is not visible while another element
  // is in fullscreen. Move them into the view for as long as fullscreen lasts.
  const observer = new MutationObserver((records) => {
    if (doc.fullscreenElement !== root) return;
    for (const record of records) {
      record.addedNodes.forEach((node) => view.containerEl.appendChild(node));
    }
  });
  const onFullscreenChange = () => {
    if (doc.fullscreenElement !== root) {
      observer.disconnect();
      root.removeEventListener("fullscreenchange", onFullscreenChange);
    }
  };

  root.addEventListener("fullscreenchange", onFullscreenChange);
  observer.observe(doc.body, { childList: true });
  root.requestFullscreen().catch(() => {
    observer.disconnect();
    root.removeEventListener("fullscreenchange", onFullscreenChange);
  });
}
