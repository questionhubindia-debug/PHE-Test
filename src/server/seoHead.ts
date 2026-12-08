import type { Request } from 'express';
import {
  buildBreadcrumbJsonLd,
  buildExamCourseJsonLd,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  DEFAULT_KEYWORDS,
  HOME_FAQS,
  PE_INDIA_FAQS,
  ROUTE_SEO,
  SITE_DOMAIN,
  SITE_NAME,
  type PageSeoConfig,
} from '../lib/seo.ts';
import type { ExamCatalogItem } from '../types/database.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { getAppOrigin } from './authMiddleware.ts';
import { getOrSetCached } from './cache.ts';
import { cbtStore } from './store.ts';
import { toExamSlug } from './studentRoutes.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

export function resolvePublicSeoOrigin(req: Request): string {
  const explicit = (process.env.SITE_URL || '').trim();
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return explicit.replace(/\/+$/, '');
  }
  const detected = getAppOrigin(req);
  if (detected && !/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(detected)) {
    return detected.replace(/\/+$/, '');
  }
  return SITE_DOMAIN;
}

export function isHtmlPageRequest(req: Request): boolean {
  if (req.method !== 'GET') return false;
  const p = req.path || '/';
  if (
    p.startsWith('/api/') ||
    p.startsWith('/assets/') ||
    p.startsWith('/src/') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules/') ||
    p === '/auth/callback' ||
    p === '/auth/callback/'
  ) {
    return false;
  }
  const lastSegment = p.split('/').pop() || '';
  if (lastSegment.includes('.')) {
    return false;
  }
  const accept = String(req.headers.accept || '*/*').toLowerCase();
  return accept.includes('text/html') || accept.includes('*/*');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/<\//g, '<\\/');
}

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

function getLegacyRedirectPath(rawPath: string, originalUrl: string): string | null {
  const qIndex = originalUrl.indexOf('?');
  const qs = qIndex >= 0 ? originalUrl.slice(qIndex) : '';
  if (rawPath === '/student') return `/dashboard${qs}`;
  if (rawPath === '/student/tests') return `/mock-tests${qs}`;
  if (rawPath === '/student/practice') return `/practice-questions${qs}`;
  if (rawPath === '/student/results') return `/results${qs}`;
  if (rawPath === '/student/subscriptions') return `/subscriptions${qs}`;
  if (rawPath === '/student/profile') return `/profile${qs}`;
  if (rawPath === '/student/feedback') return `/feedback${qs}`;
  if (rawPath === '/refer-and-earn') return `/refer${qs}`;

  const legacyInstr = rawPath.match(/^\/student\/tests\/([^/]+)\/instructions$/);
  if (legacyInstr) return `/mock-tests/${encodeURIComponent(decodeURIComponent(legacyInstr[1]))}/instructions${qs}`;

  const legacyDetail = rawPath.match(/^\/student\/tests\/([^/]+)$/);
  if (legacyDetail) return `/mock-tests/${encodeURIComponent(decodeURIComponent(legacyDetail[1]))}${qs}`;

  const legacyExam = rawPath.match(/^\/student\/exam\/([^/]+)$/);
  if (legacyExam) return `/exam/${encodeURIComponent(decodeURIComponent(legacyExam[1]))}${qs}`;

  return null;
}

async function listPublishedExamsSafe(): Promise<ExamCatalogItem[]> {
  try {
    await adminPhase3Store.ensureHydrated();
    const exams = isSupabaseConfigured()
      ? await supabaseStore.listExams(false)
      : cbtStore.listExams(false);
    return exams.filter((e) => e.is_published);
  } catch {
    return cbtStore.listExams(false).filter((e) => e.is_published);
  }
}

async function lookupExamForSeo(idOrSlug: string): Promise<ExamCatalogItem | undefined> {
  const needle = idOrSlug.trim().toLowerCase();
  if (!needle) return undefined;
  const exams = await listPublishedExamsSafe();
  return (
    exams.find((e) => e.exam_id.toLowerCase() === needle) ??
    exams.find((e) => toExamSlug(e.exam_name) === needle)
  );
}

const CRAWLER_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|adsbot|google-inspectiontool|chrome-lighthouse|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|pinterest|slackbot|discordbot|applebot|duckduckbot|yandex|baiduspider|bingpreview|semrush|ahrefs/i;

export function isCrawlerRequest(req: Request): boolean {
  const ua = String(req.headers['user-agent'] || '');
  return CRAWLER_UA_RE.test(ua);
}

const BROWSER_BOOT_SHELL_HTML = `<style>@keyframes tpeBootSpin{to{transform:rotate(360deg)}}</style><div style="min-height:100vh;display:flex;flex-direction:column;background:#F7F8FC;color:#1A1D3D;font-family:'Plus Jakarta Sans','DM Sans',system-ui,-apple-system,sans-serif"><div style="height:64px;background:#FFFFFF;border-bottom:1px solid #EAECEF;display:flex;align-items:center;padding:0 24px"><div style="max-width:1280px;width:100%;margin:0 auto;display:flex;align-items:center;gap:10px"><div style="width:36px;height:36px;border-radius:10px;background:#8A1C7C;color:#FFFFFF;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;letter-spacing:-0.02em">PE</div><div style="font-weight:800;font-size:16px;letter-spacing:-0.02em;color:#1A1D3D">The Physical Education</div></div></div><div style="flex:1;display:flex;align-items:center;justify-content:center;padding:32px"><div style="width:30px;height:30px;border-radius:9999px;border:3px solid #E5E7EB;border-top-color:#8A1C7C;animation:tpeBootSpin 0.7s linear infinite" aria-label="Loading"></div></div></div>`;

export interface ResolvedServerSeo {
  statusCode: number;
  redirectTo?: string;
  config: PageSeoConfig;
  origin: string;
  initialBodyHtml?: string;
  isCrawler?: boolean;
}

function renderSemanticFallback(params: {
  h1: string;
  lead: string;
  sections?: Array<{ h2: string; text: string }>;
  links?: Array<{ href: string; label: string }>;
  faqs?: Array<{ q: string; a: string }>;
}): string {
  const sectionsHtml = (params.sections ?? [])
    .map(
      (s) =>
        `<section><h2>${escapeHtmlText(s.h2)}</h2><p>${escapeHtmlText(s.text)}</p></section>`
    )
    .join('');

  const linksHtml =
    params.links && params.links.length > 0
      ? `<nav aria-label="Primary Physical Education India Links"><ul>${params.links
          .map(
            (l) =>
              `<li><a href="${escapeHtmlAttr(l.href)}">${escapeHtmlText(l.label)}</a></li>`
          )
          .join('')}</ul></nav>`
      : '';

  const faqsHtml =
    params.faqs && params.faqs.length > 0
      ? `<section><h2>Frequently Asked Questions</h2>${params.faqs
          .map(
            (f) =>
              `<article><h3>${escapeHtmlText(f.q)}</h3><p>${escapeHtmlText(f.a)}</p></article>`
          )
          .join('')}</section>`
      : '';

  return `<main style="max-width:960px;margin:0 auto;padding:32px 20px;font-family:system-ui,sans-serif;color:#111827"><h1>${escapeHtmlText(params.h1)}</h1><p>${escapeHtmlText(params.lead)}</p>${sectionsHtml}${linksHtml}${faqsHtml}</main>`;
}

const CORE_NAV_LINKS = [
  { href: '/physical-education-india', label: 'Physical Education in India — Complete Guide' },
  { href: '/mock-tests', label: 'Physical Education Mock Tests India' },
  { href: '/pricing', label: 'Pricing & Exam Passes — UP TGT & All Exam Test Pass' },
  { href: '/refer', label: 'Refer & Earn Coins — Unlock Free Physical Education Pass' },
  { href: '/daily-challenge', label: 'Daily Physical Education Questions Challenge (10 Free / 20 Paid)' },
  { href: '/leaderboard', label: 'Weekly Physical Education Leaderboard' },
  { href: '/mock-tests?segment=up-tgt', label: 'UP TGT Physical Education Test Series (+3 / -1)' },
  { href: '/mock-tests?segment=topic-wise-test', label: 'UP TGT Topic Wise Physical Education Tests' },
  { href: '/mock-tests?segment=full-mock-test', label: 'UP TGT Full Mock Tests Physical Education' },
  { href: '/mock-tests?segment=practice-set', label: 'UP TGT Physical Education Practice Sets' },
  { href: '/physical-education-exams', label: 'Physical Education Competitive Exams & Syllabus India' },
  { href: '/practice-questions', label: 'Physical Education Bilingual Practice MCQs' },
  { href: '/about-us', label: 'About The Physical Education India & Founder Khilesh Sethiya' },
];

async function listVisibleCategoriesSafe() {
  try {
    await adminPhase3Store.ensureHydrated();
    const raw = isSupabaseConfigured()
      ? await supabaseStore.listCategories()
      : cbtStore.listCategories();
    return adminPhase3Store.filterVisibleCategories(adminPhase3Store.enrichCategories(raw));
  } catch {
    return adminPhase3Store.filterVisibleCategories(
      adminPhase3Store.enrichCategories(cbtStore.listCategories())
    );
  }
}

function toFolderSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function resolveServerSeo(req: Request): Promise<ResolvedServerSeo> {
  const origin = resolvePublicSeoOrigin(req);
  const rawPath = normalizePath(req.path || '/');
  const isCrawler = isCrawlerRequest(req);

  const legacyRedirect = getLegacyRedirectPath(rawPath, req.originalUrl || req.url);
  if (legacyRedirect) {
    return {
      statusCode: 301,
      redirectTo: legacyRedirect,
      config: ROUTE_SEO.home,
      origin,
    };
  }

  if (rawPath === '/') {
    if (!isCrawler) {
      return {
        statusCode: 200,
        config: ROUTE_SEO.home,
        origin,
        isCrawler: false,
      };
    }
    return getOrSetCached(`seo:home:${origin}`, 60_000, async () => {
      const [publishedExams, visibleFolders] = await Promise.all([
        listPublishedExamsSafe(),
        listVisibleCategoriesSafe(),
      ]);
      const visibleFolderIds = new Set(visibleFolders.map((c) => c.category_id));
      const visibleExams = publishedExams.filter((e) => visibleFolderIds.has(e.category_id));
      const liveFolderLinks = visibleFolders.slice(0, 12).map((f) => ({
        href: `/mock-tests?segment=${toFolderSlug(f.category_name)}`,
        label: `${f.category_name} — Physical Education Mock Tests`,
      }));
      const topLinks = [
        { href: '/physical-education-india', label: 'Physical Education in India — Complete Guide' },
        { href: '/mock-tests', label: 'Physical Education Mock Tests India' },
        ...liveFolderLinks,
        { href: '/physical-education-exams', label: 'Physical Education Competitive Exams & Syllabus India' },
        { href: '/practice-questions', label: 'Physical Education Bilingual Practice MCQs' },
        { href: '/about-us', label: 'About The Physical Education India & Founder Khilesh Sethiya' },
        ...visibleExams.slice(0, 12).map((e) => ({
          href: `/mock-tests/${toExamSlug(e.exam_name)}`,
          label: `${e.exam_name} (${e.question_count} Bilingual MCQs)`,
        })),
      ];
      const itemListJsonLd: Record<string, unknown> = {
        '@type': 'ItemList',
        name: 'Physical Education India Featured CBT Mock Tests',
        numberOfItems: Math.min(12, visibleExams.length),
        itemListElement: visibleExams.slice(0, 12).map((e, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: e.exam_name,
          url: `${origin}/mock-tests/${toExamSlug(e.exam_name)}`,
        })),
      };
      return {
        statusCode: 200,
        config: {
          ...ROUTE_SEO.home,
          extraJsonLd: [...(ROUTE_SEO.home.extraJsonLd ?? []), itemListJsonLd],
        },
        origin,
        isCrawler: true,
        initialBodyHtml: renderSemanticFallback({
          h1: 'Physical Education India – Real CBT Mock Test Series for UP TGT, UGC NET, KVS, NVS & B.P.Ed.',
          lead: 'The Physical Education (thephysicaleducation.in) is India’s first dedicated Physical Education Computer-Based Test (CBT) platform featuring bilingual mock tests and 2,260+ verified MCQs in English and Hindi.',
          sections: [
            {
              h2: 'Structured Physical Education Exam Folders (+3 / -1 Pattern)',
              text: `Prepare systematically across ${visibleFolders.map((f) => f.category_name).join(', ')}.`,
            },
            {
              h2: 'All-India Physical Education Competitive Exam Preparation',
              text: 'Built by UGC NET qualified educator Khilesh Sethiya (B.P.Ed., M.P.Ed., Ph.D. Scholar) for UP TGT, UP PGT, LT Grade, NTA UGC NET Paper 2, State SET, KVS TGT, NVS PGT, DSSSB PET, EMRS, RPSC PTI, HTET, and B.P.Ed./M.P.Ed./CUET PG entrances across India.',
            },
          ],
          links: topLinks,
          faqs: HOME_FAQS,
        }),
      };
    });
  }

  if (rawPath === '/physical-education-india') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.physical_education_india,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'Physical Education in India – History, Courses, Top Institutes, Government Exams & Careers',
        lead: 'The definitive guide to Physical Education India covering NCTE-recognized B.P.Ed. & M.P.Ed. degrees, premier institutes (LNIPE Gwalior, NSNIS Patiala, SAI, YMCA Chennai, IGIPESS), and all central and state recruitment exams.',
        sections: [
          {
            h2: 'Evolution & Premier Institutions of Physical Education in India',
            text: 'From YMCA College of Physical Education Chennai (1920) and HVPM Amravati to LNIPE Gwalior (1957), NSNIS Patiala (1961), and Sports Authority of India (SAI, 1984), India has built a nationally recognized sports science and physical education ecosystem.',
          },
          {
            h2: 'Degrees, Teacher Eligibility & Government Jobs in Physical Education India',
            text: 'Explore D.P.Ed., B.P.E.S., B.P.Ed., M.P.Ed., and Ph.D. pathways leading to government roles via UP TGT/PGT, UP LT Grade, KVS TGT, NVS PGT, DSSSB PET, EMRS, RPSC Rajasthan PTI, HTET, and NTA UGC NET Assistant Professor.',
          },
        ],
        links: CORE_NAV_LINKS,
        faqs: PE_INDIA_FAQS,
      }),
    };
  }

  if (rawPath === '/pricing') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.pricing,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'Simple, Transparent Plans for Physical Education Aspirants',
        lead: 'Compare Free Starter (₹0), UP TGT Complete Pass (₹279), and All Exam Test Pass (₹499). Every paid pass unlocks 20 Daily Challenge questions/day and full bilingual CBT mock test series.',
        sections: [
          {
            h2: '1. UP TGT Complete Pass vs 2. All Exam Test Pass',
            text: 'Unlock all 39+ live UP TGT tests (Topic Wise Tests, Full Mock Tests, Practice Sets) or upgrade to the All Exam Test Pass for UP TGT plus upcoming UP PGT, LT Grade, UGC NET Paper 2, KVS, NVS, DSSSB, EMRS, and B.P.Ed./M.P.Ed. series.',
          },
          {
            h2: 'Daily 10 vs 20 Questions Challenge & Weekly Leaderboard',
            text: 'Free members attempt 10 curated bilingual Physical Education questions daily; Paid Pass holders unlock 20 questions/day for double practice and double Weekly Leaderboard points.',
          },
        ],
        links: CORE_NAV_LINKS,
      }),
    };
  }

  if (rawPath === '/refer') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.refer,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'Refer & Earn Coins — Unlock Free Physical Education Exam Passes',
        lead: 'Share your referral link with B.P.Ed., M.P.Ed., UP TGT, UGC NET, KVS, NVS, and DSSSB aspirants. Earn +10 Coins on friend signups and up to +125 Coins when friends buy a subscription (1 Coin = ₹1).',
        sections: [
          {
            h2: 'Two-Stage Coin Rewards',
            text: 'Stage 1 rewards +10 Coins to you and +10 Welcome Coins to your friend on signup. Stage 2 rewards +80 Coins for UP TGT Pass purchases and +125 Coins for All Exam Pass purchases.',
          },
          {
            h2: 'Redeem Coins for a 100% Free Pass',
            text: 'Use 279 Coins to unlock the UP TGT Complete Pass free, 499 Coins for the All Exam Test Pass free, or apply partial coins for instant rupee savings at checkout.',
          },
        ],
        links: CORE_NAV_LINKS,
      }),
    };
  }

  if (rawPath === '/daily-challenge') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.daily_challenge,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'Daily Physical Education Questions Challenge (10 Free / 20 Paid)',
        lead: 'Attempt freshly curated bilingual Physical Education MCQs every day in English and Hindi, build your daily streak, and earn points for the Weekly Leaderboard.',
        links: CORE_NAV_LINKS,
      }),
    };
  }

  if (rawPath === '/leaderboard') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.leaderboard,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'Weekly Physical Education Leaderboard',
        lead: 'Live Monday–Sunday IST standings across Physical Education aspirants nationwide, tracking weekly points, accuracy, and daily streaks.',
        links: CORE_NAV_LINKS,
      }),
    };
  }

  if (rawPath === '/mock-tests') {
    const segment = typeof req.query.segment === 'string' ? req.query.segment.trim().toLowerCase() : '';
    if (!isCrawler) {
      let cfg: PageSeoConfig = ROUTE_SEO.mock_tests;
      if (segment === 'up-tgt') cfg = ROUTE_SEO.up_tgt_segment;
      else if (segment === 'topic-wise-test') cfg = ROUTE_SEO.topic_wise_segment;
      else if (segment === 'full-mock-test') cfg = ROUTE_SEO.full_mock_segment;
      else if (segment === 'practice-set') cfg = ROUTE_SEO.practice_set_segment;
      else if (segment === 'mock-tests') cfg = ROUTE_SEO.mock_tests_segment;
      return {
        statusCode: 200,
        config: cfg,
        origin,
        isCrawler: false,
      };
    }

    return getOrSetCached(`seo:mock_tests:${segment}:${origin}`, 60_000, async () => {
      const [publishedExams, visibleFolders] = await Promise.all([
        listPublishedExamsSafe(),
        listVisibleCategoriesSafe(),
      ]);
      const visibleFolderIds = new Set(visibleFolders.map((c) => c.category_id));
      let filteredExams = publishedExams.filter((e) => visibleFolderIds.has(e.category_id));
      const matchedFolder = segment
        ? visibleFolders.find(
            (f) =>
              f.category_id.toLowerCase() === segment ||
              toFolderSlug(f.category_name) === toFolderSlug(segment)
          )
        : undefined;

      if (matchedFolder) {
        const allowedIds = adminPhase3Store.getCategoryFilterIds(
          matchedFolder.category_id,
          visibleFolders
        );
        filteredExams = filteredExams.filter((e) => allowedIds.has(e.category_id));
      }

      let cfg: PageSeoConfig = ROUTE_SEO.mock_tests;
      if (segment === 'up-tgt') cfg = ROUTE_SEO.up_tgt_segment;
      else if (segment === 'topic-wise-test') cfg = ROUTE_SEO.topic_wise_segment;
      else if (segment === 'full-mock-test') cfg = ROUTE_SEO.full_mock_segment;
      else if (segment === 'practice-set') cfg = ROUTE_SEO.practice_set_segment;
      else if (segment === 'mock-tests') cfg = ROUTE_SEO.mock_tests_segment;
      else if (matchedFolder) {
        const slug = toFolderSlug(matchedFolder.category_name);
        cfg = {
          title: `${matchedFolder.category_name} – Physical Education India Bilingual Mock Tests`,
          description:
            matchedFolder.description ||
            `Practice ${matchedFolder.category_name} bilingual Physical Education CBT mock tests in English and Hindi on The Physical Education India.`,
          path: `/mock-tests?segment=${slug}`,
          keywords: `${matchedFolder.category_name} Physical Education MCQs, Physical Education India mock test, UP TGT Physical Education ${matchedFolder.category_name}, bilingual CBT test`,
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Mock Tests', path: '/mock-tests' },
            { name: matchedFolder.category_name, path: `/mock-tests?segment=${slug}` },
          ],
        };
      }

      const itemListJsonLd: Record<string, unknown> = {
        '@type': 'ItemList',
        name: cfg.title,
        numberOfItems: filteredExams.length,
        itemListElement: filteredExams.slice(0, 50).map((e, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: e.exam_name,
          url: `${origin}/mock-tests/${toExamSlug(e.exam_name)}`,
        })),
      };

      return {
        statusCode: 200,
        config: {
          ...cfg,
          extraJsonLd: [...(cfg.extraJsonLd ?? []), itemListJsonLd],
        },
        origin,
        isCrawler: true,
        initialBodyHtml: renderSemanticFallback({
          h1: cfg.title,
          lead: cfg.description,
          links: [
            ...visibleFolders.map((f) => ({
              href: `/mock-tests?segment=${toFolderSlug(f.category_name)}`,
              label: `${f.category_name} Folder`,
            })),
            ...filteredExams.map((e) => ({
              href: `/mock-tests/${toExamSlug(e.exam_name)}`,
              label: `${e.exam_name} — ${e.question_count} MCQs, ${e.duration_minutes} min`,
            })),
          ],
        }),
      };
    });
  }

  if (rawPath === '/practice-questions') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.practice_questions,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'Physical Education Practice Questions India – 2,260+ Bilingual MCQs',
        lead: ROUTE_SEO.practice_questions.description,
        links: CORE_NAV_LINKS,
      }),
    };
  }
  if (rawPath === '/physical-education-exams') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.physical_education_exams,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'Physical Education Competitive Exams in India – Syllabus & Preparation Roadmap',
        lead: ROUTE_SEO.physical_education_exams.description,
        links: CORE_NAV_LINKS,
      }),
    };
  }
  if (rawPath === '/about-us') {
    return {
      statusCode: 200,
      config: ROUTE_SEO.about_us,
      origin,
      isCrawler,
      initialBodyHtml: renderSemanticFallback({
        h1: 'About The Physical Education India – Founded by Khilesh Sethiya',
        lead: ROUTE_SEO.about_us.description,
        links: CORE_NAV_LINKS,
      }),
    };
  }
  if (rawPath === '/contact-us') {
    return { statusCode: 200, config: ROUTE_SEO.contact_us, origin };
  }
  if (rawPath === '/privacy-policy') {
    return { statusCode: 200, config: ROUTE_SEO.privacy_policy, origin };
  }
  if (rawPath === '/terms-and-conditions') {
    return { statusCode: 200, config: ROUTE_SEO.terms_and_conditions, origin };
  }
  if (rawPath === '/disclaimer') {
    return { statusCode: 200, config: ROUTE_SEO.disclaimer, origin };
  }
  if (rawPath === '/refund-and-cancellation-policy') {
    return { statusCode: 200, config: ROUTE_SEO.refund_policy, origin };
  }
  if (rawPath === '/cookie-policy') {
    return { statusCode: 200, config: ROUTE_SEO.cookie_policy, origin };
  }

  if (rawPath === '/login') return { statusCode: 200, config: ROUTE_SEO.login, origin };
  if (rawPath === '/register') return { statusCode: 200, config: ROUTE_SEO.register, origin };
  if (rawPath === '/forgot-password') return { statusCode: 200, config: ROUTE_SEO.forgot_password, origin };
  if (rawPath === '/reset-password') return { statusCode: 200, config: ROUTE_SEO.reset_password, origin };
  if (rawPath === '/dashboard') return { statusCode: 200, config: ROUTE_SEO.student_dashboard, origin };
  if (rawPath === '/results') return { statusCode: 200, config: ROUTE_SEO.student_results, origin };
  if (rawPath === '/subscriptions') return { statusCode: 200, config: ROUTE_SEO.student_subscriptions, origin };
  if (rawPath === '/profile') return { statusCode: 200, config: ROUTE_SEO.student_profile, origin };
  if (rawPath === '/feedback') return { statusCode: 200, config: ROUTE_SEO.student_feedback, origin };
  if (rawPath === '/admin' || rawPath.startsWith('/admin/')) {
    return { statusCode: 200, config: ROUTE_SEO.admin, origin };
  }
  if (/^\/exam\/[^/]+$/.test(rawPath)) {
    return { statusCode: 200, config: ROUTE_SEO.student_exam, origin };
  }

  const instrMatch = rawPath.match(/^\/mock-tests\/([^/]+)\/instructions$/);
  if (instrMatch) {
    return {
      statusCode: 200,
      config: {
        title: 'Exam Instructions – The Physical Education India',
        description: 'Review marking rules, timing, and guidelines before starting your CBT mock test.',
        path: rawPath,
        robots: 'noindex, nofollow',
      },
      origin,
    };
  }

  const detailMatch = rawPath.match(/^\/mock-tests\/([^/]+)$/);
  if (detailMatch) {
    const idOrSlug = decodeURIComponent(detailMatch[1]);
    const exam = await lookupExamForSeo(idOrSlug);
    if (exam && exam.is_published) {
      const slug = toExamSlug(exam.exam_name);
      const meta = adminPhase3Store.getTestMeta(exam.exam_id, exam.is_published);
      const isPaid = Boolean(meta.is_paid) && Number(meta.price_inr ?? 0) > 0;
      const priceInr = isPaid ? Math.max(1, Number(meta.price_inr ?? 21)) : 0;
      const isUpTgt =
        exam.category_name.toLowerCase().includes('up tgt') ||
        exam.exam_name.toLowerCase().includes('up tgt');
      const canonicalPath = `/mock-tests/${slug}`;
      const sectionNames = exam.sections.slice(0, 3).map((s) => s.section_name).join(', ');
      const shortDesc = sectionNames
        ? `Covers ${sectionNames}.`
        : `${exam.category_name} bilingual Physical Education CBT mock test.`;
      const description = `${shortDesc} ${exam.question_count} MCQs, ${exam.duration_minutes} minutes, English & Hindi CBT on The Physical Education India.`.slice(
        0,
        160
      );

      return {
        statusCode: 200,
        config: {
          title: `${exam.exam_name} – Physical Education India CBT`,
          description,
          path: canonicalPath,
          keywords: `${exam.exam_name}, ${exam.category_name} Physical Education mock test, Physical Education India CBT, UP TGT Physical Education bilingual MCQ`,
          ogImage: isUpTgt ? '/og-up-tgt.jpg' : '/og-cover.jpg',
          ogImageAlt: `${exam.exam_name} — ${exam.category_name} Bilingual CBT Mock Test India`,
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Mock Tests', path: '/mock-tests' },
            ...(isUpTgt ? [{ name: 'UP TGT Series', path: '/mock-tests?segment=up-tgt' }] : []),
            { name: exam.exam_name, path: canonicalPath },
          ],
          extraJsonLd: [
            buildExamCourseJsonLd(
              {
                name: exam.exam_name,
                description: shortDesc,
                slug,
                category: exam.category_name,
                questionCount: exam.question_count,
                durationMinutes: exam.duration_minutes,
                language: 'English & Hindi',
                isFree: !isPaid,
                priceInr,
              },
              origin
            ),
          ],
        },
        origin,
        isCrawler,
        initialBodyHtml: renderSemanticFallback({
          h1: `${exam.exam_name} – Physical Education India Bilingual CBT Mock Test`,
          lead: description,
          links: CORE_NAV_LINKS,
        }),
      };
    }

    return {
      statusCode: 200,
      config: {
        title: 'Physical Education Mock Test – The Physical Education India',
        description:
          'Attempt bilingual Physical Education CBT mock tests on The Physical Education India with server-verified scoring and post-submission explanations.',
        path: rawPath,
      },
      origin,
    };
  }

  return {
    statusCode: 404,
    config: { ...ROUTE_SEO.not_found, path: rawPath },
    origin,
  };
}

function buildCanonicalFromOrigin(path: string, origin: string): string {
  const qIndex = path.indexOf('?');
  const rawPathname = qIndex >= 0 ? path.slice(0, qIndex) : path;
  const query = qIndex >= 0 ? path.slice(qIndex) : '';
  const cleanPath = rawPathname === '/' ? '/' : `/${rawPathname.replace(/^\/+|\/+$/g, '')}`;
  return `${origin}${cleanPath === '/' ? '/' : cleanPath}${query}`;
}

function upsertHeadRegex(
  html: string,
  pattern: RegExp,
  replacement: string
): string {
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

export function injectSeoIntoHtml(
  html: string,
  resolved: ResolvedServerSeo
): string {
  const { config, origin } = resolved;
  const canonicalUrl = buildCanonicalFromOrigin(config.path, origin);
  const robots =
    config.robots ??
    'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  const keywords = config.keywords ?? DEFAULT_KEYWORDS;
  const ogType = config.ogType ?? 'website';
  const ogImagePath = config.ogImage || '/og-cover.jpg';
  const ogImageUrl = ogImagePath.startsWith('http')
    ? ogImagePath
    : `${origin}${ogImagePath.startsWith('/') ? ogImagePath : `/${ogImagePath}`}`;
  const ogImageAlt =
    config.ogImageAlt ||
    'Physical Education India — The Physical Education Real CBT Mock Test Series';

  const graph: Record<string, unknown>[] = [
    buildOrganizationJsonLd(origin),
    buildWebsiteJsonLd(origin),
  ];
  if (config.breadcrumbs && config.breadcrumbs.length > 0) {
    graph.push(buildBreadcrumbJsonLd(config.breadcrumbs, origin));
  }
  if (config.extraJsonLd && config.extraJsonLd.length > 0) {
    graph.push(...config.extraJsonLd.map((item) => rewriteOriginStrings(item, origin)));
  }

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(config.title)}</title>`);
  out = upsertHeadRegex(
    out,
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${escapeHtmlAttr(config.description)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+name="keywords"[^>]*>/i,
    `<meta name="keywords" content="${escapeHtmlAttr(keywords)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+name="robots"[^>]*>/i,
    `<meta name="robots" content="${escapeHtmlAttr(robots)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<link\s+rel="canonical"[^>]*>/i,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`
  );
  if (!robots.startsWith('noindex')) {
    out = upsertHeadRegex(
      out,
      /<link\s+rel="alternate"\s+hreflang="en-IN"[^>]*>/i,
      `<link rel="alternate" hreflang="en-IN" href="${escapeHtmlAttr(canonicalUrl)}" />`
    );
    out = upsertHeadRegex(
      out,
      /<link\s+rel="alternate"\s+hreflang="x-default"[^>]*>/i,
      `<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(canonicalUrl)}" />`
    );
  }
  out = upsertHeadRegex(
    out,
    /<meta\s+property="og:site_name"[^>]*>/i,
    `<meta property="og:site_name" content="${escapeHtmlAttr(SITE_NAME)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+property="og:type"[^>]*>/i,
    `<meta property="og:type" content="${escapeHtmlAttr(ogType)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+property="og:url"[^>]*>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+property="og:title"[^>]*>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(config.title)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+property="og:description"[^>]*>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(config.description)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+property="og:image"[^>]*>/i,
    `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+property="og:image:alt"[^>]*>/i,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(ogImageAlt)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+name="twitter:title"[^>]*>/i,
    `<meta name="twitter:title" content="${escapeHtmlAttr(config.title)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+name="twitter:description"[^>]*>/i,
    `<meta name="twitter:description" content="${escapeHtmlAttr(config.description)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+name="twitter:image"[^>]*>/i,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`
  );
  out = upsertHeadRegex(
    out,
    /<meta\s+name="twitter:image:alt"[^>]*>/i,
    `<meta name="twitter:image:alt" content="${escapeHtmlAttr(ogImageAlt)}" />`
  );

  const jsonLdScript = `<script id="tpe-jsonld" type="application/ld+json">${escapeJsonLd({
    '@context': 'https://schema.org',
    '@graph': graph,
  })}</script>`;

  out = upsertHeadRegex(
    out,
    /<script\s+id="tpe-jsonld"[^>]*>[\s\S]*?<\/script>/i,
    jsonLdScript
  );

  if (resolved.initialBodyHtml && resolved.isCrawler) {
    out = out.replace(
      /<div\s+id="root"><\/div>/i,
      `<div id="root">${resolved.initialBodyHtml}</div>`
    );
  } else {
    const noscriptBlock = resolved.initialBodyHtml
      ? `<noscript>${resolved.initialBodyHtml}</noscript>`
      : '';
    out = out.replace(
      /<div\s+id="root"><\/div>/i,
      `<div id="root">${BROWSER_BOOT_SHELL_HTML}</div>${noscriptBlock}`
    );
  }

  return out;
}

function rewriteOriginStrings(obj: Record<string, unknown>, origin: string): Record<string, unknown> {
  if (origin === SITE_DOMAIN) return obj;
  const serialized = JSON.stringify(obj).split(SITE_DOMAIN).join(origin);
  return JSON.parse(serialized) as Record<string, unknown>;
}
