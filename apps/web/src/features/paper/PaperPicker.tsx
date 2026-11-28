/**
 * Chooses the paper of a page (or a default for new pages): the pattern, the size (a preset in
 * portrait or landscape, a custom size in millimetres, or infinite) and the colour.
 */
import {
  MAX_PAPER_MM,
  MIN_PAPER_MM,
  PAPER_COLOURS,
  PAPER_COLOUR_LABELS,
  PAPER_PRESETS,
  PAPER_TEMPLATES,
  PAPER_TEMPLATE_LABELS,
  presetSize,
  type Orientation,
  type Paper,
  type PaperColour,
  type PaperPart,
  type PaperPreset,
  type PaperSize,
  type PaperTemplate,
} from '@lemmaboard/schema';
import { Check } from 'lucide-react';
import { useId, useState, type CSSProperties } from 'react';
import { SelectField } from '../../shared/SelectField.tsx';
import { TextField } from '../../shared/TextField.tsx';
import styles from './PaperPicker.module.css';

interface PaperPickerProps {
  paper: Paper;
  onChange(paper: Paper): void;
  /** Which parts to show (Settings → Paper shows only the parts that are "mine"). Default: all. */
  parts?: Readonly<Record<PaperPart, boolean>>;
}

const ALL_PARTS: Readonly<Record<PaperPart, boolean>> = {
  template: true,
  size: true,
  colour: true,
};

const PRESETS = Object.entries(PAPER_PRESETS) as [
  PaperPreset,
  (typeof PAPER_PRESETS)[PaperPreset],
][];

/** Which entry of the size list a size belongs to. */
function sizeChoice(size: PaperSize): string {
  return size.kind === 'infinite' ? 'infinite' : size.preset;
}

function orientationOf(size: PaperSize): Orientation {
  return size.kind === 'fixed' && size.width > size.height ? 'landscape' : 'portrait';
}

export function PaperPicker({ paper, onChange: changePaper, parts = ALL_PARTS }: PaperPickerProps) {
  const { template, size } = paper;
  const orientation = orientationOf(size);
  const onChange = (changes: Partial<Paper>) => changePaper({ ...paper, ...changes });

  function chooseSize(choice: string) {
    if (choice === 'infinite') return onChange({ template, size: { kind: 'infinite' } });
    if (choice === 'custom') {
      // Start the custom size from the current size, or A4 when coming from "infinite".
      const from = size.kind === 'fixed' ? size : presetSize('a4', 'portrait');
      if (from.kind !== 'fixed') return;
      return onChange({ template, size: { ...from, preset: 'custom' } });
    }
    const preset = choice as PaperPreset;
    // Projector shapes are landscape by nature; paper keeps the current orientation.
    const wanted = PAPER_PRESETS[preset].group === 'screen' ? 'landscape' : orientation;
    onChange({ template, size: presetSize(preset, wanted) });
  }

  function chooseOrientation(wanted: Orientation) {
    if (size.kind !== 'fixed' || wanted === orientation) return;
    onChange({ template, size: { ...size, width: size.height, height: size.width } });
  }

  return (
    <div className={styles.picker}>
      {parts.template && (
        <SelectField
          label="Paper"
          value={template}
          onChange={(event) => onChange({ template: event.target.value as PaperTemplate })}
        >
          {PAPER_TEMPLATES.map((name) => (
            <option key={name} value={name}>
              {PAPER_TEMPLATE_LABELS[name]}
            </option>
          ))}
        </SelectField>
      )}

      {parts.size && (
        <SizeChoice
          size={size}
          orientation={orientation}
          onSize={chooseSize}
          onOrientation={chooseOrientation}
        />
      )}

      {parts.colour && (
        <PaperColourChoice value={paper.colour} onChange={(colour) => onChange({ colour })} />
      )}

      {parts.size && size.kind === 'fixed' && size.preset === 'custom' && (
        <CustomSize
          width={size.width}
          height={size.height}
          onChange={(width, height) =>
            onChange({ template, size: { kind: 'fixed', preset: 'custom', width, height } })
          }
        />
      )}
    </div>
  );
}

/** The size list, and portrait or landscape for sizes with edges. */
function SizeChoice({
  size,
  orientation,
  onSize,
  onOrientation,
}: {
  size: PaperSize;
  orientation: Orientation;
  onSize(choice: string): void;
  onOrientation(orientation: Orientation): void;
}) {
  const orientationName = useId();
  return (
    <>
      <SelectField
        label="Size"
        value={sizeChoice(size)}
        onChange={(event) => onSize(event.target.value)}
      >
        <optgroup label="Paper">
          {PRESETS.filter(([, preset]) => preset.group === 'paper').map(([name, preset]) => (
            <option key={name} value={name}>
              {preset.label} ({preset.width} × {preset.height} mm)
            </option>
          ))}
        </optgroup>
        <optgroup label="Projector or screen">
          {PRESETS.filter(([, preset]) => preset.group === 'screen').map(([name, preset]) => (
            <option key={name} value={name}>
              {preset.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Other">
          <option value="custom">Custom size</option>
          <option value="infinite">Infinite (no edges)</option>
        </optgroup>
      </SelectField>

      {size.kind === 'fixed' && (
        <fieldset className={styles.orientation}>
          <legend className={styles.legend}>Orientation</legend>
          {(['portrait', 'landscape'] as const).map((value) => (
            <label key={value} className={styles.choice}>
              <input
                type="radio"
                name={orientationName}
                checked={orientation === value}
                onChange={() => onOrientation(value)}
              />
              {value === 'portrait' ? 'Portrait' : 'Landscape'}
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
}

/** The paper colour, each with its name (never colour alone). */
function PaperColourChoice(props: { value: PaperColour; onChange(colour: PaperColour): void }) {
  const name = useId();
  return (
    <fieldset className={styles.colours}>
      <legend className={styles.legend}>Paper colour</legend>
      {PAPER_COLOURS.map((colour) => (
        <label key={colour} className={styles.colourChoice}>
          <input
            type="radio"
            name={name}
            className="visually-hidden"
            checked={props.value === colour}
            onChange={() => props.onChange(colour)}
          />
          <span
            className={`${styles.paperSwatch} ${colour === 'auto' ? styles.autoSwatch : ''}`}
            style={
              {
                '--paper': `var(--color-paper-${colour})`,
                '--paper-ink': `var(--color-ink-on-${colour === 'dark' ? 'dark' : 'light'}-black)`,
              } as CSSProperties
            }
          >
            {props.value === colour && <Check size={14} aria-hidden />}
          </span>
          {PAPER_COLOUR_LABELS[colour]}
        </label>
      ))}
    </fieldset>
  );
}

/** Width and height in mm. Only valid numbers are passed on; the fields keep what is typed. */
function CustomSize(props: {
  width: number;
  height: number;
  onChange(width: number, height: number): void;
}) {
  const [width, setWidth] = useState(String(props.width));
  const [height, setHeight] = useState(String(props.height));
  const valid = (text: string) => {
    const value = Number(text);
    return Number.isFinite(value) && value >= MIN_PAPER_MM && value <= MAX_PAPER_MM;
  };
  const hint = `${MIN_PAPER_MM} to ${MAX_PAPER_MM} mm`;

  function update(nextWidth: string, nextHeight: string) {
    setWidth(nextWidth);
    setHeight(nextHeight);
    if (valid(nextWidth) && valid(nextHeight))
      props.onChange(Number(nextWidth), Number(nextHeight));
  }

  return (
    <div className={styles.custom}>
      <TextField
        label="Width (mm)"
        type="number"
        inputMode="decimal"
        min={MIN_PAPER_MM}
        max={MAX_PAPER_MM}
        value={width}
        hint={valid(width) ? undefined : hint}
        onChange={(event) => update(event.target.value, height)}
      />
      <TextField
        label="Height (mm)"
        type="number"
        inputMode="decimal"
        min={MIN_PAPER_MM}
        max={MAX_PAPER_MM}
        value={height}
        hint={valid(height) ? undefined : hint}
        onChange={(event) => update(width, event.target.value)}
      />
    </div>
  );
}
