/**
 * Builds the service worker (src/service-worker/sw.ts) after the app itself, as a Vite plugin
 * (a few hooks Vite calls during `vite build`).
 *
 * 1. Lists every file of the built app (dist/), e.g. /index.html, /assets/index-Dmyz-KWQ.js.
 * 2. Makes a version from them: a fingerprint (SHA-256) of all names and contents. It changes
 *    whenever any file changes, so the browser sees a new sw.js and installs the new version.
 * 3. Builds sw.ts into dist/sw.js with the list and the version written into it.
 *
 * Rejected: vite-plugin-pwa (Workbox), which does the same and much more, but brings dozens
 * of packages with it (decision in docs/phase-3c-plan.md, question 3).
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { build, type Plugin } from 'vite';

const WORKER_FILE = 'sw.js';

/** The files of the built app as addresses ("/assets/x.js"), sorted; not the worker itself. */
export async function appFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => '/' + relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((file) => file !== `/${WORKER_FILE}` && !file.endsWith('.map'))
    .sort();
}

/** A short fingerprint of the files' names and contents. */
export async function appVersion(dir: string, files: readonly string[]): Promise<string> {
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(file);
    hash.update(await readFile(join(dir, file)));
  }
  return hash.digest('hex').slice(0, 16);
}

export function serviceWorkerPlugin(): Plugin {
  let root = '';
  let outDir = '';
  return {
    name: 'lemmaboard-service-worker',
    apply: 'build', // not for `pnpm dev`: there the app runs without a service worker
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const files = await appFiles(outDir);
      const version = await appVersion(outDir, files);
      await build({
        configFile: false,
        root,
        logLevel: 'warn',
        define: {
          __APP_FILES__: JSON.stringify(files),
          __APP_VERSION__: JSON.stringify(version),
        },
        build: {
          outDir,
          emptyOutDir: false, // keep the app built just before
          copyPublicDir: false,
          lib: {
            entry: resolve(root, 'src/service-worker/sw.ts'),
            formats: ['iife'], // one plain script: what every browser runs as a service worker
            name: 'lemmaboardServiceWorker',
            fileName: () => WORKER_FILE,
          },
        },
      });
      this.info?.(`service worker ${version}: ${files.length} files`);
    },
  };
}
