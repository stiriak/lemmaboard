/**
 * Column types used by several tables.
 */
import { customType, timestamp } from 'drizzle-orm/pg-core';

/**
 * A sort key (see packages/schema/src/sort-keys.ts). `COLLATE "C"` makes PostgreSQL compare
 * by character code ("Z" before "a"), like the browser does. The normal, language-aware order
 * would ignore upper/lower case and put the keys in the wrong order.
 */
export const sortKey = customType<{ data: string }>({
  dataType() {
    return 'text COLLATE "C"';
  },
});

/** created_at / updated_at, filled in by the database. */
export function timestamps() {
  return {
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  };
}

/**
 * deleted_at: set when something is moved to "Recently deleted". The row stays until it is
 * deleted for good, so it can be restored.
 */
export function softDelete() {
  return { deletedAt: timestamp('deleted_at', { withTimezone: true }) };
}
