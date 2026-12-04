import { useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  Database,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  Lock,
  Mail,
  MapPin,
  Scale,
  Server,
  ShieldCheck,
  Target,
  Zap,
} from 'lucide-react';

export type LegalDocKind =
  | 'privacy_policy'
  | 'terms_and_conditions'
  | 'disclaimer'
  | 'refund_policy'
  | 'cookie_policy';

function SpaLink({
  href,
  onNavigate,
  className,
  children,
}: {
  href: string;
  onNavigate: (path: string) => void;
  className?: string;
  children: ReactNode;
}) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault();
      onNavigate(href);
    }
  }
  return (
    <a href={href} onClick={handleClick} className={className}>
      {children}
    </a>
  );
}

/* ============================================================================
 * 1. ABOUT US PAGE (/about-us)
 * ============================================================================ */

export function AboutUsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="bg-[#f8f7fc] text-[#181326]">
      {/* Hero */}
      <section className="border-b border-[#e8e3ef] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
            About The Physical Education · thephysicaleducation.in
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold tracking-tight text-[#181326] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
            Empowering Physical Education Aspirants Across India
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#4c455c]">
            The Physical Education is an exam-focused online learning and computer-based testing (CBT) platform built specifically for UGC NET Physical Education, TGT &amp; PGT recruitment exams (KVS, NVS, DSSSB, UP TGT/PGT, RPSC, EMRS), and B.P.Ed. / M.P.Ed. aspirants across India.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#6b6479]">
            <span>Bilingual CBT Mock Tests (English &amp; हिन्दी)</span>
            <span aria-hidden="true">·</span>
            <span>Topic-Wise Physical Education MCQs</span>
            <span aria-hidden="true">·</span>
            <span>Server-Verified Scoring &amp; Explanations</span>
          </div>
        </div>
      </section>

      {/* Meet Our Founder — Exact Verbatim User Bio */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="overflow-hidden rounded-[22px] border border-[#e8e3ef] bg-white shadow-[0_12px_36px_rgba(36,20,65,0.06)]">
          <div className="grid lg:grid-cols-12">
            <div className="flex flex-col justify-between bg-gradient-to-br from-[#2e1065] via-[#5b21b6] to-[#9d174d] p-7 text-white sm:p-9 lg:col-span-4">
              <div>
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 text-xl font-extrabold tracking-tight text-white backdrop-blur">
                  KS
                </div>
                <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.12em] text-[#f3e8ff]">
                  Meet Our Founder
                </p>
                <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white">
                  Khilesh Sethiya
                </h2>
                <p className="mt-1 text-sm font-semibold text-[#f9a8d4]">
                  Founder – The Physical Education
                </p>
              </div>

              <div className="mt-8 space-y-2.5 border-t border-white/15 pt-5 text-xs text-[#ede9fe]">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 shrink-0 text-[#f9a8d4]" />
                  <span>B.P.Ed. &amp; M.P.Ed. · Pursuing Ph.D. in Physical Education</span>
                </div>
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 shrink-0 text-[#f9a8d4]" />
                  <span>UGC NET Qualified · TGT &amp; PGT Exam Specialist</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#f9a8d4]" />
                  <span>Serving Physical Education Aspirants Across India</span>
                </div>
              </div>
            </div>

            <div className="p-7 sm:p-9 lg:col-span-8">
              <h2 className="text-xl font-extrabold tracking-tight text-[#181326] sm:text-2xl">
                Meet Our Founder
              </h2>
              <p className="mt-1 text-sm font-bold text-[#6d28d9]">
                Khilesh Sethiya — Founder – The Physical Education
              </p>

              <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-[#373046]">
                <p>
                  Khilesh Sethiya is a dedicated Physical Education professional with a strong academic background. He has completed his Bachelor of Physical Education (B.P.Ed.) and Master of Physical Education (M.P.Ed.) and is currently pursuing a Ph.D. in Physical Education.
                </p>
                <p>
                  He has successfully qualified the UGC NET examination and has experience with various competitive examinations, including TGT and PGT Physical Education recruitment exams.
                </p>
                <p>
                  With a passion for education and a deep interest in competitive exam preparation, he founded The Physical Education with the vision of providing quality, affordable, and exam-oriented learning resources to Physical Education aspirants across India.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Mission, Vision & Motto */}
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <article className="rounded-[20px] border border-[#e8e3ef] bg-white p-7 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f3e8ff] text-[#6d28d9]">
              <Target className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#181326]">Our Mission</h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-[#4c455c]">
              To empower Physical Education aspirants through quality mock test series, bilingual study materials, topic-wise practice questions, and exam-focused preparation resources.
            </p>
          </article>

          <article className="rounded-[20px] border border-[#e8e3ef] bg-white p-7 shadow-[0_8px_28px_rgba(36,20,65,0.05)]">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#fdf2f8] text-[#be185d]">
              <Compass className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#181326]">Our Vision</h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-[#4c455c]">
              To establish The Physical Education as a trusted and leading online learning platform for Physical Education competitive examinations across India.
            </p>
          </article>
        </div>

        <div className="mt-8 rounded-[20px] border border-[#e2d6fa] bg-gradient-to-r from-[#f5f0ff] via-white to-[#fdf2f8] p-7 text-center sm:p-9">
          <p className="text-xl font-extrabold tracking-tight text-[#181326] sm:text-2xl">
            Prepare Smart. Practice More. Achieve Success.
          </p>
          <p className="mt-2 text-sm font-semibold text-[#6d28d9]">
            The Physical Education – Empowering Physical Education Aspirants Across India.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <SpaLink
              href="/mock-tests"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#5b21b6]"
            >
              Explore Physical Education Mock Tests
              <ArrowRight className="h-4 w-4" />
            </SpaLink>
            <SpaLink
              href="/physical-education-exams"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-2 rounded-xl border border-[#d8c8f5] bg-white px-5 py-3 text-sm font-bold text-[#5b21b6] hover:bg-[#f3e8ff]"
            >
              Read Exam Syllabus Guide
            </SpaLink>
          </div>
        </div>
      </section>

      {/* System Architecture & Engineering Credit */}
      <section className="border-t border-[#e8e3ef] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
                Platform Engineering &amp; System Architecture
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
                Built for Speed, Reliability &amp; Exam Integrity
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#6b6479]">
                Engineered to deliver zero-latency question navigation during live high-stakes Physical Education CBT sessions across mobile and desktop connections.
              </p>
            </div>
            <div className="rounded-xl border border-[#e8e3ef] bg-[#f8f7fc] px-4 py-3 text-left sm:text-right">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6b6479]">
                System Architect &amp; Developer
              </div>
              <div className="mt-0.5 text-base font-extrabold text-[#181326]">Ashish Mehar</div>
              <a
                href="mailto:me@ashishmehar.in"
                className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                me@ashishmehar.in
              </a>
            </div>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Zap,
                title: '0 ms CBT Exam Engine',
                detail:
                  'Full exam papers load once at launch into local memory so Save & Next, Mark for Review, and English/हिन्दी switching happen instantaneously with background batched syncing.',
              },
              {
                icon: Server,
                title: 'Split Serverless Architecture',
                detail:
                  'Lean edge-cached student APIs separated cleanly from admin operations on Vercel Serverless Functions with HTTP stale-while-revalidate caching.',
              },
              {
                icon: Database,
                title: 'Protected Answer Keys',
                detail:
                  'PostgreSQL on Supabase with Row-Level Security keeps official answer keys strictly server-side during live exams; grading executes exclusively on submission.',
              },
              {
                icon: Lock,
                title: 'Persistent Auth Sessions',
                detail:
                  'Signed 30-day HttpOnly session cookies paired with Supabase Authentication ensure aspirants never lose their login or attempt progress on page refresh.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-[18px] border border-[#e8e3ef] bg-[#f8f7fc] p-5"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#6d28d9] shadow-sm">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-extrabold text-[#181326]">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4c455c]">{item.detail}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e8e3ef] bg-[#181326] px-6 py-5 text-white">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6d28d9] to-[#db2777]">
                <Code2 className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="text-sm font-extrabold">
                  System Architecture &amp; Full-Stack Development by Ashish Mehar
                </div>
                <div className="mt-0.5 text-xs text-[#c8c0d8]">
                  React 19 · TypeScript · Vite · Express Serverless · Supabase PostgreSQL · NTA-Style CBT Engine
                </div>
              </div>
            </div>
            <a
              href="mailto:me@ashishmehar.in"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#181326] hover:bg-[#f3e8ff] whitespace-nowrap shrink-0"
            >
              <Mail className="h-3.5 w-3.5 text-[#6d28d9]" />
              me@ashishmehar.in
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 2. PHYSICAL EDUCATION EXAMS PILLAR GUIDE (/physical-education-exams)
 * ============================================================================ */

const EXAM_TRACKS = [
  {
    category: 'Higher Education & Assistant Professor',
    title: 'NTA UGC NET & State SET Physical Education (Paper 2)',
    summary:
      'National eligibility exam for Assistant Professor and Junior Research Fellowship (JRF) in Physical Education across Indian universities and colleges.',
    pattern: '100 Objective Questions · 200 Marks · 120 Minutes · Bilingual (English & हिन्दी) · No Negative Marking',
    highlights: [
      'Covers all 10 UGC NET Physical Education Paper 2 units from Exercise Physiology to Research Methodology.',
      'Heavy focus on assertion-reason, match-the-following, and chronological sports science questions.',
      'Consistent timed CBT practice builds speed for lengthy analytical comprehension items.',
    ],
  },
  {
    category: 'Central & State School Teacher Recruitment',
    title: 'TGT & PGT Physical Education (KVS, NVS, DSSSB, UP TGT/PGT, RPSC, EMRS)',
    summary:
      'Direct recruitment examinations for Trained Graduate Teacher (Physical & Health Education) and Post Graduate Teacher posts in Kendriya Vidyalaya, Navodaya Vidyalaya, Delhi schools, and state boards.',
    pattern: '100–125 Subject MCQs · 120 Minutes · Bilingual CBT / OMR · Standard +1 / -0.25 Marking',
    highlights: [
      'High weightage on Anatomy, Sports Rules & Court Dimensions, Track & Field, and History of Olympic Games.',
      'Tests practical coaching knowledge alongside Sports Training, Kinesiology, and Health Education.',
      'Negative marking rewards disciplined elimination and accuracy tracking across sections.',
    ],
  },
  {
    category: 'University Degree & Postgraduate Entrances',
    title: 'B.P.Ed., M.P.Ed. & CUET PG Physical Education',
    summary:
      'Entrance assessments for admission into Bachelor of Physical Education (B.P.Ed.) and Master of Physical Education (M.P.Ed.) programmes at LNIPE, BHU, DU, IGIPESS, and central universities.',
    pattern: '75–100 Domain MCQs · 90–105 Minutes · Computer-Based Test (CUET PG Pattern)',
    highlights: [
      'Evaluates foundational mastery of human anatomy, major sports awards, rules of games, and basic kinesiology.',
      'CUET PG Physical Education (COQP18) demands fast recall across sports science terminology.',
      'Topic-wise MCQ practice systematically closes weak conceptual areas before entrance season.',
    ],
  },
];

const SYLLABUS_UNITS = [
  {
    unit: 'Unit 01',
    name: 'History, Principles & Foundations of Physical Education',
    topics: 'Ancient & Modern Olympics, Asian & Commonwealth Games, Indian sports history, philosophical and sociological foundations.',
  },
  {
    unit: 'Unit 02',
    name: 'Anatomy & Exercise Physiology',
    topics: 'Skeletal, muscular, cardiovascular, and respiratory systems, energy systems (ATP-PC, Glycolytic, Aerobic), VO2 max, and physiological adaptations.',
  },
  {
    unit: 'Unit 03',
    name: 'Kinesiology & Biomechanics in Sports',
    topics: 'Axes and planes, Newton’s laws, levers, equilibrium, projectile motion, angular momentum, and mechanical analysis of athletic skills.',
  },
  {
    unit: 'Unit 04',
    name: 'Sports Psychology & Motor Learning',
    topics: 'Motivation, anxiety and arousal theories (Inverted-U, IZOF), personality, group cohesion, transfer of training, and learning curves.',
  },
  {
    unit: 'Unit 05',
    name: 'Sports Training & Periodization',
    topics: 'Principles of overload and specificity, strength, speed, endurance, flexibility, macro/meso/micro cycles, and recovery science.',
  },
  {
    unit: 'Unit 06',
    name: 'Test, Measurement & Evaluation in Physical Education',
    topics: 'Validity, reliability, objectivity, AAHPERD Youth Fitness Test, Harvard Step Test, Cooper 12-Minute Run, and sport-specific skill batteries.',
  },
  {
    unit: 'Unit 07',
    name: 'Sports Management, Curriculum & Officiating',
    topics: 'Tournament fixtures (knock-out, league, combination), budget planning, facility standards, and official track, field & court dimensions.',
  },
  {
    unit: 'Unit 08',
    name: 'Health Education, Sports Nutrition & Injuries',
    topics: 'Communicable diseases, balanced diet, ergogenic aids, WADA doping regulations, PRICE protocol, and therapeutic modalities.',
  },
  {
    unit: 'Unit 09',
    name: 'Adapted Physical Education & Wellness',
    topics: 'Inclusive sports, Paralympics & Special Olympics, postural deformities (kyphosis, lordosis, scoliosis), and corrective exercises.',
  },
  {
    unit: 'Unit 10',
    name: 'Research Methodology & Statistics in Physical Education',
    topics: 'Experimental designs, sampling, mean/SD, t-test, ANOVA, Pearson correlation, chi-square, and hypothesis testing.',
  },
];

export function PhysicalEducationExamsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="bg-[#f8f7fc] text-[#181326]">
      <section className="border-b border-[#e8e3ef] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
            Complete Physical Education Exam Guide · India
          </p>
          <h1 className="mt-3 max-w-4xl text-3xl font-extrabold tracking-tight text-[#181326] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
            Physical Education Competitive Exams, Syllabus &amp; Preparation Roadmap
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#4c455c]">
            A structured reference for Physical Education aspirants preparing for NTA UGC NET, KVS, NVS, DSSSB, UP TGT/PGT, RPSC, EMRS, B.P.Ed., M.P.Ed., and CUET PG Physical Education examinations across India.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <SpaLink
              href="/mock-tests"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#5b21b6]"
            >
              Start Bilingual Mock Test
              <ArrowRight className="h-4 w-4" />
            </SpaLink>
            <SpaLink
              href="/practice-questions"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-5 py-3 text-sm font-bold text-[#181326] hover:border-[#cdb8f6] hover:text-[#6d28d9]"
            >
              Practice Topic-Wise MCQs
            </SpaLink>
          </div>
        </div>
      </section>

      {/* Major Exam Tracks */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
          Major Physical Education Examinations in India
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-[#6b6479]">
          Understand the test format, negative marking rules, and focus areas across India’s leading Physical Education recruitment and eligibility exams.
        </p>

        <div className="mt-7 space-y-5">
          {EXAM_TRACKS.map((exam) => (
            <article
              key={exam.title}
              className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.04)] sm:p-7"
            >
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#6d28d9]">
                {exam.category}
              </div>
              <h3 className="mt-1.5 text-xl font-extrabold text-[#181326]">{exam.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4c455c]">{exam.summary}</p>

              <div className="mt-4 rounded-xl border border-[#eee9f7] bg-[#f8f7fc] px-4 py-3 text-xs font-bold text-[#373046]">
                Exam Pattern: <span className="font-semibold text-[#5b21b6]">{exam.pattern}</span>
              </div>

              <ul className="mt-4 grid gap-2.5 text-sm text-[#4c455c] sm:grid-cols-3">
                {exam.highlights.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* 10 Core Syllabus Units */}
      <section className="border-t border-[#e8e3ef] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#be185d]">
                Core Physical Education Curriculum
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#181326] sm:text-3xl">
                10 Essential Syllabus Units Every Aspirant Must Master
              </h2>
            </div>
            <SpaLink
              href="/practice-questions"
              onNavigate={onNavigate}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6d28d9] hover:text-[#5b21b6]"
            >
              Practice MCQs by Topic
              <ArrowRight className="h-4 w-4" />
            </SpaLink>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {SYLLABUS_UNITS.map((item) => (
              <div
                key={item.unit}
                className="rounded-[16px] border border-[#e8e3ef] bg-[#f8f7fc] p-5"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-extrabold text-[#181326]">{item.name}</h3>
                  <span className="shrink-0 text-xs font-bold text-[#6d28d9] tabular-nums">
                    {item.unit}
                  </span>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#4c455c]">{item.topics}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-[20px] bg-gradient-to-r from-[#2e1065] via-[#5b21b6] to-[#9d174d] p-7 text-white sm:flex-row">
            <div>
              <h3 className="text-xl font-extrabold">Ready to Test Your Physical Education Readiness?</h3>
              <p className="mt-1 text-sm text-[#ede9fe]">
                Attempt our full-length 125-question Bilingual CBT mock test with instant section-wise score analytics.
              </p>
            </div>
            <SpaLink
              href="/mock-tests"
              onNavigate={onNavigate}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#5b21b6] hover:bg-[#f3e8ff] whitespace-nowrap"
            >
              Open Mock Test Series
              <ArrowRight className="h-4 w-4" />
            </SpaLink>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 3. CONTACT US PAGE (/contact-us)
 * ============================================================================ */

export function ContactUsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Mock Test & Syllabus Query');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address so we can reply.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please share a brief message (at least 10 characters).');
      return;
    }
    setSubmitted(true);
  }

  return (
    <div className="bg-[#f8f7fc] text-[#181326]">
      <section className="border-b border-[#e8e3ef] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
            Contact The Physical Education
          </p>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#181326] sm:text-4xl">
            Academic Support &amp; Platform Inquiries
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4c455c] sm:text-base">
            Have a question about UGC NET, TGT/PGT mock tests, question bank corrections, or technical support? Reach our academic and engineering desks directly.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-[18px] border border-[#e8e3ef] bg-white p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f3e8ff] text-[#6d28d9]">
                <GraduationCap className="h-5 w-5" />
              </div>
              <h2 className="mt-3.5 text-base font-extrabold text-[#181326]">
                Founder &amp; Academic Desk
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4c455c]">
                Led by <strong>Khilesh Sethiya</strong> (Founder – The Physical Education). For Physical Education mock test suggestions, syllabus coverage, or bilingual question feedback.
              </p>
              <div className="mt-3 text-xs font-semibold text-[#6b6479]">
                Website:{' '}
                <SpaLink href="/about-us" onNavigate={onNavigate} className="font-bold text-[#6d28d9] hover:underline">
                  thephysicaleducation.in
                </SpaLink>
              </div>
            </div>

            <div className="rounded-[18px] border border-[#e8e3ef] bg-white p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fdf2f8] text-[#be185d]">
                <Cpu className="h-5 w-5" />
              </div>
              <h2 className="mt-3.5 text-base font-extrabold text-[#181326]">
                System Architecture &amp; Technical Support
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4c455c]">
                Maintained by <strong>Ashish Mehar</strong> (System Architect &amp; Developer). Reach out for account issues, CBT bug reports, performance feedback, or security disclosures.
              </p>
              <a
                href="mailto:me@ashishmehar.in"
                className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-[#6d28d9] hover:underline"
              >
                <Mail className="h-4 w-4" />
                me@ashishmehar.in
              </a>
            </div>

            <div className="rounded-[18px] border border-[#e8e3ef] bg-white p-6 text-xs leading-relaxed text-[#4c455c]">
              <div className="font-extrabold text-[#181326]">Quick Links</div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 font-semibold text-[#6d28d9]">
                <SpaLink href="/privacy-policy" onNavigate={onNavigate} className="hover:underline">
                  Privacy Policy
                </SpaLink>
                <SpaLink href="/terms-and-conditions" onNavigate={onNavigate} className="hover:underline">
                  Terms &amp; Conditions
                </SpaLink>
                <SpaLink href="/refund-and-cancellation-policy" onNavigate={onNavigate} className="hover:underline">
                  Refund Policy
                </SpaLink>
                <SpaLink href="/disclaimer" onNavigate={onNavigate} className="hover:underline">
                  Disclaimer
                </SpaLink>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.05)] sm:p-8">
              <h2 className="text-xl font-extrabold text-[#181326]">Send a Message</h2>
              <p className="mt-1 text-xs text-[#6b6479]">
                We respond to aspirant and technical inquiries within 1–2 business days.
              </p>

              {submitted ? (
                <div className="mt-6 rounded-2xl border border-[#bbf7d0] bg-[#ecfdf3] p-6">
                  <div className="flex items-center gap-2 text-base font-extrabold text-[#15803d]">
                    <CheckCircle2 className="h-5 w-5" />
                    Inquiry Prepared
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#166534]">
                    Thank you, <strong>{name}</strong>. For urgent technical or platform requests, you can also send this message directly via email to{' '}
                    <a
                      href={`mailto:me@ashishmehar.in?subject=${encodeURIComponent(`[The Physical Education] ${topic}`)}&body=${encodeURIComponent(`From: ${name} (${email})\n\n${message}`)}`}
                      className="font-bold underline"
                    >
                      me@ashishmehar.in
                    </a>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setName('');
                      setEmail('');
                      setMessage('');
                    }}
                    className="mt-4 rounded-xl bg-[#15803d] px-4 py-2 text-xs font-bold text-white hover:bg-[#166534]"
                  >
                    Send Another Inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  {error && (
                    <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-xs font-semibold text-[#b91c1c]">
                      {error}
                    </div>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="contact-name" className="mb-1.5 block text-xs font-bold text-[#181326]">
                        Full Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Rohit Sharma"
                        className="w-full rounded-xl border border-[#e8e3ef] bg-white px-3.5 py-2.5 text-sm text-[#181326] outline-none focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="mb-1.5 block text-xs font-bold text-[#181326]">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-[#e8e3ef] bg-white px-3.5 py-2.5 text-sm text-[#181326] outline-none focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-topic" className="mb-1.5 block text-xs font-bold text-[#181326]">
                      Inquiry Category
                    </label>
                    <select
                      id="contact-topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full rounded-xl border border-[#e8e3ef] bg-white px-3.5 py-2.5 text-sm text-[#181326] outline-none focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
                    >
                      <option>Mock Test &amp; Syllabus Query</option>
                      <option>Question Bank Correction / Feedback</option>
                      <option>Technical / Account Support</option>
                      <option>Institutional / Collaboration Request</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-msg" className="mb-1.5 block text-xs font-bold text-[#181326]">
                      Message
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={5}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Write your question or feedback in detail..."
                      className="w-full rounded-xl border border-[#e8e3ef] bg-white px-3.5 py-2.5 text-sm text-[#181326] outline-none focus:border-[#6d28d9] focus:ring-2 focus:ring-[#6d28d9]/15"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#5b21b6]"
                  >
                    Submit Inquiry
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 4. ALL 5 LEGAL PAGES
 *    - /privacy-policy
 *    - /terms-and-conditions
 *    - /disclaimer
 *    - /refund-and-cancellation-policy
 *    - /cookie-policy
 * ============================================================================ */

interface LegalDocSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocContent {
  title: string;
  subtitle: string;
  effectiveDate: string;
  sections: LegalDocSection[];
}

const LEGAL_DOCUMENTS: Record<LegalDocKind, LegalDocContent> = {
  privacy_policy: {
    title: 'Privacy Policy',
    subtitle: 'How The Physical Education (thephysicaleducation.in) collects, protects, and handles student data.',
    effectiveDate: 'Effective Date: January 1, 2026',
    sections: [
      {
        id: 'overview',
        heading: '1. Overview & Commitment',
        paragraphs: [
          'The Physical Education ("we", "our", "us"), accessible at https://thephysicaleducation.in and founded by Khilesh Sethiya, is committed to safeguarding the privacy of every Physical Education aspirant who registers, practices, or attempts mock tests on our platform.',
          'This Privacy Policy aligns with applicable Indian digital privacy principles, including the Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023 (DPDP Act).',
        ],
      },
      {
        id: 'data-collected',
        heading: '2. Information We Collect',
        paragraphs: ['We collect only the minimum data required to operate a reliable computer-based examination platform:'],
        bullets: [
          'Account Profile Details: Full name, email address, and optional target examination preference (e.g., UGC NET, TGT/PGT, KVS/NVS/DSSSB).',
          'Authentication Data: Encrypted authentication tokens via Supabase Auth or Google OAuth sign-in. We never store plain-text passwords.',
          'Exam Attempt Records: Responses, mark-for-review states, remaining timers, submitted scores, and section-wise analytics tied to your account.',
          'Essential Technical Metadata: Standard HTTP request headers used strictly for session persistence, security, and abuse prevention.',
        ],
      },
      {
        id: 'how-we-use',
        heading: '3. How We Use Your Information',
        paragraphs: ['Your personal data is used exclusively to deliver and improve your learning experience:'],
        bullets: [
          'Maintaining continuous signed-in sessions across browser refreshes via secure HttpOnly cookies.',
          'Saving in-progress mock tests so you can Pause & Resume without losing work.',
          'Calculating official server-verified scores, negative marking, and unlocking post-submission explanations.',
          'Responding to student support or technical inquiries.',
        ],
      },
      {
        id: 'storage-security',
        heading: '4. Data Security & Infrastructure',
        paragraphs: [
          'Platform data is hosted on managed cloud infrastructure (Vercel and Supabase PostgreSQL) with TLS encryption in transit, signed HMAC-SHA256 HttpOnly session cookies, and database Row-Level Security (RLS) so aspirants can only view their own attempt history.',
          'We do not sell, rent, or trade student email addresses, phone numbers, or performance records to third-party advertisers or data brokers.',
        ],
      },
      {
        id: 'user-rights',
        heading: '5. Your Rights & Account Deletion',
        paragraphs: [
          'You may update your profile details at any time from My Profile or request export or permanent deletion of your account and attempt data by writing to our technical desk at me@ashishmehar.in.',
        ],
      },
    ],
  },
  terms_and_conditions: {
    title: 'Terms & Conditions',
    subtitle: 'Rules governing access to mock tests, practice materials, and student accounts on The Physical Education.',
    effectiveDate: 'Effective Date: January 1, 2026',
    sections: [
      {
        id: 'acceptance',
        heading: '1. Acceptance of Terms',
        paragraphs: [
          'By accessing https://thephysicaleducation.in ("The Physical Education"), creating an account, or attempting any mock test or practice drill, you agree to be bound by these Terms & Conditions and our Privacy Policy.',
        ],
      },
      {
        id: 'eligibility',
        heading: '2. Student Accounts & Fair Conduct',
        paragraphs: ['Each student account is intended for individual examination preparation:'],
        bullets: [
          'Provide accurate registration details and keep your login credentials confidential.',
          'Do not share accounts, scrape questions using automated scripts, or attempt to bypass server-side exam timers or answer-key protections.',
          'Accounts engaging in abusive traffic, reverse-engineering, or unauthorized redistribution of question banks may be suspended without prior notice.',
        ],
      },
      {
        id: 'intellectual-property',
        heading: '3. Intellectual Property',
        paragraphs: [
          'All curated bilingual Physical Education questions, explanations, syllabus guides, branding, interface designs, and CBT software architecture on The Physical Education are protected intellectual property.',
          'You may use the materials strictly for personal, non-commercial exam preparation. Copying, republishing, selling, or uploading our question papers to external channels without written permission is prohibited.',
        ],
      },
      {
        id: 'service-availability',
        heading: '4. Platform Availability & Updates',
        paragraphs: [
          'We strive for uninterrupted availability and high speed, especially during peak recruitment seasons, but occasional maintenance windows or third-party infrastructure outages may occur. We may add, revise, or retire mock tests to stay aligned with current UGC NET, TGT, and PGT syllabi.',
        ],
      },
      {
        id: 'governing-law',
        heading: '5. Governing Law',
        paragraphs: [
          'These Terms & Conditions are governed by the laws of India. Any dispute arising from use of the platform shall be resolved amicably first by contacting us via our Contact Us page or technical desk at me@ashishmehar.in.',
        ],
      },
    ],
  },
  disclaimer: {
    title: 'Disclaimer',
    subtitle: 'Independent educational status and accuracy notice for Physical Education competitive exam preparation.',
    effectiveDate: 'Effective Date: January 1, 2026',
    sections: [
      {
        id: 'independence',
        heading: '1. Independent Educational Platform',
        paragraphs: [
          'The Physical Education (thephysicaleducation.in) is an independent online learning and mock test platform founded by Khilesh Sethiya.',
          'We are NOT affiliated with, endorsed by, sponsored by, or officially connected to the National Testing Agency (NTA), University Grants Commission (UGC), Kendriya Vidyalaya Sangathan (KVS), Navodaya Vidyalaya Samiti (NVS), Delhi Subordinate Services Selection Board (DSSSB), UPESSC, RPSC, EMRS, or any central or state government body.',
        ],
      },
      {
        id: 'exam-accuracy',
        heading: '2. Syllabus & Answer Key Accuracy',
        paragraphs: [
          'Every mock test, bilingual translation (English and Hindi), and answer explanation is prepared with careful academic review against standard Physical Education textbooks and past examination trends.',
          'However, official examining bodies periodically update exam patterns, marking schemes, and official answer keys. Aspirants are advised to verify official notifications, dates, and final rules on the respective government recruitment portals.',
        ],
      },
      {
        id: 'no-guarantee',
        heading: '3. No Guarantee of Examination Outcome',
        paragraphs: [
          'Performance in our CBT mock tests is designed to benchmark readiness and strengthen conceptual accuracy, but does not guarantee selection, rank, or qualification in any official recruitment or entrance examination.',
        ],
      },
      {
        id: 'corrections',
        heading: '4. Reporting Discrepancies',
        paragraphs: [
          'If you notice a typographical error, translation discrepancy, or contested answer key in any Physical Education question, please report it through our Contact Us page or email me@ashishmehar.in so our academic team can review and update it promptly.',
        ],
      },
    ],
  },
  refund_policy: {
    title: 'Refund & Cancellation Policy',
    subtitle: 'Clear policy covering free mock tests and any future paid test series subscriptions on The Physical Education.',
    effectiveDate: 'Effective Date: January 1, 2026',
    sections: [
      {
        id: 'free-access',
        heading: '1. Free Mock Tests & Open Resources',
        paragraphs: [
          'All free bilingual mock tests, syllabus guides, and open topic practice modules on The Physical Education require no payment and can be accessed immediately after creating a free account.',
        ],
      },
      {
        id: 'paid-products',
        heading: '2. Digital Test Series & Study Packages',
        paragraphs: [
          'Where paid Physical Education test series or premium study bundles are offered, access to digital exam content is provisioned instantly upon successful payment confirmation. Because digital mock tests and downloadable question banks are consumed immediately, purchases are generally non-refundable once accessed.',
        ],
      },
      {
        id: 'eligible-refunds',
        heading: '3. Eligible Refund Scenarios',
        paragraphs: ['Full refunds are processed promptly in the following verified cases:'],
        bullets: [
          'Duplicate payment charged for the same order due to a payment gateway or bank glitch.',
          'Amount debited from your account while paid access was not activated within 24 hours.',
          'Cancellation requested within 48 hours of purchase provided zero paid mock tests have been started or downloaded.',
        ],
      },
      {
        id: 'process',
        heading: '4. How to Request a Refund',
        paragraphs: [
          'Email your registered account email, transaction reference ID, and payment date to me@ashishmehar.in with the subject "Refund Request – The Physical Education". Approved refunds are credited back to the original payment method within 5–7 working days.',
        ],
      },
    ],
  },
  cookie_policy: {
    title: 'Cookie Policy',
    subtitle: 'Transparent summary of essential cookies and browser storage used by The Physical Education.',
    effectiveDate: 'Effective Date: January 1, 2026',
    sections: [
      {
        id: 'what-are-cookies',
        heading: '1. What Are Cookies & Local Storage?',
        paragraphs: [
          'Cookies are small text files stored by your web browser to remember session state securely across page loads. We also use limited browser localStorage strictly to keep exam sessions responsive and prevent accidental logout.',
        ],
      },
      {
        id: 'essential-cookies',
        heading: '2. Essential Cookies We Use',
        paragraphs: ['The Physical Education uses strictly necessary, privacy-friendly authentication cookies:'],
        bullets: [
          'tpe_session (HttpOnly, SameSite=Lax, Signed HMAC-SHA256): Keeps your student or admin account signed in reliably across browser refreshes for up to 30 days.',
          'tpe_auth_token (localStorage fallback): Supports seamless authentication inside embedded webviews and mobile browsers where third-party cookie restrictions may apply.',
        ],
      },
      {
        id: 'no-ad-tracking',
        heading: '3. No Intrusive Advertising Trackers',
        paragraphs: [
          'We do not deploy invasive cross-site behavioral advertising cookies during active mock test sessions. Your focus stays 100% on Physical Education exam preparation.',
        ],
      },
      {
        id: 'manage-cookies',
        heading: '4. Managing Cookies',
        paragraphs: [
          'You can clear cookies or sign out at any time using the Sign Out button in your student menu or via your browser settings. Please note that disabling essential session cookies will prevent you from remaining logged in while attempting CBT mock tests.',
        ],
      },
    ],
  },
};

const LEGAL_NAV: Array<{ kind: LegalDocKind; label: string; path: string }> = [
  { kind: 'privacy_policy', label: 'Privacy Policy', path: '/privacy-policy' },
  { kind: 'terms_and_conditions', label: 'Terms & Conditions', path: '/terms-and-conditions' },
  { kind: 'disclaimer', label: 'Disclaimer', path: '/disclaimer' },
  { kind: 'refund_policy', label: 'Refund Policy', path: '/refund-and-cancellation-policy' },
  { kind: 'cookie_policy', label: 'Cookie Policy', path: '/cookie-policy' },
];

export function LegalDocumentPage({
  kind,
  onNavigate,
}: {
  kind: LegalDocKind;
  onNavigate: (path: string) => void;
}) {
  const doc = LEGAL_DOCUMENTS[kind];

  return (
    <div className="bg-[#f8f7fc] text-[#181326]">
      <section className="border-b border-[#e8e3ef] bg-white">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.12em] text-[#6d28d9]">
            <Scale className="h-4 w-4" />
            Legal &amp; Trust · The Physical Education
          </div>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#181326] sm:text-4xl">
            {doc.title}
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#4c455c] sm:text-base">
            {doc.subtitle}
          </p>
          <p className="mt-3 text-xs font-semibold text-[#6b6479]">
            {doc.effectiveDate} · Applies to https://thephysicaleducation.in
          </p>

          <nav
            aria-label="Legal documents navigation"
            className="mt-6 flex flex-wrap gap-2 border-t border-[#f0ecf7] pt-5"
          >
            {LEGAL_NAV.map((item) => {
              const active = item.kind === kind;
              return (
                <SpaLink
                  key={item.path}
                  href={item.path}
                  onNavigate={onNavigate}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#6d28d9] text-white'
                      : 'border border-[#e8e3ef] bg-[#f8f7fc] text-[#4c455c] hover:border-[#cdb8f6] hover:text-[#6d28d9]'
                  }`}
                >
                  {item.label}
                </SpaLink>
              );
            })}
          </nav>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <article className="rounded-[20px] border border-[#e8e3ef] bg-white p-6 shadow-[0_8px_28px_rgba(36,20,65,0.04)] sm:p-9">
          <div className="space-y-8">
            {doc.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-24">
                <h2 className="text-lg font-extrabold tracking-tight text-[#181326] sm:text-xl">
                  {section.heading}
                </h2>
                <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-[#373046]">
                  {section.paragraphs.map((para) => (
                    <p key={para}>{para}</p>
                  ))}
                </div>
                {section.bullets && (
                  <ul className="mt-3.5 space-y-2 pl-5 text-[14.5px] leading-relaxed text-[#373046] list-disc">
                    {section.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[#e8e3ef] pt-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs text-[#6b6479]">
              <ShieldCheck className="h-4 w-4 text-[#6d28d9]" />
              <span>
                Questions about this policy? Contact{' '}
                <a href="mailto:me@ashishmehar.in" className="font-bold text-[#6d28d9] hover:underline">
                  me@ashishmehar.in
                </a>
              </span>
            </div>
            <SpaLink
              href="/contact-us"
              onNavigate={onNavigate}
              className="text-xs font-bold text-[#6d28d9] hover:underline"
            >
              Visit Contact Us →
            </SpaLink>
          </div>
        </article>
      </section>
    </div>
  );
}

/* ============================================================================
 * 5. CLEAN 404 PAGE (NO RANDOM PERMALINKS FALLING THROUGH TO HOME)
 * ============================================================================ */

export function NotFoundPage({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-24">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f3e8ff] text-[#6d28d9]">
        <Globe className="h-7 w-7" />
      </div>
      <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.14em] text-[#6d28d9]">
        Error 404 · Page Not Found
      </p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#181326] sm:text-4xl">
        We couldn’t find that page
      </h1>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#6b6479]">
        The address <code className="rounded bg-[#f0ecf7] px-1.5 py-0.5 text-xs font-semibold text-[#181326]">{pathname}</code> does not exist on The Physical Education. Use one of our organized sections below to continue your preparation.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <SpaLink
          href="/"
          onNavigate={onNavigate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6d28d9] px-5 py-3 text-sm font-bold text-white hover:bg-[#5b21b6]"
        >
          Back to Home
          <ArrowRight className="h-4 w-4" />
        </SpaLink>
        <SpaLink
          href="/mock-tests"
          onNavigate={onNavigate}
          className="inline-flex items-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-5 py-3 text-sm font-bold text-[#181326] hover:border-[#cdb8f6] hover:text-[#6d28d9]"
        >
          <FileText className="h-4 w-4 text-[#6d28d9]" />
          Mock Tests
        </SpaLink>
        <SpaLink
          href="/physical-education-exams"
          onNavigate={onNavigate}
          className="inline-flex items-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-5 py-3 text-sm font-bold text-[#181326] hover:border-[#cdb8f6] hover:text-[#6d28d9]"
        >
          <Layers className="h-4 w-4 text-[#6d28d9]" />
          Exam Guide
        </SpaLink>
        <SpaLink
          href="/practice-questions"
          onNavigate={onNavigate}
          className="inline-flex items-center gap-2 rounded-xl border border-[#e8e3ef] bg-white px-5 py-3 text-sm font-bold text-[#181326] hover:border-[#cdb8f6] hover:text-[#6d28d9]"
        >
          <BookOpen className="h-4 w-4 text-[#6d28d9]" />
          Practice MCQs
        </SpaLink>
      </div>
    </div>
  );
}
