// Settings for drizzle-kit, the tool that writes SQL migration files from our table
// definitions. Run `pnpm --filter @lemmaboard/server db:generate -- --name <what-changed>`,
// then read the new file in drizzle/ before committing it.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
});
