import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Layers,
  Search,
  X,
} from 'lucide-react';
import type { ExamCategory } from '../../types/database.ts';

interface AdminFolderPickerProps {
  categories: ExamCategory[];
  value: string;
  onChange: (categoryId: string) => void;
  allowAll?: boolean;
  allLabel?: string;
  placeholder?: string;
  prefixLabel?: string;
  countsByCategoryId?: Map<string, number>;
  totalCount?: number;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function AdminFolderPicker({
  categories,
  value,
  onChange,
  allowAll = false,
  allLabel = 'All folders',
  placeholder = 'Select folder…',
  prefixLabel,
  countsByCategoryId,
  totalCount,
  compact = false,
  className = '',
  ariaLabel = 'Select folder',
}: AdminFolderPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, ExamCategory[]>();
    for (const cat of categories) {
      if (!cat.parent_category_id) continue;
      const list = map.get(cat.parent_category_id) ?? [];
      list.push(cat);
      map.set(cat.parent_category_id, list);
    }
    return map;
  }, [categories]);

  const rootFolders = useMemo(
    () => categories.filter((c) => !c.parent_category_id || !categoryById.has(c.parent_category_id)),
    [categories, categoryById]
  );

  const getAncestorIds = (catId: string): string[] => {
    const ids: string[] = [];
    const visited = new Set<string>();
    let cur = categoryById.get(catId);
    while (cur && !visited.has(cur.category_id)) {
      visited.add(cur.category_id);
      if (cur.parent_category_id && categoryById.has(cur.parent_category_id)) {
        ids.push(cur.parent_category_id);
        cur = categoryById.get(cur.parent_category_id);
      } else {
        break;
      }
    }
    return ids;
  };

  const getBreadcrumb = (cat: ExamCategory): string => {
    const parts: string[] = [];
    const visited = new Set<string>();
    let cur: ExamCategory | undefined = cat;
    while (cur && !visited.has(cur.category_id)) {
      visited.add(cur.category_id);
      parts.unshift(cur.category_name);
      cur = cur.parent_category_id ? categoryById.get(cur.parent_category_id) : undefined;
    }
    return parts.join(' › ');
  };

  // Auto-expand root folders and ancestors of the currently selected folder whenever opened
  useEffect(() => {
    if (!open) return;
    setExpandedIds((prev) => {
      const next = new Set(prev);
      for (const root of rootFolders) {
        next.add(root.category_id);
      }
      if (value && value !== 'all') {
        for (const anc of getAncestorIds(value)) {
          next.add(anc);
        }
      }
      return next;
    });
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingIds = useMemo(() => {
    if (!normalizedQuery) return null;
    const matched = new Set<string>();
    for (const cat of categories) {
      const hay = `${cat.category_name} ${cat.description ?? ''}`.toLowerCase();
      if (hay.includes(normalizedQuery)) {
        matched.add(cat.category_id);
        for (const anc of getAncestorIds(cat.category_id)) {
          matched.add(anc);
        }
      }
    }
    return matched;
  }, [normalizedQuery, categories, categoryById]);

  const flatRows = useMemo(() => {
    const rows: Array<{
      cat: ExamCategory;
      depth: number;
      hasChildren: boolean;
      childCount: number;
    }> = [];
    const seen = new Set<string>();

    const walk = (node: ExamCategory, depth: number) => {
      if (seen.has(node.category_id)) return;
      if (matchingIds && !matchingIds.has(node.category_id)) return;
      seen.add(node.category_id);
      const kids = childrenByParent.get(node.category_id) ?? [];
      const visibleKids = matchingIds
        ? kids.filter((k) => matchingIds.has(k.category_id))
        : kids;
      rows.push({
        cat: node,
        depth,
        hasChildren: kids.length > 0,
        childCount: kids.length,
      });
      const isExpanded = Boolean(matchingIds) || expandedIds.has(node.category_id);
      if (isExpanded) {
        for (const child of visibleKids) {
          walk(child, depth + 1);
        }
      }
    };

    for (const root of rootFolders) {
      walk(root, 0);
    }
    for (const cat of categories) {
      if (!seen.has(cat.category_id)) {
        walk(cat, 0);
      }
    }
    return rows;
  }, [rootFolders, categories, childrenByParent, expandedIds, matchingIds]);

  const selectedCat = value && value !== 'all' ? categoryById.get(value) : undefined;
  const triggerLabel =
    allowAll && value === 'all'
      ? allLabel
      : selectedCat
        ? getBreadcrumb(selectedCat)
        : placeholder;

  const selectedCount =
    allowAll && value === 'all'
      ? totalCount
      : selectedCat
        ? countsByCategoryId?.get(selectedCat.category_id)
        : undefined;

  function toggleExpand(catId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  }

  function handleSelect(nextVal: string) {
    onChange(nextVal);
    setOpen(false);
    setQuery('');
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white text-left transition cursor-pointer ${
          open
            ? 'border-[#8A1C7C] ring-2 ring-[#8A1C7C]/15'
            : 'border-[#D1D5DB] hover:border-[#9CA3AF]'
        } ${compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs sm:text-sm'}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {allowAll && value === 'all' ? (
            <Layers className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]" />
          ) : (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]" />
          )}
          {prefixLabel && (
            <span className="shrink-0 font-medium text-[#6B7280]">{prefixLabel}</span>
          )}
          <span className="truncate font-medium text-[#1A1D3D]">{triggerLabel}</span>
          {typeof selectedCount === 'number' && (
            <span className="shrink-0 rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#5F6368] tabular-nums">
              {selectedCount}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#6B7280] transition-transform ${
            open ? 'rotate-180 text-[#8A1C7C]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 z-50 mt-1.5 w-full min-w-[270px] max-w-[400px] overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-[0_12px_32px_rgba(26,29,61,0.14)]"
        >
          {/* Instant Search Bar */}
          <div className="border-b border-[#EAECEF] bg-[#FAFAFC] p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#9CA3AF]" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search folders or topics…"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white py-1.5 pl-8 pr-7 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear folder search"
                  className="absolute right-2 text-[#9CA3AF] hover:text-[#4B5563] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Collapsible 3-Level Folder Tree */}
          <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
            {allowAll && !normalizedQuery && (
              <button
                type="button"
                role="option"
                aria-selected={value === 'all'}
                onClick={() => handleSelect('all')}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                  value === 'all'
                    ? 'bg-[#FDF2FA] font-semibold text-[#8A1C7C]'
                    : 'font-medium text-[#1A1D3D] hover:bg-[#F7F8FC]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]" />
                  <span>{allLabel}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  {typeof totalCount === 'number' && (
                    <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#5F6368] tabular-nums">
                      {totalCount}
                    </span>
                  )}
                  {value === 'all' && <Check className="h-3.5 w-3.5 text-[#8A1C7C]" />}
                </span>
              </button>
            )}

            {flatRows.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-[#6B7280]">
                No folders match “{query}”
              </div>
            ) : (
              flatRows.map(({ cat, depth, hasChildren, childCount }) => {
                const isSelected = value === cat.category_id;
                const isExpanded = Boolean(matchingIds) || expandedIds.has(cat.category_id);
                const count = countsByCategoryId?.get(cat.category_id);
                const indentClass = depth === 0 ? 'pl-1.5' : depth === 1 ? 'pl-5' : 'pl-10';

                return (
                  <div
                    key={cat.category_id}
                    className={`flex items-center gap-1 rounded-lg pr-2 transition ${indentClass} ${
                      isSelected ? 'bg-[#FDF2FA]' : 'hover:bg-[#F7F8FC]'
                    }`}
                  >
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(cat.category_id);
                        }}
                        aria-label={
                          isExpanded
                            ? `Collapse ${cat.category_name}`
                            : `Expand ${cat.category_name}`
                        }
                        className="flex h-6 w-5 shrink-0 items-center justify-center rounded text-[#6B7280] hover:bg-black/5 hover:text-[#1A1D3D] cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ) : (
                      <span className="w-5 shrink-0" />
                    )}

                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(cat.category_id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 py-2 text-left text-xs cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {hasChildren && isExpanded ? (
                          <FolderOpen
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? 'text-[#8A1C7C]' : 'text-[#8A1C7C]/80'
                            }`}
                          />
                        ) : (
                          <Folder
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected
                                ? 'text-[#8A1C7C]'
                                : depth === 2
                                  ? 'text-[#9CA3AF]'
                                  : 'text-[#8A1C7C]/75'
                            }`}
                          />
                        )}
                        <span
                          className={`truncate ${
                            isSelected
                              ? 'font-semibold text-[#8A1C7C]'
                              : depth === 0
                                ? 'font-bold text-[#1A1D3D]'
                                : depth === 1
                                  ? 'font-semibold text-[#1A1D3D]'
                                  : 'font-medium text-[#374151]'
                          }`}
                        >
                          {cat.category_name}
                        </span>
                        {cat.is_visible === false && (
                          <span className="shrink-0 rounded bg-[#FEF3C7] px-1 py-0.5 text-[9.5px] font-bold uppercase text-[#92400E]">
                            Hidden
                          </span>
                        )}
                      </span>

                      <span className="flex shrink-0 items-center gap-1.5">
                        {hasChildren && !isExpanded && (
                          <span className="text-[10px] font-medium text-[#8A1C7C]">
                            +{childCount}
                          </span>
                        )}
                        {typeof count === 'number' && (
                          <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#5F6368] tabular-nums">
                            {count}
                          </span>
                        )}
                        {isSelected && <Check className="h-3.5 w-3.5 text-[#8A1C7C]" />}
                      </span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
