import type { Request } from 'express';
import {
  buildBreadcrumbJsonLd,
  buildExamCourseJsonLd,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  DEFAULT_KEYWORDS,
  ROUTE_SEO,
  SITE_DOMAIN,
  SITE_NAME,
  type PageSeoConfig,
} from '../lib/seo.ts';
import type { ExamCatalogItem } from '../types/database.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { getAppOrigin } from './authMiddleware.ts';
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

  const legacyInstr = rawPath.match(/^\/student\/tests\/([^/]+)\/instructions$/);
  if (legacyInstr) return `/mock-tests/${encodeURIComponent(decodeURIComponent(legacyInstr[1]))}/instructions${qs}`;

  const legacyDetail = rawPath.match(/^\/student\/tests\/([^/]+)$/);
  if (legacyDetail) return `/mock-tests/${encodeURIComponent(decodeURIComponent(legacyDetail[1]))}${qs}`;

  const legacyExam = rawPath.match(/^\/student\/exam\/([^/]+)$/);
  if (legacyExam) return `/exam/${encodeURIComponent(decodeURIComponent(legacyExam[1]))}${qs}`;

  return null;
}

async function lookupExamForSeo(idOrSlug: string): Promise<ExamCatalogItem | undefined> {
  const needle = idOrSlug.trim().toLowerCase();
  if (!needle) return undefined;
  try {
    await adminPhase3Store.ensureHydrated();
    const exams = isSupabaseConfigured()
      ? await supabaseStore.listExams(false)
      : cbtStore.listExams(false);
    return (
      exams.find((e) => e.exam_id.toLowerCase() === needle) ??
      exams.find((e) => toExamSlug(e.exam_name) === needle)
    );
  } catch {
    const fallback = cbtStore.listExams(false);
    return (
      fallback.find((e) => e.exam_id.toLowerCase() === needle) ??
      fallback.find((e) => toExamSlug(e.exam_name) === needle)
    );
  }
}

export interface ResolvedServerSeo {
  statusCode: number;
  redirectTo?: string;
  config: PageSeoConfig;
  origin: string;
}

export async function resolveServerSeo(req: Request): Promise<ResolvedServerSeo> {
  const origin = resolvePublicSeoOrigin(req);
  const rawPath = normalizePath(req.path || '/');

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
    return { statusCode: 200, config: ROUTE_SEO.home, origin };
  }

  if (rawPath === '/mock-tests') {
    const segment = typeof req.query.segment === 'string' ? req.query.segment.toLowerCase() : '';
    if (segment === 'up-tgt') {
      return { statusCode: 200, config: ROUTE_SEO.up_tgt_segment, origin };
    }
    if (segment === 'mock-tests') {
      return { statusCode: 200, config: ROUTE_SEO.mock_tests_segment, origin };
    }
    return { statusCode: 200, config: ROUTE_SEO.mock_tests, origin };
  }

  if (rawPath === '/practice-questions') {
    return { statusCode: 200, config: ROUTE_SEO.practice_questions, origin };
  }
  if (rawPath === '/physical-education-exams') {
    return { statusCode: 200, config: ROUTE_SEO.physical_education_exams, origin };
  }
  if (rawPath === '/about-us') {
    return { statusCode: 200, config: ROUTE_SEO.about_us, origin };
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
        title: 'Exam Instructions – The Physical Education',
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
      const isUpTgt = exam.category_name.toLowerCase().includes('up tgt');
      const canonicalPath = `/mock-tests/${slug}`;
      const sectionNames = exam.sections.slice(0, 3).map((s) => s.section_name).join(', ');
      const shortDesc = sectionNames
        ? `Covers ${sectionNames}.`
        : `${exam.category_name} bilingual CBT mock test.`;
      const description = `${shortDesc} ${exam.question_count} questions, ${exam.duration_minutes} minutes, English & Hindi.`.slice(
        0,
        160
      );

      return {
        statusCode: 200,
        config: {
          title: `${exam.exam_name} – The Physical Education`,
          description,
          path: canonicalPath,
          ogImage: isUpTgt ? '/og-up-tgt.jpg' : '/og-cover.jpg',
          ogImageAlt: `${exam.exam_name} — ${exam.category_name} Bilingual CBT Mock Test`,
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
      };
    }

    return {
      statusCode: 200,
      config: {
        title: 'Physical Education Mock Test – The Physical Education',
        description:
          'Attempt bilingual Physical Education CBT mock tests on The Physical Education with server-verified scoring and post-submission explanations.',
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
    'The Physical Education — India’s First Physical Education CBT Mock Test Series';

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

  return out;
}

function rewriteOriginStrings(obj: Record<string, unknown>, origin: string): Record<string, unknown> {
  if (origin === SITE_DOMAIN) return obj;
  const serialized = JSON.stringify(obj).split(SITE_DOMAIN).join(origin);
  return JSON.parse(serialized) as Record<string, unknown>;
}
