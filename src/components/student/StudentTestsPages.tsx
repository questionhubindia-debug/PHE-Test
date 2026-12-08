import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Filter,
  Folder,
  FolderOpen,
  HelpCircle,
  Layers,
  Lock,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { applyPageSeo, buildExamCourseJsonLd } from '../../lib/seo.ts';
import { studentApi } from '../../lib/studentApi.ts';
import type { AttemptSessionPayload, Profile } from '../../types/database.ts';
import type { StudentTestDetailPayload, StudentTestsListPayload } from '../../types/student.ts';
import {
  loadCashfreeCheckoutScript,
  PremiumUnlockPanel,
  type CashfreeWindow,
} from './PremiumUnlockPanel.tsx';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeading,
  Pagination,
  StatusBadge,
  TestCard,
} from './StudentUiKit.tsx';

/* ============================================================================
 * 1. TEST SERIES LISTING (/student/tests)
 * ============================================================================ */

function normalizeSegmentSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function StudentTestSeriesPage({
  user = null,
  initialSearch = '',
  initialCategory = 'all',
  initialPricing = 'all',
  initialSort = 'latest',
  onNavigate,
}: {
  user?: Profile | null;
  initialSearch?: string;
  initialCategory?: string;
  initialPricing?: 'all' | 'free' | 'paid';
  initialSort?: 'latest' | 'popular' | 'duration';
  onNavigate: (path: string) => void;
}) {
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [typeFilter, setTypeFilter] = useState<'all' | 'full_length' | 'topic_wise'>('all');
  const [pricingFilter, setPricingFilter] = useState<'all' | 'free' | 'paid'>(initialPricing);
  const [categoryFilter, setCategoryFilter] = useState(
    initialCategory && initialCategory !== 'all' ? initialCategory : 'all'
  );
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [sort, setSort] = useState<'latest' | 'popular' | 'duration'>(initialSort);
  const [page, setPage] = useState(1);
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  const [data, setData] = useState<StudentTestsListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unlockingOffer, setUnlockingOffer] = useState(false);
  const [offerMessage, setOfferMessage] = useState<string | null>(null);
  const [offerError, setOfferError] = useState<string | null>(null);
  const offerPollRef = useRef<number | null>(null);
  const offerDoneRef = useRef(false);

  const stopOfferPolling = () => {
    if (offerPollRef.current !== null) {
      window.clearInterval(offerPollRef.current);
      offerPollRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopOfferPolling();
  }, []);

  useEffect(() => {
    setCategoryFilter(initialCategory && initialCategory !== 'all' ? initialCategory : 'all');
    setPage(1);
  }, [initialCategory]);

  useEffect(() => {
    setPricingFilter(initialPricing);
    setPage(1);
  }, [initialPricing]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Resolve slug-based segment filter (e.g., ?segment=up-tgt) to exact category_id
  const resolvedCategoryId = (() => {
    if (categoryFilter === 'all') return 'all';
    const cats = data?.categories ?? [];
    if (cats.some((c) => c.category_id === categoryFilter)) return categoryFilter;
    const slugMatch = cats.find(
      (c) => normalizeSegmentSlug(c.category_name) === normalizeSegmentSlug(categoryFilter)
    );
    return slugMatch?.category_id ?? categoryFilter;
  })();

  const loadTests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getTests({
        search: debouncedSearch,
        type: typeFilter,
        pricing: pricingFilter,
        category: resolvedCategoryId,
        subject: subjectFilter,
        sort,
        page,
        pageSize: 9,
      });
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load published test series.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, typeFilter, pricingFilter, resolvedCategoryId, subjectFilter, sort, page]);

  useEffect(() => {
    void loadTests();
  }, [loadTests]);

  const allCategories = data?.categories ?? [];
  const categoryById = new Map(allCategories.map((c) => [c.category_id, c]));
  const rootFolders = allCategories.filter((c) => !c.parent_category_id);
  const subfoldersByParent = new Map<string, typeof allCategories>();
  for (const cat of allCategories) {
    if (!cat.parent_category_id) continue;
    const list = subfoldersByParent.get(cat.parent_category_id) ?? [];
    list.push(cat);
    subfoldersByParent.set(cat.parent_category_id, list);
  }

  const getAncestorChain = (catId: string): typeof allCategories => {
    const chain: typeof allCategories = [];
    const visited = new Set<string>();
    let cur = categoryById.get(catId);
    while (cur && !visited.has(cur.category_id)) {
      visited.add(cur.category_id);
      chain.unshift(cur);
      cur = cur.parent_category_id ? categoryById.get(cur.parent_category_id) : undefined;
    }
    return chain;
  };

  const activeCategoryObj = categoryById.get(resolvedCategoryId);
  const activeChain = activeCategoryObj ? getAncestorChain(activeCategoryObj.category_id) : [];
  const activeParentFolder =
    activeChain[0] ?? (rootFolders.length === 1 ? rootFolders[0] : null);
  const activeLevel1Folder = activeChain[1] ?? null;
  const activeLevel2Folder = activeChain[2] ?? null;

  const activeSubfolders = activeParentFolder
    ? subfoldersByParent.get(activeParentFolder.category_id) ?? []
    : [];

  const activeTopicSubfolders = activeLevel1Folder
    ? subfoldersByParent.get(activeLevel1Folder.category_id) ?? []
    : [];

  const isUpTgtSegment =
    Boolean(activeParentFolder && activeParentFolder.category_name.toLowerCase().includes('up tgt')) ||
    Boolean(activeCategoryObj && activeCategoryObj.category_name.toLowerCase().includes('up tgt')) ||
    normalizeSegmentSlug(categoryFilter) === 'up-tgt';

  const upTgtFolderObj =
    rootFolders.find((c) => c.category_name.toLowerCase().includes('up tgt')) ?? null;
  const upTgtTestsCount = upTgtFolderObj?.test_count ?? 0;

  const formatCategorySelectLabel = (cat: (typeof allCategories)[number]) => {
    const chain = getAncestorChain(cat.category_id);
    return chain.length > 0 ? chain.map((c) => c.category_name).join(' › ') : cat.category_name;
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    typeFilter !== 'all' ||
    pricingFilter !== 'all' ||
    resolvedCategoryId !== 'all' ||
    subjectFilter !== 'all';

  function resetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter('all');
    setPricingFilter('all');
    setCategoryFilter('all');
    setSubjectFilter('all');
    setSort('latest');
    setPage(1);
  }

  useEffect(() => {
    if (!activeCategoryObj) return;
    const slug = normalizeSegmentSlug(activeCategoryObj.category_name);
    const breadcrumbPath = activeChain.map((c) => c.category_name).join(' › ');
    applyPageSeo({
      title: `${activeCategoryObj.category_name} – Physical Education India Mock Tests`,
      description:
        activeCategoryObj.description ||
        `Practice ${breadcrumbPath} bilingual Physical Education CBT mock tests in English and Hindi on The Physical Education India.`,
      path: `/mock-tests?segment=${slug}`,
    });
  }, [activeCategoryObj?.category_id, activeCategoryObj?.category_name, activeCategoryObj?.description]);

  const dynamicHeadingDesc = activeCategoryObj?.description
    ? activeCategoryObj.description
    : activeSubfolders.length > 0
      ? `Browse organized ${activeParentFolder?.category_name ?? 'Physical Education'} folders: ${activeSubfolders.map((s) => s.category_name).join(', ')}.`
      : 'Browse organized Physical Education exam folders, topic-wise tests, full mock tests, and practice sets.';

  return (
    <div className="space-y-6">
      <PageHeading
        eyebrow="Exam Folders & Subfolders"
        title={activeCategoryObj ? activeCategoryObj.category_name : 'Test Series'}
        description={dynamicHeadingDesc}
      />

      {/* Unified Single-Elevation Exam Folder & Subfolder Explorer */}
      {data && rootFolders.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_2px_10px_rgba(26,29,61,0.03)]">
          {/* Top-Level Folder Tabs Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  resolvedCategoryId === 'all'
                    ? 'bg-[#1A1D3D] text-white'
                    : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#FDF2FA] hover:text-[#8A1C7C]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>All Tests</span>
              </button>

              {rootFolders.map((folder) => {
                const active = activeChain[0]?.category_id === folder.category_id;
                const count = folder.test_count ?? 0;
                return (
                  <button
                    key={folder.category_id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(folder.category_id);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#8A1C7C] text-white'
                        : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#FDF2FA] hover:text-[#8A1C7C]'
                    }`}
                  >
                    {active ? (
                      <FolderOpen className="h-3.5 w-3.5" />
                    ) : (
                      <Folder className="h-3.5 w-3.5" />
                    )}
                    <span>{folder.category_name}</span>
                    {count > 0 && (
                      <span
                        className={`ml-0.5 text-[11px] tabular-nums ${
                          active ? 'text-white/85' : 'text-[#6B7280]'
                        }`}
                      >
                        ({count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeParentFolder && (
              <div className="flex items-center gap-2 text-[11.5px] font-medium text-[#5F6368]">
                <Award className="h-3.5 w-3.5 text-[#8A1C7C]" />
                <span>
                  {activeParentFolder.category_name} · +3 Correct / -1 Wrong
                </span>
              </div>
            )}
          </div>

          {/* Integrated Level-1 Subfolder Directory Row (No Nested Cards) */}
          {activeParentFolder && activeSubfolders.length > 0 && (
            <div
              className={`grid divide-y divide-[#EAECEF] border-t border-[#EAECEF] sm:divide-x sm:divide-y-0 ${
                activeSubfolders.length === 1
                  ? 'sm:grid-cols-1'
                  : activeSubfolders.length === 2
                    ? 'sm:grid-cols-2'
                    : activeSubfolders.length === 3
                      ? 'sm:grid-cols-3'
                      : 'sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {activeSubfolders.map((sub, idx) => {
                const subActive =
                  resolvedCategoryId === sub.category_id ||
                  activeLevel1Folder?.category_id === sub.category_id;
                const subCount = sub.test_count ?? 0;
                const nestedTopicCount = (subfoldersByParent.get(sub.category_id) ?? []).length;
                return (
                  <button
                    key={sub.category_id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(
                        resolvedCategoryId === sub.category_id
                          ? activeParentFolder.category_id
                          : sub.category_id
                      );
                      setPage(1);
                    }}
                    className={`group flex items-start justify-between gap-3 px-4 py-3.5 text-left transition cursor-pointer sm:px-5 ${
                      subActive
                        ? 'bg-[#FDF2FA]/85'
                        : 'bg-white hover:bg-[#FAFAFC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[11px] font-bold tabular-nums ${
                            subActive ? 'text-[#8A1C7C]' : 'text-[#9CA3AF]'
                          }`}
                        >
                          0{idx + 1}
                        </span>
                        <span
                          className={`truncate text-sm font-bold ${
                            subActive
                              ? 'text-[#8A1C7C]'
                              : 'text-[#1A1D3D] group-hover:text-[#8A1C7C]'
                          }`}
                        >
                          {sub.category_name}
                        </span>
                      </div>
                      {sub.description && (
                        <p className="mt-1 line-clamp-1 text-xs text-[#6B7280]">
                          {nestedTopicCount > 0
                            ? `${nestedTopicCount} organized topic folders · ${sub.description}`
                            : sub.description}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold tabular-nums ${
                        subActive ? 'text-[#8A1C7C]' : 'text-[#6B7280]'
                      }`}
                    >
                      {subCount} {subCount === 1 ? 'Test' : 'Tests'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Integrated Level-2 Topic Subfolders Strip (Shown when Topic Wise Test or a topic subfolder is selected) */}
          {activeLevel1Folder && activeTopicSubfolders.length > 0 && (
            <div className="border-t border-[#EAECEF] bg-[#FAFAFC] px-4 py-3.5 sm:px-5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#5F6368]">
                  <FolderOpen className="h-3.5 w-3.5 text-[#8A1C7C]" />
                  <span>{activeLevel1Folder.category_name} · Topic Subfolders</span>
                </div>
                {activeLevel2Folder && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter(activeLevel1Folder.category_id);
                      setPage(1);
                    }}
                    className="text-[11.5px] font-semibold text-[#8A1C7C] hover:underline cursor-pointer"
                  >
                    Show all {activeLevel1Folder.test_count ?? 0} topic tests
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter(activeLevel1Folder.category_id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    resolvedCategoryId === activeLevel1Folder.category_id
                      ? 'border-[#1A1D3D] bg-[#1A1D3D] text-white'
                      : 'border-[#E5E7EB] bg-white text-[#374151] hover:border-[#8A1C7C]/40 hover:text-[#8A1C7C]'
                  }`}
                >
                  <span>All Topics</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      resolvedCategoryId === activeLevel1Folder.category_id
                        ? 'text-white/80'
                        : 'text-[#6B7280]'
                    }`}
                  >
                    ({activeLevel1Folder.test_count ?? 0})
                  </span>
                </button>

                {activeTopicSubfolders.map((topicFolder) => {
                  const isTopicActive = resolvedCategoryId === topicFolder.category_id;
                  const topicCount = topicFolder.test_count ?? 0;
                  return (
                    <button
                      key={topicFolder.category_id}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(
                          isTopicActive
                            ? activeLevel1Folder.category_id
                            : topicFolder.category_id
                        );
                        setPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        isTopicActive
                          ? 'border-[#8A1C7C] bg-[#8A1C7C] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#374151] hover:border-[#8A1C7C]/40 hover:bg-[#FDF2FA]/60 hover:text-[#8A1C7C]'
                      }`}
                    >
                      {isTopicActive ? (
                        <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C]/75" />
                      )}
                      <span>{topicFolder.category_name}</span>
                      <span
                        className={`text-[11px] tabular-nums ${
                          isTopicActive ? 'text-white/85' : 'text-[#6B7280]'
                        }`}
                      >
                        ({topicCount})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Single Compact UP TGT All-Access Pass Banner */}
      {isUpTgtSegment && (() => {
        const offerPrice = data?.all_access_pass?.price_inr ?? 279;
        const offerMrp = Math.max(offerPrice, data?.all_access_pass?.mrp_inr ?? 999);
        const offerValidityDays = data?.all_access_pass?.validity_days ?? 365;
        const offerSavings = Math.max(0, offerMrp - offerPrice);
        const offerDiscountPct = offerMrp > 0 ? Math.round((offerSavings / offerMrp) * 100) : 72;
        const hasPassUnlocked = Boolean(data?.has_all_access_pass);

        async function handleUnlockAllUpTgt() {
          if (!user) {
            onNavigate('/login?next=%2Fmock-tests%3Fsegment%3Dup-tgt');
            return;
          }
          if (unlockingOffer) return;
          offerDoneRef.current = false;
          stopOfferPolling();
          setUnlockingOffer(true);
          setOfferError(null);
          setOfferMessage(null);

          try {
            const sdkLoaded = await loadCashfreeCheckoutScript();
            const CashfreeCtor = (window as CashfreeWindow).Cashfree;
            if (!sdkLoaded || !CashfreeCtor) {
              throw new Error('Unable to load Cashfree Checkout SDK. Please check your connection or use Subscriptions.');
            }

            const order = await studentApi.createPaymentOrder({
              scope: 'all_access',
              exam_id: null,
              coupon_code: null,
            });

            if (!order?.payment_session_id || !order?.cashfree_order_id) {
              throw new Error('Cashfree payment session could not be initialized. Please retry.');
            }

            let pollCount = 0;
            offerPollRef.current = window.setInterval(() => {
              pollCount += 1;
              if (offerDoneRef.current || pollCount > 120) {
                stopOfferPolling();
                return;
              }
              void studentApi.syncPayments(order.cashfree_order_id).then((res) => {
                if (res.has_all_access_pass || res.synced_count > 0) {
                  offerDoneRef.current = true;
                  stopOfferPolling();
                  setUnlockingOffer(false);
                  setOfferMessage('All UP TGT mock tests are now unlocked on your account!');
                  void loadTests();
                }
              }).catch(() => undefined);
            }, 3000);

            const cashfree = CashfreeCtor({ mode: order.cashfree_mode });
            const checkoutResult = await cashfree.checkout({
              paymentSessionId: order.payment_session_id,
              redirectTarget: '_modal',
            });

            if (offerDoneRef.current) return;
            stopOfferPolling();

            if (checkoutResult?.redirect) return;

            const syncRes = await studentApi.syncPayments(order.cashfree_order_id);
            if (syncRes.has_all_access_pass || syncRes.synced_count > 0) {
              offerDoneRef.current = true;
              setOfferMessage('All UP TGT mock tests are now unlocked on your account!');
              void loadTests();
            } else if (checkoutResult?.error?.message) {
              setOfferError(checkoutResult.error.message);
            }
            setUnlockingOffer(false);
          } catch (err) {
            stopOfferPolling();
            setUnlockingOffer(false);
            setOfferError(err instanceof Error ? err.message : 'Unable to start checkout.');
          }
        }

        return (
          <section
            aria-label="UP TGT All-Tests Offer"
            className="rounded-2xl bg-gradient-to-r from-[#1A1D3D] via-[#4C1566] to-[#8A1C7C] p-5 text-white shadow-xs sm:px-6 sm:py-5"
          >
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1.5 lg:max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#FACC15]">
                  <Tag className="h-3.5 w-3.5 shrink-0" />
                  <span>UP TGT All-Access Pass</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Save {offerDiscountPct}% vs ₹{offerMrp} MRP</span>
                </div>
                <h2 className="text-lg font-extrabold tracking-[-0.02em] text-white sm:text-xl">
                  Unlock all UP TGT tests in just ₹{offerPrice}
                </h2>
                <p className="text-xs leading-relaxed text-white/85">
                  Includes{' '}
                  {upTgtTestsCount > 0 ? `all ${upTgtTestsCount} live` : 'every upcoming'}{' '}
                  Topic Wise Test, Full Mock Test &amp; Practice Set (+3 / -1 scoring, English &amp; हिन्दी CBT,{' '}
                  <span className="tabular-nums">{offerValidityDays}-day</span> validity).
                </p>
              </div>

              {hasPassUnlocked ? (
                <div className="flex flex-wrap items-center gap-3 border-t border-white/15 pt-3.5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 shrink-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#86EFAC]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>All UP TGT Tests Unlocked</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/subscriptions')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25 whitespace-nowrap cursor-pointer"
                  >
                    View Active Pass
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-start gap-2 border-t border-white/15 pt-3.5 lg:items-end lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 shrink-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      {offerMrp > offerPrice && (
                        <span className="text-xs font-medium text-white/60 line-through">
                          ₹{offerMrp}
                        </span>
                      )}
                      <span className="text-2xl font-extrabold tracking-tight text-white">
                        ₹{offerPrice}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={unlockingOffer}
                      onClick={() => void handleUnlockAllUpTgt()}
                      className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#1A1D3D] shadow-xs transition hover:bg-[#FDE047] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CreditCard className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {unlockingOffer ? 'Opening Checkout…' : `Unlock All · ₹${offerPrice}`}
                      </span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(user ? '/subscriptions' : '/login?next=%2Fsubscriptions')
                    }
                    className="text-[11.5px] font-semibold text-white/80 hover:text-white hover:underline whitespace-nowrap cursor-pointer"
                  >
                    {user ? 'Have a coupon code? Redeem on Subscriptions →' : 'Sign in or apply coupon code →'}
                  </button>
                </div>
              )}
            </div>

            {offerMessage && (
              <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-[#86EFAC]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{offerMessage}</span>
              </div>
            )}
            {offerError && (
              <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-red-300/30 bg-red-950/40 px-3.5 py-2 text-xs font-medium text-[#FCA5A5]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{offerError}</span>
              </div>
            )}
          </section>
        );
      })()}

      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Type Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Formats' },
                { id: 'full_length', label: 'Full-Length' },
                { id: 'topic_wise', label: 'Topic-Wise' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.id);
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  typeFilter === tab.id
                    ? 'bg-[#8A1C7C] text-white'
                    : 'bg-[#F3F4F6] text-[#4B5563] hover:bg-[#FDF2FA] hover:text-[#8A1C7C]'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <span className="mx-1 hidden h-4 w-px bg-[#E5E7EB] sm:inline-block" aria-hidden="true" />

            {(
              [
                { id: 'all', label: 'All Pricing' },
                { id: 'free', label: 'Free Mocks' },
                { id: 'paid', label: 'Paid' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPricingFilter(opt.id);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  pricingFilter === opt.id
                    ? opt.id === 'free'
                      ? 'bg-[#15803D] text-white'
                      : 'bg-[#1A1D3D] text-white'
                    : 'bg-[#F3F4F6] text-[#4B5563] hover:bg-[#ECFDF5] hover:text-[#15803D]'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setFiltersOpenMobile((prev) => !prev)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] px-3 py-1.5 text-xs font-medium text-[#111318] lg:hidden"
            >
              <Filter className="h-3.5 w-3.5 text-[#2563EB]" />
              Filters
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-[290px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by test name or topic…"
              aria-label="Search test series"
              className="w-full rounded-full border border-[#E5E7EB] bg-[#F8F9FA] py-2 pl-9 pr-3.5 text-sm text-[#111318] outline-none transition focus:border-[#2563EB] focus:bg-white"
            />
          </div>
        </div>

        {/* Secondary Filters (Collapsible on Mobile) */}
        <div
          className={`mt-3.5 grid gap-3 border-t border-[#EAECEF] pt-3.5 sm:grid-cols-3 lg:grid-cols-4 ${
            filtersOpenMobile ? 'grid' : 'hidden lg:grid'
          }`}
        >
          <select
            aria-label="Filter by exam folder"
            value={resolvedCategoryId}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#111318] outline-none focus:border-[#2563EB]"
          >
            <option value="all">All Folders</option>
            {(data?.categories ?? []).map((cat) => (
              <option key={cat.category_id} value={cat.category_id}>
                {formatCategorySelectLabel(cat)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#111318] outline-none focus:border-[#2563EB]"
          >
            <option value="all">All PE Subjects</option>
            {(data?.subjects ?? []).map((sub) => (
              <option key={sub.subject_id} value={sub.subject_id}>
                {sub.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort tests"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'latest' | 'popular' | 'duration');
              setPage(1);
            }}
            className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#111318] outline-none focus:border-[#2563EB]"
          >
            <option value="latest">Sort: Latest Published</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="duration">Sort: Shortest Duration</option>
          </select>

          <div className="flex items-center justify-between gap-2 sm:col-span-3 lg:col-span-1 lg:justify-end">
            {data && (
              <span className="text-xs font-medium text-[#5F6368] tabular-nums">
                {data.total} {data.total === 1 ? 'test' : 'tests'} found
              </span>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] px-3 py-1 text-xs font-medium text-[#111318] hover:bg-[#F4F5F7]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <LoadingSkeleton cards={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadTests()} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title={
            activeCategoryObj && !debouncedSearch
              ? `${formatCategorySelectLabel(activeCategoryObj)} — Ready for Tests`
              : hasActiveFilters
                ? 'No matching tests found'
                : 'No published tests uploaded yet'
          }
          description={
            activeCategoryObj && !debouncedSearch
              ? `Tests uploaded into "${formatCategorySelectLabel(activeCategoryObj)}" via the Admin Panel will appear here immediately.`
              : hasActiveFilters
                ? 'Try clearing your search term or switching folder and subject filters.'
                : 'New UP TGT Topic Wise Tests, Full Mock Tests, and Practice Sets will appear here as soon as they are published.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
              >
                Show All Folders
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((test) => (
              <TestCard
                key={test.exam_id}
                test={test}
                onViewTest={(slug) => onNavigate(`/mock-tests/${slug}`)}
              />
            ))}
          </div>
          <Pagination
            page={data.page}
            totalPages={data.total_pages}
            onPageChange={(next) => {
              setPage(next);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. TEST DETAILS (/student/tests/:testId)
 * ============================================================================ */

export function StudentTestDetailPage({
  testId,
  user,
  onNavigate,
  onResumeAttempt,
  onOpenResultReview,
}: {
  testId: string;
  user: Profile | null;
  onNavigate: (path: string) => void;
  onResumeAttempt: (attemptId: string) => void;
  onOpenResultReview: (attemptId: string) => void;
}) {
  const [detail, setDetail] = useState<StudentTestDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getTestDetail(testId, forceRefresh);
      setDetail(payload);
      const slug = payload.test.slug || payload.test.exam_id;
      const canonicalPath = `/mock-tests/${slug}`;
      if (window.location.pathname !== canonicalPath) {
        window.history.replaceState({}, '', canonicalPath);
      }
      const isUpTgtExam = payload.test.category_name.toLowerCase().includes('up tgt');
      applyPageSeo({
        title: `${payload.test.exam_name} – The Physical Education`,
        description: `${payload.test.short_description} ${payload.test.question_count} questions, ${payload.test.duration_minutes} minutes, ${payload.test.language}.`.slice(
          0,
          160
        ),
        path: canonicalPath,
        ogImage: isUpTgtExam ? '/og-up-tgt.jpg' : '/og-cover.jpg',
        ogImageAlt: `${payload.test.exam_name} — ${payload.test.category_name} Bilingual CBT Mock Test`,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Mock Tests', path: '/mock-tests' },
          ...(isUpTgtExam ? [{ name: 'UP TGT Series', path: '/mock-tests?segment=up-tgt' }] : []),
          { name: payload.test.exam_name, path: canonicalPath },
        ],
        extraJsonLd: [
          buildExamCourseJsonLd({
            name: payload.test.exam_name,
            description: payload.test.short_description,
            slug,
            category: payload.test.category_name,
            questionCount: payload.test.question_count,
            durationMinutes: payload.test.duration_minutes,
            language: payload.test.language,
            isFree: payload.test.is_free_mock,
            priceInr: payload.test.price_inr,
          }),
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This test could not be found.');
    } finally {
      setLoading(false);
    }
  }, [testId, user?.user_id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return <LoadingSkeleton cards={2} />;
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('/mock-tests')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Mock Tests
        </button>
        <ErrorState
          message={error || 'This test is currently unavailable or unpublished.'}
          onRetry={() => void loadDetail()}
        />
      </div>
    );
  }

  const { test, eligibility, eligibility_message } = detail;

  const eligibilityBannerTone =
    eligibility === 'available' || eligibility === 'in_progress'
      ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
      : eligibility === 'login_required'
        ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
        : eligibility === 'payment_required'
          ? 'border-[#F3D1EC] bg-[#FDF2FA] text-[#8A1C7C]'
          : eligibility === 'not_yet_available'
            ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
            : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]';

  const accessBadgeLabel = !test.is_paid
    ? 'Free Mock Test'
    : detail.has_access
      ? detail.access_source === 'all_access_pass'
        ? 'Unlocked via All-Access Pass'
        : detail.access_source === 'coupon'
          ? 'Unlocked via Coupon'
          : detail.access_source === 'admin_grant'
            ? 'Unlocked by Admin'
            : detail.access_source === 'admin'
              ? 'Admin Access'
              : 'Unlocked · Purchased'
      : `Premium · ₹${test.price_inr}`;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/mock-tests')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Mock Tests
      </button>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Details */}
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-7">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#5F6368]">
              <span
                className={`font-semibold ${
                  !test.is_paid || detail.has_access ? 'text-[#15803D]' : 'text-[#8A1C7C]'
                }`}
              >
                {accessBadgeLabel}
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="font-semibold text-[#2563EB]">
                {test.test_type === 'full_length' ? 'Full-Length Mock' : 'Topic-Wise Test'}
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span>{test.category_name}</span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span>{test.language}</span>
            </div>

            <h1 className="mt-3 text-2xl font-medium tracking-[-0.03em] text-[#111318] sm:text-3xl">
              {test.exam_name}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5F6368]">{test.short_description}</p>

            {/* Key Specs */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#EAECEF] bg-[#F8F9FA] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#5F6368]">
                  <HelpCircle className="h-3.5 w-3.5 text-[#2563EB]" />
                  Questions
                </div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#111318]">
                  {test.question_count}
                </div>
              </div>
              <div className="rounded-xl border border-[#EAECEF] bg-[#F8F9FA] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#5F6368]">
                  <Clock className="h-3.5 w-3.5 text-[#4B5563]" />
                  Duration
                </div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#111318]">
                  {test.duration_minutes}m
                </div>
              </div>
              <div className="rounded-xl border border-[#EAECEF] bg-[#F8F9FA] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#5F6368]">
                  <Award className="h-3.5 w-3.5 text-[#2563EB]" />
                  Total Marks
                </div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#111318]">
                  {test.total_marks}
                </div>
              </div>
              <div className="rounded-xl border border-[#EAECEF] bg-[#F8F9FA] p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#5F6368]">
                  <Layers className="h-3.5 w-3.5 text-[#4B5563]" />
                  Sections
                </div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-[#111318]">
                  {test.section_count}
                </div>
              </div>
            </div>

            {/* Marking Scheme & Sections */}
            <div className="mt-6 grid gap-5 border-t border-[#EAECEF] pt-6 sm:grid-cols-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111318]">Marking Scheme</h2>
                <ul className="mt-3 space-y-2 text-xs text-[#4B5563]">
                  <li className="flex justify-between rounded-lg bg-[#F8F9FA] px-3 py-2">
                    <span>Correct Answer</span>
                    <strong className="font-semibold text-[#15803D] tabular-nums">+{test.default_marks} mark(s)</strong>
                  </li>
                  <li className="flex justify-between rounded-lg bg-[#F8F9FA] px-3 py-2">
                    <span>Incorrect Answer</span>
                    <strong className="font-semibold text-[#B91C1C] tabular-nums">-{test.negative_marks} mark(s)</strong>
                  </li>
                  <li className="flex justify-between rounded-lg bg-[#F8F9FA] px-3 py-2">
                    <span>Unanswered</span>
                    <strong className="font-semibold text-[#111318] tabular-nums">{test.unanswered_score} mark(s)</strong>
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-[#111318]">Subject &amp; Section Coverage</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {test.sections.map((sec) => (
                    <span
                      key={sec.section_id}
                      className="rounded-lg border border-[#EAECEF] bg-[#F8F9FA] px-3 py-1.5 text-xs font-medium text-[#111318]"
                    >
                      {sec.section_order}. {sec.section_name}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Instructions Preview */}
            <div className="mt-6 border-t border-[#EAECEF] pt-6">
              <h2 className="text-sm font-semibold text-[#111318]">Instructions Summary</h2>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#4B5563]">
                {test.instructions
                  .split(/\n+/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                      <span>{line}</span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Sticky Eligibility & Action Card */}
        <div className="lg:col-span-4">
          <div className="sticky top-[88px] rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <h2 className="text-base font-semibold text-[#111318]">Attempt Eligibility</h2>

            <div className={`mt-4 rounded-xl border p-3.5 text-xs font-medium ${eligibilityBannerTone}`}>
              {eligibility_message}
            </div>

            <div className="mt-5 space-y-3 text-xs text-[#4B5563]">
              <div className="flex items-center justify-between">
                <span>Allowed Attempts</span>
                <strong className="font-semibold text-[#111318]">
                  {test.attempt_limit !== null ? test.attempt_limit : 'Unlimited'}
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Pause Policy</span>
                <strong className="font-semibold text-[#111318]">
                  {test.pause_allowed ? 'Pause Allowed (up to 3)' : 'Strict Timed (No Pause)'}
                </strong>
              </div>
              {user && (
                <div className="flex items-center justify-between">
                  <span>Your Attempts Used</span>
                  <strong className="font-semibold text-[#111318] tabular-nums">{detail.student_attempts_used}</strong>
                </div>
              )}
              {(test.start_time || test.end_time) && (
                <div className="rounded-xl border border-[#EAECEF] bg-[#F8F9FA] p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-[#111318]">
                    <CalendarClock className="h-3.5 w-3.5 text-[#2563EB]" />
                    Availability Window
                  </div>
                  {test.start_time && (
                    <div className="mt-1 text-[11px] text-[#5F6368]">
                      Opens: {new Date(test.start_time).toLocaleString()}
                    </div>
                  )}
                  {test.end_time && (
                    <div className="mt-0.5 text-[11px] text-[#5F6368]">
                      Closes: {new Date(test.end_time).toLocaleString()}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              {(eligibility === 'payment_required' || (eligibility === 'login_required' && test.is_paid)) && (
                <PremiumUnlockPanel
                  test={test}
                  allAccessPass={detail.all_access_pass}
                  paymentsConfigured={detail.payments_configured}
                  user={user}
                  onNavigate={onNavigate}
                  onUnlocked={() => void loadDetail(true)}
                />
              )}

              {eligibility === 'login_required' && !test.is_paid && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      `/login?next=${encodeURIComponent(`/mock-tests/${test.slug || test.exam_id}`)}`
                    )
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463]"
                >
                  <Lock className="h-4 w-4" />
                  Sign In to Start Test
                </button>
              )}

              {eligibility === 'in_progress' && detail.active_attempt_id && (
                <button
                  type="button"
                  onClick={() => onResumeAttempt(detail.active_attempt_id!)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463]"
                >
                  <Play className="h-4 w-4" />
                  Continue Active Attempt
                </button>
              )}

              {eligibility === 'available' && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(`/mock-tests/${test.slug || test.exam_id}/instructions`)
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463]"
                >
                  Proceed to Instructions
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}

              {(eligibility === 'limit_reached' ||
                eligibility === 'expired' ||
                eligibility === 'not_yet_available') && (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-full bg-[#F4F5F7] px-4 py-3 text-sm font-medium text-[#6B7280]"
                >
                  {eligibility === 'limit_reached'
                    ? 'Attempt Limit Reached'
                    : eligibility === 'not_yet_available'
                      ? 'Not Yet Open'
                      : 'Window Expired'}
                </button>
              )}

              {detail.latest_submitted_attempt_id && (
                <button
                  type="button"
                  onClick={() => onOpenResultReview(detail.latest_submitted_attempt_id!)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-medium text-[#111318] transition hover:bg-[#F4F5F7]"
                >
                  View Previous Attempt Result
                </button>
              )}
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-xl bg-[#F8F9FA] p-3 text-[11px] leading-relaxed text-[#5F6368]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
              <span>
                Answer keys are securely withheld on the server during testing and verified after submission.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. EXAM INSTRUCTIONS & SECURE ATTEMPT-START HANDOFF
 *    (/student/tests/:testId/instructions)
 * ============================================================================ */

export function StudentExamInstructionsPage({
  testId,
  user,
  onNavigate,
  onAttemptStarted,
}: {
  testId: string;
  user?: Profile | null;
  onNavigate: (path: string) => void;
  onAttemptStarted: (attemptId: string, session: AttemptSessionPayload) => void;
}) {
  const [detail, setDetail] = useState<StudentTestDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const loadDetail = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await studentApi.getTestDetail(testId, forceRefresh);
      setDetail(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load exam instructions.');
    } finally {
      setLoading(false);
    }
  }, [testId, user?.user_id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleStartExam() {
    if (!agreed || starting) return;
    setStarting(true);
    setStartError(null);
    try {
      const res = await studentApi.startTestAttempt(testId);
      onAttemptStarted(res.attempt_id, res.session);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Unable to start examination.');
      setStarting(false);
    }
  }

  if (loading) {
    return <LoadingSkeleton cards={1} />;
  }

  if (error || !detail) {
    return (
      <ErrorState
        message={error || 'Exam instructions could not be loaded.'}
        onRetry={() => void loadDetail()}
      />
    );
  }

  const { test, eligibility, eligibility_message } = detail;
  const canStart = eligibility === 'available' || eligibility === 'in_progress';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <button
        type="button"
        onClick={() => onNavigate(`/mock-tests/${test.slug || test.exam_id}`)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Test Details
      </button>

      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECEF] pb-5">
          <div>
            <StatusBadge tone="purple">Exam Instructions</StatusBadge>
            <h1 className="mt-2.5 text-2xl font-medium tracking-[-0.03em] text-[#111318]">
              {test.exam_name}
            </h1>
            <p className="mt-1 text-xs text-[#5F6368]">{test.category_name}</p>
          </div>
          <div className="rounded-xl border border-[#EAECEF] bg-[#F8F9FA] px-4 py-2.5 text-right">
            <div className="text-[11px] font-medium text-[#5F6368]">Duration</div>
            <div className="text-lg font-semibold text-[#111318] tabular-nums">
              {test.duration_minutes} mins
            </div>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <div className="text-[11px] text-[#5F6368]">Questions</div>
            <div className="text-base font-semibold text-[#111318] tabular-nums">
              {test.question_count}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <div className="text-[11px] text-[#5F6368]">Total Marks</div>
            <div className="text-base font-semibold text-[#111318] tabular-nums">
              {test.total_marks}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <div className="text-[11px] text-[#5F6368]">Correct Answer</div>
            <div className="text-base font-semibold text-[#15803D] tabular-nums">
              +{test.default_marks}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <div className="text-[11px] text-[#5F6368]">Negative Marking</div>
            <div className="text-base font-semibold text-[#B91C1C] tabular-nums">
              -{test.negative_marks}
            </div>
          </div>
        </div>

        {/* Structured Rules */}
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="rounded-xl border border-[#EAECEF] p-4">
            <h2 className="text-sm font-semibold text-[#111318]">Navigation &amp; Answer Rules</h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4B5563]">
              <li>Switch freely between sections and questions using the question palette.</li>
              <li>Use <strong>Save &amp; Next</strong> to save your response and move forward.</li>
              <li>Use <strong>Mark for Review</strong> to flag questions you want to revisit.</li>
              <li>Use <strong>Clear Response</strong> to unselect a chosen option before submission.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#EAECEF] p-4">
            <h2 className="text-sm font-semibold text-[#111318]">Timer &amp; Submission Behavior</h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4B5563]">
              <li>The countdown timer is controlled by the server once your attempt begins.</li>
              <li>
                {test.pause_allowed
                  ? 'Pause & Resume is enabled on this mock (up to 3 server-recorded pauses). Questions are hidden while paused.'
                  : 'Strict exam timing is active — pause is disabled for this test.'}
              </li>
              <li>Your responses are autosaved continuously and recover safely after refresh.</li>
              <li>The exam submits automatically when the server timer reaches 00:00:00.</li>
            </ul>
          </div>
        </div>

        {/* Test-Specific Instructions */}
        <div className="mt-5 rounded-xl border border-[#EAECEF] bg-[#F8F9FA] p-4">
          <h2 className="text-sm font-semibold text-[#111318]">Specific Examination Guidelines</h2>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-[#4B5563]">
            {test.instructions
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line, i) => (
                <li key={i}>{line}</li>
              ))}
          </ol>
        </div>

        {/* Important Warnings */}
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs leading-relaxed text-[#92400E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
          <div>
            <strong>Important:</strong> Ensure a stable internet connection before beginning. Once submitted, an attempt is locked and cannot be edited.
          </div>
        </div>

        {!canStart && (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs font-medium text-[#991B1B]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{eligibility_message}</span>
            </div>

            {eligibility === 'payment_required' && (
              <div className="rounded-2xl border border-[#F3D1EC] bg-white p-5">
                <PremiumUnlockPanel
                  test={test}
                  allAccessPass={detail.all_access_pass}
                  paymentsConfigured={detail.payments_configured}
                  user={user ?? null}
                  onNavigate={onNavigate}
                  onUnlocked={() => void loadDetail(true)}
                />
              </div>
            )}
          </div>
        )}

        {startError && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs font-medium text-[#991B1B]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{startError}</span>
          </div>
        )}

        {/* Confirmation Checkbox & Start CTA */}
        <div className="mt-6 border-t border-[#EAECEF] pt-6">
          <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#111318]">
            <input
              type="checkbox"
              checked={agreed}
              disabled={!canStart || starting}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#111318]"
            />
            <span className="font-medium">
              I have read and understood all exam instructions, marking rules, and timer behavior, and I am ready to begin this examination.
            </span>
          </label>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate(`/mock-tests/${test.slug || test.exam_id}`)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-5 py-2.5 text-sm font-semibold text-[#4B5563] hover:bg-[#F7F8FC]"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!agreed || !canStart || starting}
              onClick={() => void handleStartExam()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#6E1463] disabled:opacity-45"
            >
              <Play className="h-4 w-4" />
              {starting
                ? 'Preparing secure exam session…'
                : eligibility === 'in_progress'
                  ? 'Resume Examination'
                  : 'Start Examination'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
