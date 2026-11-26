import { describe, expect, it } from 'vitest';
import { isLicenceAllowed } from './policy.ts';

const allowed = new Set(['MIT', 'Apache-2.0']);

describe('isLicenceAllowed', () => {
  it('accepts a single allowed licence', () => {
    expect(isLicenceAllowed('MIT', allowed)).toBe(true);
  });

  it('rejects a licence that is not on the list', () => {
    expect(isLicenceAllowed('GPL-3.0-only', allowed)).toBe(false);
  });

  it('accepts "A OR B" when one of them is allowed', () => {
    expect(isLicenceAllowed('(MPL-2.0 OR Apache-2.0)', allowed)).toBe(true);
  });

  it('rejects "A AND B" when only one of them is allowed', () => {
    expect(isLicenceAllowed('MIT AND GPL-3.0-only', allowed)).toBe(false);
    expect(isLicenceAllowed('MIT AND Apache-2.0', allowed)).toBe(true);
  });

  it('follows brackets', () => {
    expect(isLicenceAllowed('(GPL-3.0-only OR MIT) AND Apache-2.0', allowed)).toBe(true);
    expect(isLicenceAllowed('GPL-3.0-only OR (MIT AND LGPL-3.0-only)', allowed)).toBe(false);
  });

  it('treats a licence with an exception as a different licence', () => {
    expect(isLicenceAllowed('MIT WITH Some-exception', allowed)).toBe(false);
  });

  it('rejects empty, unknown or broken expressions', () => {
    expect(isLicenceAllowed('', allowed)).toBe(false);
    expect(isLicenceAllowed('Unknown', allowed)).toBe(false);
    expect(isLicenceAllowed('SEE LICENSE IN LICENSE.md', allowed)).toBe(false);
    expect(isLicenceAllowed('(MIT', allowed)).toBe(false);
    expect(isLicenceAllowed('MIT OR', allowed)).toBe(false);
  });
});
