export const SITE_NAME = 'The Physical Education';
export const SITE_DOMAIN = 'https://thephysicaleducation.in';
export const SITE_TAGLINE = 'Empowering Physical Education Aspirants Across India';

export const DEFAULT_KEYWORDS =
  "Physical Education, The Physical Education, UP TGT Physical Education mock test, India's first Physical Education test series platform, real CBT Physical Education mock test, UGC NET Physical Education, TGT Physical Education, PGT Physical Education, KVS TGT Physical Education mock test, NVS PGT Physical Education, DSSSB Physical Education Teacher, B.P.Ed entrance exam, M.P.Ed entrance exam, CUET PG Physical Education, Physical Education MCQ bilingual English Hindi, Anatomy and Exercise Physiology MCQs, Kinesiology and Biomechanics questions, Sports Training objective questions";

export interface FaqEntry {
  q: string;
  a: string;
}

export const HOME_FAQS: FaqEntry[] = [
  {
    q: 'Which Physical Education exams does The Physical Education prepare aspirants for?',
    a: 'The Physical Education is India’s first Physical Education-based test series platform with a real NTA CBT format—purpose-built for UP TGT Physical Education (+3 / -1 marking), NTA UGC NET Paper 2, State SET, KVS, NVS, DSSSB, EMRS, HTET, RPSC, and B.P.Ed., M.P.Ed., and CUET PG Physical Education entrance tests.',
  },
  {
    q: 'How much do the UP TGT Physical Education mock tests cost?',
    a: 'Free Mock 1 (125 bilingual MCQs) is 100% free to attempt. Individual UP TGT Mock Tests (Sets 1–24) are priced at ₹21 per set, or you can unlock all tests inside UP TGT for ₹279 (discounted from ₹999 MRP) for 365 days.',
  },
  {
    q: 'Are the Physical Education mock tests available in both English and Hindi?',
    a: 'Yes. Our 26+ live Physical Education CBT mock tests and 1,333+ verified MCQs support live Bilingual (English + हिन्दी), English-only, and Hindi-only modes directly inside the timed examination screen without losing your selected options.',
  },
  {
    q: 'How is the Physical Education mock test scored and when do explanations unlock?',
    a: 'Answer keys are strictly protected on the server during an active exam session to mirror official NTA and UP TGT CBT standards (+3 / -1 marking). Immediately after submission, server-verified marks, negative marking calculations, section accuracy, and detailed bilingual explanations unlock inside My Results.',
  },
  {
    q: 'Will my exam progress stay saved if my phone or browser refreshes?',
    a: 'Yes. Your login stays active via secure persistent sessions, responses sync continuously in the background, and Pause & Resume lets you reopen any in-progress Physical Education test right where you left off.',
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
    alternateName: 'thephysicaleducation.in',
    url: base,
    logo: {
      '@type': 'ImageObject',
      url: `${base}/android-chrome-512x512.png`,
      width: 512,
      height: 512,
    },
    description:
      'India’s first Physical Education-based test series platform with real NTA CBT format, empowering UP TGT, UGC NET, PGT, KVS, NVS, DSSSB, B.P.Ed., and M.P.Ed. aspirants across India.',
    founder: {
      '@type': 'Person',
      name: 'Khilesh Sethiya',
      jobTitle: 'Founder – The Physical Education',
      description:
        'Physical Education academic and UGC NET qualified educator with B.P.Ed., M.P.Ed., currently pursuing Ph.D. in Physical Education.',
    },
    areaServed: {
      '@type': 'Country',
      name: 'India',
    },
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
    description:
      'India’s first Physical Education-based test series platform with real CBT format for UP TGT, UGC NET, PGT, KVS, NVS, DSSSB, B.P.Ed., and M.P.Ed. aspirants.',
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
  const isUpTgt = params.category.toLowerCase().includes('up tgt');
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

function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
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
    'The Physical Education — India’s First Physical Education CBT Mock Test Series';

  document.title = config.title;
  upsertMeta('name', 'description', config.description);
  upsertMeta('name', 'keywords', keywords);
  upsertMeta('name', 'robots', robots);
  upsertMeta('name', 'author', 'Khilesh Sethiya – The Physical Education');

  upsertLink('canonical', canonicalUrl);

  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:locale', 'en_IN');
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
    title: 'The Physical Education – India’s First PE CBT Test Series',
    description:
      'India’s first Physical Education CBT test series platform for UP TGT (+3/-1), UGC NET, KVS, NVS, DSSSB, B.P.Ed & M.P.Ed in English & Hindi.',
    path: '/',
    ogImage: '/og-cover.jpg',
    breadcrumbs: [{ name: 'Home', path: '/' }],
    extraJsonLd: [
      {
        '@type': 'WebApplication',
        name: `${SITE_NAME} Real-CBT Exam Platform`,
        url: SITE_DOMAIN,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web Browser',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      },
      buildFaqJsonLd(HOME_FAQS),
    ],
  },
  mock_tests: {
    title: 'Physical Education Mock Tests – UP TGT, UGC NET & KVS Series',
    description:
      'Attempt 26+ bilingual real-CBT Physical Education mock tests for UP TGT (+3/-1), UGC NET Paper 2, KVS, NVS, DSSSB & B.P.Ed. Single sets ₹21.',
    path: '/mock-tests',
    ogImage: '/og-cover.jpg',
    keywords:
      'Physical Education mock test, UP TGT Physical Education test series, India first Physical Education CBT test series, UGC NET Physical Education mock test free, TGT Physical Education online test series, PGT Physical Education CBT test, KVS NVS DSSSB PE mock test',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
    ],
    extraJsonLd: [
      {
        '@type': 'CollectionPage',
        name: 'Physical Education Real-CBT Mock Test Series',
        url: buildCanonicalUrl('/mock-tests'),
        description:
          'India’s first Physical Education-based computer-based mock tests with authentic NTA CBT interface, English & Hindi support, and detailed post-exam analysis.',
      },
    ],
  },
  up_tgt_segment: {
    title: 'UP TGT Physical Education Mock Test Series (+3 / -1) – ₹21 Sets',
    description:
      'Practice 25 bilingual UP TGT Physical Education CBT mock tests (+3 / -1 marking). Start Free Mock 1, buy any single set at ₹21, or unlock all in ₹279.',
    path: '/mock-tests?segment=up-tgt',
    ogImage: '/og-up-tgt.jpg',
    ogImageAlt: 'UP TGT Physical Education Mock Test Series — ₹279 Offer & ₹21 Single Set',
    keywords:
      'UP TGT Physical Education mock test, UP TGT PE test series 2026, UP TGT +3 -1 negative marking mock test, UP TGT Physical Education bilingual MCQ, UP TGT online CBT test',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
      { name: 'UP TGT Series', path: '/mock-tests?segment=up-tgt' },
    ],
    extraJsonLd: [
      {
        '@type': 'Product',
        name: 'UP TGT Physical Education — Complete Test Series (25 Bilingual Mocks)',
        description:
          'Complete UP TGT Physical Education CBT mock test series following the official +3 / -1 marking pattern in English & Hindi.',
        image: [
          `${SITE_DOMAIN}/og-up-tgt.jpg`,
          `${SITE_DOMAIN}/android-chrome-512x512.png`,
        ],
        sku: 'TPE-UP-TGT-279',
        mpn: 'UPTGT-PE-25-CBT',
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
  mock_tests_segment: {
    title: 'Physical Education Subject & General Mock Tests Bank – Bilingual',
    description:
      'Explore topic-wise and subject-wise Physical Education CBT mock tests covering History of PE, Anatomy, Kinesiology, and Training Methods.',
    path: '/mock-tests?segment=mock-tests',
    ogImage: '/og-cover.jpg',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
      { name: 'Mock Tests Bank', path: '/mock-tests?segment=mock-tests' },
    ],
  },
  practice_questions: {
    title: 'Physical Education Practice Questions & 1,333+ Bilingual MCQs',
    description:
      'Practice 1,333+ unit-wise bilingual Physical Education MCQs across Anatomy, Exercise Physiology, Kinesiology, Biomechanics & Sports Training.',
    path: '/practice-questions',
    keywords:
      'Physical Education practice questions, Physical Education MCQs, Anatomy and Exercise Physiology MCQs, Kinesiology and Biomechanics objective questions, Sports Training MCQs',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Practice Questions', path: '/practice-questions' },
    ],
  },
  physical_education_exams: {
    title: 'Physical Education Exams Guide – UP TGT, UGC NET, KVS & B.P.Ed',
    description:
      'Complete guide to Physical Education competitive exams in India: UP TGT (+3/-1), UGC NET Paper 2, KVS/NVS/DSSSB TGT-PGT, CUET PG, B.P.Ed & M.P.Ed syllabus.',
    path: '/physical-education-exams',
    keywords:
      'Physical Education exams in India, UP TGT Physical Education syllabus, UGC NET Physical Education syllabus, TGT PGT Physical Education recruitment, KVS NVS DSSSB Physical Education Teacher, B.P.Ed M.P.Ed CUET PG Physical Education',
    ogType: 'article',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Physical Education Exams', path: '/physical-education-exams' },
    ],
    extraJsonLd: [
      {
        '@type': 'Article',
        headline: 'Complete Guide to Physical Education Competitive Exams in India',
        author: { '@type': 'Person', name: 'Khilesh Sethiya' },
        publisher: { '@id': `${SITE_DOMAIN}/#organization` },
        mainEntityOfPage: buildCanonicalUrl('/physical-education-exams'),
      },
    ],
  },
  about_us: {
    title: 'About Us – Khilesh Sethiya | The Physical Education',
    description:
      'Meet Khilesh Sethiya (B.P.Ed., M.P.Ed., Ph.D. Scholar, UGC NET), Founder of The Physical Education, our mission, vision, and CBT platform architecture.',
    path: '/about-us',
    keywords:
      'About The Physical Education, Khilesh Sethiya Physical Education, Physical Education platform India, Ashish Mehar system architecture',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About Us', path: '/about-us' },
    ],
    extraJsonLd: [
      {
        '@type': 'AboutPage',
        name: 'About The Physical Education',
        url: buildCanonicalUrl('/about-us'),
        mainEntity: { '@id': `${SITE_DOMAIN}/#organization` },
      },
      {
        '@type': 'Person',
        name: 'Khilesh Sethiya',
        jobTitle: 'Founder – The Physical Education',
        alumniOf: ['Bachelor of Physical Education (B.P.Ed.)', 'Master of Physical Education (M.P.Ed.)'],
        knowsAbout: [
          'Physical Education',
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
    title: 'Contact Us – Support & Academic Inquiries | The Physical Education',
    description:
      'Reach The Physical Education for UP TGT & UGC NET mock test guidance, content feedback, or technical support from our team.',
    path: '/contact-us',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Contact Us', path: '/contact-us' },
    ],
    extraJsonLd: [
      {
        '@type': 'ContactPage',
        name: 'Contact The Physical Education',
        url: buildCanonicalUrl('/contact-us'),
      },
    ],
  },
  privacy_policy: {
    title: 'Privacy Policy – The Physical Education',
    description:
      'Read how The Physical Education (thephysicaleducation.in) collects, secures, and uses student account data, exam attempts, and authentication cookies.',
    path: '/privacy-policy',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy-policy' },
    ],
  },
  terms_and_conditions: {
    title: 'Terms & Conditions – The Physical Education',
    description:
      'Terms of use governing mock test access, intellectual property, fair CBT conduct, and student accounts on The Physical Education.',
    path: '/terms-and-conditions',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Terms & Conditions', path: '/terms-and-conditions' },
    ],
  },
  disclaimer: {
    title: 'Disclaimer – The Physical Education',
    description:
      'Official academic disclaimer clarifying that The Physical Education is an independent preparation platform not affiliated with NTA, UGC, KVS, NVS, or DSSSB.',
    path: '/disclaimer',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Disclaimer', path: '/disclaimer' },
    ],
  },
  refund_policy: {
    title: 'Refund & Cancellation Policy – The Physical Education',
    description:
      'Transparent refund, cancellation, and digital mock test access policy for aspirants using The Physical Education (thephysicaleducation.in).',
    path: '/refund-and-cancellation-policy',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Refund & Cancellation Policy', path: '/refund-and-cancellation-policy' },
    ],
  },
  cookie_policy: {
    title: 'Cookie Policy – The Physical Education',
    description:
      'Details on essential HttpOnly authentication cookies and local exam state storage used by The Physical Education to keep sessions secure.',
    path: '/cookie-policy',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Cookie Policy', path: '/cookie-policy' },
    ],
  },
  login: {
    title: 'Student Sign In – The Physical Education',
    description: 'Sign in to your account on The Physical Education to access mock tests, saved progress, and score reports.',
    path: '/login',
    robots: 'noindex, nofollow',
  },
  register: {
    title: 'Create Free Account – The Physical Education',
    description: 'Create your free aspirant account on The Physical Education for bilingual Physical Education mock tests.',
    path: '/register',
    robots: 'noindex, nofollow',
  },
  forgot_password: {
    title: 'Reset Password – The Physical Education',
    description: 'Recover access to your student account on The Physical Education.',
    path: '/forgot-password',
    robots: 'noindex, nofollow',
  },
  reset_password: {
    title: 'Set New Password – The Physical Education',
    description: 'Update your account password on The Physical Education.',
    path: '/reset-password',
    robots: 'noindex, nofollow',
  },
  student_dashboard: {
    title: 'Student Dashboard – The Physical Education',
    description: 'Your personal Physical Education mock test dashboard, active sessions, and accuracy overview.',
    path: '/dashboard',
    robots: 'noindex, nofollow',
  },
  student_results: {
    title: 'My Results & Answer Review – The Physical Education',
    description: 'Review server-verified scores, section accuracy, and post-exam explanations on The Physical Education.',
    path: '/results',
    robots: 'noindex, nofollow',
  },
  student_subscriptions: {
    title: 'My Subscriptions – The Physical Education',
    description: 'View your subscribed Physical Education mock tests, active batch pass, and payment history.',
    path: '/subscriptions',
    robots: 'noindex, nofollow',
  },
  student_profile: {
    title: 'My Profile – The Physical Education',
    description: 'Manage your aspirant profile and exam preferences on The Physical Education.',
    path: '/profile',
    robots: 'noindex, nofollow',
  },
  student_exam: {
    title: 'Live CBT Exam – The Physical Education',
    description: 'Active computer-based Physical Education examination session.',
    path: '/exam',
    robots: 'noindex, nofollow',
  },
  admin: {
    title: 'Admin Panel – The Physical Education',
    description: 'Role-protected examination operations workspace for The Physical Education.',
    path: '/admin',
    robots: 'noindex, nofollow',
  },
  not_found: {
    title: 'Page Not Found (404) – The Physical Education',
    description: 'The page you requested could not be found on The Physical Education.',
    path: '/404',
    robots: 'noindex, nofollow',
  },
};
