/**
 * For tests only: shortcuts for the notebook/section/page API, and a second organisation
 * with its own user (to test that organisations cannot see each other's data).
 */
import {
  newId,
  sortKeyBetween,
  type Notebook,
  type PageSummary,
  type Section,
  type Tag,
  type Tree,
} from '@lemmaboard/schema';
import { hashPassword } from '../auth/passwords.ts';
import { organisations, users } from '../db/schema/index.ts';
import { sessionCookie, type createTestApp } from './test-app.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

/** Sends JSON requests as one logged-in user, and fails the test on an unexpected status. */
export function apiAs(t: TestApp, session: string) {
  async function send(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    return t.request({ method, url, session, ...(payload ? { payload } : {}) });
  }

  /** The JSON answer, after checking the status code. */
  async function expectStatus<T>(status: number, ...args: Parameters<typeof send>): Promise<T> {
    const response = await send(...args);
    if (response.statusCode !== status) {
      throw new Error(
        `${args[0]} ${args[1]}: expected ${status}, got ${response.statusCode} ${response.body}`,
      );
    }
    return (response.body ? response.json() : undefined) as T;
  }

  let lastKey: string | null = null;
  /** A new sort key after the previous one, so things are created in order. */
  function nextKey() {
    lastKey = sortKeyBetween(lastKey, null);
    return lastKey;
  }

  return {
    send,
    expectStatus,
    tree: () => expectStatus<Tree>(200, 'GET', '/api/v1/tree'),
    createNotebook: (fields: Record<string, unknown> = {}) =>
      expectStatus<Notebook>(201, 'POST', '/api/v1/notebooks', {
        id: newId(),
        name: 'Algebra Y9',
        colour: 'okabe:blue',
        sortKey: nextKey(),
        ...fields,
      }),
    createSection: (notebookId: string, fields: Record<string, unknown> = {}) =>
      expectStatus<Section>(201, 'POST', '/api/v1/sections', {
        id: newId(),
        notebookId,
        name: 'Fractions',
        colour: 'okabe:orange',
        sortKey: nextKey(),
        ...fields,
      }),
    createPage: (sectionId: string, fields: Record<string, unknown> = {}) =>
      expectStatus<PageSummary>(201, 'POST', '/api/v1/pages', {
        id: newId(),
        sectionId,
        title: 'Adding fractions',
        sortKey: nextKey(),
        ...fields,
      }),
    createTag: (name: string, colour = 'okabe:bluish-green') =>
      expectStatus<Tag>(201, 'POST', '/api/v1/tags', { id: newId(), name, colour }),
  };
}

export type Api = ReturnType<typeof apiAs>;

/** A notebook with one section and one page, for tests that need something to work on. */
export async function createNotebookWithPage(api: Api, name = 'Algebra Y9') {
  const notebook = await api.createNotebook({ name });
  const section = await api.createSection(notebook.id);
  const page = await api.createPage(section.id);
  return { notebook, section, page };
}

/** A second organisation ("another school") with one user, logged in. */
export async function otherOrganisationSession(t: TestApp): Promise<string> {
  const organisationId = newId();
  await t.db.insert(organisations).values({ id: organisationId, name: 'Another school' });
  const email = 'teacher@another-school.example';
  const password = 'another long password';
  await t.db.insert(users).values({
    id: newId(),
    organisationId,
    email,
    passwordHash: await hashPassword(password),
    displayName: 'Other teacher',
  });
  const response = await t.request({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password },
  });
  const token = sessionCookie(response)?.value;
  if (!token) throw new Error(`Login of the other user failed: ${response.body}`);
  return token;
}
