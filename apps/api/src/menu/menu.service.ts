import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { InjectDb, type Database } from '../db/database.module';
import { categories, menuItems, optionGroups, options } from '../db/schema';
import { StoresService } from '../stores/stores.service';
import type {
  CreateCategoryDto,
  CreateMenuItemDto,
  OptionGroupDto,
  UpdateCategoryDto,
  UpdateMenuItemDto,
} from './dto/menu.dto';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class MenuService {
  constructor(
    @InjectDb() private readonly db: Database,
    private readonly stores: StoresService,
  ) {}

  /** Toàn bộ menu của quán (kể cả món đang tắt) cho trang quản lý */
  async getMenu(ownerId: string) {
    const store = await this.stores.requireOwnStore(ownerId);
    const [cats, items] = await Promise.all([
      this.db.query.categories.findMany({
        where: eq(categories.storeId, store.id),
        orderBy: [asc(categories.sortOrder), asc(categories.name)],
      }),
      this.db.query.menuItems.findMany({
        where: eq(menuItems.storeId, store.id),
        orderBy: [asc(menuItems.sortOrder), asc(menuItems.name)],
        with: {
          optionGroups: {
            orderBy: [asc(optionGroups.sortOrder)],
            with: { options: { orderBy: [asc(options.sortOrder)] } },
          },
        },
      }),
    ]);
    return { categories: cats, items };
  }

  // ---------- Danh mục ----------

  async createCategory(ownerId: string, dto: CreateCategoryDto) {
    const store = await this.stores.requireOwnStore(ownerId);
    const [cat] = await this.db
      .insert(categories)
      .values({ storeId: store.id, name: dto.name, sortOrder: dto.sortOrder ?? 0 })
      .returning();
    return cat;
  }

  async updateCategory(ownerId: string, id: string, dto: UpdateCategoryDto) {
    const store = await this.stores.requireOwnStore(ownerId);
    const [cat] = await this.db
      .update(categories)
      .set(dto)
      .where(and(eq(categories.id, id), eq(categories.storeId, store.id)))
      .returning();
    if (!cat) throw new NotFoundException('Không tìm thấy danh mục');
    return cat;
  }

  /** Xoá danh mục; các món trong đó chuyển sang "Chưa phân loại" */
  async deleteCategory(ownerId: string, id: string) {
    const store = await this.stores.requireOwnStore(ownerId);
    const [cat] = await this.db
      .delete(categories)
      .where(and(eq(categories.id, id), eq(categories.storeId, store.id)))
      .returning({ id: categories.id });
    if (!cat) throw new NotFoundException('Không tìm thấy danh mục');
  }

  // ---------- Món ----------

  private async assertCategory(storeId: string, categoryId: string | null | undefined) {
    if (!categoryId) return;
    const cat = await this.db.query.categories.findFirst({
      where: and(eq(categories.id, categoryId), eq(categories.storeId, storeId)),
    });
    if (!cat) throw new BadRequestException('Danh mục không tồn tại');
  }

  private validateGroups(groups: OptionGroupDto[] | undefined) {
    for (const g of groups ?? []) {
      if (g.minSelect > g.maxSelect) {
        throw new BadRequestException(`Nhóm "${g.name}": số chọn tối thiểu lớn hơn tối đa`);
      }
      if (g.maxSelect > g.options.length) {
        throw new BadRequestException(`Nhóm "${g.name}": số chọn tối đa lớn hơn số lựa chọn`);
      }
    }
  }

  private async replaceGroups(tx: Tx, menuItemId: string, groups: OptionGroupDto[]) {
    await tx.delete(optionGroups).where(eq(optionGroups.menuItemId, menuItemId));
    for (const [gi, g] of groups.entries()) {
      const [group] = await tx
        .insert(optionGroups)
        .values({
          menuItemId,
          name: g.name,
          minSelect: g.minSelect,
          maxSelect: g.maxSelect,
          sortOrder: gi,
        })
        .returning({ id: optionGroups.id });
      await tx.insert(options).values(
        g.options.map((o, oi) => ({
          groupId: group.id,
          name: o.name,
          extraPrice: o.extraPrice,
          isAvailable: o.isAvailable ?? true,
          sortOrder: oi,
        })),
      );
    }
  }

  private async getItem(storeId: string, id: string) {
    const item = await this.db.query.menuItems.findFirst({
      where: and(eq(menuItems.id, id), eq(menuItems.storeId, storeId)),
      with: {
        optionGroups: {
          orderBy: [asc(optionGroups.sortOrder)],
          with: { options: { orderBy: [asc(options.sortOrder)] } },
        },
      },
    });
    if (!item) throw new NotFoundException('Không tìm thấy món');
    return item;
  }

  async createItem(ownerId: string, dto: CreateMenuItemDto) {
    const store = await this.stores.requireOwnStore(ownerId);
    await this.assertCategory(store.id, dto.categoryId);
    this.validateGroups(dto.optionGroups);

    const { optionGroups: groups, ...fields } = dto;
    const id = await this.db.transaction(async (tx) => {
      const [item] = await tx
        .insert(menuItems)
        .values({ ...fields, storeId: store.id })
        .returning({ id: menuItems.id });
      if (groups?.length) await this.replaceGroups(tx, item.id, groups);
      return item.id;
    });
    return this.getItem(store.id, id);
  }

  async updateItem(ownerId: string, id: string, dto: UpdateMenuItemDto) {
    const store = await this.stores.requireOwnStore(ownerId);
    await this.getItem(store.id, id);
    await this.assertCategory(store.id, dto.categoryId);
    this.validateGroups(dto.optionGroups);

    const { optionGroups: groups, ...fields } = dto;
    await this.db.transaction(async (tx) => {
      if (Object.keys(fields).length) {
        await tx.update(menuItems).set(fields).where(eq(menuItems.id, id));
      }
      if (groups) await this.replaceGroups(tx, id, groups);
    });
    return this.getItem(store.id, id);
  }

  async setAvailability(ownerId: string, id: string, isAvailable: boolean) {
    const store = await this.stores.requireOwnStore(ownerId);
    const [item] = await this.db
      .update(menuItems)
      .set({ isAvailable })
      .where(and(eq(menuItems.id, id), eq(menuItems.storeId, store.id)))
      .returning({ id: menuItems.id, isAvailable: menuItems.isAvailable });
    if (!item) throw new NotFoundException('Không tìm thấy món');
    return item;
  }

  async deleteItem(ownerId: string, id: string) {
    const store = await this.stores.requireOwnStore(ownerId);
    const [item] = await this.db
      .delete(menuItems)
      .where(and(eq(menuItems.id, id), eq(menuItems.storeId, store.id)))
      .returning({ id: menuItems.id });
    if (!item) throw new NotFoundException('Không tìm thấy món');
  }
}
