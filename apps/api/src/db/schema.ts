/**
 * Schema database của Night Food (Drizzle ORM).
 * Quy ước:
 *  - Tiền lưu bằng số nguyên VND.
 *  - Giờ mở cửa lưu bằng số phút tính từ 00:00 (0–1439).
 *  - Thời gian lưu dạng timestamptz.
 * Sửa file này xong chạy `pnpm db:generate` để tạo migration mới.
 */
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ---------- Enum ----------

export const userRole = pgEnum('user_role', ['customer', 'merchant', 'admin']);
export const storeStatus = pgEnum('store_status', ['pending', 'approved', 'suspended']);
export const storeFulfillment = pgEnum('store_fulfillment', ['delivery', 'pickup', 'both']);
export const orderFulfillment = pgEnum('order_fulfillment', ['delivery', 'pickup']);
export const orderStatus = pgEnum('order_status', [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
  'PREPARING',
  'READY',
  'DELIVERING',
  'COMPLETED',
]);
export const paymentMethod = pgEnum('payment_method', ['cod', 'bank_transfer']);
export const paymentStatus = pgEnum('payment_status', ['unpaid', 'paid', 'refunded']);

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ---------- Người dùng & phiên đăng nhập ----------

export const users = pgTable('users', {
  id: id(),
  phone: varchar('phone', { length: 15 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull().default('customer'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Mỗi phiên đăng nhập (mỗi thiết bị) là một dòng. Chỉ lưu hash của refresh token. */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    userAgent: varchar('user_agent', { length: 255 }),
    createdAt: createdAt(),
  },
  (t) => [index('refresh_tokens_user_id_idx').on(t.userId)],
);

/** Thiết bị đã bật thông báo đẩy (Web Push). Một người có thể có nhiều thiết bị. */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: varchar('user_agent', { length: 255 }),
    createdAt: createdAt(),
  },
  (t) => [index('push_subscriptions_user_id_idx').on(t.userId)],
);

// ---------- Quán ----------

export const stores = pgTable(
  'stores',
  {
    id: id(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 140 }).notNull().unique(),
    description: varchar('description', { length: 500 }),
    address: varchar('address', { length: 255 }).notNull(),
    lat: numeric('lat', { precision: 9, scale: 6, mode: 'number' }).notNull(),
    lng: numeric('lng', { precision: 9, scale: 6, mode: 'number' }).notNull(),
    phone: varchar('phone', { length: 15 }).notNull(),
    coverImageUrl: text('cover_image_url'),
    fulfillment: storeFulfillment('fulfillment').notNull().default('both'),
    deliveryRadiusKm: numeric('delivery_radius_km', { precision: 4, scale: 1, mode: 'number' })
      .notNull()
      .default(3),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    minOrder: integer('min_order').notNull().default(0),
    status: storeStatus('status').notNull().default('pending'),
    isAcceptingOrders: boolean('is_accepting_orders').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('stores_owner_id_idx').on(t.ownerId), index('stores_status_idx').on(t.status)],
);

/**
 * dayOfWeek: 0 = Chủ nhật ... 6 = Thứ bảy, là ngày BẮT ĐẦU ca.
 * closeMinute < openMinute nghĩa là ca mở qua nửa đêm (vd 20:00 → 03:00 = 1200 → 180).
 */
export const storeHours = pgTable(
  'store_hours',
  {
    id: id(),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    dayOfWeek: smallint('day_of_week').notNull(),
    openMinute: smallint('open_minute').notNull(),
    closeMinute: smallint('close_minute').notNull(),
  },
  (t) => [index('store_hours_store_day_idx').on(t.storeId, t.dayOfWeek)],
);

// ---------- Menu ----------

export const categories = pgTable(
  'categories',
  {
    id: id(),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 80 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('categories_store_id_idx').on(t.storeId)],
);

export const menuItems = pgTable(
  'menu_items',
  {
    id: id(),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 120 }).notNull(),
    description: varchar('description', { length: 500 }),
    price: integer('price').notNull(),
    imageUrl: text('image_url'),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('menu_items_store_id_idx').on(t.storeId),
    index('menu_items_category_id_idx').on(t.categoryId),
  ],
);

/** Nhóm tuỳ chọn của một món, vd "Size" (chọn đúng 1) hay "Topping" (chọn 0–3). */
export const optionGroups = pgTable(
  'option_groups',
  {
    id: id(),
    menuItemId: uuid('menu_item_id')
      .notNull()
      .references(() => menuItems.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 80 }).notNull(),
    minSelect: smallint('min_select').notNull().default(0),
    maxSelect: smallint('max_select').notNull().default(1),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('option_groups_menu_item_id_idx').on(t.menuItemId)],
);

export const options = pgTable(
  'options',
  {
    id: id(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => optionGroups.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 80 }).notNull(),
    extraPrice: integer('extra_price').notNull().default(0),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('options_group_id_idx').on(t.groupId)],
);

// ---------- Đơn hàng ----------

export const orders = pgTable(
  'orders',
  {
    id: id(),
    code: varchar('code', { length: 20 }).notNull().unique(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id),
    storeId: uuid('store_id')
      .notNull()
      .references(() => stores.id),
    status: orderStatus('status').notNull().default('PENDING'),
    fulfillment: orderFulfillment('fulfillment').notNull(),
    deliveryAddress: varchar('delivery_address', { length: 255 }),
    lat: numeric('lat', { precision: 9, scale: 6, mode: 'number' }),
    lng: numeric('lng', { precision: 9, scale: 6, mode: 'number' }),
    customerName: varchar('customer_name', { length: 100 }).notNull(),
    customerPhone: varchar('customer_phone', { length: 15 }).notNull(),
    note: varchar('note', { length: 500 }),
    subtotal: integer('subtotal').notNull(),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    total: integer('total').notNull(),
    paymentMethod: paymentMethod('payment_method').notNull().default('cod'),
    paymentStatus: paymentStatus('payment_status').notNull().default('unpaid'),
    cancelReason: varchar('cancel_reason', { length: 255 }),
    createdAt: createdAt(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('orders_customer_created_idx').on(t.customerId, t.createdAt.desc()),
    index('orders_store_status_idx').on(t.storeId, t.status),
  ],
);

export interface OrderItemOptionSnapshot {
  group: string;
  option: string;
  extraPrice: number;
}

/** Bản chụp món tại thời điểm đặt: quán đổi giá hay xoá món sau đó không ảnh hưởng đơn cũ. */
export const orderItems = pgTable(
  'order_items',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    menuItemId: uuid('menu_item_id').references(() => menuItems.id, { onDelete: 'set null' }),
    nameSnapshot: varchar('name_snapshot', { length: 120 }).notNull(),
    priceSnapshot: integer('price_snapshot').notNull(),
    quantity: smallint('quantity').notNull(),
    optionsSnapshot: jsonb('options_snapshot')
      .$type<OrderItemOptionSnapshot[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    lineTotal: integer('line_total').notNull(),
  },
  (t) => [index('order_items_order_id_idx').on(t.orderId)],
);

export const orderStatusLogs = pgTable(
  'order_status_logs',
  {
    id: id(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    fromStatus: orderStatus('from_status'),
    toStatus: orderStatus('to_status').notNull(),
    /** null = hệ thống (vd job tự huỷ đơn) */
    changedBy: uuid('changed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('order_status_logs_order_id_idx').on(t.orderId)],
);

// ---------- Quan hệ (cho db.query ... with) ----------

export const usersRelations = relations(users, ({ many }) => ({
  stores: many(stores),
  orders: many(orders),
  refreshTokens: many(refreshTokens),
  pushSubscriptions: many(pushSubscriptions),
}));

export const pushSubscriptionsRelations = relations(pushSubscriptions, ({ one }) => ({
  user: one(users, { fields: [pushSubscriptions.userId], references: [users.id] }),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, { fields: [refreshTokens.userId], references: [users.id] }),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  owner: one(users, { fields: [stores.ownerId], references: [users.id] }),
  hours: many(storeHours),
  categories: many(categories),
  menuItems: many(menuItems),
  orders: many(orders),
}));

export const storeHoursRelations = relations(storeHours, ({ one }) => ({
  store: one(stores, { fields: [storeHours.storeId], references: [stores.id] }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  store: one(stores, { fields: [categories.storeId], references: [stores.id] }),
  menuItems: many(menuItems),
}));

export const menuItemsRelations = relations(menuItems, ({ one, many }) => ({
  store: one(stores, { fields: [menuItems.storeId], references: [stores.id] }),
  category: one(categories, { fields: [menuItems.categoryId], references: [categories.id] }),
  optionGroups: many(optionGroups),
}));

export const optionGroupsRelations = relations(optionGroups, ({ one, many }) => ({
  menuItem: one(menuItems, { fields: [optionGroups.menuItemId], references: [menuItems.id] }),
  options: many(options),
}));

export const optionsRelations = relations(options, ({ one }) => ({
  group: one(optionGroups, { fields: [options.groupId], references: [optionGroups.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(users, { fields: [orders.customerId], references: [users.id] }),
  store: one(stores, { fields: [orders.storeId], references: [stores.id] }),
  items: many(orderItems),
  statusLogs: many(orderStatusLogs),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
}));

export const orderStatusLogsRelations = relations(orderStatusLogs, ({ one }) => ({
  order: one(orders, { fields: [orderStatusLogs.orderId], references: [orders.id] }),
}));

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Store = typeof stores.$inferSelect;
export type MenuItem = typeof menuItems.$inferSelect;
export type Order = typeof orders.$inferSelect;
