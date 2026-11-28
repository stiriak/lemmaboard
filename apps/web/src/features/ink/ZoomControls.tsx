/** Zoom out, the zoom level (click: fit the page again), zoom in. */
import { ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '../../shared/Button.tsx';
import { SHORTCUTS } from '../../shared/shortcuts.ts';
import styles from './PageCanvas.module.css';

interface ZoomControlsProps {
  zoom: number;
  infinite: boolean;
  onZoomIn(): void;
  onZoomOut(): void;
  onReset(): void;
}

export function ZoomControls({ zoom, infinite, onZoomIn, onZoomOut, onReset }: ZoomControlsProps) {
  const resetLabel = `${infinite ? 'Back to the start' : 'Fit page width'} (${SHORTCUTS.resetZoom.label})`;
  return (
    <div className={styles.group}>
      <Button
        variant="plain"
        onClick={onZoomOut}
        aria-label={`Zoom out (${SHORTCUTS.zoomOut.label})`}
        title={`Zoom out (${SHORTCUTS.zoomOut.label})`}
      >
        <ZoomOut size={18} aria-hidden />
      </Button>
      <Button
        variant="plain"
        className={styles.zoomLevel}
        onClick={onReset}
        aria-label={`${Math.round(zoom * 100)} %. ${resetLabel}`}
        title={resetLabel}
      >
        {Math.round(zoom * 100)} %
      </Button>
      <Button
        variant="plain"
        onClick={onZoomIn}
        aria-label={`Zoom in (${SHORTCUTS.zoomIn.label})`}
        title={`Zoom in (${SHORTCUTS.zoomIn.label})`}
      >
        <ZoomIn size={18} aria-hidden />
      </Button>
    </div>
  );
}
