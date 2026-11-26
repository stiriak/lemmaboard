import { describe, expect, it } from 'vitest';
import { idSchema, newId } from './ids.ts';

describe('newId', () => {
  it('creates valid UUID version 7 IDs', () => {
    const id = newId();
    expect(idSchema.safeParse(id).success).toBe(true);
    expect(id[14]).toBe('7'); // the version digit
  });

  it('never repeats', () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => newId()));
    expect(ids.size).toBe(10_000);
  });

  it('sorts in creation order', () => {
    const ids = Array.from({ length: 1_000 }, () => newId());
    expect([...ids].sort()).toEqual(ids);
  });
});

describe('idSchema', () => {
  it('rejects strings that are not UUIDs', () => {
    expect(idSchema.safeParse('not-an-id').success).toBe(false);
    expect(idSchema.safeParse('').success).toBe(false);
  });
});
