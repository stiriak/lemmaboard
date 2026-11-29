/**
 * Menu → Pens (a dialog over the page): the colour and width slots of pen, pencil and
 * highlighter all at once, edited as in the toolbar (a tap opens the small popover), and
 * "Back to the standard colours" per tool. Saved with the user at once (toolSettings.ts).
 */
import { DRAWING_TOOLS, STANDARD_TOOLS, type DrawingTool } from '@lemmaboard/schema';
import { RotateCcw } from 'lucide-react';
import { Button } from '../../shared/Button.tsx';
import { Dialog, DialogButtons } from '../../shared/Dialog.tsx';
import { useAppliedTheme } from '../../theme/theme.ts';
import { ColourSlots } from './ColourSlots.tsx';
import styles from './PensDialog.module.css';
import { changeSlots, useTools } from './toolSettings.ts';
import { WidthSlots } from './WidthSlots.tsx';

const TOOL_NAMES: Readonly<Record<DrawingTool, string>> = {
  pen: 'Pen',
  pencil: 'Pencil',
  highlighter: 'Highlighter',
};

export function PensDialog(props: { open: boolean; onOpenChange(open: boolean): void }) {
  return (
    <Dialog {...props} title="Pens" wide>
      <Pens />
      <DialogButtons>
        <Button variant="primary" onClick={() => props.onOpenChange(false)}>
          Done
        </Button>
      </DialogButtons>
    </Dialog>
  );
}

function Pens() {
  const tools = useTools();
  const tone = useAppliedTheme();
  if (!tools) return null;
  return (
    <>
      <p className={styles.intro}>
        The colours and widths in the toolbar, on all your devices. Tap a colour or width to change
        it, “+” to add a colour (up to 12); drag a colour to move it. In the toolbar, tap the colour
        in use again to change it there.
      </p>
      <div className={styles.tools}>
        {DRAWING_TOOLS.map((tool) => (
          <fieldset key={tool} className={styles.tool}>
            <legend className={styles.legend}>{TOOL_NAMES[tool]}</legend>
            <div className={styles.row}>
              <ColourSlots
                tool={tool}
                slots={tools[tool]}
                onChange={(slots) => changeSlots(tools, tool, slots)}
                tone={tone}
                editOnTap
              />
              <WidthSlots
                tool={tool}
                slots={tools[tool]}
                onChange={(slots) => changeSlots(tools, tool, slots)}
                tone={tone}
                editOnTap
              />
            </div>
            <div>
              <Button
                variant="plain"
                onClick={() => {
                  const { colours, colour } = STANDARD_TOOLS[tool];
                  changeSlots(tools, tool, { ...tools[tool], colours: [...colours], colour });
                }}
              >
                <RotateCcw size={16} aria-hidden />
                Back to the standard colours
              </Button>
            </div>
          </fieldset>
        ))}
      </div>
    </>
  );
}
