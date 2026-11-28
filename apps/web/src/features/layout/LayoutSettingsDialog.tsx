/**
 * Menu → Layout (a dialog over the page): how notebooks, sections and pages are shown on this device.
 */
import type { LayoutSettings } from '@lemmaboard/schema';
import { MonitorSmartphone } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { Message } from '../../shared/Message.tsx';
import { SHORTCUTS } from '../../shared/shortcuts.ts';
import { NARROW_WIDTH_PX } from './layout-logic.ts';
import { useLayoutStore } from './layoutStore.ts';
import styles from './LayoutSettingsDialog.module.css';
import { useShareLayout, useUserSettings } from './useSharedLayout.ts';

export function LayoutSettingsDialog(props: { open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <Dialog {...props} title="Layout" wide>
      <LayoutSettings />
      <DialogButtons>
        <Button variant="primary" onClick={() => props.onOpenChange(false)}>
          Done
        </Button>
      </DialogButtons>
    </Dialog>
  );
}

/** Changes apply at once (you see them behind the dialog), so the dialog only needs "Done". */
function LayoutSettings() {
  const layout = useLayoutStore((state) => state.layout);
  const change = useLayoutStore((state) => state.change);
  const share = useShareLayout();
  const { data: settings } = useUserSettings();
  const savedAt = settings?.sharedLayout?.savedAt;

  return (
    <>
      <p className={styles.intro}>
        These settings are for this device only, so a tablet and a computer can look different.
      </p>

      <div className={styles.groups}>
        <Choice<LayoutSettings['notebookSwitcher']>
          legend="Switch notebooks with"
          value={layout.notebookSwitcher}
          onChange={(notebookSwitcher) => change({ notebookSwitcher })}
          options={[
            ['rail', 'Rail', 'A strip of notebook tiles at the edge'],
            ['dropdown', 'Dropdown', 'A notebook button above the sections'],
          ]}
          note={`On screens narrower than ${NARROW_WIDTH_PX} px, the dropdown is always used.`}
        />
        <Choice<LayoutSettings['sectionStyle']>
          legend="Sections and pages"
          value={layout.sectionStyle}
          onChange={(sectionStyle) => change({ sectionStyle })}
          options={[
            ['tree', 'Tree', 'All sections in a panel, each folding open to show its pages'],
            ['tabs', 'Tabs', 'Sections as tabs along the top, pages in a list'],
          ]}
        />
        <Choice<LayoutSettings['handedness']>
          legend="Writing hand"
          value={layout.handedness}
          onChange={(handedness) => change({ handedness })}
          options={[
            ['right', 'Right-handed', ''],
            ['left', 'Left-handed', ''],
          ]}
          note="Changing it moves the panels to the other side, away from your writing hand."
        />
        <Choice<LayoutSettings['side']>
          legend="Panels on the"
          value={layout.side}
          onChange={(side) => change({ side })}
          options={[
            ['left', 'Left', ''],
            ['right', 'Right', ''],
          ]}
        />
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={layout.newNotebooksOnRail}
            onChange={(event) => change({ newNotebooksOnRail: event.target.checked })}
          />
          Show new notebooks on the rail
        </label>
      </div>

      <p className={styles.intro}>
        Press <kbd>{SHORTCUTS.togglePanels.label}</kbd> (or the panel button above a page) to hide
        all panels for writing.
      </p>

      <div className={styles.share}>
        <Button onClick={() => share.mutate()} disabled={share.isPending}>
          <MonitorSmartphone size={18} aria-hidden />
          Use on all my devices
        </Button>
        <span className={styles.intro}>
          {savedAt
            ? `Other devices take this layout when they next open Lemmaboard. Last shared ${new Date(savedAt).toLocaleString()}.`
            : 'Other devices take this layout when they next open Lemmaboard.'}
        </span>
      </div>
      {share.error && <Message kind="error">{share.error.message}</Message>}
      {share.isSuccess && (
        <Message kind="success">This layout is now used on all your devices.</Message>
      )}
    </>
  );
}

interface ChoiceProps<T extends string> {
  legend: string;
  value: T;
  onChange(value: T): void;
  /** [value, label, description] */
  options: [T, string, string][];
  note?: ReactNode;
}

/** A group of radio buttons. `<T extends string>`: works for any set of texts, e.g. 'left' | 'right'. */
function Choice<T extends string>({ legend, value, onChange, options, note }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {options.map(([option, label, description]) => (
        <label key={option} className={styles.option}>
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
          />
          <span>
            {label}
            {description && <span className={styles.description}> – {description}</span>}
          </span>
        </label>
      ))}
      {note && <p className={styles.note}>{note}</p>}
    </fieldset>
  );
}
