/** Chạy toàn bộ migration trong ./drizzle. Dùng: pnpm db:migrate */
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDb } from './client';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Thiếu DATABASE_URL');
  const { db, client } = createDb(url, 1);
  await migrate(db, { migrationsFolder: './drizzle' });
  await client.end();
  console.warn('✔ Đã chạy xong migration');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
