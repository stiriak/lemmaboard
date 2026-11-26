/**
 * Copies the logo files the web app needs from assets/logo/ (the one place they live)
 * into public/brand/, which Vite serves as-is. public/brand/ is not committed.
 * Runs automatically before `pnpm dev` and `pnpm build`.
 */
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../../../assets/logo/', import.meta.url));
const target = fileURLToPath(new URL('../public/brand/', import.meta.url));

const files = [
  'favicon.ico',
  ...['light', 'dark'].flatMap((mode) => [
    `svg/lemmaboard-logo-${mode}.svg`,
    `svg/lemmaboard-mark-${mode}.svg`,
    `svg/lemmaboard-icon-small-${mode}.svg`,
    `png/lemmaboard-icon-${mode}-32.png`,
    `png/lemmaboard-icon-${mode}-180.png`,
    `png/lemmaboard-icon-${mode}-192.png`,
    `png/lemmaboard-icon-${mode}-512.png`,
  ]),
];

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const file of files) {
  // Flatten "svg/x.svg" → "x.svg": the web app only needs one folder.
  await copyFile(source + file, target + file.split('/').pop());
}
console.log(`Copied ${files.length} logo files to public/brand/`);
