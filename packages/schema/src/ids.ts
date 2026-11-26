/**
 * IDs for every object (notebook, page, element, ...).
 *
 * We use UUID version 7: 128 bits, of which the first 48 are the creation time
 * in milliseconds and the rest are random. Sorted by time, so database indexes
 * stay fast, and random enough that nobody can guess another ID.
 * IDs are created in the browser too, so objects can be made while offline.
 */
import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod';

/** Creates a new, unique ID. */
export function newId(): string {
  return uuidv7();
}

/** Checks that a value is a UUID (any version, so imported or older data still works). */
export const idSchema = z.uuid();

/** An ID as a TypeScript type. It is just a string, but the name documents what is meant. */
export type Id = z.infer<typeof idSchema>;
