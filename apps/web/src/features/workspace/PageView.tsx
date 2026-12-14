/**
 * One page: its title (edit in place), star and tags in the top bar (next to the logo, to save
 * a line), and the drawing area (features/ink) with the panels and paper buttons in its toolbar.
 */
import {
  PAPER_COLOUR_LABELS,
  PAPER_PRESETS,
  PAPER_TEMPLATE_LABELS,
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
import { InTopBar } from '../../app/TopBarSlot.tsx';
import { Button } from '../../shared/Button.tsx';
import { Message } from '../../shared/Message.tsx';
import { SHORTCUTS } from '../../shared/shortcuts.ts';
import { loadPage, pageKey } from '../ink/pageInk.ts';
import { PageWriting } from '../ink/PageWriting.tsx';
import { useLayoutStore } from '../layout/layoutStore.ts';
import { PageTags } from '../tags/PageTags.tsx';
import { useMarkPageOpened, useUpdatePage } from '../tree/actions.ts';
import { PagePaperDialog } from './PagePaperDialog.tsx';
import { PageTitle } from './PageTitle.tsx';
import styles from './PageView.module.css';

export function PageView({ page }: { page: PageSummary }) {
  // The full page with its content (the drawing). The sidebar data has the rest.
  const content = useQuery({
    queryKey: pageKey(page.id),
    queryFn: () => loadPage(page.id),
    // A page just created is already in memory (see useCreatePage); no need to ask at once.
    staleTime: 30 * 1000,
    // Also offline: the page may be on this device (React Query would otherwise wait).
    networkMode: 'always',
    // Loaded when the page is opened, not again whenever the window gets focus: reloading
    // would make every stroke new to the engine, which then draws the whole page again.
    refetchOnWindowFocus: false,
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
      <InTopBar>
        <PageTitle page={page} autoFocus={focusTitle} />
        <FavouriteButton page={page} />
        <PageTags page={page} />
      </InTopBar>

      {content.error && <Message kind="error">{content.error.message}</Message>}

      <PageWriting
        summary={page}
        page={content.data}
        toolsBefore={<PanelsButton />}
        toolsAfter={<PaperButton page={page} onClick={() => setPaperOpen(true)} />}
      />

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

/**
 * Opens the paper dialog. Shows only the pattern (short, for the toolbar on a tablet); the
 * full description ("A4 portrait · Grid (5 mm) · Cream") is its name and tooltip.
 */
function PaperButton({ page, onClick }: { page: PageSummary; onClick(): void }) {
  const description =
    paperDescription(page.size, PAPER_TEMPLATE_LABELS[page.template]) +
    (page.paperColour !== 'auto' ? ` · ${PAPER_COLOUR_LABELS[page.paperColour]}` : '');
  return (
    <Button variant="plain" onClick={onClick} aria-label={description} title={description}>
      <FileCog size={18} aria-hidden />
      <span>{PAPER_TEMPLATE_LABELS[page.template]}</span>
    </Button>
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
