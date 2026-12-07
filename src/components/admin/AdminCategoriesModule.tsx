import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Check,
  CornerDownRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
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
  const [syncing, setSyncing] = useState(false);
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);

  // Create form
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newParentId, setNewParentId] = useState('');
  const [newVisible, setNewVisible] = useState(true);
  const [creating, setCreating] = useState(false);
  const createInputRef = useRef<HTMLInputElement | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editParentId, setEditParentId] = useState('');
  const [editVisible, setEditVisible] = useState(true);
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
      onNotify(err instanceof Error ? err.message : 'Unable to load exam folders.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );

  const topLevelFolders = useMemo(
    () => categories.filter((c) => !c.parent_category_id),
    [categories]
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, AdminCategoryItem[]>();
    for (const cat of categories) {
      if (!cat.parent_category_id) continue;
      const list = map.get(cat.parent_category_id) ?? [];
      list.push(cat);
      map.set(cat.parent_category_id, list);
    }
    return map;
  }, [categories]);

  const orderedRows = useMemo(() => {
    const rows: Array<{
      cat: AdminCategoryItem;
      depth: number;
      childIndex: number;
      siblingCount: number;
      parentName: string | null;
      childCount: number;
      subtreeHeight: number;
      totalTestsWithChildren: number;
      isAncestorHidden: boolean;
    }> = [];
    const seen = new Set<string>();

    const countSubtreeTests = (node: AdminCategoryItem, visited = new Set<string>()): number => {
      if (visited.has(node.category_id)) return 0;
      visited.add(node.category_id);
      const kids = childrenByParent.get(node.category_id) ?? [];
      return node.exam_count + kids.reduce((acc, ch) => acc + countSubtreeTests(ch, visited), 0);
    };

    const getSubtreeHeight = (nodeId: string, visited = new Set<string>()): number => {
      if (visited.has(nodeId)) return 0;
      visited.add(nodeId);
      const kids = childrenByParent.get(nodeId) ?? [];
      if (kids.length === 0) return 0;
      return 1 + Math.max(...kids.map((k) => getSubtreeHeight(k.category_id, visited)));
    };

    const walk = (
      node: AdminCategoryItem,
      depth: number,
      idx: number,
      siblingCount: number,
      parentName: string | null,
      ancestorHidden: boolean
    ) => {
      if (seen.has(node.category_id)) return;
      seen.add(node.category_id);
      const children = childrenByParent.get(node.category_id) ?? [];
      const selfHidden = node.is_visible === false;
      rows.push({
        cat: node,
        depth,
        childIndex: idx,
        siblingCount,
        parentName,
        childCount: children.length,
        subtreeHeight: getSubtreeHeight(node.category_id),
        totalTestsWithChildren: node.total_exam_count ?? countSubtreeTests(node),
        isAncestorHidden: ancestorHidden,
      });
      children.forEach((child, cIdx) => {
        walk(
          child,
          depth + 1,
          cIdx + 1,
          children.length,
          node.category_name,
          ancestorHidden || selfHidden
        );
      });
    };

    topLevelFolders.forEach((root, rIdx) => {
      walk(root, 0, rIdx + 1, topLevelFolders.length, null, false);
    });
    for (const cat of categories) {
      if (!seen.has(cat.category_id)) {
        walk(cat, 0, 1, 1, null, false);
      }
    }
    return rows;
  }, [categories, topLevelFolders, childrenByParent]);

  const depthById = useMemo(
    () => new Map(orderedRows.map((r) => [r.cat.category_id, r.depth])),
    [orderedRows]
  );

  const selectableParents = useMemo(
    () => orderedRows.filter((r) => r.depth <= 1).map((r) => r.cat),
    [orderedRows]
  );

  function getDescendantIds(categoryId: string): Set<string> {
    const ids = new Set<string>([categoryId]);
    const queue = [categoryId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const kid of childrenByParent.get(cur) ?? []) {
        if (!ids.has(kid.category_id)) {
          ids.add(kid.category_id);
          queue.push(kid.category_id);
        }
      }
    }
    return ids;
  }

  function getValidMoveParents(cat: AdminCategoryItem, subtreeHeight: number): AdminCategoryItem[] {
    const blocked = getDescendantIds(cat.category_id);
    return selectableParents.filter((candidate) => {
      if (blocked.has(candidate.category_id)) return false;
      const candidateDepth = depthById.get(candidate.category_id) ?? 0;
      return candidateDepth + 1 + subtreeHeight <= 2;
    });
  }

  function formatOptionLabel(cat: AdminCategoryItem): string {
    const parts: string[] = [];
    const visited = new Set<string>();
    let cur: AdminCategoryItem | undefined = cat;
    while (cur && !visited.has(cur.category_id)) {
      visited.add(cur.category_id);
      parts.unshift(cur.category_name);
      cur = cur.parent_category_id ? categoryById.get(cur.parent_category_id) : undefined;
    }
    return parts.join(' › ');
  }

  function handleQuickAddSubfolder(parentCat: AdminCategoryItem) {
    setNewParentId(parentCat.category_id);
    setNewVisible(true);
    window.setTimeout(() => {
      createInputRef.current?.focus();
      createInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  }

  async function handleSyncFolders() {
    setSyncing(true);
    try {
      const res = await adminApi.syncCategories();
      onNotify(
        `Synchronized ${res.total_folders} folders across Admin Panel, Storefront & Sitemap`
      );
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to synchronize folders.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (newName.trim().length < 2) {
      onNotify('Folder name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      await adminApi.createCategory({
        category_name: newName.trim(),
        description: newDesc.trim(),
        parent_category_id: newParentId || null,
        is_visible: newVisible,
      });
      setNewName('');
      setNewDesc('');
      onNotify(newParentId ? 'Subfolder created & synced' : 'Folder created & synced');
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create folder.');
    } finally {
      setCreating(false);
    }
  }

  function startEdit(cat: AdminCategoryItem) {
    setEditingId(cat.category_id);
    setEditName(cat.category_name);
    setEditDesc(cat.description || '');
    setEditParentId(cat.parent_category_id || '');
    setEditVisible(cat.is_visible !== false);
  }

  async function handleSaveEdit(categoryId: string) {
    if (editName.trim().length < 2) {
      onNotify('Folder name must be at least 2 characters.');
      return;
    }
    setSavingEdit(true);
    try {
      await adminApi.updateCategory(categoryId, {
        category_name: editName.trim(),
        description: editDesc.trim(),
        parent_category_id: editParentId || null,
        is_visible: editVisible,
      });
      setEditingId(null);
      onNotify('Folder updated & synced live');
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update folder.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleVisibility(cat: AdminCategoryItem) {
    const nextVisible = cat.is_visible === false;
    setBusyCategoryId(cat.category_id);
    try {
      await adminApi.updateCategory(cat.category_id, { is_visible: nextVisible });
      onNotify(
        nextVisible
          ? `"${cat.category_name}" is now visible on the student storefront`
          : `"${cat.category_name}" is now hidden from the student storefront`
      );
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update folder visibility.');
    } finally {
      setBusyCategoryId(null);
    }
  }

  async function handleReorder(cat: AdminCategoryItem, direction: 'up' | 'down') {
    setBusyCategoryId(cat.category_id);
    try {
      await adminApi.reorderCategory(cat.category_id, direction);
      onNotify(`Moved "${cat.category_name}" ${direction}`);
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to reorder folder.');
    } finally {
      setBusyCategoryId(null);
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
      onNotify('Select a destination folder to move existing tests before deleting.');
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
          ? `Moved ${res.reassigned_exams} test(s) and deleted "${deleteTarget.category_name}"`
          : `Deleted folder "${deleteTarget.category_name}"`
      );
      setDeleteTarget(null);
      await load();
      onCatalogChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete folder.');
    } finally {
      setDeleting(false);
    }
  }

  const totalTestsAcrossCategories = categories.reduce((sum, c) => sum + c.exam_count, 0);
  const hiddenCount = categories.filter((c) => c.is_visible === false).length;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* Add Folder / Subfolder Card */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">
              Exam Folders &amp; Subfolders (3-Level Sync)
            </h2>
            <p className="mt-0.5 text-xs text-[#5F6368]">
              Create, rename, reorder, reparent, or hide folders up to 3 levels deep. Every change synchronizes immediately with the Homepage, Test Series page, and Sitemap.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="text-xs font-medium text-[#5F6368] tabular-nums">
              {topLevelFolders.length} main · {categories.length - topLevelFolders.length} sub ·{' '}
              {totalTestsAcrossCategories} tests
              {hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ''}
            </div>
            <button
              type="button"
              disabled={syncing || loading}
              onClick={() => void handleSyncFolders()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:bg-[#FDF2FA] hover:text-[#8A1C7C] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing…' : 'Sync Folders'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
          <label className="block text-xs font-semibold text-[#374151] sm:col-span-3">
            Folder / Subfolder Name
            <input
              ref={createInputRef}
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., UP PGT or Sports Biomechanics"
              className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
            />
          </label>
          <label className="block text-xs font-semibold text-[#374151] sm:col-span-3">
            Inside Parent Folder
            <select
              value={newParentId}
              onChange={(e) => setNewParentId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
            >
              <option value="">None (Level 1 · Top Folder)</option>
              {selectableParents.map((parent) => (
                <option key={parent.category_id} value={parent.category_id}>
                  Inside: {formatOptionLabel(parent)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-[#374151] sm:col-span-3">
            Short Description (Shown to Students)
            <input
              type="text"
              maxLength={400}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Briefly describe the tests stored here"
              className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
            />
          </label>
          <div className="flex items-center justify-between gap-2 sm:col-span-3 sm:justify-end">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#374151] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={newVisible}
                onChange={(e) => setNewVisible(e.target.checked)}
                className="rounded border-[#D1D5DB]"
              />
              Visible
            </label>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer sm:flex-initial"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              {creating ? 'Adding…' : newParentId ? 'Add Subfolder' : 'Add Folder'}
            </button>
          </div>
        </div>
      </form>

      {/* Folder Tree List (Mobile Cards + Desktop Table) */}
      <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
        {/* Mobile Cards */}
        <div className="divide-y divide-[#EAECEF] sm:hidden">
          {loading ? (
            <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
              Loading exam folders…
            </div>
          ) : orderedRows.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
              No exam folders found. Add your first folder above.
            </div>
          ) : (
            orderedRows.map(
              ({
                cat,
                depth,
                childIndex,
                siblingCount,
                parentName,
                childCount,
                subtreeHeight,
                totalTestsWithChildren,
                isAncestorHidden,
              }) => {
                const isChild = depth > 0;
                const isEditing = editingId === cat.category_id;
                const isHidden = cat.is_visible === false;
                const cannotDeleteHasChildren = childCount > 0;
                const isBusy = busyCategoryId === cat.category_id;
                const moveParents = isEditing ? getValidMoveParents(cat, subtreeHeight) : [];

                return (
                  <div
                    key={cat.category_id}
                    className={`p-4 space-y-2.5 ${
                      depth === 2
                        ? 'bg-[#F8F9FB] pl-9'
                        : isChild
                          ? 'bg-[#FAFAFC] pl-6'
                          : 'bg-white'
                    } ${isHidden || isAncestorHidden ? 'opacity-75' : ''}`}
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          aria-label="Folder name"
                          className="w-full rounded-md border border-[#8A1C7C] bg-white px-2.5 py-2 text-xs font-semibold text-[#1A1D3D] outline-none"
                        />
                        {subtreeHeight < 2 && (
                          <select
                            value={editParentId}
                            onChange={(e) => setEditParentId(e.target.value)}
                            aria-label="Parent folder"
                            className="w-full rounded-md border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                          >
                            <option value="">None (Top-Level Folder)</option>
                            {moveParents.map((p) => (
                              <option key={p.category_id} value={p.category_id}>
                                Inside: {formatOptionLabel(p)}
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Optional description"
                          aria-label="Folder description"
                          className="w-full rounded-md border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                        />
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editVisible}
                            onChange={(e) => setEditVisible(e.target.checked)}
                          />
                          Visible on student storefront
                        </label>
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
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-xs text-[#1A1D3D]">
                              {isChild ? (
                                <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]" />
                              ) : (
                                <FolderOpen className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
                              )}
                              <span className="break-words">
                                {isChild ? `${childIndex}. ${cat.category_name}` : cat.category_name}
                              </span>
                              {isHidden ? (
                                <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
                                  Hidden
                                </span>
                              ) : isAncestorHidden ? (
                                <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#6B7280]">
                                  Parent Hidden
                                </span>
                              ) : null}
                            </div>
                            {isChild && parentName && (
                              <div className="mt-0.5 text-[11px] font-medium text-[#8A1C7C]">
                                Inside {parentName}
                                {childCount > 0 ? ` · ${childCount} subfolders` : ''}
                              </div>
                            )}
                            {!isChild && childCount > 0 && (
                              <div className="mt-0.5 text-[11px] text-[#5F6368]">
                                Main folder · {childCount}{' '}
                                {childCount === 1 ? 'subfolder' : 'subfolders'}
                              </div>
                            )}
                          </div>
                          <span className="shrink-0 rounded-md bg-[#F7F8FC] border border-[#E5E7EB] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1A1D3D] tabular-nums">
                            {totalTestsWithChildren}{' '}
                            {totalTestsWithChildren === 1 ? 'test' : 'tests'}
                          </span>
                        </div>
                        {cat.description && (
                          <p className="text-xs leading-relaxed text-[#5F6368]">
                            {cat.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {siblingCount > 1 && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy || childIndex <= 1}
                                onClick={() => void handleReorder(cat, 'up')}
                                aria-label={`Move ${cat.category_name} up`}
                                className="inline-flex items-center justify-center rounded-md border border-[#E5E7EB] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#374151] hover:border-[#8A1C7C] hover:text-[#8A1C7C] disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy || childIndex >= siblingCount}
                                onClick={() => void handleReorder(cat, 'down')}
                                aria-label={`Move ${cat.category_name} down`}
                                className="inline-flex items-center justify-center rounded-md border border-[#E5E7EB] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#374151] hover:border-[#8A1C7C] hover:text-[#8A1C7C] disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleVisibility(cat)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                              isHidden
                                ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                                : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                            }`}
                          >
                            {isHidden ? (
                              <>
                                <EyeOff className="h-3 w-3" />
                                Enable
                              </>
                            ) : (
                              <>
                                <Eye className="h-3 w-3" />
                                Visible
                              </>
                            )}
                          </button>
                          {depth <= 1 && (
                            <button
                              type="button"
                              onClick={() => handleQuickAddSubfolder(cat)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#F3D1EC] bg-[#FDF2FA] px-2.5 py-1.5 text-[11px] font-semibold text-[#8A1C7C] cursor-pointer"
                            >
                              <FolderPlus className="h-3 w-3" />
                              Subfolder
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(cat)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={
                              cannotDeleteHasChildren ||
                              (categories.length <= 1 && cat.exam_count > 0)
                            }
                            title={
                              cannotDeleteHasChildren
                                ? 'Delete or move subfolders out of this folder first'
                                : undefined
                            }
                            onClick={() => openDeletePrompt(cat)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-40 cursor-pointer"
                          >
                            {cat.exam_count > 0 ? (
                              <>
                                <ArrowRightLeft className="h-3 w-3" />
                                Merge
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
              }
            )
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
              <tr>
                <th className="px-5 py-3">Folder Structure</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Storefront</th>
                <th className="px-4 py-3 text-right">Tests</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECEF]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#5F6368]">
                    Loading exam folders…
                  </td>
                </tr>
              ) : orderedRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#5F6368]">
                    No exam folders found. Add your first folder above.
                  </td>
                </tr>
              ) : (
                orderedRows.map(
                  ({
                    cat,
                    depth,
                    childIndex,
                    siblingCount,
                    parentName,
                    childCount,
                    subtreeHeight,
                    totalTestsWithChildren,
                    isAncestorHidden,
                  }) => {
                    const isChild = depth > 0;
                    const isEditing = editingId === cat.category_id;
                    const isHidden = cat.is_visible === false;
                    const cannotDeleteHasChildren = childCount > 0;
                    const isBusy = busyCategoryId === cat.category_id;
                    const moveParents = isEditing ? getValidMoveParents(cat, subtreeHeight) : [];

                    return (
                      <tr
                        key={cat.category_id}
                        className={`${
                          depth === 2
                            ? 'bg-[#F8F9FB]/80 hover:bg-[#F3F4F8]'
                            : isChild
                              ? 'bg-[#FAFAFC]/70 hover:bg-[#F7F8FC]'
                              : 'bg-white hover:bg-[#FAFAFC]'
                        } ${isHidden || isAncestorHidden ? 'opacity-75' : ''}`}
                      >
                        <td className="px-5 py-3.5 align-top">
                          {isEditing ? (
                            <div className="space-y-1.5 min-w-[200px]">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full rounded-md border border-[#8A1C7C] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1A1D3D] outline-none"
                              />
                              {subtreeHeight < 2 && (
                                <select
                                  value={editParentId}
                                  onChange={(e) => setEditParentId(e.target.value)}
                                  className="w-full rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-[11px] text-[#374151] outline-none focus:border-[#8A1C7C]"
                                >
                                  <option value="">None (Top-Level Folder)</option>
                                  {moveParents.map((p) => (
                                    <option key={p.category_id} value={p.category_id}>
                                      Inside: {formatOptionLabel(p)}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          ) : isChild ? (
                            <div
                              className={`flex items-center gap-2 font-semibold text-[#1A1D3D] ${
                                depth === 2 ? 'pl-12' : 'pl-6'
                              }`}
                            >
                              <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]" />
                              <Folder className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]/80" />
                              <span>
                                {childIndex}. {cat.category_name}
                              </span>
                              {childCount > 0 && (
                                <span className="text-[11px] font-medium text-[#8A1C7C]">
                                  · {childCount} topic folders
                                </span>
                              )}
                              {parentName && childCount === 0 && (
                                <span className="text-[11px] font-normal text-[#6B7280]">
                                  ({parentName})
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 font-bold text-[#1A1D3D]">
                              <FolderOpen className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
                              <span>{cat.category_name}</span>
                              {childCount > 0 && (
                                <span className="text-[11px] font-medium text-[#8A1C7C]">
                                  · {childCount} subfolders
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-[#5F6368]">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editDesc}
                              onChange={(e) => setEditDesc(e.target.value)}
                              placeholder="Optional description"
                              className="w-full min-w-[200px] rounded-md border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
                            />
                          ) : (
                            <span className="line-clamp-2 max-w-[320px]">
                              {cat.description || '—'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          {isEditing ? (
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#374151] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editVisible}
                                onChange={(e) => setEditVisible(e.target.checked)}
                              />
                              Visible
                            </label>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleVisibility(cat)}
                              title={
                                isHidden
                                  ? 'Click to show this folder on the student storefront'
                                  : 'Click to hide this folder from the student storefront'
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                                isHidden
                                  ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]'
                                  : isAncestorHidden
                                    ? 'border-[#E5E7EB] bg-[#F3F4F6] text-[#6B7280]'
                                    : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7]'
                              }`}
                            >
                              {isHidden ? (
                                <>
                                  <EyeOff className="h-3 w-3" />
                                  Hidden
                                </>
                              ) : isAncestorHidden ? (
                                <>
                                  <EyeOff className="h-3 w-3" />
                                  Parent Hidden
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3" />
                                  Visible
                                </>
                              )}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-right font-mono font-semibold text-[#1A1D3D] tabular-nums whitespace-nowrap">
                          {totalTestsWithChildren}
                        </td>
                        <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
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
                                {siblingCount > 1 && (
                                  <div className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-white">
                                    <button
                                      type="button"
                                      disabled={isBusy || childIndex <= 1}
                                      onClick={() => void handleReorder(cat, 'up')}
                                      title="Move up"
                                      aria-label={`Move ${cat.category_name} up`}
                                      className="px-1.5 py-1.5 text-[#4B5563] hover:bg-[#FDF2FA] hover:text-[#8A1C7C] disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowUp className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy || childIndex >= siblingCount}
                                      onClick={() => void handleReorder(cat, 'down')}
                                      title="Move down"
                                      aria-label={`Move ${cat.category_name} down`}
                                      className="border-l border-[#E5E7EB] px-1.5 py-1.5 text-[#4B5563] hover:bg-[#FDF2FA] hover:text-[#8A1C7C] disabled:opacity-30 cursor-pointer"
                                    >
                                      <ArrowDown className="h-3 w-3" />
                                    </button>
                                  </div>
                                )}
                                {depth <= 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickAddSubfolder(cat)}
                                    title={`Add subfolder inside ${cat.category_name}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#F3D1EC] bg-[#FDF2FA] px-2 py-1.5 text-[11px] font-semibold text-[#8A1C7C] hover:bg-[#FCE7F7] cursor-pointer"
                                  >
                                    <FolderPlus className="h-3 w-3" />
                                    Sub
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => startEdit(cat)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    cannotDeleteHasChildren ||
                                    (categories.length <= 1 && cat.exam_count > 0)
                                  }
                                  title={
                                    cannotDeleteHasChildren
                                      ? 'Delete or move subfolders out of this folder first'
                                      : undefined
                                  }
                                  onClick={() => openDeletePrompt(cat)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-40 cursor-pointer"
                                >
                                  {cat.exam_count > 0 ? (
                                    <>
                                      <ArrowRightLeft className="h-3 w-3" />
                                      Merge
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
                  }
                )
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
                {deleteTarget.exam_count > 0 ? 'Merge & Delete Folder' : 'Delete Folder'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5F6368]">
                {deleteTarget.exam_count > 0 ? (
                  <>
                    <strong>{formatOptionLabel(deleteTarget)}</strong> currently holds{' '}
                    <strong className="tabular-nums">{deleteTarget.exam_count}</strong> mock test(s).
                    Choose the destination folder to safely move all of those tests before removing this folder.
                  </>
                ) : (
                  <>
                    Are you sure you want to permanently remove{' '}
                    <strong>{formatOptionLabel(deleteTarget)}</strong>? No mock tests are attached to it.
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
                        {formatOptionLabel(c)} ({c.exam_count} tests)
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
                    : 'Delete Folder'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
