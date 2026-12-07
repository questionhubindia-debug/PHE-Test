import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FolderPlus, Layers, Pencil, Trash2, Check, X, ArrowRightLeft } from 'lucide-react';
import { adminApi, type AdminCategoryItem } from '../../lib/adminApi.ts';

interface AdminCategoriesModuleProps {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

export function AdminCategoriesModule({
  onCatalogChanged,
  onNotify,
}: AdminCategoriesModuleProps) {
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Merge & Delete state
  const [deleteTarget, setDeleteTarget] = useState<AdminCategoryItem | null>(null);
  const [reassignToId, setReassignToId] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listCategories();
      setCategories(res.categories);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load exam categories.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (newName.trim().length < 2) {
      onNotify('Category name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      await adminApi.createCategory({
        category_name: newName.trim(),
        description: newDesc.trim(),
      });
      setNewName('');
      setNewDesc('');
      onNotify('Category created');
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create category.');
    } finally {
      setCreating(false);
    }
  }

  function startEdit(cat: AdminCategoryItem) {
    setEditingId(cat.category_id);
    setEditName(cat.category_name);
    setEditDesc(cat.description || '');
  }

  async function handleSaveEdit(categoryId: string) {
    setSavingEdit(true);
    try {
      await adminApi.updateCategory(categoryId, {
        category_name: editName.trim(),
        description: editDesc.trim(),
      });
      setEditingId(null);
      onNotify('Category updated');
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update category.');
    } finally {
      setSavingEdit(false);
    }
  }

  function openDeletePrompt(cat: AdminCategoryItem) {
    setDeleteTarget(cat);
    const fallback = categories.find((c) => c.category_id !== cat.category_id);
    setReassignToId(fallback?.category_id ?? '');
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.exam_count > 0 && !reassignToId) {
      onNotify('Select a destination category to move existing tests before deleting.');
      return;
    }
    setDeleting(true);
    try {
      const res = await adminApi.deleteCategory(
        deleteTarget.category_id,
        deleteTarget.exam_count > 0 ? reassignToId : null
      );
      onNotify(
        res.reassigned_exams > 0
          ? `Merged ${res.reassigned_exams} test(s) and deleted "${deleteTarget.category_name}"`
          : `Deleted category "${deleteTarget.category_name}"`
      );
      setDeleteTarget(null);
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete category.');
    } finally {
      setDeleting(false);
    }
  }

  const totalTestsAcrossCategories = categories.reduce((sum, c) => sum + c.exam_count, 0);

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* Add Category Card */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">Exam Categories</h2>
            <p className="mt-0.5 text-xs text-[#5F6368]">
              Keep your starting catalog focused by creating, renaming, or merging categories. Moving tests into fewer core categories updates the student catalog immediately.
            </p>
          </div>
          <div className="text-xs font-medium text-[#5F6368] tabular-nums shrink-0">
            {categories.length} categories · {totalTestsAcrossCategories} total tests
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
          <label className="block text-xs font-semibold text-[#374151] sm:col-span-4">
            New Category Name
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., UGC NET PE or TGT / PGT PE"
              className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#374151] sm:col-span-6">
            Short Description (Optional)
            <input
              type="text"
              maxLength={400}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Briefly describe the exams included in this category"
              className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              {creating ? 'Adding…' : 'Add Category'}
            </button>
          </div>
        </div>
      </form>

      {/* Categories List (Mobile Cards + Desktop Table) */}
      <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
        {/* Mobile Cards */}
        <div className="divide-y divide-[#EAECEF] sm:hidden">
          {loading ? (
            <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
              Loading exam categories…
            </div>
          ) : categories.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
              No exam categories found. Add your first category above.
            </div>
          ) : (
            categories.map((cat) => {
              const isEditing = editingId === cat.category_id;
              return (
                <div key={cat.category_id} className="p-4 space-y-2.5">
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label="Category name"
                        className="w-full rounded-md border border-[#8A1C7C] bg-white px-2.5 py-2 text-xs font-semibold text-[#1A1D3D] outline-none"
                      />
                      <input
                        type="text"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Optional description"
                        aria-label="Category description"
                        className="w-full rounded-md border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                      />
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEdit(cat.category_id)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-[#8A1C7C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B5563] hover:bg-[#F7F8FC] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2 font-semibold text-xs text-[#1A1D3D]">
                          <Layers className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]" />
                          <span className="break-words">{cat.category_name}</span>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#F7F8FC] border border-[#E5E7EB] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1A1D3D] tabular-nums">
                          {cat.exam_count} tests
                        </span>
                      </div>
                      {cat.description && (
                        <p className="text-xs leading-relaxed text-[#5F6368]">{cat.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          Rename
                        </button>
                        <button
                          type="button"
                          disabled={categories.length <= 1 && cat.exam_count > 0}
                          onClick={() => openDeletePrompt(cat)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-40 cursor-pointer"
                        >
                          {cat.exam_count > 0 ? (
                            <>
                              <ArrowRightLeft className="h-3 w-3" />
                              Merge &amp; Delete
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
              <tr>
                <th className="px-5 py-3">Category Name</th>
                <th className="px-5 py-3">Description</th>
                <th className="px-5 py-3 text-right">Mock Tests</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECEF]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-[#5F6368]">
                    Loading exam categories…
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-[#5F6368]">
                    No exam categories found. Add your first category above.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => {
                  const isEditing = editingId === cat.category_id;
                  return (
                    <tr key={cat.category_id} className="hover:bg-[#FAFAFC]">
                      <td className="px-5 py-3.5 align-top">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full min-w-[180px] rounded-md border border-[#8A1C7C] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1A1D3D] outline-none"
                          />
                        ) : (
                          <div className="flex items-center gap-2 font-semibold text-[#1A1D3D]">
                            <Layers className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]" />
                            <span>{cat.category_name}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 align-top text-[#5F6368]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            placeholder="Optional description"
                            className="w-full min-w-[220px] rounded-md border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                          />
                        ) : (
                          <span>{cat.description || '—'}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 align-top text-right font-mono font-semibold text-[#1A1D3D] tabular-nums">
                        {cat.exam_count}
                      </td>
                      <td className="px-5 py-3.5 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => void handleSaveEdit(cat.category_id)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#8A1C7C] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="h-3 w-3" />
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F7F8FC] cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(cat)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                Rename
                              </button>
                              <button
                                type="button"
                                disabled={categories.length <= 1 && cat.exam_count > 0}
                                onClick={() => openDeletePrompt(cat)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-40 cursor-pointer"
                              >
                                {cat.exam_count > 0 ? (
                                  <>
                                    <ArrowRightLeft className="h-3 w-3" />
                                    Merge &amp; Delete
                                  </>
                                ) : (
                                  <>
                                    <Trash2 className="h-3 w-3" />
                                    Delete
                                  </>
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Merge & Delete Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 shadow-xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#1A1D3D]">
                {deleteTarget.exam_count > 0 ? 'Merge & Delete Category' : 'Delete Category'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5F6368]">
                {deleteTarget.exam_count > 0 ? (
                  <>
                    <strong>{deleteTarget.category_name}</strong> currently holds{' '}
                    <strong className="tabular-nums">{deleteTarget.exam_count}</strong> mock test(s).
                    Choose the destination category to safely move all of those tests before removing this category.
                  </>
                ) : (
                  <>
                    Are you sure you want to permanently remove{' '}
                    <strong>{deleteTarget.category_name}</strong>? No mock tests are attached to it.
                  </>
                )}
              </p>
            </div>

            {deleteTarget.exam_count > 0 && (
              <label className="block text-xs font-semibold text-[#374151]">
                Move {deleteTarget.exam_count} Mock Test(s) Into
                <select
                  value={reassignToId}
                  onChange={(e) => setReassignToId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                >
                  {categories
                    .filter((c) => c.category_id !== deleteTarget.category_id)
                    .map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {c.category_name} ({c.exam_count} tests)
                      </option>
                    ))}
                </select>
              </label>
            )}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F7F8FC] cursor-pointer sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="w-full rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 cursor-pointer sm:w-auto"
              >
                {deleting
                  ? 'Processing…'
                  : deleteTarget.exam_count > 0
                    ? 'Move Tests & Delete'
                    : 'Delete Category'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
