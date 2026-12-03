import type {
  AttemptAnswer,
  Exam,
  ExamAttempt,
  ExamCategory,
  ExamQuestionMap,
  ExamSection,
  Profile,
  Question,
  QuestionAnswerKey,
  QuestionOption,
  QuestionStimulus,
} from '../types/database.ts';
import { BILINGUAL_MOCK_IDS, buildBilingualMock125Data } from './bilingualBank125.ts';

export interface DatabaseState {
  profiles: Profile[];
  exam_categories: ExamCategory[];
  exams: Exam[];
  exam_sections: ExamSection[];
  questions: Question[];
  question_options: QuestionOption[];
  question_answer_key: QuestionAnswerKey[];
  exam_question_map: ExamQuestionMap[];
  exam_attempts: ExamAttempt[];
  attempt_answers: AttemptAnswer[];
}

// Deterministic UUIDs mirroring the Blueprint v1.0 sample identifiers
export const IDS = {
  users: {
    rahul: '11111111-1111-4111-8111-111111111101',
    priya: '11111111-1111-4111-8111-111111111102',
  },
  categories: {
    pe: '22222222-2222-4222-8222-222222222201',
    coaching: '22222222-2222-4222-8222-222222222202',
    recruitment: '22222222-2222-4222-8222-222222222203',
  },
  exams: {
    freeMock: '33333333-3333-4333-8333-333333333300',
    bilingual125: BILINGUAL_MOCK_IDS.examId,
    mock1: '33333333-3333-4333-8333-333333333301',
    mock2: '33333333-3333-4333-8333-333333333302',
    mock3: '33333333-3333-4333-8333-333333333303',
  },
  sections: {
    freePhysiology: '44444444-4444-4444-8444-444444444411',
    freeBiomechanics: '44444444-4444-4444-8444-444444444412',
    freeTraining: '44444444-4444-4444-8444-444444444413',
    e1Anatomy: '44444444-4444-4444-8444-444444444401',
    e1Psychology: '44444444-4444-4444-8444-444444444402',
    e1Training: '44444444-4444-4444-8444-444444444403',
    e2Physiology: '44444444-4444-4444-8444-444444444404',
    e2Biomechanics: '44444444-4444-4444-8444-444444444405',
    e2Training: '44444444-4444-4444-8444-444444444406',
    e3Measurement: '44444444-4444-4444-8444-444444444407',
    e3Pedagogy: '44444444-4444-4444-8444-444444444408',
  },
  attempts: {
    rahulSample: '99999999-9999-4999-8999-999999999901',
  },
} as const;

const PHYSIOLOGY_PASSAGE_STIMULUS: QuestionStimulus = {
  group_id: 'stim-vo2-lactate-periodization',
  title: 'Comprehension Passage — Exercise Physiology & Endurance Adaptation',
  directions:
    'Read the following scientific passage carefully and answer the questions given on the right. Key physiological terms are highlighted to assist quick reference.',
  paragraphs: [
    'Distance running performance depends on three interrelated physiological determinants: maximal oxygen uptake (VO2 max), fractional utilization at the lactate threshold, and running economy. While VO2 max defines the upper ceiling of aerobic ATP resynthesis, two athletes with identical VO2 max values frequently record markedly different 10 km race times because of differences in how high a percentage of VO2 max they can sustain without progressive blood lactate accumulation.',
    'During a 12-week aerobic base mesocycle, consistent submaximal training induces central cardiovascular remodeling alongside peripheral skeletal-muscle adaptations. Centrally, expanded plasma volume and eccentric left-ventricular hypertrophy elevate stroke volume, enabling a greater maximal cardiac output even when maximal heart rate remains essentially unchanged.',
    'Peripherally, slow-twitch Type I fibers exhibit pronounced increases in capillary density and mitochondrial density, enhancing oxidative enzyme activity and delaying the onset of blood lactate accumulation (OBLA). Consequently, a well-conditioned marathoner can cruise near 80–85% of VO2 max aerobically, whereas an untrained runner crosses the lactate threshold closer to 55–60% of VO2 max.',
  ],
  highlighted_terms: [
    'VO2 max',
    'lactate threshold',
    'stroke volume',
    'mitochondrial density',
    'cardiac output',
  ],
};

const BIOMECHANICS_CASE_STIMULUS: QuestionStimulus = {
  group_id: 'stim-sprint-kinetics-case',
  title: 'Applied Biomechanics Case Study — Track Sprint Acceleration',
  directions:
    'Analyze the following biomechanics laboratory case data and answer the questions that follow.',
  paragraphs: [
    'A sports biomechanics laboratory evaluated two collegiate 100m sprinters on an instrumented force-plate runway during the first 10 meters of block clearance. Sprinter A maintained a 45° shin angle at set position and applied a large horizontally oriented ground reaction force over a brief ground contact window, producing a high net horizontal impulse.',
    'Sprinter B rose upright prematurely by step three, increasing vertical braking forces while decreasing horizontal propulsive force. Although both athletes generated comparable peak vertical forces, Sprinter A achieved a 0.18-second advantage at the 10-meter split because horizontal velocity gain is governed directly by the net horizontal impulse divided by body mass.',
  ],
  highlighted_terms: [
    'ground reaction force',
    'horizontal impulse',
    'braking forces',
    'center of mass',
  ],
};

export const QUESTION_STIMULI: Record<string, QuestionStimulus> = {
  '55555555-5555-4555-8555-555555555521': PHYSIOLOGY_PASSAGE_STIMULUS,
  '55555555-5555-4555-8555-555555555522': PHYSIOLOGY_PASSAGE_STIMULUS,
  '55555555-5555-4555-8555-555555555523': PHYSIOLOGY_PASSAGE_STIMULUS,
  '55555555-5555-4555-8555-555555555524': BIOMECHANICS_CASE_STIMULUS,
  '55555555-5555-4555-8555-555555555525': BIOMECHANICS_CASE_STIMULUS,
};

interface RawQuestionSeed {
  id: string;
  question_text: string;
  question_type: 'MCQ' | 'image-based';
  image_url: string | null;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

const RAW_QUESTIONS: RawQuestionSeed[] = [
  {
    id: '55555555-5555-4555-8555-555555555501',
    question_text:
      'Refer to the anatomical illustration of the upper limb skeleton. Which bone highlighted in cobalt blue forms the upper arm between the shoulder and elbow joints?',
    question_type: 'image-based',
    image_url: '/src/assets/images/diagram_upper_arm_humerus_1796149538377.jpg',
    topic: 'Anatomy',
    difficulty: 'Easy',
    options: ['Femur', 'Humerus', 'Radius', 'Ulna'],
    correctIndex: 1,
    explanation:
      'The humerus is the sole long bone of the upper arm (brachium), articulating proximally with the glenoid cavity of the scapula and distally with the radius and ulna.',
  },
  {
    id: '55555555-5555-4555-8555-555555555502',
    question_text: 'Which energy system is dominant during an all-out 100m track sprint lasting approximately 10 seconds?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Exercise Physiology',
    difficulty: 'Medium',
    options: [
      'Aerobic oxidative system',
      'ATP-PCr (Phosphagen) system',
      'Beta-oxidation fatty acid pathway',
      'Slow glycolytic citric acid cycle',
    ],
    correctIndex: 1,
    explanation:
      'Maximal-intensity efforts up to ~10 seconds rely primarily on stored ATP and phosphocreatine (ATP-PCr / phosphagen system) for immediate anaerobic energy resynthesis.',
  },
  {
    id: '55555555-5555-4555-8555-555555555503',
    question_text: 'Which type of synovial joint allows movement in all three anatomical planes, including circumduction?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Anatomy',
    difficulty: 'Easy',
    options: ['Hinge joint', 'Pivot joint', 'Ball-and-socket joint', 'Gliding (plane) joint'],
    correctIndex: 2,
    explanation:
      'Ball-and-socket joints (such as the glenohumeral shoulder joint and hip joint) are multiaxial synovial joints permitting flexion/extension, abduction/adduction, rotation, and circumduction.',
  },
  {
    id: '55555555-5555-4555-8555-555555555504',
    question_text: 'During concentric elbow flexion (e.g., lifting a dumbbell in a biceps curl), which muscle acts as the primary antagonist?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Anatomy',
    difficulty: 'Medium',
    options: ['Brachialis', 'Biceps brachii', 'Triceps brachii', 'Brachioradialis'],
    correctIndex: 2,
    explanation:
      'While the biceps brachii and brachialis act as agonists to flex the elbow, the triceps brachii on the posterior aspect of the humerus relaxes and lengthens as the antagonist.',
  },
  {
    id: '55555555-5555-4555-8555-555555555505',
    question_text:
      'According to the Inverted-U Hypothesis (Yerkes-Dodson Law) in Sports Psychology, athletic performance reaches its peak at which level of arousal?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Psychology',
    difficulty: 'Easy',
    options: [
      'Minimum possible physiological arousal',
      'Moderate / optimal zone of arousal specific to the task',
      'Maximum sympathetic nervous activation regardless of skill complexity',
      'Zero cognitive anxiety combined with complete muscular fatigue',
    ],
    correctIndex: 1,
    explanation:
      'The Inverted-U Hypothesis proposes that performance improves as arousal increases up to an optimal moderate point, beyond which excessive arousal degrades coordination and decision-making.',
  },
  {
    id: '55555555-5555-4555-8555-555555555506',
    question_text: 'Which form of motivation occurs when an athlete trains intensely out of personal enjoyment and mastery of the skill itself?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Psychology',
    difficulty: 'Easy',
    options: ['Extrinsic motivation', 'Intrinsic motivation', 'Introjected regulation', 'Amotivation'],
    correctIndex: 1,
    explanation:
      'Intrinsic motivation stems from internal satisfaction, curiosity, and the inherent pleasure of mastering athletic movement, rather than external rewards like trophies or prize money.',
  },
  {
    id: '55555555-5555-4555-8555-555555555507',
    question_text: 'In Fitts and Posner’s three-stage model of motor learning, which stage is characterized by automatic, fluid execution with minimal conscious attention?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Psychology',
    difficulty: 'Medium',
    options: ['Cognitive stage', 'Associative stage', 'Autonomous stage', 'Declarative stage'],
    correctIndex: 2,
    explanation:
      'In the autonomous stage, skilled athletes execute complex motor patterns with high consistency and low cognitive load, freeing attention for tactical awareness.',
  },
  {
    id: '55555555-5555-4555-8555-555555555508',
    question_text: 'What is the primary physiological objective of the "Transition Phase" in annual sports training periodization?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Training',
    difficulty: 'Medium',
    options: [
      'Achieving peak competitive hypertrophy',
      'Physical and psychological recovery while maintaining baseline fitness',
      'Performing maximal 1-RM strength testing every week',
      'Eliminating all aerobic activity for 12 weeks',
    ],
    correctIndex: 1,
    explanation:
      'The transition (off-season/active rest) phase allows cumulative fatigue and micro-trauma to resolve while preserving general aerobic capacity and joint mobility before the next macrocycle.',
  },
  {
    id: '55555555-5555-4555-8555-555555555509',
    question_text: 'Fartlek training, developed by Swedish coach Gösta Holmér, is best described as which type of conditioning method?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Training',
    difficulty: 'Easy',
    options: [
      'Strict isometric wall-sit holds',
      'Unstructured speed-play alternating continuous running paces over varied terrain',
      'Single-set maximal ballistic plyometrics',
      'Static PNF stretching with partner resistance',
    ],
    correctIndex: 1,
    explanation:
      'Fartlek ("speed play" in Swedish) blends continuous aerobic running with unstructured surges of higher intensity over varied terrain, developing both aerobic and anaerobic capacity.',
  },
  {
    id: '55555555-5555-4555-8555-555555555510',
    question_text: 'Which training principle states that physiological adaptations gradually reverse when regular training stimuli are stopped or markedly reduced?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Training',
    difficulty: 'Easy',
    options: [
      'Principle of Specificity',
      'Principle of Progressive Overload',
      'Principle of Reversibility (Detraining)',
      'Principle of Individual Differences',
    ],
    correctIndex: 2,
    explanation:
      'The Principle of Reversibility ("use it or lose it") explains that cardiovascular, metabolic, and neuromuscular gains decline when training frequency, volume, or intensity ceases.',
  },
  {
    id: '55555555-5555-4555-8555-555555555511',
    question_text:
      'Examine the cardiac cross-section diagram. Which chamber (bottom right of the image, highlighted in muted crimson with the thickest muscular wall) pumps oxygenated blood into the systemic aorta?',
    question_type: 'image-based',
    image_url: '/src/assets/images/diagram_heart_chambers_1796149537784.jpg',
    topic: 'Exercise Physiology',
    difficulty: 'Easy',
    options: ['Right atrium', 'Right ventricle', 'Left atrium', 'Left ventricle'],
    correctIndex: 3,
    explanation:
      'The left ventricle possesses the thickest myocardium because it must generate high systolic pressure to propel oxygenated blood through the aortic valve to the entire systemic circulation.',
  },
  {
    id: '55555555-5555-4555-8555-555555555512',
    question_text: 'Which chronic cardiovascular adaptation is characteristically observed in well-trained endurance athletes at rest?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Exercise Physiology',
    difficulty: 'Medium',
    options: [
      'Elevated resting heart rate above 95 bpm',
      'Decreased left ventricular end-diastolic volume',
      'Athletic bradycardia accompanied by increased stroke volume',
      'Reduced capillary density in Type I muscle fibers',
    ],
    correctIndex: 2,
    explanation:
      'Endurance training increases ventricular chamber size and blood plasma volume, raising stroke volume so cardiac output at rest is maintained at a lower resting heart rate (athletic bradycardia).',
  },
  {
    id: '55555555-5555-4555-8555-555555555513',
    question_text:
      'Study the sprint acceleration biomechanics diagram. According to Newton’s Third Law of Motion, the athlete’s rapid forward-and-upward drive out of the blocks is directly produced by which force?',
    question_type: 'image-based',
    image_url: '/src/assets/images/diagram_sprint_biomechanics_1796149536586.jpg',
    topic: 'Biomechanics',
    difficulty: 'Medium',
    options: [
      'Aerodynamic drag acting against the torso',
      'Equal and opposite ground reaction force directed forward and upward from the blocks',
      'Centripetal force pulling laterally toward the inside track curb',
      'Purely vertical gravitational pull on the center of mass',
    ],
    correctIndex: 1,
    explanation:
      'As the sprinter drives backward and downward into the starting blocks, the blocks exert an equal and opposite ground reaction force (GRF) forward and upward, accelerating the center of mass.',
  },
  {
    id: '55555555-5555-4555-8555-555555555514',
    question_text: 'In human kinesiology, standing on tiptoes (plantar flexion at the ankle joint) represents which class of lever?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Biomechanics',
    difficulty: 'Medium',
    options: ['First-class lever', 'Second-class lever', 'Third-class lever', 'Zero-moment fulcrum'],
    correctIndex: 1,
    explanation:
      'During plantar flexion while standing on the balls of the feet, the fulcrum is at the metatarsophalangeal joints, the body weight load lies in the middle, and the Achilles tendon applies effort posteriorly—defining a second-class lever with mechanical advantage > 1.',
  },
  {
    id: '55555555-5555-4555-8555-555555555515',
    question_text: 'What is the approximate theoretical optimal projection angle in a vacuum for maximizing horizontal distance when release height equals landing height?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Biomechanics',
    difficulty: 'Easy',
    options: ['25 degrees', '35 degrees', '45 degrees', '60 degrees'],
    correctIndex: 2,
    explanation:
      'When release and landing heights are identical and air resistance is negligible, projectile range R = (v² sin 2θ)/g is maximized when sin(2θ) = 1, which occurs at θ = 45°.',
  },
  {
    id: '55555555-5555-4555-8555-555555555516',
    question_text: 'The Cooper 12-Minute Run Test is primarily administered in Physical Education to estimate which fitness parameter?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Test & Measurement',
    difficulty: 'Easy',
    options: [
      'Static hamstring flexibility',
      'Cardiorespiratory endurance and estimated VO2 max',
      'Upper-body isometric grip strength',
      'Simple auditory reaction time',
    ],
    correctIndex: 1,
    explanation:
      'Dr. Kenneth Cooper’s 12-Minute Run Test uses the total distance covered in 12 minutes to estimate maximal oxygen uptake (VO2 max) and aerobic endurance.',
  },
  {
    id: '55555555-5555-4555-8555-555555555517',
    question_text: 'In test evaluation, when a fitness battery consistently reproduces the same scores across repeated trials under identical conditions, it demonstrates high:',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Test & Measurement',
    difficulty: 'Medium',
    options: ['Reliability', 'Content validity', 'Normative skew', 'Difficulty index'],
    correctIndex: 0,
    explanation:
      'Reliability refers to the consistency and repeatability of test measurements across trials or raters, whereas validity measures whether the test assesses the intended construct.',
  },
  {
    id: '55555555-5555-4555-8555-555555555518',
    question_text: 'Which body composition field test uses calibrated calipers at standardized anatomical sites (e.g., triceps, subscapular, suprailiac) to estimate subcutaneous fat percentage?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Test & Measurement',
    difficulty: 'Easy',
    options: ['Harvard Step Test', 'Skinfold thickness anthropometry', 'Sargent Vertical Jump', 'Sit-and-Reach box test'],
    correctIndex: 1,
    explanation:
      'Skinfold anthropometry measures compressed double folds of skin and subcutaneous adipose tissue with calipers to estimate body density and percent body fat.',
  },
  {
    id: '55555555-5555-4555-8555-555555555519',
    question_text: 'When organizing an inter-school knockout tournament with 11 participating teams, how many byes must be awarded in the first round?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Coaching',
    difficulty: 'Medium',
    options: ['3 byes', '5 byes', '6 byes', '7 byes'],
    correctIndex: 1,
    explanation:
      'The number of byes in a single-elimination knockout fixture equals (next highest power of 2) minus (number of teams): 16 − 11 = 5 byes.',
  },
  {
    id: '55555555-5555-4555-8555-555555555520',
    question_text: 'In physical education pedagogy, the "Whole-Part-Whole" teaching method is most effective when introducing:',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Sports Coaching',
    difficulty: 'Hard',
    options: [
      'A single-joint passive stretch',
      'A complex multi-phase skill (such as a volleyball spike or swimming stroke) where learners first grasp the overall rhythm before refining sub-components',
      'Purely rote classroom definitions with zero physical demonstration',
      'Maximum-effort endurance races without pacing instruction',
    ],
    correctIndex: 1,
    explanation:
      'Whole-Part-Whole lets students experience the complete movement pattern first to establish context, isolate and correct specific technical sub-phases, and then reintegrate them into the full skill.',
  },
  {
    id: '55555555-5555-4555-8555-555555555521',
    question_text:
      'Based on the passage, why can two runners with identical VO2 max scores achieve noticeably different 10 km race finish times?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Exercise Physiology',
    difficulty: 'Medium',
    options: [
      'Maximal heart rate doubles after 12 weeks of aerobic base training',
      'They may differ in the percentage of VO2 max they can sustain at the lactate threshold and in running economy',
      'Type I skeletal muscle fibers stop consuming oxygen above 60% intensity',
      'Blood lactate accumulation directly increases maximal aerobic speed',
    ],
    correctIndex: 1,
    explanation:
      'The passage states that athletes with equal VO2 max values often differ in fractional utilization at the lactate threshold (how high a % of VO2 max they sustain without progressive lactate rise) and running economy.',
  },
  {
    id: '55555555-5555-4555-8555-555555555522',
    question_text:
      'According to the passage, which central cardiovascular change primarily increases maximal cardiac output following a 12-week aerobic base mesocycle?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Exercise Physiology',
    difficulty: 'Medium',
    options: [
      'A sharp elevation in maximal heart rate above age-predicted norms',
      'Elevated stroke volume resulting from expanded plasma volume and eccentric left-ventricular hypertrophy',
      'Narrowing of systemic arterioles during submaximal running',
      'Complete conversion of Type I fibers into glycolytic Type IIx fibers',
    ],
    correctIndex: 1,
    explanation:
      'Maximal heart rate stays largely unchanged with endurance training; maximal cardiac output rises primarily because expanded plasma volume and eccentric ventricular hypertrophy raise stroke volume.',
  },
  {
    id: '55555555-5555-4555-8555-555555555523',
    question_text:
      'Which pair of peripheral adaptations in slow-twitch Type I fibers delays the onset of blood lactate accumulation (OBLA), as described in the passage?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Exercise Physiology',
    difficulty: 'Easy',
    options: [
      'Reduced capillary bed size and decreased oxidative enzymes',
      'Higher capillary density and greater mitochondrial density',
      'Shortened sarcomere length and lowered hemoglobin saturation',
      'Decreased plasma volume and elevated resting sympathetic tone',
    ],
    correctIndex: 1,
    explanation:
      'Increased capillary density improves oxygen diffusion into working fibers, while greater mitochondrial density boosts oxidative enzyme capacity, delaying OBLA.',
  },
  {
    id: '55555555-5555-4555-8555-555555555524',
    question_text:
      'In the biomechanics lab case study, what mechanical quantity directly explained Sprinter A’s 0.18-second advantage at the 10-meter split?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Biomechanics',
    difficulty: 'Medium',
    options: [
      'Higher vertical braking force during early upright posture',
      'Greater net horizontal impulse relative to body mass',
      'Longer ground contact duration with zero horizontal force',
      'Reduced friction between the track spikes and runway surface',
    ],
    correctIndex: 1,
    explanation:
      'By the impulse-momentum relationship (Δv = J_net / m), horizontal velocity gain out of the blocks is directly proportional to the net horizontal impulse applied divided by body mass.',
  },
  {
    id: '55555555-5555-4555-8555-555555555525',
    question_text:
      'What technical error caused Sprinter B to lose acceleration efficiency by step three in the case study?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Biomechanics',
    difficulty: 'Easy',
    options: [
      'Maintaining a 45° shin angle out of the blocks',
      'Rising upright prematurely, which elevated braking forces and lowered horizontal propulsion',
      'Generating insufficient peak vertical force compared to Sprinter A',
      'Running with too small an aerodynamic drag coefficient',
    ],
    correctIndex: 1,
    explanation:
      'Rising upright too early directs the ground reaction force more vertically and increases anterior braking forces, sacrificing horizontal propulsive acceleration.',
  },
  {
    id: '55555555-5555-4555-8555-555555555526',
    question_text:
      'In the Harvard Step Test (long form), the Physical Efficiency Index (PEI) is calculated using exercise duration in seconds and the sum of recovery heartbeats counted during which three 30-second intervals after stopping?',
    question_type: 'MCQ',
    image_url: null,
    topic: 'Test & Measurement',
    difficulty: 'Hard',
    options: [
      '0–0.5 min, 1–1.5 min, and 2–2.5 min',
      '1–1.5 min, 2–2.5 min, and 3–3.5 min',
      '2–2.5 min, 4–4.5 min, and 6–6.5 min',
      '0.5–1 min, 1.5–2 min, and 2.5–3 min',
    ],
    correctIndex: 1,
    explanation:
      'In the classic long-form Harvard Step Test, recovery pulse counts are taken at 1 to 1.5 minutes, 2 to 2.5 minutes, and 3 to 3.5 minutes post-exercise: PEI = (Duration in sec × 100) / (2 × sum of the 3 pulse counts).',
  },
];

export function createSeedDatabase(): DatabaseState {
  const now = '2026-11-18T09:00:00.000Z';

  const profiles: Profile[] = [
    {
      user_id: IDS.users.rahul,
      full_name: 'Rahul Sharma',
      email: 'rahul.sharma@kinesiscbt.edu',
      role: 'student',
      created_at: '2026-10-12T08:15:00.000Z',
    },
    {
      user_id: IDS.users.priya,
      full_name: 'Priya Verma',
      email: 'priya.verma@kinesiscbt.edu',
      role: 'student',
      created_at: '2026-10-15T11:30:00.000Z',
    },
  ];

  const exam_categories: ExamCategory[] = [
    {
      category_id: IDS.categories.pe,
      category_name: 'Physical Education',
      description: 'Core B.P.Ed, M.P.Ed, and UGC-NET Physical Education foundations covering anatomy, physiology, psychology, and training.',
    },
    {
      category_id: IDS.categories.coaching,
      category_name: 'Sports Coaching',
      description: 'Applied biomechanics, conditioning periodization, and NIS diploma sports coaching mock assessments.',
    },
    {
      category_id: IDS.categories.recruitment,
      category_name: 'Physical Education Teacher Recruitment',
      description: 'Full-length TGT, PGT, KVS, NVS, and DSSSB Physical Education Teacher recruitment screening exams.',
    },
  ];

  const exams: Exam[] = [
    {
      exam_id: IDS.exams.freeMock,
      category_id: IDS.categories.pe,
      exam_name: 'PHE Free Full-Length Mock Test 1 — UGC NET & TGT/PGT PE',
      duration_minutes: 25,
      total_marks: 20,
      instructions:
        'Welcome to the official PHE Test Free Full-Length Mock Test. This paper contains 20 curated Physical Education questions across 3 sections: Anatomy & Exercise Physiology (7 Qs, including a 3-question comprehension passage & anatomical diagrams), Biomechanics & Kinesiology (6 Qs, including an applied lab case study), and Sports Training, Psychology & Measurement (7 Qs). Marking scheme: +1 mark for each correct answer, -0.25 mark for each wrong answer, and 0 for unanswered items. Pause & Resume is enabled on this free practice mock (up to 3 pauses). Answer keys and explanations unlock immediately after submission.',
      is_published: true,
      created_at: '2026-12-01T09:00:00.000Z',
    },
    {
      exam_id: IDS.exams.mock1,
      category_id: IDS.categories.pe,
      exam_name: 'PE Mock Test 1 — Foundation & Anatomy',
      duration_minutes: 30,
      total_marks: 10,
      instructions:
        'This test contains 10 questions across 3 sections (Anatomy, Sports Psychology, Sports Training). Each correct response awards +1 mark; each incorrect response carries a -0.25 negative marking penalty. Answer keys remain locked on the server until submission.',
      is_published: true,
      created_at: now,
    },
    {
      exam_id: IDS.exams.mock2,
      category_id: IDS.categories.coaching,
      exam_name: 'PE Mock Test 2 — Physiology & Biomechanics',
      duration_minutes: 30,
      total_marks: 16,
      instructions:
        'This test evaluates Exercise Physiology, Kinesiology & Biomechanics, and Sports Training across 8 questions (2 marks each, -0.50 negative marking). Notice Q1 and Q2 are reused from the shared question bank via exam_question_map.',
      is_published: true,
      created_at: now,
    },
    {
      exam_id: IDS.exams.mock3,
      category_id: IDS.categories.recruitment,
      exam_name: 'PE Teacher Recruitment — Screening Mock',
      duration_minutes: 25,
      total_marks: 10,
      instructions:
        'Designed for TGT / PGT Physical Education Teacher recruitment exams. Contains 8 questions across Test & Measurement and Sports Coaching & Pedagogy. Review your palette carefully before clicking Submit Exam.',
      is_published: true,
      created_at: now,
    },
  ];

  const exam_sections: ExamSection[] = [
    // Free Full-Length Mock Test
    { section_id: IDS.sections.freePhysiology, exam_id: IDS.exams.freeMock, section_name: 'Anatomy & Exercise Physiology', section_order: 1 },
    { section_id: IDS.sections.freeBiomechanics, exam_id: IDS.exams.freeMock, section_name: 'Biomechanics & Kinesiology', section_order: 2 },
    { section_id: IDS.sections.freeTraining, exam_id: IDS.exams.freeMock, section_name: 'Sports Training, Psychology & Measurement', section_order: 3 },
    // Mock Test 1
    { section_id: IDS.sections.e1Anatomy, exam_id: IDS.exams.mock1, section_name: 'Anatomy', section_order: 1 },
    { section_id: IDS.sections.e1Psychology, exam_id: IDS.exams.mock1, section_name: 'Sports Psychology', section_order: 2 },
    { section_id: IDS.sections.e1Training, exam_id: IDS.exams.mock1, section_name: 'Sports Training', section_order: 3 },
    // Mock Test 2
    { section_id: IDS.sections.e2Physiology, exam_id: IDS.exams.mock2, section_name: 'Exercise Physiology', section_order: 1 },
    { section_id: IDS.sections.e2Biomechanics, exam_id: IDS.exams.mock2, section_name: 'Biomechanics', section_order: 2 },
    { section_id: IDS.sections.e2Training, exam_id: IDS.exams.mock2, section_name: 'Sports Training', section_order: 3 },
    // Mock Test 3
    { section_id: IDS.sections.e3Measurement, exam_id: IDS.exams.mock3, section_name: 'Test & Measurement', section_order: 1 },
    { section_id: IDS.sections.e3Pedagogy, exam_id: IDS.exams.mock3, section_name: 'Sports Coaching & Pedagogy', section_order: 2 },
  ];

  const questions: Question[] = [];
  const question_options: QuestionOption[] = [];
  const question_answer_key: QuestionAnswerKey[] = [];

  for (let i = 0; i < RAW_QUESTIONS.length; i++) {
    const raw = RAW_QUESTIONS[i];
    questions.push({
      question_id: raw.id,
      question_text: raw.question_text,
      question_type: raw.question_type,
      image_url: raw.image_url,
      topic: raw.topic,
      difficulty: raw.difficulty,
      is_active: true,
      created_at: now,
    });

    let correctOptionId = '';
    raw.options.forEach((optText, idx) => {
      const optNumber = String(i * 4 + idx + 1).padStart(4, '0');
      const optionId = `66666666-6666-4666-8666-66666666${optNumber}`;
      if (idx === raw.correctIndex) {
        correctOptionId = optionId;
      }
      question_options.push({
        option_id: optionId,
        question_id: raw.id,
        option_text: optText,
        option_order: idx + 1,
      });
    });

    question_answer_key.push({
      question_id: raw.id,
      correct_option_id: correctOptionId,
      explanation: raw.explanation,
    });
  }

  const qId = (n: number) => RAW_QUESTIONS[n - 1].id;

  const exam_question_map: ExamQuestionMap[] = [
    // Free Full-Length Mock Test: 20 questions (+1 / -0.25) across 3 sections with shared passages & diagrams
    { exam_id: IDS.exams.freeMock, question_id: qId(21), section_id: IDS.sections.freePhysiology, question_number: 1, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(22), section_id: IDS.sections.freePhysiology, question_number: 2, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(23), section_id: IDS.sections.freePhysiology, question_number: 3, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(1), section_id: IDS.sections.freePhysiology, question_number: 4, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(11), section_id: IDS.sections.freePhysiology, question_number: 5, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(2), section_id: IDS.sections.freePhysiology, question_number: 6, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(3), section_id: IDS.sections.freePhysiology, question_number: 7, marks: 1, negative_marks: 0.25 },

    { exam_id: IDS.exams.freeMock, question_id: qId(24), section_id: IDS.sections.freeBiomechanics, question_number: 8, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(25), section_id: IDS.sections.freeBiomechanics, question_number: 9, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(13), section_id: IDS.sections.freeBiomechanics, question_number: 10, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(14), section_id: IDS.sections.freeBiomechanics, question_number: 11, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(15), section_id: IDS.sections.freeBiomechanics, question_number: 12, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(4), section_id: IDS.sections.freeBiomechanics, question_number: 13, marks: 1, negative_marks: 0.25 },

    { exam_id: IDS.exams.freeMock, question_id: qId(5), section_id: IDS.sections.freeTraining, question_number: 14, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(6), section_id: IDS.sections.freeTraining, question_number: 15, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(7), section_id: IDS.sections.freeTraining, question_number: 16, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(8), section_id: IDS.sections.freeTraining, question_number: 17, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(9), section_id: IDS.sections.freeTraining, question_number: 18, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(16), section_id: IDS.sections.freeTraining, question_number: 19, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.freeMock, question_id: qId(26), section_id: IDS.sections.freeTraining, question_number: 20, marks: 1, negative_marks: 0.25 },

    // Exam 1: 10 questions (1 mark each, 0.25 negative)
    { exam_id: IDS.exams.mock1, question_id: qId(1), section_id: IDS.sections.e1Anatomy, question_number: 1, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(3), section_id: IDS.sections.e1Anatomy, question_number: 2, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(4), section_id: IDS.sections.e1Anatomy, question_number: 3, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(11), section_id: IDS.sections.e1Anatomy, question_number: 4, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(5), section_id: IDS.sections.e1Psychology, question_number: 5, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(6), section_id: IDS.sections.e1Psychology, question_number: 6, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(7), section_id: IDS.sections.e1Psychology, question_number: 7, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(8), section_id: IDS.sections.e1Training, question_number: 8, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(9), section_id: IDS.sections.e1Training, question_number: 9, marks: 1, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock1, question_id: qId(10), section_id: IDS.sections.e1Training, question_number: 10, marks: 1, negative_marks: 0.25 },

    // Exam 2: 8 questions (2 marks each, 0.50 negative) — reuses Q001 & Q002 just like Blueprint Table 8!
    { exam_id: IDS.exams.mock2, question_id: qId(2), section_id: IDS.sections.e2Physiology, question_number: 1, marks: 2, negative_marks: 0.5 },
    { exam_id: IDS.exams.mock2, question_id: qId(11), section_id: IDS.sections.e2Physiology, question_number: 2, marks: 2, negative_marks: 0.5 },
    { exam_id: IDS.exams.mock2, question_id: qId(12), section_id: IDS.sections.e2Physiology, question_number: 3, marks: 2, negative_marks: 0.5 },
    { exam_id: IDS.exams.mock2, question_id: qId(13), section_id: IDS.sections.e2Biomechanics, question_number: 4, marks: 2, negative_marks: 0.5 },
    { exam_id: IDS.exams.mock2, question_id: qId(1), section_id: IDS.sections.e2Biomechanics, question_number: 5, marks: 2, negative_marks: 0.5 },
    { exam_id: IDS.exams.mock2, question_id: qId(14), section_id: IDS.sections.e2Biomechanics, question_number: 6, marks: 2, negative_marks: 0.5 },
    { exam_id: IDS.exams.mock2, question_id: qId(15), section_id: IDS.sections.e2Biomechanics, question_number: 7, marks: 2, negative_marks: 0.5 },
    { exam_id: IDS.exams.mock2, question_id: qId(8), section_id: IDS.sections.e2Training, question_number: 8, marks: 2, negative_marks: 0.5 },

    // Exam 3: 8 questions (1.25 marks each, 0.25 negative)
    { exam_id: IDS.exams.mock3, question_id: qId(16), section_id: IDS.sections.e3Measurement, question_number: 1, marks: 1.25, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock3, question_id: qId(17), section_id: IDS.sections.e3Measurement, question_number: 2, marks: 1.25, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock3, question_id: qId(18), section_id: IDS.sections.e3Measurement, question_number: 3, marks: 1.25, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock3, question_id: qId(13), section_id: IDS.sections.e3Measurement, question_number: 4, marks: 1.25, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock3, question_id: qId(19), section_id: IDS.sections.e3Pedagogy, question_number: 5, marks: 1.25, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock3, question_id: qId(20), section_id: IDS.sections.e3Pedagogy, question_number: 6, marks: 1.25, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock3, question_id: qId(5), section_id: IDS.sections.e3Pedagogy, question_number: 7, marks: 1.25, negative_marks: 0.25 },
    { exam_id: IDS.exams.mock3, question_id: qId(9), section_id: IDS.sections.e3Pedagogy, question_number: 8, marks: 1.25, negative_marks: 0.25 },
  ];

  // Seed one completed attempt for Rahul Sharma (from the blueprint narrative!)
  const findCorrect = (qid: string) =>
    question_answer_key.find((k) => k.question_id === qid)!.correct_option_id;
  const findWrong = (qid: string) => {
    const correct = findCorrect(qid);
    return question_options.find((o) => o.question_id === qid && o.option_id !== correct)!.option_id;
  };

  const exam_attempts: ExamAttempt[] = [
    {
      attempt_id: IDS.attempts.rahulSample,
      user_id: IDS.users.rahul,
      exam_id: IDS.exams.mock1,
      started_at: '2026-11-28T09:10:00.000Z',
      submitted_at: '2026-11-28T09:28:40.000Z',
      status: 'submitted',
      score: 6.75,
      correct_count: 7,
      incorrect_count: 1,
      unanswered_count: 2,
    },
  ];

  const mock1Questions = exam_question_map
    .filter((m) => m.exam_id === IDS.exams.mock1)
    .sort((a, b) => a.question_number - b.question_number);

  const attempt_answers: AttemptAnswer[] = mock1Questions.map((m, idx) => {
    let selected: string | null = null;
    if (idx < 7) {
      selected = findCorrect(m.question_id);
    } else if (idx === 7) {
      selected = findWrong(m.question_id);
    }
    return {
      attempt_id: IDS.attempts.rahulSample,
      question_id: m.question_id,
      selected_option_id: selected,
      marked_for_review: idx === 5,
      updated_at: '2026-11-28T09:25:00.000Z',
    };
  });

  const bilingual = buildBilingualMock125Data('2026-12-03T10:00:00.000Z');

  return {
    profiles,
    exam_categories,
    exams: [exams[0], bilingual.exam, ...exams.slice(1)],
    exam_sections: [...exam_sections, ...bilingual.sections],
    questions: [...questions, ...bilingual.questions],
    question_options: [...question_options, ...bilingual.options],
    question_answer_key: [...question_answer_key, ...bilingual.answerKeys],
    exam_question_map: [...exam_question_map, ...bilingual.mappings],
    exam_attempts,
    attempt_answers,
  };
}
