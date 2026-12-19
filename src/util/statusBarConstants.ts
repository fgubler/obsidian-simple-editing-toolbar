import type { cMenuToolbarSettings } from "../settings/settingsData";

export const setMenuVisibility = (cMenuVisibility: boolean) => {
  const cMenuToolbarModalBar = activeDocument.getElementById("cMenuToolbarModalBar");
  if (cMenuToolbarModalBar) {
    cMenuToolbarModalBar.style.visibility = cMenuVisibility ? "visible" : "hidden";
  }
};

export const setBottomValue = (settings: cMenuToolbarSettings) => {
  const cMenuToolbarModalBar = activeDocument.getElementById("cMenuToolbarModalBar");
  if (!cMenuToolbarModalBar) return;

  if (settings.positionStyle == "following") {
    cMenuToolbarModalBar.style.visibility = "hidden";
  }
  if (settings.positionStyle == "fixed") {
    cMenuToolbarModalBar.setAttribute(
      "style",
      `left: calc(50% - calc(${cMenuToolbarModalBar.offsetWidth}px / 2)); bottom: ${Number(settings.cMenuBottomValue)}em; grid-template-columns: ${"1fr ".repeat(Number(settings.cMenuNumRows))}`
    );
  }
};
