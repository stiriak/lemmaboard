/**
 * One page: its title (edit in place), its paper, and the sheet itself. Writing on the sheet
 * arrives in Phase 3; for now it shows the paper's shape.
 */
import {
  PAPER_PRESETS,
  PAPER_TEMPLATE_LABELS,
  type Page,
  type PageSummary,
  type PaperSize,
} from '@lemmaboard/schema';
import { useQuery } from '@tanstack/react-query';
import {
  FileCog,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Star,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { api } from '../../api/client.ts';
import { Button } from '../../shared/Button.tsx';
import { Message } from '../../shared/Message.tsx';
import { SHORTCUTS } from '../../shared/shortcuts.ts';
import { useLayoutStore } from '../layout/layoutStore.ts';
import { PageTags } from '../tags/PageTags.tsx';
import { useMarkPageOpened, useUpdatePage } from '../tree/actions.ts';
import { PagePaperDialog } from './PagePaperDialog.tsx';
import { PageTitle } from './PageTitle.tsx';
import styles from './PageView.module.css';

export function PageView({ page }: { page: PageSummary }) {
  // The full page with its content (the drawing, from Phase 3 on). The sidebar data has the rest.
  const content = useQuery({
    queryKey: ['page', page.id],
    queryFn: () => api<Page>(`/api/v1/pages/${page.id}`),
    // A page just created is already in memory (see useCreatePage); no need to ask at once.
    staleTime: 30 * 1000,
  });
  const markOpened = useMarkPageOpened();
  const location = useLocation();
  const [paperOpen, setPaperOpen] = useState(false);

  // Remember the page as opened, once per page.
  const marked = useRef(false);
  useEffect(() => {
    if (marked.current) return;
    marked.current = true;
    markOpened.mutate(page.id);
  }, [page.id, markOpened]);

  const focusTitle = (location.state as { focusTitle?: boolean } | null)?.focusTitle === true;

  return (
    <article className={styles.view}>
      <header className={styles.header}>
        <PanelsButton />
        <PageTitle page={page} autoFocus={focusTitle} />
        <FavouriteButton page={page} />
        <Button variant="plain" onClick={() => setPaperOpen(true)}>
          <FileCog size={18} aria-hidden />
          <span>{paperDescription(page.size, PAPER_TEMPLATE_LABELS[page.template])}</span>
        </Button>
        <div className={styles.tags}>
          <PageTags page={page} />
        </div>
      </header>

      {content.error && <Message kind="error">{content.error.message}</Message>}

      <div className={styles.desk}>
        <Sheet size={page.size} />
      </div>

      <PagePaperDialog open={paperOpen} onOpenChange={setPaperOpen} page={page} />
    </article>
  );
}

/** E.g. "A4 portrait · Grid (5 mm)". */
export function paperDescription(size: PaperSize, templateLabel: string): string {
  if (size.kind === 'infinite') return `Infinite · ${templateLabel}`;
  const name =
    size.preset === 'custom'
      ? `${size.width} × ${size.height} mm`
      : PAPER_PRESETS[size.preset].label;
  const isScreen = size.preset !== 'custom' && PAPER_PRESETS[size.preset].group === 'screen';
  const orientation = isScreen ? '' : size.width > size.height ? ' landscape' : ' portrait';
  return `${name}${orientation} · ${templateLabel}`;
}

/** The sheet of paper, drawn in its real proportions. */
function Sheet({ size }: { size: PaperSize }) {
  const note = <p className={styles.note}>Writing on pages arrives in Phase 3.</p>;
  if (size.kind === 'infinite')
    return <div className={`${styles.sheet} ${styles.infinite}`}>{note}</div>;
  return (
    <div
      className={styles.sheet}
      style={{
        aspectRatio: `${size.width} / ${size.height}`,
        width: `min(100%, ${size.width * 3}px)`,
      }}
    >
      {note}
    </div>
  );
}

/** Hides or shows all panels (also Ctrl+\), for writing across the full width. */
function PanelsButton() {
  const hidden = useLayoutStore((state) => state.panelsHidden);
  const side = useLayoutStore((state) => state.layout.side);
  const toggle = useLayoutStore((state) => state.togglePanels);
  const Icon =
    side === 'left'
      ? hidden
        ? PanelLeftOpen
        : PanelLeftClose
      : hidden
        ? PanelRightOpen
        : PanelRightClose;
  const label = `${hidden ? 'Show' : 'Hide'} panels (${SHORTCUTS.togglePanels.label})`;
  return (
    <Button variant="plain" onClick={toggle} aria-label={label} title={label}>
      <Icon size={18} aria-hidden />
    </Button>
  );
}

/** A star: favourite pages are listed on the bookshelf and in Ctrl+K. */
function FavouriteButton({ page }: { page: PageSummary }) {
  const update = useUpdatePage();
  const label = page.favourite ? 'Remove from favourites' : 'Add to favourites';
  return (
    <Button
      variant="plain"
      aria-pressed={page.favourite}
      aria-label={label}
      title={label}
      onClick={() => update.mutate({ id: page.id, changes: { favourite: !page.favourite } })}
    >
      <Star size={18} aria-hidden className={page.favourite ? styles.starOn : undefined} />
    </Button>
  );
}
