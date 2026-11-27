/** Shared by the browser tests. */
export const ADMIN = { email: 'admin@school.example', password: 'correct horse battery' };

/**
 * Each test browser logs in as its own user in its own school (see memory-server.ts), so tests
 * running at the same time in Chromium and WebKit never see each other's notebooks.
 */
export const TEST_USERS: Record<string, { email: string; password: string }> = {
  chromium: ADMIN,
  'webkit-ipad': { email: 'ipad@school.example', password: ADMIN.password },
};

/** Where login.setup.ts saves the login of each browser project (see playwright.config.ts). */
export function loggedInFile(project: string): string {
  return `test-results/.auth/${project}.json`;
}
