/**
 * Tạo dữ liệu mẫu cho môi trường dev. Dùng: pnpm db:seed
 * CẢNH BÁO: xoá sạch dữ liệu cũ trước khi tạo. Không chạy khi NODE_ENV=production.
 *
 * Tài khoản mẫu (mật khẩu đều là 123456):
 *   admin     0900000000
 *   chủ quán  0911111111, 0922222222, 0933333333, 0955555555 (quán 24/7)
 *   khách     0988888888
 */
import bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import { createDb, type Database } from './client';
import * as s from './schema';

const PASSWORD = '123456';
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const hm = (h: number, m = 0) => h * 60 + m;

interface SeedItem {
  name: string;
  price: number;
  description?: string;
  available?: boolean;
  options?: { name: string; min: number; max: number; choices: [string, number][] }[];
}

interface SeedStore {
  owner: { phone: string; name: string };
  name: string;
  slug: string;
  description: string;
  address: string;
  lat: number;
  lng: number;
  fulfillment: 'delivery' | 'pickup' | 'both';
  deliveryFee: number;
  minOrder: number;
  /** Các ca mỗi ngày [giờ mở, giờ đóng] theo phút; đóng < mở là ca qua nửa đêm */
  hours: [number, number][];
  menu: Record<string, SeedItem[]>;
}

const SIZE = {
  name: 'Size',
  min: 1,
  max: 1,
  choices: [
    ['Vừa', 0],
    ['Lớn', 10000],
  ] as [string, number][],
};

const STORES: SeedStore[] = [
  {
    owner: { phone: '0911111111', name: 'Cô Lan' },
    name: 'Cháo Lòng Cô Lan',
    slug: 'chao-long-co-lan',
    description: 'Cháo lòng, cháo sườn nóng hổi cho dân cú đêm.',
    address: '12 Nguyễn Văn Cừ, Quận 5, TP.HCM',
    lat: 10.7598,
    lng: 106.6823,
    fulfillment: 'both',
    deliveryFee: 15000,
    minOrder: 30000,
    hours: [[hm(20), hm(3)]], // 20:00 → 03:00 hôm sau
    menu: {
      Cháo: [
        { name: 'Cháo lòng đặc biệt', price: 45000, options: [SIZE] },
        { name: 'Cháo sườn', price: 35000, options: [SIZE] },
        { name: 'Cháo trắng hột vịt muối', price: 25000 },
        { name: 'Cháo gà xé', price: 40000, options: [SIZE] },
      ],
      'Ăn kèm': [
        { name: 'Quẩy', price: 5000 },
        { name: 'Trứng vịt bắc thảo', price: 10000 },
        { name: 'Lòng thêm', price: 20000, available: false },
      ],
      Nước: [
        { name: 'Trà đá', price: 3000 },
        { name: 'Nước sâm', price: 12000 },
        { name: 'Sữa đậu nành', price: 10000 },
      ],
    },
  },
  {
    owner: { phone: '0922222222', name: 'Anh Tuấn' },
    name: 'Mì Cay Đêm',
    slug: 'mi-cay-dem',
    description: 'Mì cay 7 cấp độ, mở đến khuya.',
    address: '88 Lý Thường Kiệt, Quận 10, TP.HCM',
    lat: 10.7701,
    lng: 106.6597,
    fulfillment: 'delivery',
    deliveryFee: 12000,
    minOrder: 40000,
    hours: [[hm(18), hm(23, 30)]], // 18:00 → 23:30 cùng ngày
    menu: {
      'Mì cay': [
        {
          name: 'Mì cay hải sản',
          price: 59000,
          options: [
            {
              name: 'Cấp độ cay',
              min: 1,
              max: 1,
              choices: [
                ['Cấp 0', 0],
                ['Cấp 1', 0],
                ['Cấp 3', 0],
                ['Cấp 5', 0],
                ['Cấp 7', 0],
              ],
            },
            {
              name: 'Topping',
              min: 0,
              max: 3,
              choices: [
                ['Thêm mì', 10000],
                ['Thêm phô mai', 12000],
                ['Thêm xúc xích', 10000],
              ],
            },
          ],
        },
        { name: 'Mì cay bò Mỹ', price: 65000 },
        { name: 'Mì cay kim chi', price: 49000 },
      ],
      'Món thêm': [
        { name: 'Tokbokki phô mai', price: 45000 },
        { name: 'Cơm cuộn kimbap', price: 35000 },
        { name: 'Xúc xích chiên', price: 25000 },
      ],
      Nước: [
        { name: 'Trà đào', price: 25000 },
        { name: 'Coca-Cola', price: 15000 },
        { name: 'Nước suối', price: 10000 },
        { name: 'Trà sữa', price: 30000 },
      ],
    },
  },
  {
    owner: { phone: '0933333333', name: 'Chú Bảy' },
    name: 'Bánh Mì Chảo Chú Bảy',
    slug: 'banh-mi-chao-chu-bay',
    description: 'Bánh mì chảo, ốp la cho ca đêm và người dậy sớm.',
    address: '45 Võ Văn Tần, Quận 3, TP.HCM',
    lat: 10.7769,
    lng: 106.6893,
    fulfillment: 'pickup',
    deliveryFee: 0,
    minOrder: 0,
    hours: [[hm(22), hm(5)]], // 22:00 → 05:00 hôm sau
    menu: {
      'Bánh mì chảo': [
        { name: 'Bánh mì chảo đặc biệt', price: 55000 },
        { name: 'Bánh mì chảo bò', price: 50000 },
        { name: 'Ốp la 2 trứng', price: 30000 },
        { name: 'Bánh mì pate', price: 20000 },
      ],
      Thêm: [
        { name: 'Thêm trứng', price: 7000 },
        { name: 'Thêm pate', price: 8000 },
        { name: 'Thêm bánh mì', price: 5000 },
      ],
      Nước: [
        { name: 'Cà phê sữa đá', price: 20000 },
        { name: 'Bạc xỉu', price: 22000 },
        { name: 'Trà tắc', price: 12000 },
      ],
    },
  },
  {
    owner: { phone: '0955555555', name: 'Anh Hùng' },
    name: 'Cơm Tấm 24/7',
    slug: 'com-tam-24-7',
    description: 'Mở cả ngày lẫn đêm – tiện để test đặt món bất cứ lúc nào.',
    address: '200 Nguyễn Thị Minh Khai, Quận 3, TP.HCM',
    lat: 10.7745,
    lng: 106.6905,
    fulfillment: 'both',
    deliveryFee: 10000,
    minOrder: 35000,
    // 2 ca nối nhau phủ trọn 24 giờ: 00:00 → 12:00 và 12:00 → 00:00
    hours: [
      [hm(0), hm(12)],
      [hm(12), hm(0)],
    ],
    menu: {
      'Cơm tấm': [
        {
          name: 'Cơm tấm sườn bì chả',
          price: 55000,
          options: [
            {
              name: 'Thêm',
              min: 0,
              max: 3,
              choices: [
                ['Trứng ốp la', 6000],
                ['Sườn thêm', 25000],
                ['Chả thêm', 10000],
              ],
            },
          ],
        },
        { name: 'Cơm tấm sườn', price: 40000, options: [SIZE] },
        { name: 'Cơm tấm gà nướng', price: 45000 },
        { name: 'Cơm tấm bì chả', price: 35000 },
      ],
      'Canh & món thêm': [
        { name: 'Canh khổ qua', price: 15000 },
        { name: 'Canh rong biển', price: 12000 },
        { name: 'Trứng ốp la', price: 8000 },
      ],
      Nước: [
        { name: 'Trà đá', price: 3000 },
        { name: 'Nước ngọt', price: 15000 },
        { name: 'Sữa đậu nành', price: 10000, available: false },
      ],
    },
  },
];

async function seed(db: Database) {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  await db.execute(sql`
    TRUNCATE order_status_logs, order_items, orders, options, option_groups,
             menu_items, categories, store_hours, stores, refresh_tokens, users
    RESTART IDENTITY CASCADE
  `);

  await db.insert(s.users).values([
    { phone: '0900000000', name: 'Quản trị viên', role: 'admin', passwordHash },
    { phone: '0988888888', name: 'Khách Test', role: 'customer', passwordHash },
  ]);

  for (const st of STORES) {
    const [owner] = await db
      .insert(s.users)
      .values({ ...st.owner, role: 'merchant', passwordHash })
      .returning();

    const [store] = await db
      .insert(s.stores)
      .values({
        ownerId: owner.id,
        name: st.name,
        slug: st.slug,
        description: st.description,
        address: st.address,
        lat: st.lat,
        lng: st.lng,
        phone: st.owner.phone,
        fulfillment: st.fulfillment,
        deliveryFee: st.deliveryFee,
        minOrder: st.minOrder,
        status: 'approved',
      })
      .returning();

    await db.insert(s.storeHours).values(
      ALL_DAYS.flatMap((dayOfWeek) =>
        st.hours.map(([openMinute, closeMinute]) => ({
          storeId: store.id,
          dayOfWeek,
          openMinute,
          closeMinute,
        })),
      ),
    );

    let catOrder = 0;
    for (const [catName, items] of Object.entries(st.menu)) {
      const [cat] = await db
        .insert(s.categories)
        .values({ storeId: store.id, name: catName, sortOrder: catOrder++ })
        .returning();

      let itemOrder = 0;
      for (const it of items) {
        const [menuItem] = await db
          .insert(s.menuItems)
          .values({
            storeId: store.id,
            categoryId: cat.id,
            name: it.name,
            description: it.description,
            price: it.price,
            isAvailable: it.available ?? true,
            sortOrder: itemOrder++,
          })
          .returning();

        let groupOrder = 0;
        for (const g of it.options ?? []) {
          const [group] = await db
            .insert(s.optionGroups)
            .values({
              menuItemId: menuItem.id,
              name: g.name,
              minSelect: g.min,
              maxSelect: g.max,
              sortOrder: groupOrder++,
            })
            .returning();
          await db.insert(s.options).values(
            g.choices.map(([name, extraPrice], i) => ({
              groupId: group.id,
              name,
              extraPrice,
              sortOrder: i,
            })),
          );
        }
      }
    }
  }

  // Một quán đang chờ duyệt, để test màn hình admin
  const [pendingOwner] = await db
    .insert(s.users)
    .values({ phone: '0944444444', name: 'Chị Hoa', role: 'merchant', passwordHash })
    .returning();
  await db.insert(s.stores).values({
    ownerId: pendingOwner.id,
    name: 'Ốc Đêm Chị Hoa',
    slug: 'oc-dem-chi-hoa',
    address: '7 Trần Hưng Đạo, Quận 1, TP.HCM',
    lat: 10.7629,
    lng: 106.6931,
    phone: '0944444444',
    status: 'pending',
  });
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Không được chạy seed trên production!');
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Thiếu DATABASE_URL');

  const { db, client } = createDb(url, 1);
  try {
    await seed(db);
    const [{ count }] = await db.execute<{ count: number }>(
      sql`select count(*)::int as count from menu_items`,
    );
    console.warn(`✔ Seed xong: 7 tài khoản, 5 quán, ${count} món. Mật khẩu chung: ${PASSWORD}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
