/**
 * Tạo (hoặc nâng quyền) tài khoản admin. Dùng trên máy chủ thật, nơi không chạy seed.
 *
 *   Máy dev:     pnpm --filter @night-food/api admin:create 0901234567 "Tên admin"
 *   Máy chủ:     docker compose -f docker-compose.prod.yml exec api node dist/db/create-admin.js 0901234567 "Tên admin"
 *
 * Mật khẩu được hỏi khi chạy (gõ không hiện ra màn hình), không truyền qua dòng lệnh
 * để khỏi lưu lại trong lịch sử terminal.
 */
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { createInterface } from 'node:readline';
import { normalizeVnPhone } from '../common/phone';
import { createDb } from './client';
import { users } from './schema';

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as {
      _writeToOutput: (s: string) => void;
      output: NodeJS.WriteStream;
    };
    let muted = false;
    out._writeToOutput = (s: string) => {
      if (!muted || s.includes('\n')) out.output.write(muted ? '\n' : s);
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
    muted = true;
  });
}

async function main() {
  const [rawPhone, ...nameParts] = process.argv.slice(2);
  const name = nameParts.join(' ').trim() || 'Quản trị viên';
  const phone = rawPhone ? normalizeVnPhone(rawPhone) : null;
  if (!phone) {
    console.error('Cách dùng: create-admin <số điện thoại> [tên]');
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Thiếu DATABASE_URL');

  const password =
    process.env.ADMIN_PASSWORD ?? (await askHidden('Mật khẩu admin (ít nhất 8 ký tự): '));
  if (password.length < 8) {
    console.error('Mật khẩu quá ngắn');
    process.exit(1);
  }
  if (!process.env.ADMIN_PASSWORD && (await askHidden('Nhập lại mật khẩu: ')) !== password) {
    console.error('Hai lần nhập không khớp');
    process.exit(1);
  }

  const { db, client } = createDb(url, 1);
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await db.query.users.findFirst({ where: eq(users.phone, phone) });
    if (existing) {
      await db
        .update(users)
        .set({ role: 'admin', passwordHash, isActive: true })
        .where(eq(users.id, existing.id));
      console.warn(`✔ Đã nâng ${phone} (${existing.name}) lên admin và đặt mật khẩu mới`);
    } else {
      await db.insert(users).values({ phone, name, role: 'admin', passwordHash });
      console.warn(`✔ Đã tạo admin ${phone} (${name})`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
