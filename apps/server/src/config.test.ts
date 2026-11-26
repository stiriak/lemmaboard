import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('uses sensible defaults when only the password is set', () => {
    const config = loadConfig({ POSTGRES_PASSWORD: 'secret' });
    expect(config.port).toBe(8100);
    expect(config.database.host).toBe('lemmaboard-db');
    expect(config.publicBaseUrl).toBe('http://localhost:8100');
    expect(config.trustProxy).toBe(false);
    expect(config.timezone).toBe('Europe/Berlin');
  });

  it('reads given values and removes a trailing slash from the public address', () => {
    const config = loadConfig({
      POSTGRES_PASSWORD: 'p@ss/word?',
      PORT: '9000',
      PUBLIC_BASE_URL: 'https://notes.example.org/',
      TRUST_PROXY: 'true',
    });
    expect(config.database.password).toBe('p@ss/word?');
    expect(config.port).toBe(9000);
    expect(config.publicBaseUrl).toBe('https://notes.example.org');
    expect(config.trustProxy).toBe(true);
  });

  it('treats empty values as not set', () => {
    expect(loadConfig({ POSTGRES_PASSWORD: 'x', PORT: '' }).port).toBe(8100);
  });

  it('lists every problem in one message', () => {
    const attempt = () =>
      loadConfig({
        PORT: 'abc',
        TRUST_PROXY: 'yes',
        PUBLIC_BASE_URL: 'notes.example.org',
        TZ: 'Mars/Olympus',
      });
    expect(attempt).toThrow(ConfigError);
    try {
      attempt();
    } catch (error) {
      const message = (error as Error).message;
      for (const name of ['POSTGRES_PASSWORD', 'PORT', 'TRUST_PROXY', 'PUBLIC_BASE_URL', 'TZ']) {
        expect(message).toContain(name);
      }
    }
  });

  it('reads the first admin, with the email in lower case', () => {
    const config = loadConfig({
      POSTGRES_PASSWORD: 'x',
      ADMIN_EMAIL: ' Anna@School.example ',
      ADMIN_PASSWORD: 'long enough password',
    });
    expect(config.firstAdmin).toEqual({
      email: 'anna@school.example',
      password: 'long enough password',
    });
    expect(loadConfig({ POSTGRES_PASSWORD: 'x' }).firstAdmin).toBeNull();
  });

  it('refuses a short admin password, a bad email, or only one of the two', () => {
    expect(() =>
      loadConfig({ POSTGRES_PASSWORD: 'x', ADMIN_EMAIL: 'a@b.example', ADMIN_PASSWORD: 'short' }),
    ).toThrow(/ADMIN_PASSWORD must be at least 12/);
    expect(() =>
      loadConfig({
        POSTGRES_PASSWORD: 'x',
        ADMIN_EMAIL: 'anna',
        ADMIN_PASSWORD: 'long enough password',
      }),
    ).toThrow(/ADMIN_EMAIL is not a valid email/);
    expect(() => loadConfig({ POSTGRES_PASSWORD: 'x', ADMIN_EMAIL: 'a@b.example' })).toThrow(
      /must be set together/,
    );
  });
});
