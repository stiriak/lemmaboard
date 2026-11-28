/**
 * Menu → Paper (a dialog over the page): where new pages get their paper from, part by part (pattern, size, colour):
 *   - "Notebook's": every notebook has its own default ("Paper for new pages…" in the
 *     notebook's menu).
 *   - "Mine": the same everywhere, chosen here.
 * For example pattern and size from the notebook, but always my colour. Either way, every page
 * can have its own paper (the paper button above a page). Saved with the user, so it is the same
 * on all devices; changes are saved at once.
 */
import {
  DEFAULT_PAPER_COLOUR,
  DEFAULT_PAPER_SIZE,
  DEFAULT_PAPER_TEMPLATE,
  PAPER_PARTS,
  type NewPagePaper,
  type Paper,
  type PaperPart,
  type PaperSource,
  type UserSettings,
} from '@lemmaboard/schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { api } from '../../api/client.ts';
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { Message } from '../../shared/Message.tsx';
import { SETTINGS_KEY, useUserSettings } from '../layout/useSharedLayout.ts';
import { PaperPicker } from './PaperPicker.tsx';
import styles from './PaperSettingsDialog.module.css';

const STANDARD_PAPER: Paper = {
  template: DEFAULT_PAPER_TEMPLATE,
  size: DEFAULT_PAPER_SIZE,
  colour: DEFAULT_PAPER_COLOUR,
};

const ALL_FROM_NOTEBOOK: NewPagePaper['from'] = {
  template: 'notebook',
  size: 'notebook',
  colour: 'notebook',
};

const PART_LABELS: Readonly<Record<PaperPart, string>> = {
  template: 'Pattern',
  size: 'Size',
  colour: 'Colour',
};

export function PaperSettingsDialog(props: { open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <Dialog {...props} title="My paper for new pages" wide>
      <PaperSettings />
      <DialogButtons>
        <Button variant="primary" onClick={() => props.onOpenChange(false)}>
          Done
        </Button>
      </DialogButtons>
    </Dialog>
  );
}

/** Changes are saved at once, so the dialog only needs "Done". */
function PaperSettings() {
  const current: NewPagePaper = useUserSettings().data?.newPagePaper ?? {
    from: ALL_FROM_NOTEBOOK,
    paper: STANDARD_PAPER,
  };
  const save = useSaveNewPagePaper();
  const change = (changes: Partial<NewPagePaper>) => save.mutate({ ...current, ...changes });
  const anyMine = PAPER_PARTS.some((part) => current.from[part] === 'mine');
  const mineParts = {
    template: current.from.template === 'mine',
    size: current.from.size === 'mine',
    colour: current.from.colour === 'mine',
  };

  return (
    <>
      <p className={styles.intro}>
        Where new pages get their paper from: each notebook’s own paper (“Paper for new pages…” in
        the notebook’s menu) or yours, the same in every notebook. Every page can still have its own
        paper: use the paper button above a page.
      </p>
      {save.error && <Message kind="error">Not saved: {save.error.message}</Message>}

      <table className={styles.sources}>
        <caption className="visually-hidden">New pages take each part from</caption>
        <thead>
          <tr>
            <th scope="col">New pages take</th>
            <th scope="col">From the notebook</th>
            <th scope="col">Mine</th>
          </tr>
        </thead>
        <tbody>
          {PAPER_PARTS.map((part) => (
            <SourceRow
              key={part}
              part={part}
              value={current.from[part]}
              onChange={(source) => change({ from: { ...current.from, [part]: source } })}
            />
          ))}
        </tbody>
      </table>

      {anyMine && (
        <section className={styles.paper} aria-label="My paper">
          <h2 className={styles.heading}>My paper</h2>
          <PaperPicker
            paper={current.paper}
            parts={mineParts}
            onChange={(paper) => change({ paper })}
          />
        </section>
      )}
    </>
  );
}

/** One part (pattern, size or colour): from the notebook or mine. */
function SourceRow(props: {
  part: PaperPart;
  value: PaperSource;
  onChange(source: PaperSource): void;
}) {
  const name = useId();
  const label = PART_LABELS[props.part];
  return (
    <tr>
      <th scope="row">{label}</th>
      {(['notebook', 'mine'] as const).map((source) => (
        <td key={source}>
          <input
            type="radio"
            name={name}
            className={styles.radio}
            checked={props.value === source}
            aria-label={`${label}: ${source === 'notebook' ? 'from the notebook' : 'mine'}`}
            onChange={() => props.onChange(source)}
          />
        </td>
      ))}
    </tr>
  );
}

function useSaveNewPagePaper() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (newPagePaper: NewPagePaper) =>
      api<NewPagePaper>('/api/v1/settings/new-page-paper', { method: 'PUT', body: newPagePaper }),
    // Show the new choice at once; the server's answer confirms it.
    onMutate: (newPagePaper) => {
      queryClient.setQueryData<UserSettings>(SETTINGS_KEY, (old) => ({ ...old, newPagePaper }));
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
  });
}
