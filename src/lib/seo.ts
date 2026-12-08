export const SITE_NAME = 'The Physical Education';
export const SITE_BRAND_INDIA = 'The Physical Education India';
export const SITE_DOMAIN = 'https://thephysicaleducation.in';
export const SITE_TAGLINE = 'Physical Education India – Real CBT Mock Tests & Exam Prep';

export const DEFAULT_KEYWORDS = [
  'Physical Education India',
  'Physical Education in India',
  'The Physical Education India',
  'Physical Education online test India',
  'India first Physical Education CBT test series',
  'UP TGT Physical Education mock test',
  'UP TGT Physical Education full mock test',
  'UP TGT Physical Education topic wise test',
  'UP TGT Physical Education practice set',
  'UP PGT Physical Education',
  'UP LT Grade Physical Education',
  'UGC NET Physical Education Paper 2',
  'State SET Physical Education',
  'KVS TGT Physical Education mock test',
  'NVS PGT Physical Education',
  'DSSSB Physical Education Teacher PET',
  'EMRS Physical Education',
  'RPSC Rajasthan PTI mock test',
  'HTET Physical Education',
  'B.P.Ed entrance exam India',
  'M.P.Ed entrance exam India',
  'CUET PG Physical Education COQP18',
  'LNIPE Gwalior Physical Education',
  'NSNIS Patiala coaching',
  'Physical Education MCQ bilingual English Hindi',
  'Physical Education syllabus India',
  'History of Physical Education in India',
  'Anatomy and Exercise Physiology MCQs',
  'Kinesiology and Biomechanics questions',
  'Sports Training and Periodisation MCQs',
  'Sports Medicine First Aid WADA Doping MCQs',
  'Test Measurement and Evaluation Physical Education',
  'Sports Psychology and Motor Learning MCQs',
  'शारीरिक शिक्षा भारत',
  'शारीरिक शिक्षा मॉक टेस्ट',
  'यूपी टीजीटी शारीरिक शिक्षा',
].join(', ');

export interface FaqEntry {
  q: string;
  a: string;
}

export const HOME_FAQS: FaqEntry[] = [
  {
    q: 'What is The Physical Education India and which exams does it cover?',
    a: 'The Physical Education (thephysicaleducation.in) is India’s first dedicated Physical Education CBT mock test platform—built exclusively for Physical Education aspirants across India preparing for UP TGT (+3 / -1 marking), UP PGT, LT Grade, NTA UGC NET Paper 2, State SET, KVS, NVS, DSSSB PET, EMRS, HTET, RPSC PTI, and B.P.Ed., M.P.Ed., & CUET PG (COQP18) entrance exams.',
  },
  {
    q: 'How are the UP TGT Physical Education mock tests organized on the platform?',
    a: 'Inside the UP TGT folder, all 39 live CBT tests (2,260+ bilingual MCQs) are systematically organized into three structured tracks: Topic Wise Tests (17 tests across 8 core subjects like Anatomy, Kinesiology, Sports Training, Medicine & Psychology), Full Mock Tests (14 timed multi-section papers), and Practice Sets (8 exam-pattern practice sets).',
  },
  {
    q: 'Are the Physical Education mock tests available in both English and Hindi?',
    a: 'Yes. All 39 live Physical Education CBT mock tests and 2,260+ verified MCQs support instant Bilingual (English & हिन्दी), English-only, and Hindi-only language switching directly inside the live timed CBT exam screen without losing your marked answers.',
  },
  {
    q: 'How much do the Physical Education CBT mock tests cost in India?',
    a: 'Free sample mocks across Practice Sets, Topic Wise Tests, and Full Mock Tests are 100% free to attempt. Individual paid UP TGT sets are priced at ₹21 per test, or you can unlock the complete UP TGT Physical Education test series pass for ₹279 (discounted from ₹999 MRP) with 365-day validity.',
  },
  {
    q: 'How is the Physical Education CBT mock test scored and when do explanations unlock?',
    a: 'Official answer keys stay strictly protected on the server during active exam sessions to replicate authentic NTA and UP TGT CBT standards (+3 for correct, -1 for incorrect). Right after submission, server-verified scores, negative-marking deductions, section-wise accuracy, and bilingual explanations unlock immediately in My Results.',
  },
  {
    q: 'Will my exam progress stay saved if my phone or browser refreshes?',
    a: 'Yes. Your account stays signed in via secure persistent sessions, responses sync continuously in the background, and Pause & Resume lets you reopen any in-progress Physical Education CBT test right where you left off on mobile or desktop.',
  },
];

export const PE_INDIA_FAQS: FaqEntry[] = [
  {
    q: 'What are the major Physical Education degrees and courses in India?',
    a: 'In India, NCTE-recognized Physical Education qualifications include D.P.Ed. (Diploma in Physical Education), B.P.E.S. (3-year undergraduate degree), B.P.Ed. (2-year professional degree required for TGT/PET posts), M.P.Ed. (2-year postgraduate degree required for PGT & UGC NET), NSNIS Patiala Diploma in Sports Coaching, and Ph.D. in Physical Education.',
  },
  {
    q: 'Which top government exams recruit Physical Education teachers in India?',
    a: 'Major government recruitments for Physical Education teachers (PET/PTI/TGT/PGT) in India include UP TGT & UP PGT Physical Education, UP LT Grade, KVS TGT Physical & Health Education, NVS PGT Physical Education, DSSSB PET (Delhi), EMRS TGT/PGT, RPSC Rajasthan PTI (Grade I, II, III), HTET/HSSC, Bihar STET, MP TET, and NTA UGC NET / State SET for Assistant Professor.',
  },
  {
    q: 'Which are the premier Physical Education institutions and bodies in India?',
    a: 'Leading institutions in Physical Education India include LNIPE Gwalior (Lakshmibai National Institute of Physical Education), Netaji Subhas National Institute of Sports (NSNIS Patiala), Sports Authority of India (SAI), YMCA College of Physical Education Chennai (founded 1920 by H.C. Buck), IGIPESS (University of Delhi), BHU Varanasi, and HVPM Amravati.',
  },
  {
    q: 'How can I prepare online for Physical Education competitive exams in India?',
    a: 'Combine NCERT & B.P.Ed./M.P.Ed. core textbooks across the 10 syllabus units with timed bilingual Computer-Based Tests (CBT). On The Physical Education (thephysicaleducation.in), you can practice Topic Wise Tests across 8 subject subfolders, Full Mock Tests, and Practice Sets in English & Hindi with +3 / -1 negative marking analytics.',
  },
];

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface PageSeoConfig {
  title: string;
  description: string;
  path: string;
  keywords?: string;
  robots?:
    | 'index, follow'
    | 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    | 'noindex, nofollow';
  ogType?: 'website' | 'article';
  ogImage?: string;
  ogImageAlt?: string;
  breadcrumbs?: BreadcrumbItem[];
  extraJsonLd?: Record<string, unknown>[];
}

export function getSiteOrigin(overrideOrigin?: string): string {
  if (overrideOrigin && overrideOrigin.startsWith('http')) {
    return overrideOrigin.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (!/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(origin)) {
      return origin.replace(/\/+$/, '');
    }
  }
  return SITE_DOMAIN;
}

export function buildCanonicalUrl(path: string, originOverride?: string): string {
  const base = getSiteOrigin(originOverride);
  const qIndex = path.indexOf('?');
  const rawPathname = qIndex >= 0 ? path.slice(0, qIndex) : path;
  const query = qIndex >= 0 ? path.slice(qIndex) : '';
  const cleanPath = rawPathname === '/' ? '/' : `/${rawPathname.replace(/^\/+|\/+$/g, '')}`;
  return `${base}${cleanPath === '/' ? '/' : cleanPath}${query}`;
}

export function buildOrganizationJsonLd(originOverride?: string): Record<string, unknown> {
  const base = getSiteOrigin(originOverride);
  return {
    '@type': 'EducationalOrganization',
    '@id': `${base}/#organization`,
    name: SITE_NAME,
    alternateName: ['Physical Education India', 'The Physical Education India', 'thephysicaleducation.in'],
    url: base,
    logo: {
      '@type': 'ImageObject',
      url: `${base}/android-chrome-512x512.png`,
      width: 512,
      height: 512,
    },
    description:
      'Physical Education India — India’s first Physical Education CBT mock test platform with real NTA format for UP TGT, UGC NET Paper 2, KVS, NVS, DSSSB PET, RPSC PTI, B.P.Ed., and M.P.Ed. aspirants across India.',
    founder: {
      '@type': 'Person',
      name: 'Khilesh Sethiya',
      jobTitle: 'Founder – The Physical Education',
      description:
        'Physical Education academic and UGC NET qualified educator with B.P.Ed., M.P.Ed., currently pursuing Ph.D. in Physical Education in India.',
    },
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'IN',
    },
    areaServed: {
      '@type': 'Country',
      name: 'India',
    },
    knowsAbout: [
      'Physical Education India',
      'Physical Education in India',
      'UP TGT Physical Education',
      'NTA UGC NET Physical Education Paper 2',
      'KVS TGT Physical and Health Education',
      'NVS PGT Physical Education',
      'DSSSB Physical Education Teacher',
      'RPSC Rajasthan PTI',
      'B.P.Ed and M.P.Ed Entrance Exams',
      'CUET PG Physical Education',
      'Anatomy and Exercise Physiology',
      'Kinesiology and Biomechanics',
      'Sports Training and Periodisation',
      'Sports Medicine, First Aid and WADA Anti-Doping',
      'Test, Measurement and Evaluation in Physical Education',
    ],
    inLanguage: ['en-IN', 'hi-IN'],
  };
}

export function buildWebsiteJsonLd(originOverride?: string): Record<string, unknown> {
  const base = getSiteOrigin(originOverride);
  return {
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    url: base,
    name: SITE_NAME,
    alternateName: ['Physical Education India', 'The Physical Education India'],
    description:
      'Physical Education India: Real NTA-format bilingual CBT mock tests, topic-wise tests, full mock tests, and practice sets for UP TGT, UGC NET, KVS, NVS, DSSSB, B.P.Ed., and M.P.Ed.',
    inLanguage: ['en-IN', 'hi-IN'],
    publisher: { '@id': `${base}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${base}/mock-tests?search={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: BreadcrumbItem[],
  originOverride?: string
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path, originOverride),
    })),
  };
}

export function buildFaqJsonLd(faqs: FaqEntry[]): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.a,
      },
    })),
  };
}

export function buildExamCourseJsonLd(
  params: {
    name: string;
    description: string;
    slug: string;
    category: string;
    questionCount: number;
    durationMinutes: number;
    language: string;
    isFree: boolean;
    priceInr?: number;
  },
  originOverride?: string
): Record<string, unknown> {
  const base = getSiteOrigin(originOverride);
  const price = params.isFree ? 0 : Math.max(0, Number(params.priceInr ?? 21));
  const isUpTgt =
    params.category.toLowerCase().includes('up tgt') ||
    params.name.toLowerCase().includes('up tgt');
  const testUrl = buildCanonicalUrl(`/mock-tests/${params.slug}`, base);
  const inLang = params.language.toLowerCase().includes('hindi') ? ['en-IN', 'hi-IN'] : ['en-IN'];
  return {
    '@type': 'Course',
    name: params.name,
    description: params.description,
    url: testUrl,
    image: `${base}${isUpTgt ? '/og-up-tgt.jpg' : '/og-cover.jpg'}`,
    educationalLevel: params.category,
    inLanguage: inLang,
    provider: { '@id': `${base}/#organization` },
    isAccessibleForFree: params.isFree,
    timeRequired: `PT${Math.max(1, params.durationMinutes)}M`,
    numberOfQuestions: params.questionCount,
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'Online',
      inLanguage: inLang,
      courseWorkload: `PT${Math.max(1, params.durationMinutes)}M`,
    },
    offers: {
      '@type': 'Offer',
      category: params.isFree ? 'Free' : 'Paid',
      price: String(price),
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      url: testUrl,
    },
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, extraAttrs?: Record<string, string>): void {
  const selector = extraAttrs?.hreflang
    ? `link[rel="${rel}"][hreflang="${extraAttrs.hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (extraAttrs) {
      for (const [k, v] of Object.entries(extraAttrs)) {
        el.setAttribute(k, v);
      }
    }
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyPageSeo(config: PageSeoConfig): void {
  if (typeof document === 'undefined') return;

  const base = getSiteOrigin();
  const canonicalUrl = buildCanonicalUrl(config.path, base);
  const robots =
    config.robots ??
    'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  const keywords = config.keywords ?? DEFAULT_KEYWORDS;
  const ogType = config.ogType ?? 'website';
  const ogImagePath = config.ogImage || '/og-cover.jpg';
  const ogImageUrl = ogImagePath.startsWith('http')
    ? ogImagePath
    : `${base}${ogImagePath.startsWith('/') ? ogImagePath : `/${ogImagePath}`}`;
  const ogImageAlt =
    config.ogImageAlt ||
    'Physical Education India — The Physical Education Real CBT Mock Test Series';

  document.title = config.title;
  upsertMeta('name', 'description', config.description);
  upsertMeta('name', 'keywords', keywords);
  upsertMeta('name', 'robots', robots);
  upsertMeta('name', 'author', 'Khilesh Sethiya – The Physical Education India');
  upsertMeta('name', 'geo.region', 'IN');
  upsertMeta('name', 'geo.placename', 'India');

  upsertLink('canonical', canonicalUrl);
  if (!robots.startsWith('noindex')) {
    upsertLink('alternate', canonicalUrl, { hreflang: 'en-IN' });
    upsertLink('alternate', canonicalUrl, { hreflang: 'x-default' });
  }

  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:locale', 'en_IN');
  upsertMeta('property', 'og:locale:alternate', 'hi_IN');
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:title', config.title);
  upsertMeta('property', 'og:description', config.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImageUrl);
  upsertMeta('property', 'og:image:width', '1280');
  upsertMeta('property', 'og:image:height', '720');
  upsertMeta('property', 'og:image:alt', ogImageAlt);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', config.title);
  upsertMeta('name', 'twitter:description', config.description);
  upsertMeta('name', 'twitter:image', ogImageUrl);
  upsertMeta('name', 'twitter:image:alt', ogImageAlt);

  const graph: Record<string, unknown>[] = [
    buildOrganizationJsonLd(base),
    buildWebsiteJsonLd(base),
  ];
  if (config.breadcrumbs && config.breadcrumbs.length > 0) {
    graph.push(buildBreadcrumbJsonLd(config.breadcrumbs, base));
  }
  if (config.extraJsonLd && config.extraJsonLd.length > 0) {
    const rewritten =
      base === SITE_DOMAIN
        ? config.extraJsonLd
        : config.extraJsonLd.map(
            (item) => JSON.parse(JSON.stringify(item).split(SITE_DOMAIN).join(base)) as Record<string, unknown>
          );
    graph.push(...rewritten);
  }

  let scriptEl = document.getElementById('tpe-jsonld') as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = 'tpe-jsonld';
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

export const ROUTE_SEO: Record<string, PageSeoConfig> = {
  home: {
    title: 'Physical Education India – UP TGT & UGC NET CBT Mock Tests',
    description:
      'The Physical Education India: India’s #1 bilingual CBT mock test platform for UP TGT (+3/-1), UGC NET, KVS, NVS, DSSSB, B.P.Ed & M.P.Ed. 2,260+ MCQs.',
    path: '/',
    ogImage: '/og-cover.jpg',
    ogImageAlt: 'Physical Education India — The Physical Education Real CBT Mock Test Series Platform',
    breadcrumbs: [{ name: 'Physical Education India', path: '/' }],
    extraJsonLd: [
      {
        '@type': 'WebApplication',
        name: `${SITE_BRAND_INDIA} Real-CBT Exam Platform`,
        alternateName: 'Physical Education India CBT Test Series',
        url: SITE_DOMAIN,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'All',
        inLanguage: ['en-IN', 'hi-IN'],
        description:
          'India’s first dedicated Physical Education Computer-Based Test (CBT) mock test series with 39+ bilingual tests and 2,260+ verified MCQs for UP TGT, UGC NET, KVS, NVS, DSSSB, B.P.Ed & M.P.Ed.',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      },
      buildFaqJsonLd(HOME_FAQS),
    ],
  },
  physical_education_india: {
    title: 'Physical Education in India – Courses, Exams, Syllabus & Career',
    description:
      'Complete guide to Physical Education in India: history, LNIPE, NSNIS, SAI, B.P.Ed & M.P.Ed courses, UP TGT, UGC NET, KVS, NVS, DSSSB exams & CBT mocks.',
    path: '/physical-education-india',
    ogType: 'article',
    ogImage: '/og-cover.jpg',
    ogImageAlt: 'Complete Guide to Physical Education in India — Degrees, Exams, Institutes & Careers',
    keywords:
      'Physical Education India, Physical Education in India, history of Physical Education in India, Physical Education courses in India, B.P.Ed M.P.Ed colleges India, LNIPE Gwalior, NSNIS Patiala, SAI India, Physical Education teacher recruitment India, UP TGT Physical Education, UGC NET Physical Education, KVS NVS DSSSB PET, RPSC PTI, Physical Education career scope India',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Physical Education in India', path: '/physical-education-india' },
    ],
    extraJsonLd: [
      {
        '@type': 'Article',
        headline: 'Physical Education in India: History, Top Institutes, Degrees, Government Exams & Career Roadmap',
        description:
          'Authoritative India-focused guide covering the evolution of Physical Education in India, LNIPE Gwalior, NSNIS Patiala, B.P.Ed./M.P.Ed. eligibility, UP TGT/UGC NET/KVS/NVS/DSSSB recruitment exams, and bilingual CBT practice.',
        inLanguage: 'en-IN',
        about: { '@type': 'Thing', name: 'Physical Education in India' },
        author: { '@type': 'Person', name: 'Khilesh Sethiya' },
        publisher: { '@id': `${SITE_DOMAIN}/#organization` },
        mainEntityOfPage: `${SITE_DOMAIN}/physical-education-india`,
      },
      buildFaqJsonLd(PE_INDIA_FAQS),
    ],
  },
  mock_tests: {
    title: 'Physical Education Mock Tests India – UP TGT & UGC NET CBT',
    description:
      'Attempt 39+ bilingual real-CBT Physical Education mock tests in India: UP TGT Topic Wise, Full Mock Tests & Practice Sets (+3/-1) in English & Hindi.',
    path: '/mock-tests',
    ogImage: '/og-cover.jpg',
    keywords:
      'Physical Education mock test India, UP TGT Physical Education test series, Physical Education CBT mock test, UP TGT full mock test, UP TGT topic wise test, UP TGT practice set, UGC NET Physical Education mock test, KVS NVS DSSSB PE mock test',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
    ],
    extraJsonLd: [
      {
        '@type': 'CollectionPage',
        name: 'Physical Education India Real-CBT Mock Test Series',
        url: `${SITE_DOMAIN}/mock-tests`,
        description:
          'India’s first Physical Education computer-based mock test library with 39+ bilingual tests across Topic Wise Tests, Full Mock Tests, and Practice Sets.',
      },
    ],
  },
  up_tgt_segment: {
    title: 'UP TGT Physical Education Mock Test Series (+3 / -1) – India',
    description:
      'Practice 39 bilingual UP TGT Physical Education CBT tests (+3/-1): 17 Topic Wise Tests, 14 Full Mock Tests & 8 Practice Sets. Single set ₹21 or Pass ₹279.',
    path: '/mock-tests?segment=up-tgt',
    ogImage: '/og-up-tgt.jpg',
    ogImageAlt: 'UP TGT Physical Education Mock Test Series India — ₹279 Offer & ₹21 Single Set',
    keywords:
      'UP TGT Physical Education mock test, UP TGT PE test series 2026, UP TGT +3 -1 negative marking mock test, UP TGT Physical Education bilingual MCQ, UP TGT online CBT test India',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
      { name: 'UP TGT Series', path: '/mock-tests?segment=up-tgt' },
    ],
    extraJsonLd: [
      {
        '@type': 'Product',
        name: 'UP TGT Physical Education — Complete CBT Test Series (39 Bilingual Tests)',
        description:
          'Complete UP TGT Physical Education CBT mock test series following the official +3 / -1 marking pattern in English & Hindi across Topic Wise Tests, Full Mock Tests, and Practice Sets.',
        image: [
          `${SITE_DOMAIN}/og-up-tgt.jpg`,
          `${SITE_DOMAIN}/android-chrome-512x512.png`,
        ],
        sku: 'TPE-UP-TGT-279',
        mpn: 'UPTGT-PE-CBT-INDIA',
        brand: {
          '@type': 'Brand',
          name: SITE_NAME,
        },
        url: `${SITE_DOMAIN}/mock-tests?segment=up-tgt`,
        offers: {
          '@type': 'Offer',
          url: `${SITE_DOMAIN}/mock-tests?segment=up-tgt`,
          price: '279',
          priceCurrency: 'INR',
          priceValidUntil: '2027-12-31',
          availability: 'https://schema.org/InStock',
          itemCondition: 'https://schema.org/NewCondition',
          seller: { '@id': `${SITE_DOMAIN}/#organization` },
          shippingDetails: {
            '@type': 'OfferShippingDetails',
            shippingRate: {
              '@type': 'MonetaryAmount',
              value: '0',
              currency: 'INR',
            },
            shippingDestination: {
              '@type': 'DefinedRegion',
              addressCountry: 'IN',
            },
            deliveryTime: {
              '@type': 'ShippingDeliveryTime',
              handlingTime: {
                '@type': 'QuantitativeValue',
                minValue: 0,
                maxValue: 0,
                unitCode: 'DAY',
              },
              transitTime: {
                '@type': 'QuantitativeValue',
                minValue: 0,
                maxValue: 0,
                unitCode: 'DAY',
              },
            },
          },
          hasMerchantReturnPolicy: {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'IN',
            returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
            merchantReturnLink: `${SITE_DOMAIN}/refund-and-cancellation-policy`,
          },
        },
      },
    ],
  },
  topic_wise_segment: {
    title: 'UP TGT Topic Wise Physical Education Tests – 8 Core Subjects',
    description:
      'Practice 17 bilingual Topic Wise Physical Education CBT tests (850 MCQs) across Anatomy, Kinesiology, Sports Training, Medicine, Nutrition & Psychology.',
    path: '/mock-tests?segment=topic-wise-test',
    ogImage: '/og-up-tgt.jpg',
    keywords:
      'Physical Education topic wise mock test, UP TGT topic wise test, Anatomy Physiology Physical Education test, Kinesiology Biomechanics test, Sports Training Periodisation MCQ test, Sports Medicine WADA Doping test',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
      { name: 'Topic Wise Test', path: '/mock-tests?segment=topic-wise-test' },
    ],
  },
  full_mock_segment: {
    title: 'UP TGT Full Mock Tests Physical Education – 14 Bilingual CBT',
    description:
      'Attempt 14 full-length UP TGT Physical Education CBT mock tests (699 bilingual MCQs) with 2 sections, +3 / -1 marking & instant score analytics.',
    path: '/mock-tests?segment=full-mock-test',
    ogImage: '/og-up-tgt.jpg',
    keywords:
      'UP TGT Physical Education full mock test, Physical Education full length mock test India, UP TGT PGT KVS NVS DSSSB full mock test, bilingual Physical Education CBT exam',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
      { name: 'Full Mock Test', path: '/mock-tests?segment=full-mock-test' },
    ],
  },
  practice_set_segment: {
    title: 'UP TGT Physical Education Practice Sets – 720+ Bilingual MCQs',
    description:
      'Solve 8 structured UP TGT Physical Education CBT Practice Sets (720 bilingual MCQs) with +3 / -1 marking, pause & resume, and English/Hindi switching.',
    path: '/mock-tests?segment=practice-set',
    ogImage: '/og-up-tgt.jpg',
    keywords:
      'UP TGT Physical Education practice set, Physical Education practice set in Hindi English, Physical Education objective question bank India',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
      { name: 'Practice Set', path: '/mock-tests?segment=practice-set' },
    ],
  },
  mock_tests_segment: {
    title: 'Physical Education Mock Tests Bank India – Bilingual CBT',
    description:
      'Explore topic-wise, full-length, and practice-set Physical Education CBT mock tests covering Anatomy, Kinesiology, Sports Training & Rules.',
    path: '/mock-tests',
    ogImage: '/og-cover.jpg',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
    ],
  },
  practice_questions: {
    title: 'Physical Education Practice Questions India – 2,260+ MCQs',
    description:
      'Practice 2,260+ bilingual Physical Education MCQs across Anatomy, Exercise Physiology, Kinesiology, Biomechanics, Sports Training & Health Education.',
    path: '/practice-questions',
    keywords:
      'Physical Education practice questions India, Physical Education MCQs Hindi English, Anatomy and Exercise Physiology MCQs, Kinesiology and Biomechanics objective questions, Sports Training MCQs',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Practice Questions', path: '/practice-questions' },
    ],
  },
  pricing: {
    title: 'Pricing & Exam Passes – UP TGT & All Exam Test Series | The Physical Education',
    description:
      'Compare Free Starter, UP TGT Complete Pass (₹279), and All Exam Test Pass (₹499). Get 20 Daily Questions Challenge, Weekly Leaderboard Pro tier & 39+ bilingual CBT mock tests.',
    path: '/pricing',
    ogImage: '/og-up-tgt.jpg',
    keywords:
      'UP TGT Physical Education test series price, Physical Education All Exam Pass India, Physical Education mock test plans, UP TGT mock test ₹279, Daily Physical Education challenge',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Pricing & Plans', path: '/pricing' },
    ],
  },
  refer: {
    title: 'Refer & Earn Free Subscription Coins – The Physical Education India',
    description:
      'Invite fellow Physical Education aspirants to earn Coins (1 Coin = ₹1). Earn +10 Coins on friend signups and up to +125 Coins when friends subscribe — redeem for a 100% free UP TGT or All Exam Pass.',
    path: '/refer',
    ogImage: '/og-up-tgt.jpg',
    keywords:
      'Refer and Earn Physical Education mock test, free UP TGT Physical Education subscription, The Physical Education referral code, earn free test series India',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Refer & Earn', path: '/refer' },
    ],
  },
  daily_challenge: {
    title: 'Daily Physical Education Questions Challenge (10 Free / 20 Paid) – India',
    description:
      'Solve today’s curated bilingual Physical Education MCQs (10 questions/day Free, 20 questions/day for Paid members), build your streak, and climb the Weekly Leaderboard.',
    path: '/daily-challenge',
    keywords:
      'Daily Physical Education quiz India, Physical Education daily 10 questions challenge, UP TGT daily MCQ practice bilingual, Physical Education daily test Hindi English',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Daily Challenge', path: '/daily-challenge' },
    ],
  },
  leaderboard: {
    title: 'Weekly Leaderboard – Physical Education India Aspirant Rankings',
    description:
      'Track your live Monday–Sunday IST ranking on India’s Physical Education Weekly Leaderboard with accuracy, streaks, and Daily Challenge points.',
    path: '/leaderboard',
    keywords:
      'Physical Education India leaderboard, UP TGT Physical Education weekly rank, Physical Education quiz leaderboard India',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Weekly Leaderboard', path: '/leaderboard' },
    ],
  },
  physical_education_exams: {
    title: 'Physical Education Exams in India – UP TGT, UGC NET & KVS',
    description:
      'Complete guide to Physical Education competitive exams in India: UP TGT (+3/-1), UGC NET Paper 2, KVS, NVS, DSSSB PET, RPSC PTI, B.P.Ed & M.P.Ed.',
    path: '/physical-education-exams',
    keywords:
      'Physical Education exams in India, Physical Education India syllabus, UP TGT Physical Education syllabus, UGC NET Physical Education syllabus, TGT PGT Physical Education recruitment, KVS NVS DSSSB Physical Education Teacher, B.P.Ed M.P.Ed CUET PG Physical Education',
    ogType: 'article',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Physical Education Exams', path: '/physical-education-exams' },
    ],
    extraJsonLd: [
      {
        '@type': 'Article',
        headline: 'Complete Guide to Physical Education Competitive Exams in India',
        inLanguage: 'en-IN',
        author: { '@type': 'Person', name: 'Khilesh Sethiya' },
        publisher: { '@id': `${SITE_DOMAIN}/#organization` },
        mainEntityOfPage: `${SITE_DOMAIN}/physical-education-exams`,
      },
    ],
  },
  about_us: {
    title: 'About Us – Khilesh Sethiya | The Physical Education India',
    description:
      'Meet Khilesh Sethiya (B.P.Ed., M.P.Ed., Ph.D. Scholar, UGC NET), Founder of The Physical Education India, our mission, vision, and CBT architecture.',
    path: '/about-us',
    keywords:
      'About The Physical Education India, Khilesh Sethiya Physical Education, Physical Education platform India, Ashish Mehar system architecture',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About Us', path: '/about-us' },
    ],
    extraJsonLd: [
      {
        '@type': 'AboutPage',
        name: 'About The Physical Education India',
        url: `${SITE_DOMAIN}/about-us`,
        mainEntity: { '@id': `${SITE_DOMAIN}/#organization` },
      },
      {
        '@type': 'Person',
        name: 'Khilesh Sethiya',
        jobTitle: 'Founder – The Physical Education',
        alumniOf: ['Bachelor of Physical Education (B.P.Ed.)', 'Master of Physical Education (M.P.Ed.)'],
        knowsAbout: [
          'Physical Education India',
          'UGC NET Physical Education',
          'TGT Physical Education',
          'PGT Physical Education',
        ],
        worksFor: { '@id': `${SITE_DOMAIN}/#organization` },
      },
      {
        '@type': 'Person',
        name: 'Ashish Mehar',
        jobTitle: 'System Architect & Full-Stack Developer',
        email: 'mailto:me@ashishmehar.in',
        knowsAbout: ['System Architecture', 'Serverless Web Engineering', 'CBT Examination Platforms'],
      },
    ],
  },
  contact_us: {
    title: 'Contact Us – Support & Academic Help | Physical Education India',
    description:
      'Reach The Physical Education India for UP TGT & UGC NET CBT mock test guidance, syllabus feedback, or technical support from our team.',
    path: '/contact-us',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Contact Us', path: '/contact-us' },
    ],
    extraJsonLd: [
      {
        '@type': 'ContactPage',
        name: 'Contact The Physical Education India',
        url: `${SITE_DOMAIN}/contact-us`,
      },
    ],
  },
  privacy_policy: {
    title: 'Privacy Policy – The Physical Education India',
    description:
      'Read how The Physical Education (thephysicaleducation.in) collects, secures, and uses student account data, exam attempts, and authentication cookies.',
    path: '/privacy-policy',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy-policy' },
    ],
  },
  terms_and_conditions: {
    title: 'Terms & Conditions – The Physical Education India',
    description:
      'Terms of use governing mock test access, intellectual property, fair CBT conduct, and student accounts on The Physical Education.',
    path: '/terms-and-conditions',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Terms & Conditions', path: '/terms-and-conditions' },
    ],
  },
  disclaimer: {
    title: 'Disclaimer – The Physical Education India',
    description:
      'Official academic disclaimer clarifying that The Physical Education is an independent preparation platform not affiliated with NTA, UGC, KVS, NVS, or DSSSB.',
    path: '/disclaimer',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Disclaimer', path: '/disclaimer' },
    ],
  },
  refund_policy: {
    title: 'Refund & Cancellation Policy – The Physical Education India',
    description:
      'Transparent refund, cancellation, and digital mock test access policy for aspirants using The Physical Education (thephysicaleducation.in).',
    path: '/refund-and-cancellation-policy',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Refund & Cancellation Policy', path: '/refund-and-cancellation-policy' },
    ],
  },
  cookie_policy: {
    title: 'Cookie Policy – The Physical Education India',
    description:
      'Details on essential HttpOnly authentication cookies and local exam state storage used by The Physical Education to keep sessions secure.',
    path: '/cookie-policy',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Cookie Policy', path: '/cookie-policy' },
    ],
  },
  login: {
    title: 'Student Sign In – The Physical Education India',
    description: 'Sign in to your account on The Physical Education to access mock tests, saved progress, and score reports.',
    path: '/login',
    robots: 'noindex, nofollow',
  },
  register: {
    title: 'Create Free Account – The Physical Education India',
    description: 'Create your free aspirant account on The Physical Education for bilingual Physical Education mock tests.',
    path: '/register',
    robots: 'noindex, nofollow',
  },
  forgot_password: {
    title: 'Reset Password – The Physical Education India',
    description: 'Recover access to your student account on The Physical Education.',
    path: '/forgot-password',
    robots: 'noindex, nofollow',
  },
  reset_password: {
    title: 'Set New Password – The Physical Education India',
    description: 'Update your account password on The Physical Education.',
    path: '/reset-password',
    robots: 'noindex, nofollow',
  },
  student_dashboard: {
    title: 'Student Dashboard – The Physical Education India',
    description: 'Your personal Physical Education mock test dashboard, active sessions, and accuracy overview.',
    path: '/dashboard',
    robots: 'noindex, nofollow',
  },
  student_results: {
    title: 'My Results & Answer Review – The Physical Education India',
    description: 'Review server-verified scores, section accuracy, and post-exam explanations on The Physical Education.',
    path: '/results',
    robots: 'noindex, nofollow',
  },
  student_feedback: {
    title: 'Question Feedback & Answer Reports – The Physical Education India',
    description: 'Submit answer correctness feedback and track admin resolutions on The Physical Education.',
    path: '/feedback',
    robots: 'noindex, nofollow',
  },
  student_subscriptions: {
    title: 'My Subscriptions – The Physical Education India',
    description: 'View your subscribed Physical Education mock tests, active batch pass, and payment history.',
    path: '/subscriptions',
    robots: 'noindex, nofollow',
  },
  student_profile: {
    title: 'My Profile – The Physical Education India',
    description: 'Manage your aspirant profile and exam preferences on The Physical Education.',
    path: '/profile',
    robots: 'noindex, nofollow',
  },
  student_exam: {
    title: 'Live CBT Exam – The Physical Education India',
    description: 'Active computer-based Physical Education examination session.',
    path: '/exam',
    robots: 'noindex, nofollow',
  },
  admin: {
    title: 'Admin Panel – The Physical Education India',
    description: 'Role-protected examination operations workspace for The Physical Education.',
    path: '/admin',
    robots: 'noindex, nofollow',
  },
  not_found: {
    title: 'Page Not Found (404) – The Physical Education India',
    description: 'The page you requested could not be found on The Physical Education.',
    path: '/404',
    robots: 'noindex, nofollow',
  },
};
