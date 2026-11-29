/**
 * The tools' settings (colour and width slots, what is in use, the eraser), saved with the
 * user so they are the same on all devices (PUT /api/v1/settings/tools).
 *
 * A change shows at once and is sent a moment after the last change, so tapping through
 * colours is one request, not ten. Until it is sent, the new tools are kept in a small store
 * (`unsentTools`) that React reads in the same moment: React Query tells React about a new copy
 * only on its next tick, and a checkbox showing that copy flipped back for an instant.
 *
 * The first time (no `tools` saved yet), the tools are made from the old default pen and the
 * choices this device kept before (`toolsFromLegacy`) and saved, so nothing chosen is lost.
 */
import {
  toolsFromLegacy,
  type DrawingTool,
  type ToolSlots,
  type ToolsSettings,
  type UserSettings,
} from '@lemmaboard/schema';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { api } from '../../api/client.ts';
import { queryClient } from '../../api/queryClient.ts';
import { SETTINGS_KEY, useUserSettings } from '../layout/useSharedLayout.ts';
import { LEGACY_DEVICE_TOOLS } from './inkDeviceStore.ts';

/** Wait this long after the last change before saving (ms). */
const SAVE_DELAY_MS = 600;

let timer: ReturnType<typeof setTimeout> | undefined;

/** Tools changed here and not sent yet (null when there are none). */
const unsentTools = create<{ tools: ToolsSettings | null }>(() => ({ tools: null }));

function send() {
  timer = undefined;
  const tools = unsentTools.getState().tools;
  if (!tools) return;
  unsentTools.setState({ tools: null }); // React Query's copy has them by now
  api<ToolsSettings>('/api/v1/settings/tools', { method: 'PUT', body: tools }).catch(() => {
    // Not saved: show what the server has, so the screen does not pretend otherwise.
    void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
  });
}

/** Shows the new tools at once and saves them a moment later. */
export function saveTools(tools: ToolsSettings): void {
  // The old default pen is part of the tools now (the server drops it too).
  queryClient.setQueryData<UserSettings>(SETTINGS_KEY, (old) => ({
    ...old,
    tools,
    pen: undefined,
  }));
  unsentTools.setState({ tools });
  clearTimeout(timer);
  timer = setTimeout(send, SAVE_DELAY_MS);
}

// Closing the tab right after a change: send it now rather than lose it.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (unsentTools.getState().tools) send();
  });
}

/** The current tools; null while the settings are loading. */
export function useTools(): ToolsSettings | null {
  const { data } = useUserSettings();
  const unsent = unsentTools((state) => state.tools);
  const fromLegacy = useMemo(
    () =>
      data && !data.tools
        ? toolsFromLegacy({ defaultPen: data.pen, ...LEGACY_DEVICE_TOOLS })
        : null,
    [data],
  );
  // Taken over once: saved, so it is the same on every device from now on.
  useEffect(() => {
    if (fromLegacy) saveTools(fromLegacy);
  }, [fromLegacy]);
  return unsent ?? data?.tools ?? fromLegacy;
}

/** Changes one drawing tool's slots, keeping the rest. */
export function changeSlots(tools: ToolsSettings, tool: DrawingTool, slots: ToolSlots): void {
  saveTools({ ...tools, [tool]: slots });
}
