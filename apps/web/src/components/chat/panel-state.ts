import { PANEL_TABS, type PanelTab } from "@novogent/core/queries";
import { useCallback, useState } from "react";

import { browserStorage } from "@/components/shell/browser";

export { PANEL_TABS, type PanelTab };

const KEY = "novogent.chat.panel";

function read(): PanelTab | null {
  const stored = browserStorage.getItem(KEY);
  return PANEL_TABS.find((tab) => tab === stored) ?? null;
}

/** The wide frame's side panel beside a chat: which tab is open, or none. Kept on this device. */
export function useChatPanel(): [PanelTab | null, (tab: PanelTab | null) => void] {
  const [panel, setPanelState] = useState(read);
  const setPanel = useCallback((tab: PanelTab | null) => {
    setPanelState(tab);
    browserStorage.setItem(KEY, tab ?? "");
  }, []);
  return [panel, setPanel];
}
