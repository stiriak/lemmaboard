/** A tag as a small labelled chip in its colour; links to the pages with this tag. */
import type { Tag } from '@lemmaboard/schema';
import { Tag as TagIcon } from 'lucide-react';
import { Link } from 'react-router';
import { paletteStyle } from '../../shared/palette.ts';
import styles from './Tags.module.css';

export function TagChip({ tag }: { tag: Tag }) {
  return (
    <Link
      to={`/tags/${tag.id}`}
      className={styles.chip}
      style={paletteStyle(tag.colour)}
      title={`Pages tagged ${tag.name}`}
    >
      <TagIcon size={12} aria-hidden />
      {tag.name}
    </Link>
  );
}
