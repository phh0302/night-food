import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Database = PostgresJsDatabase<typeof schema>;

/** Bỏ tham số ?schema=... (kiểu Prisma) vì Postgres không hiểu tham số này. */
function cleanUrl(url: string): string {
  const u = new URL(url);
  u.searchParams.delete('schema');
  return u.toString();
}

export function createDb(url: string, max = 10) {
  const client = postgres(cleanUrl(url), { max, onnotice: () => {} });
  const db = drizzle(client, { schema });
  return { db, client };
}
