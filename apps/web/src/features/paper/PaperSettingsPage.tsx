/**
 * Settings → Paper: where new pages get their paper (pattern, size, colour) from.
 *   - "Each notebook's paper": every notebook has its own default ("Paper for new pages…" in
 *     the notebook's menu).
 *   - "My paper": the same paper for new pages everywhere, chosen here.
 * Either way, every page can have its own paper (the paper button above a page). Saved with
 * the user, so it is the same on all devices; changes are saved at once.
 */
import {
  DEFAULT_PAPER_COLOUR,
  DEFAULT_PAPER_SIZE,
  DEFAULT_PAPER_TEMPLATE,
  type NewPagePaper,
  type Paper,
  type UserSettings,
} from '@lemmaboard/schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { api } from '../../api/client.ts';
import { Message } from '../../shared/Message.tsx';
import screen from '../../shared/Screen.module.css';
import { SETTINGS_KEY, useUserSettings } from '../layout/useSharedLayout.ts';
import { PaperPicker } from './PaperPicker.tsx';
import styles from './PaperSettingsPage.module.css';

const STANDARD_PAPER: Paper = {
  template: DEFAULT_PAPER_TEMPLATE,
  size: DEFAULT_PAPER_SIZE,
  colour: DEFAULT_PAPER_COLOUR,
};

export function PaperSettingsPage() {
  const current: NewPagePaper = useUserSettings().data?.newPagePaper ?? {
    from: 'notebook',
    paper: STANDARD_PAPER,
  };
  const save = useSaveNewPagePaper();
  const name = useId();
  const change = (changes: Partial<NewPagePaper>) => save.mutate({ ...current, ...changes });

  return (
    <div className={screen.screen}>
      <h1>Paper</h1>
      <p className={styles.intro}>
        Where new pages get their paper from. Every page can still have its own paper: use the paper
        button above a page.
      </p>
      {save.error && <Message kind="error">Not saved: {save.error.message}</Message>}

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>New pages use</legend>
        <label className={styles.choice}>
          <input
            type="radio"
            name={name}
            checked={current.from === 'notebook'}
            onChange={() => change({ from: 'notebook' })}
          />
          <span>
            <strong>Each notebook’s paper</strong>
            <span className={styles.note}>
              Set it per notebook with “Paper for new pages…” in the notebook’s menu.
            </span>
          </span>
        </label>
        <label className={styles.choice}>
          <input
            type="radio"
            name={name}
            checked={current.from === 'mine'}
            onChange={() => change({ from: 'mine' })}
          />
          <span>
            <strong>My paper, in every notebook</strong>
            <span className={styles.note}>The paper chosen below.</span>
          </span>
        </label>
      </fieldset>

      {current.from === 'mine' && (
        <section className={styles.paper} aria-label="My paper">
          <PaperPicker paper={current.paper} onChange={(paper) => change({ paper })} />
        </section>
      )}
    </div>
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
