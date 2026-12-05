export const SITE_NAME = 'The Physical Education';
export const SITE_DOMAIN = 'https://thephysicaleducation.in';
export const SITE_TAGLINE = 'Empowering Physical Education Aspirants Across India';

export const DEFAULT_KEYWORDS =
  "Physical Education, The Physical Education, India's first Physical Education test series platform, real CBT Physical Education mock test, UGC NET Physical Education, TGT Physical Education, PGT Physical Education, KVS TGT Physical Education mock test, NVS PGT Physical Education, DSSSB Physical Education Teacher, B.P.Ed entrance exam, M.P.Ed entrance exam, CUET PG Physical Education, Physical Education MCQ bilingual English Hindi, Anatomy and Exercise Physiology MCQs, Kinesiology and Biomechanics questions, Sports Training objective questions";

export interface FaqEntry {
  q: string;
  a: string;
}

export const HOME_FAQS: FaqEntry[] = [
  {
    q: 'Which Physical Education exams does The Physical Education prepare aspirants for?',
    a: 'The Physical Education is India’s first Physical Education-based test series platform with a real NTA CBT format—purpose-built for NTA UGC NET Physical Education (Paper 2), State SET, TGT and PGT Physical Education (KVS, NVS, DSSSB, UP TGT/PGT, RPSC, EMRS, HTET), and B.P.Ed., M.P.Ed., and CUET PG Physical Education entrance tests.',
  },
  {
    q: 'Are the Physical Education mock tests available in both English and Hindi?',
    a: 'Yes. Our flagship 125-question Physical Education CBT mock test supports live Bilingual (English + हिन्दी), English-only, and Hindi-only modes directly inside the timed examination screen without losing your selected options.',
  },
  {
    q: 'How is the Physical Education mock test scored and when do explanations unlock?',
    a: 'Answer keys are strictly protected on the server during an active exam session to mirror official NTA and recruitment CBT standards. Immediately after you submit your test, server-verified marks, negative marking calculations, section-wise accuracy, and detailed answer explanations unlock inside My Results.',
  },
  {
    q: 'What core Physical Education syllabus subjects are covered in practice questions?',
    a: 'Our structured question bank covers Anatomy and Exercise Physiology, Kinesiology and Biomechanics, Sports Training Principles, Sports Psychology, Test and Measurement in Physical Education, Sports Management, Health Education, Adapted Physical Education, and History of Physical Education & Olympic Games.',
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
  robots?: 'index, follow' | 'noindex, nofollow';
  ogType?: 'website' | 'article';
  breadcrumbs?: BreadcrumbItem[];
  extraJsonLd?: Record<string, unknown>[];
}

export function buildCanonicalUrl(path: string): string {
  const cleanPath = path === '/' ? '/' : `/${path.replace(/^\/+|\/+$/g, '')}`;
  return `${SITE_DOMAIN}${cleanPath === '/' ? '/' : cleanPath}`;
}

export function buildOrganizationJsonLd(): Record<string, unknown> {
  return {
    '@type': 'EducationalOrganization',
    '@id': `${SITE_DOMAIN}/#organization`,
    name: SITE_NAME,
    alternateName: 'thephysicaleducation.in',
    url: SITE_DOMAIN,
    description:
      'India’s first Physical Education-based test series platform with real NTA CBT format, empowering UGC NET, TGT, PGT, KVS, NVS, DSSSB, B.P.Ed., and M.P.Ed. aspirants across India.',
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

export function buildWebsiteJsonLd(): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_DOMAIN}/#website`,
    url: SITE_DOMAIN,
    name: SITE_NAME,
    description:
      'India’s first Physical Education-based test series platform with real CBT format for UGC NET, TGT, PGT, KVS, NVS, DSSSB, B.P.Ed., and M.P.Ed. aspirants.',
    publisher: { '@id': `${SITE_DOMAIN}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_DOMAIN}/mock-tests?search={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path),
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

export function buildExamCourseJsonLd(params: {
  name: string;
  description: string;
  slug: string;
  category: string;
  questionCount: number;
  durationMinutes: number;
  language: string;
  isFree: boolean;
}): Record<string, unknown> {
  return {
    '@type': 'Course',
    name: params.name,
    description: params.description,
    url: buildCanonicalUrl(`/mock-tests/${params.slug}`),
    educationalLevel: params.category,
    inLanguage: params.language.toLowerCase().includes('hindi') ? ['en-IN', 'hi-IN'] : ['en-IN'],
    provider: { '@id': `${SITE_DOMAIN}/#organization` },
    isAccessibleForFree: params.isFree,
    timeRequired: `PT${Math.max(1, params.durationMinutes)}M`,
    numberOfQuestions: params.questionCount,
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

  const canonicalUrl = buildCanonicalUrl(config.path);
  const robots = config.robots ?? 'index, follow';
  const keywords = config.keywords ?? DEFAULT_KEYWORDS;
  const ogType = config.ogType ?? 'website';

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

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', config.title);
  upsertMeta('name', 'twitter:description', config.description);

  const graph: Record<string, unknown>[] = [buildOrganizationJsonLd(), buildWebsiteJsonLd()];
  if (config.breadcrumbs && config.breadcrumbs.length > 0) {
    graph.push(buildBreadcrumbJsonLd(config.breadcrumbs));
  }
  if (config.extraJsonLd && config.extraJsonLd.length > 0) {
    graph.push(...config.extraJsonLd);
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
    title: 'The Physical Education – India’s First Real-CBT PE Test Series',
    description:
      'India’s first Physical Education-based test series platform with real NTA CBT format for UGC NET, TGT, PGT, KVS, NVS, DSSSB, B.P.Ed & M.P.Ed aspirants.',
    path: '/',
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
    title: 'Real-CBT Physical Education Mock Tests – UGC NET, TGT & PGT Series',
    description:
      'Attempt full-length bilingual real-CBT Physical Education mock tests on India’s first dedicated PE test series platform for UGC NET Paper 2, KVS, NVS, DSSSB, UP TGT/PGT, and B.P.Ed/M.P.Ed.',
    path: '/mock-tests',
    keywords:
      'Physical Education mock test, India first Physical Education CBT test series, UGC NET Physical Education mock test free, TGT Physical Education online test series, PGT Physical Education CBT test, KVS NVS DSSSB PE mock test',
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
  practice_questions: {
    title: 'Physical Education Practice Questions & Topic MCQs',
    description:
      'Practice unit-wise Physical Education MCQs across Anatomy, Exercise Physiology, Kinesiology, Biomechanics, Sports Training, and Test & Measurement.',
    path: '/practice-questions',
    keywords:
      'Physical Education practice questions, Physical Education MCQs, Anatomy and Exercise Physiology MCQs, Kinesiology and Biomechanics objective questions, Sports Training MCQs',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Practice Questions', path: '/practice-questions' },
    ],
  },
  physical_education_exams: {
    title: 'Physical Education Exams Guide – UGC NET, TGT, PGT & B.P.Ed',
    description:
      'Complete guide to Physical Education competitive exams in India: UGC NET Paper 2, KVS/NVS/DSSSB TGT-PGT, UP TGT/PGT, CUET PG, B.P.Ed & M.P.Ed syllabus.',
    path: '/physical-education-exams',
    keywords:
      'Physical Education exams in India, UGC NET Physical Education syllabus, TGT PGT Physical Education recruitment, KVS NVS DSSSB Physical Education Teacher, B.P.Ed M.P.Ed CUET PG Physical Education',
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
      'Meet Khilesh Sethiya (B.P.Ed., M.P.Ed., Ph.D. Scholar, UGC NET), Founder of The Physical Education, our mission, vision, and platform architecture.',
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
      'Reach The Physical Education for UGC NET, TGT/PGT mock test guidance, content feedback, or technical support from our engineering team.',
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
