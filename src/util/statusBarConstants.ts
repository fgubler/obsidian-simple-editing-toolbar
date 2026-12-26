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
    cMenuToolbarModalBar.style.left = `calc(50% - ${cMenuToolbarModalBar.offsetWidth / 2}px)`;
    cMenuToolbarModalBar.style.bottom = `${settings.cMenuBottomValue}em`;
    cMenuToolbarModalBar.style.gridTemplateColumns = `repeat(${settings.cMenuNumRows}, max-content)`;
  }
};
