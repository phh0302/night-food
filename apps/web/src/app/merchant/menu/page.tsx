'use client';

import { useState, type FormEvent } from 'react';
import { ItemForm } from '@/components/merchant/item-form';
import { RequireStore } from '@/components/merchant/require-store';
import {
  Button,
  Card,
  ConfirmDeleteButton,
  FormError,
  GhostButton,
  Spinner,
  Toggle,
} from '@/components/ui';
import { del, imageSrc, patchJson, postJson } from '@/lib/api';
import { formatVnd } from '@/lib/format';
import type { Category, MenuData, MenuItem } from '@/lib/types';
import { useApiData } from '@/lib/use-api';

type Editing = { item: MenuItem | null; categoryId: string | null } | null;

function ItemRow({
  item,
  onEdit,
  onToggle,
}: {
  item: MenuItem;
  onEdit: () => void;
  onToggle: (v: boolean) => void;
}) {
  const src = imageSrc(item.imageUrl);
  const optionSummary = item.optionGroups.map((g) => g.name).join(', ');
  return (
    <li className="flex items-center gap-3 py-3">
      <button
        type="button"
        onClick={onEdit}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <div className="bg-night-800 flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg text-xl">
          {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : '🍜'}
        </div>
        <div className="min-w-0">
          <p
            className={`truncate font-medium ${item.isAvailable ? '' : 'text-slate-500 line-through'}`}
          >
            {item.name}
          </p>
          <p className="text-sm text-slate-400">
            {formatVnd(item.price)}
            {optionSummary && <span className="text-slate-500"> · {optionSummary}</span>}
          </p>
        </div>
      </button>
      <div className="flex flex-col items-center gap-1">
        <Toggle checked={item.isAvailable} onChange={onToggle} label={`Còn bán ${item.name}`} />
        <span className="text-[11px] text-slate-500">{item.isAvailable ? 'Còn' : 'Hết'}</span>
      </div>
    </li>
  );
}

function CategoryHeader({
  category,
  count,
  onRename,
  onDelete,
}: {
  category: Category;
  count: number;
  onRename: (name: string) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);

  if (editing) {
    return (
      <form
        className="flex items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (name.trim()) await onRename(name.trim());
          setEditing(false);
        }}
      >
        <input
          autoFocus
          aria-label="Tên danh mục"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="bg-night-800 flex-1 rounded-lg border border-white/10 px-3 py-2 font-semibold"
        />
        <GhostButton type="submit">Lưu</GhostButton>
        <ConfirmDeleteButton onConfirm={onDelete} label="Xoá danh mục" />
      </form>
    );
  }
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-semibold">
        {category.name} <span className="text-sm font-normal text-slate-500">({count})</span>
      </h2>
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="text-sm text-slate-400 hover:text-white"
      >
        Sửa
      </button>
    </div>
  );
}

function MenuEditor() {
  const { data, setData, loading, error } = useApiData<MenuData>('/merchant/menu');
  const [editing, setEditing] = useState<Editing>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState('');

  if (loading && !data) return <Spinner />;
  if (!data) return <FormError message={error} />;

  const run = async (fn: () => Promise<void>) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Có lỗi xảy ra');
    }
  };

  const upsertItem = (item: MenuItem) =>
    setData({
      ...data,
      items: data.items.some((i) => i.id === item.id)
        ? data.items.map((i) => (i.id === item.id ? item : i))
        : [...data.items, item],
    });

  const toggleItem = (item: MenuItem, isAvailable: boolean) =>
    run(async () => {
      upsertItem({ ...item, isAvailable }); // cập nhật ngay cho mượt, lỗi thì hoàn lại
      try {
        await patchJson(`/merchant/menu-items/${item.id}/availability`, { isAvailable });
      } catch (err) {
        upsertItem(item);
        throw err;
      }
    });

  const addCategory = (e: FormEvent) => {
    e.preventDefault();
    const name = newCategory.trim();
    if (!name) return;
    void run(async () => {
      const cat = await postJson<Category>('/merchant/categories', {
        name,
        sortOrder: data.categories.length,
      });
      setData({ ...data, categories: [...data.categories, cat] });
      setNewCategory('');
    });
  };

  const sections: { category: Category | null; items: MenuItem[] }[] = [
    ...data.categories.map((c) => ({
      category: c,
      items: data.items.filter((i) => i.categoryId === c.id),
    })),
  ];
  const uncategorized = data.items.filter((i) => !i.categoryId);
  if (uncategorized.length) sections.push({ category: null, items: uncategorized });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Menu</h1>
          <p className="text-sm text-slate-400">
            {data.items.length} món · gạt công tắc khi món hết hàng
          </p>
        </div>
        <Button onClick={() => setEditing({ item: null, categoryId: null })}>+ Thêm món</Button>
      </div>

      <FormError message={actionError} />

      {sections.map(({ category, items }) => (
        <Card key={category?.id ?? 'none'} className="!pb-2">
          {category ? (
            <CategoryHeader
              category={category}
              count={items.length}
              onRename={(name) =>
                run(async () => {
                  const updated = await patchJson<Category>(`/merchant/categories/${category.id}`, {
                    name,
                  });
                  setData({
                    ...data,
                    categories: data.categories.map((c) => (c.id === updated.id ? updated : c)),
                  });
                })
              }
              onDelete={() =>
                run(async () => {
                  await del(`/merchant/categories/${category.id}`);
                  setData({
                    categories: data.categories.filter((c) => c.id !== category.id),
                    items: data.items.map((i) =>
                      i.categoryId === category.id ? { ...i, categoryId: null } : i,
                    ),
                  });
                })
              }
            />
          ) : (
            <h2 className="font-semibold text-slate-300">Chưa phân loại</h2>
          )}
          <ul className="divide-y divide-white/5">
            {items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onEdit={() => setEditing({ item, categoryId: item.categoryId })}
                onToggle={(v) => void toggleItem(item, v)}
              />
            ))}
          </ul>
          {category && (
            <button
              type="button"
              onClick={() => setEditing({ item: null, categoryId: category.id })}
              className="text-lantern-400 py-3 text-sm"
            >
              + Thêm món vào {category.name}
            </button>
          )}
        </Card>
      ))}

      {data.items.length === 0 && (
        <Card className="text-center text-slate-400">
          Chưa có món nào. Tạo danh mục (vd: Món chính, Nước uống) rồi thêm món nhé.
        </Card>
      )}

      <form onSubmit={addCategory} className="flex gap-2">
        <input
          aria-label="Tên danh mục mới"
          placeholder="Tên danh mục mới, vd: Nước uống"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          className="bg-night-800 min-w-0 flex-1 rounded-xl border border-white/10 px-4 py-3"
        />
        <GhostButton type="submit" className="px-4">
          + Danh mục
        </GhostButton>
      </form>

      {editing && (
        <ItemForm
          item={editing.item}
          categories={data.categories}
          defaultCategoryId={editing.categoryId}
          onClose={() => setEditing(null)}
          onSaved={(item) => {
            upsertItem(item);
            setEditing(null);
          }}
          onDelete={
            editing.item
              ? async () => {
                  const id = editing.item!.id;
                  await del(`/merchant/menu-items/${id}`);
                  setData({ ...data, items: data.items.filter((i) => i.id !== id) });
                  setEditing(null);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

export default function MenuPage() {
  return <RequireStore>{() => <MenuEditor />}</RequireStore>;
}
