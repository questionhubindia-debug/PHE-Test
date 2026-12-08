import type {
  Exam,
  ExamCategory,
  ExamQuestionMap,
  ExamSection,
  Question,
  QuestionAnswerKey,
  QuestionDifficulty,
  QuestionOption,
} from '../types/database.ts';
import { FREE_NINETY_MOCK_EXAM } from './freeNinetyMock.ts';

export const FREE_MOCK_CATEGORY_ID = '22222222-2222-4222-8222-222222222214';

export const RETIRED_FREE_MOCK_EXAM_IDS: string[] = Array.from(
  { length: 9 },
  (_, idx) => `33333333-3333-4333-8333-33333333${String(1011 + idx).padStart(4, '0')}`
);

export const FREE_MOCK_CATEGORY: ExamCategory = {
  category_id: FREE_MOCK_CATEGORY_ID,
  category_name: 'Free Mock Test',
  description:
    '100% Free Bilingual Physical Education Mock Tests (+3 / -1 Pattern) — 3 × 10-Question Sets and 1 × 90-MCQ Full Paper.',
};

export interface FreeTenMarkQuestionInput {
  question_id: string;
  question_text: string;
  topic: string;
  difficulty: QuestionDifficulty;
  options: [string, string, string, string];
  option_ids: [string, string, string, string];
  correct_index: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface FreeTenMarkExamBlueprint {
  exam_id: string;
  section_id: string;
  section_name: string;
  exam_name: string;
  duration_minutes: number;
  instructions: string;
  created_at: string;
  questions: FreeTenMarkQuestionInput[];
}

function makeUuid(prefix: string, index: number): string {
  return `${prefix}${String(index).padStart(4, '0')}`;
}

export const FREE_TEN_MARK_EXAMS: FreeTenMarkExamBlueprint[] = [
  {
    exam_id: '33333333-3333-4333-8333-333333331001',
    section_id: '44444444-4444-4444-8444-444444441001',
    section_name: 'Section A: Physical Education MCQs (Q1–10)',
    exam_name: 'Physical Education Free Mock Test – Set 1 (30 Marks)',
    duration_minutes: 10,
    created_at: '2026-12-07T18:00:00.000Z',
    instructions:
      '10 Bilingual Physical Education MCQs (TGT / PGT / KVS / NVS / DSSSB / EMRS pattern).\nOfficial +3 / -1 marking: +3 marks per correct answer (Total: 30 Marks) and -1 negative marking for wrong answers.\nSwitch seamlessly between English, हिन्दी, or Dual view inside the CBT interface.\nDetailed bilingual explanations and revision keys unlock immediately after submission.',
    questions: [
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1001),
        question_text:
          'Which digestive enzyme separates casein from milk or curdles milk protein during digestion? / पाचन के दौरान कौन-सा पाचक एंजाइम दूध से केसिन (casein) को अलग करता है या दूध के प्रोटीन को जमाता है?',
        topic: 'Anatomy & Physiology',
        difficulty: 'Easy',
        options: [
          'Rennin / रेनिन',
          'Amylase / एमाइलेज',
          'Lipase / लाइपेज',
          'Maltase / माल्टेज',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1001),
          makeUuid('66666666-6666-4666-8666-66666666', 1002),
          makeUuid('66666666-6666-4666-8666-66666666', 1003),
          makeUuid('66666666-6666-4666-8666-66666666', 1004),
        ],
        correct_index: 0,
        explanation:
          'Rennin (chymosin) curdles milk protein (casein) in the stomach. Amylase digests starch and carbohydrates, lipase digests fats and lipids, and maltase breaks down maltose into glucose. / रेनिन आमाशय में दूध के प्रोटीन (केसिन) को जमाता है। एमाइलेज कार्बोहाइड्रेट और स्टार्च, लाइपेज वसा तथा माल्टेज माल्टोज का पाचन करता है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1002),
        question_text:
          'Which of the following is NOT a synovial joint? / निम्नलिखित में से कौन-सा एक साइनोवियल जोड़ (synovial joint) नहीं है?',
        topic: 'Kinesiology & Biomechanics',
        difficulty: 'Easy',
        options: [
          'Pivot joint / पिवट जोड़ (Pivot joint)',
          'Saddle joint / सैडल जोड़ (Saddle joint)',
          'Hinge joint / हिंज जोड़ (Hinge joint)',
          'Fibrous joint / रेशेदार जोड़ (Fibrous joint)',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1005),
          makeUuid('66666666-6666-4666-8666-66666666', 1006),
          makeUuid('66666666-6666-4666-8666-66666666', 1007),
          makeUuid('66666666-6666-4666-8666-66666666', 1008),
        ],
        correct_index: 3,
        explanation:
          'Fibrous joints are immovable or fixed joints (such as cranial sutures), whereas pivot, saddle, and hinge joints are freely movable synovial joints. / रेशेदार जोड़ अचल या स्थिर जोड़ हैं (जैसे कपाल के सीवन), जबकि पिवट, सैडल और हिंज जोड़ गतिशील साइनोवियल जोड़ हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1003),
        question_text:
          'Pellagra is caused by a deficiency of which vitamin? / पेलाग्रा (Pellagra) किस विटामिन की कमी से होता है?',
        topic: 'Health, Nutrition & Sports Medicine',
        difficulty: 'Easy',
        options: [
          'Vitamin B1 (Thiamine) / विटामिन B1 (थायमिन)',
          'Vitamin B3 (Niacin) / विटामिन B3 (नियासिन)',
          'Vitamin B12 (Cobalamin) / विटामिन B12 (कोबालामिन)',
          'Vitamin K (Phylloquinone) / विटामिन K (फाइलोक्विनोन)',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1009),
          makeUuid('66666666-6666-4666-8666-66666666', 1010),
          makeUuid('66666666-6666-4666-8666-66666666', 1011),
          makeUuid('66666666-6666-4666-8666-66666666', 1012),
        ],
        correct_index: 1,
        explanation:
          'Vitamin B3 (niacin) deficiency causes pellagra. Vitamin B1 deficiency causes beriberi, vitamin B12 deficiency is linked to megaloblastic or pernicious anemia, and vitamin K is required for blood clotting. / विटामिन B3 (नियासिन) की कमी से पेलाग्रा होता है। विटामिन B1 की कमी से बेरी-बेरी, विटामिन B12 से रक्ताल्पता और विटामिन K रक्त के थक्के जमने से संबंधित है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1004),
        question_text:
          'What is the narrow gap between a motor neuron and a muscle fiber where chemical neurotransmission occurs? / मोटर न्यूरॉन और पेशी तंतु के बीच का वह संकीर्ण स्थान जहाँ रासायनिक संकेत संचरण होता है, क्या कहलाता है?',
        topic: 'Anatomy & Physiology',
        difficulty: 'Medium',
        options: [
          'Synovial cavity / साइनोवियल गुहा',
          'Neuromuscular junction / न्यूरोमस्कुलर जंक्शन',
          'Sarcomere / सार्कोमियर',
          'Haversian canal / हैवर्सियन नलिका',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1013),
          makeUuid('66666666-6666-4666-8666-66666666', 1014),
          makeUuid('66666666-6666-4666-8666-66666666', 1015),
          makeUuid('66666666-6666-4666-8666-66666666', 1016),
        ],
        correct_index: 1,
        explanation:
          'The neuromuscular junction is the synaptic gap between a motor neuron terminal and the muscle fiber membrane where acetylcholine transmits the impulse. Sarcomere is the contractile unit of muscle; Haversian canal is in compact bone. / न्यूरोमस्कुलर जंक्शन मोटर न्यूरॉन और पेशी तंतु के बीच का संधि-स्थान है जहाँ रासायनिक संकेत संचरण होता है। सार्कोमियर पेशी की संकुचन इकाई है और हैवर्सियन नलिका अस्थि में पाई जाती है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1005),
        question_text:
          'In weightlifting competitions, what color are the standard 25 kg and 2.5 kg weight plates? / भारोत्तोलन स्पर्धाओं में मानक 25 किग्रा और 2.5 किग्रा की भार प्लेटों (weight plates) का रंग क्या होता है?',
        topic: 'Games, Athletics & Sports Rules',
        difficulty: 'Medium',
        options: [
          'Blue / नीला',
          'Yellow / पीला',
          'Red / लाल',
          'Green / हरा',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1017),
          makeUuid('66666666-6666-4666-8666-66666666', 1018),
          makeUuid('66666666-6666-4666-8666-66666666', 1019),
          makeUuid('66666666-6666-4666-8666-66666666', 1020),
        ],
        correct_index: 2,
        explanation:
          'In standard weightlifting discs, red denotes 25 kg and 2.5 kg plates; blue denotes 20 kg and 2 kg; yellow denotes 15 kg and 1.5 kg; green denotes 10 kg. / मानक भारोत्तोलन प्लेटों में लाल रंग 25 किग्रा और 2.5 किग्रा की प्लेटों का होता है; नीला 20 किग्रा व 2 किग्रा, पीला 15 किग्रा व 1.5 किग्रा तथा हरा 10 किग्रा का होता है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1006),
        question_text:
          'In a triple jump attempt, what is a foul jump commonly termed? / ट्रिपल जंप स्पर्धा के प्रयास के दौरान फाउल जंप को सामान्यतः क्या कहा जाता है?',
        topic: 'Games, Athletics & Sports Rules',
        difficulty: 'Easy',
        options: [
          'Scratch / स्क्रैच',
          'Fault / फॉल्ट',
          'Let / लेट',
          'Dead ball / डेड बॉल',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1021),
          makeUuid('66666666-6666-4666-8666-66666666', 1022),
          makeUuid('66666666-6666-4666-8666-66666666', 1023),
          makeUuid('66666666-6666-4666-8666-66666666', 1024),
        ],
        correct_index: 0,
        explanation:
          'A foul attempt in horizontal jumps (long jump and triple jump) is called a scratch. Let and dead ball belong to racket and ball sports rather than athletics jump fouls. / क्षैतिज कूद (लॉन्ग जंप व ट्रिपल जंप) में फाउल प्रयास को स्क्रैच कहा जाता है। लेट और डेड बॉल अन्य खेलों की शब्दावली हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1007),
        question_text:
          'What is the standard chest compression-to-rescue breath ratio for adult cardiopulmonary resuscitation (CPR)? / वयस्क कार्डियोपल्मोनरी रिससिटेशन (CPR) प्रदान करते समय छाती संपीडन (chest compressions) और कृत्रिम श्वास (rescue breaths) का मानक अनुपात क्या है?',
        topic: 'Health, Nutrition & Sports Medicine',
        difficulty: 'Easy',
        options: ['15 : 2', '30 : 2', '30 : 5', '50 : 2'],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1025),
          makeUuid('66666666-6666-4666-8666-66666666', 1026),
          makeUuid('66666666-6666-4666-8666-66666666', 1027),
          makeUuid('66666666-6666-4666-8666-66666666', 1028),
        ],
        correct_index: 1,
        explanation:
          'Standard adult CPR uses 30 chest compressions to 2 rescue breaths (30:2). Ratios like 15:2, 30:5, or 50:2 do not match standard resuscitation guidelines. / वयस्क CPR में 30 छाती संपीडन और 2 कृत्रिम श्वास (30:2) का मानक अनुपात अपनाया जाता है। 15:2, 30:5 या 50:2 मानक अनुपात नहीं हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1008),
        question_text:
          "What is the standard barrier (hurdle) height in the women's 3000 m steeplechase event in athletics? / एथलेटिक्स में महिला 3000 मीटर स्टीपलचेज स्पर्धा में बाधा (hurdle) की मानक ऊँचाई कितनी होती है?",
        topic: 'Games, Athletics & Sports Rules',
        difficulty: 'Medium',
        options: ['0.762 m', '0.840 m', '0.914 m', '1.067 m'],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1029),
          makeUuid('66666666-6666-4666-8666-66666666', 1030),
          makeUuid('66666666-6666-4666-8666-66666666', 1031),
          makeUuid('66666666-6666-4666-8666-66666666', 1032),
        ],
        correct_index: 0,
        explanation:
          "The barrier height for the women's 3000 m steeplechase is 0.762 m (76.2 cm), whereas the men's 3000 m steeplechase barrier height is 0.914 m (91.4 cm). / महिला 3000 मीटर स्टीपलचेज में बाधा की ऊँचाई 0.762 मीटर (76.2 सेमी) होती है, जबकि पुरुषों के लिए यह 0.914 मीटर (91.4 सेमी) होती है।",
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1009),
        question_text:
          'Which muscle is commonly referred to as the "boxer\'s muscle"? / किस पेशी को सामान्यतः "बॉक्सर्स मसल" (boxer\'s muscle) कहा जाता है?',
        topic: 'Anatomy & Physiology',
        difficulty: 'Medium',
        options: [
          'Pectoralis major / पेक्टोरलिस मेजर',
          'Serratus anterior / सेरेटस एंटीरियर',
          'Sartorius / सार्टोरियस',
          'Deltoid / डेल्टॉइड',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1033),
          makeUuid('66666666-6666-4666-8666-66666666', 1034),
          makeUuid('66666666-6666-4666-8666-66666666', 1035),
          makeUuid('66666666-6666-4666-8666-66666666', 1036),
        ],
        correct_index: 1,
        explanation:
          'Serratus anterior protracts and upwardly rotates the scapula during punching and pushing movements, earning the name "boxer\'s muscle." Pectoralis major is a primary chest adductor and flexor; sartorius is a thigh flexor; deltoid abducts the arm. / सेरेटस एंटीरियर पेशी प्रहार और धक्का देने की क्रिया में स्कैपुला को आगे व ऊपर घुमाती है, इसलिए इसे "बॉक्सर्स मसल" कहा जाता है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1010),
        question_text:
          'What is the standard international water temperature range for competitive swimming pools? / अंतर्राष्ट्रीय स्तर के प्रतिस्पर्धी तैराकी पूल के लिए पानी का मानक तापमान परिसर क्या है?',
        topic: 'Games, Athletics & Sports Rules',
        difficulty: 'Easy',
        options: [
          '18°C to 20°C / 18°C से 20°C',
          '25°C to 28°C (approx. 26°C–27°C in competition standards) / 25°C से 28°C (प्रतियोगिता मानकों में प्रायः 26°C–27°C)',
          '32°C to 34°C / 32°C से 34°C',
          '38°C to 40°C / 38°C से 40°C',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1037),
          makeUuid('66666666-6666-4666-8666-66666666', 1038),
          makeUuid('66666666-6666-4666-8666-66666666', 1039),
          makeUuid('66666666-6666-4666-8666-66666666', 1040),
        ],
        correct_index: 1,
        explanation:
          'Competition swimming pools are maintained around 25°C to 28°C (commonly cited around 26°C–27°C in international competition standards) for thermal comfort and performance. / प्रतिस्पर्धी तैराकी पूल का तापमान सामान्यतः 25°C से 28°C (अंतर्राष्ट्रीय मानकों में प्रायः 26°C–27°C) रखा जाता है।',
      },
    ],
  },
  {
    exam_id: '33333333-3333-4333-8333-333333331004',
    section_id: '44444444-4444-4444-8444-444444441004',
    section_name: 'Section A: Physical Education MCQs (Q1–10)',
    exam_name: 'Physical Education Free Mock Test – Set 2 (30 Marks)',
    duration_minutes: 10,
    created_at: '2026-12-07T18:05:00.000Z',
    instructions:
      'Set 2 — 10 Bilingual Physical Education MCQs (TGT / PGT / KVS / NVS / DSSSB / EMRS pattern).\nOfficial +3 / -1 marking: +3 marks per correct answer (Total: 30 Marks) and -1 negative marking for wrong answers.\nCovers Human Anatomy, YMCA & PE History, WHO Health, Sports Injuries, FIBA Basketball Court & Joint Mechanics.\nInstant bilingual answer key & rationales available immediately after submission.',
    questions: [
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1011),
        question_text:
          'Which of the following is the largest internal gland in the human body? / निम्नलिखित में से कौन-सी मानव शरीर की सबसे बड़ी आंतरिक ग्रंथि है?',
        topic: 'Anatomy & Physiology',
        difficulty: 'Easy',
        options: [
          'Pancreas / अग्न्याशय (पैंक्रियाज)',
          'Thyroid gland / थायरॉइड ग्रंथि',
          'Liver / यकृत (लीवर)',
          'Pituitary gland / पीयूष ग्रंथि (पिट्यूटरी)',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1041),
          makeUuid('66666666-6666-4666-8666-66666666', 1042),
          makeUuid('66666666-6666-4666-8666-66666666', 1043),
          makeUuid('66666666-6666-4666-8666-66666666', 1044),
        ],
        correct_index: 2,
        explanation:
          'The liver is the largest internal gland in the human body and secretes bile. The pancreas is a mixed (exocrine and endocrine) gland; thyroid and pituitary are smaller endocrine glands. / यकृत (लीवर) मानव शरीर की सबसे बड़ी आंतरिक ग्रंथि है जो पित्त स्रावित करती है। अग्न्याशय मिश्रित ग्रंथि है; थायरॉइड और पीयूष छोटी अंतःस्रावी ग्रंथियां हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1012),
        question_text:
          'Which statement accurately defines environment in contrast to heredity? / अनुवांशिकता (heredity) की तुलना में पर्यावरण (environment) को कौन-सा कथन सही रूप में परिभाषित करता है?',
        topic: 'Psychology, Learning & Philosophy',
        difficulty: 'Easy',
        options: [
          'Sum total of all inborn genetic traits / सभी जन्मजात आनुवंशिक गुणों का योग',
          'External forces, conditions, and influences surrounding and affecting an organism / जीव को घेरने तथा प्रभावित करने वाली बाहरी शक्तियाँ, परिस्थितियाँ और प्रभाव',
          'Fixed chromosomal makeup determined at conception / निषेचन के समय निर्धारित निश्चित गुणसूत्री संरचना',
          'Absence of physical and social stimuli / भौतिक एवं सामाजिक उद्दीपनों का अभाव',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1045),
          makeUuid('66666666-6666-4666-8666-66666666', 1046),
          makeUuid('66666666-6666-4666-8666-66666666', 1047),
          makeUuid('66666666-6666-4666-8666-66666666', 1048),
        ],
        correct_index: 1,
        explanation:
          'Environment comprises external surroundings and influences affecting an individual, whereas heredity refers to biological traits transmitted from parents and ancestors. / पर्यावरण व्यक्ति को प्रभावित करने वाली बाहरी परिस्थितियों और प्रभावों का समूह है, जबकि अनुवांशिकता माता-पिता और पूर्वजों से प्राप्त जैविक गुणों को दर्शाती है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1013),
        question_text:
          'Who established the YMCA College of Physical Education in Chennai (Madras), and in which year? / चेन्नई (मद्रास) में वाईएमसीए (YMCA) कॉलेज ऑफ फिजिकल एजुकेशन की स्थापना किसने और किस वर्ष की थी?',
        topic: 'History, Institutions & Awards',
        difficulty: 'Easy',
        options: [
          'P. M. Joseph; 1924',
          'H. C. Buck; 1920',
          'Carl Diem; 1920',
          'Wilhelm Wundt; 1919',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1049),
          makeUuid('66666666-6666-4666-8666-66666666', 1050),
          makeUuid('66666666-6666-4666-8666-66666666', 1051),
          makeUuid('66666666-6666-4666-8666-66666666', 1052),
        ],
        correct_index: 1,
        explanation:
          'H. C. Buck founded the YMCA College of Physical Education in 1920 in Chennai (then Madras). Carl Diem established the first sports psychology laboratory in 1920 in Berlin; Wilhelm Wundt opened the first experimental psychology lab in 1879 in Leipzig. / एच. सी. बक ने 1920 में चेन्नई (मद्रास) में वाईएमसीए कॉलेज ऑफ फिजिकल एजुकेशन की स्थापना की। कार्ल डीम 1920 की खेल मनोविज्ञान प्रयोगशाला और विल्हेम वुंट 1879 की प्रयोगशाला से जुड़े हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1014),
        question_text:
          'According to the World Health Organization (WHO), which statement defines health? / विश्व स्वास्थ्य संगठन (WHO) के अनुसार, स्वास्थ्य को कौन-सा कथन परिभाषित करता है?',
        topic: 'Health, Nutrition & Sports Medicine',
        difficulty: 'Easy',
        options: [
          'Complete absence of physical illness only / केवल शारीरिक बीमारी का पूर्ण अभाव',
          'State of complete physical, mental, and social well-being, and not merely the absence of disease or infirmity / पूर्ण शारीरिक, मानसिक और सामाजिक कल्याण की स्थिति, न कि केवल रोग या दुर्बलता का अभाव',
          'High muscular strength and cardiorespiratory endurance alone / केवल उच्च पेशीय शक्ति और हृदय-श्वसन सहनशक्ति',
          'Temporary freedom from acute infection / तीव्र संक्रमण से अस्थायी मुक्ति',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1053),
          makeUuid('66666666-6666-4666-8666-66666666', 1054),
          makeUuid('66666666-6666-4666-8666-66666666', 1055),
          makeUuid('66666666-6666-4666-8666-66666666', 1056),
        ],
        correct_index: 1,
        explanation:
          'The WHO defines health as a state of complete physical, mental, and social well-being, not merely the absence of disease or infirmity. / WHO के अनुसार स्वास्थ्य केवल रोग या दुर्बलता का अभाव नहीं, बल्कि पूर्ण शारीरिक, मानसिक और सामाजिक कल्याण की स्थिति है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1015),
        question_text:
          'What is the normal white blood cell (leukocyte) count range in a healthy adult human being? / एक स्वस्थ वयस्क मानव में श्वेत रक्त कणिकाओं (WBC या ल्यूकोसाइट्स) की सामान्य संख्या का परिसर क्या है?',
        topic: 'Anatomy & Physiology',
        difficulty: 'Easy',
        options: [
          '5,000 to 9,000 per cubic millimeter (approx. 4,500–11,000 per mm³) / 5,000 से 9,000 प्रति घन मिलीमीटर (लगभग 4,500–11,000 प्रति mm³)',
          '150,000 to 400,000 per cubic millimeter / 150,000 से 400,000 प्रति घन मिलीमीटर',
          '10 million to 12 million per cubic millimeter / 10 लाख से 12 लाख प्रति घन मिलीमीटर',
          '500 to 1,200 per cubic millimeter / 500 से 1,200 प्रति घन मिलीमीटर',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1057),
          makeUuid('66666666-6666-4666-8666-66666666', 1058),
          makeUuid('66666666-6666-4666-8666-66666666', 1059),
          makeUuid('66666666-6666-4666-8666-66666666', 1060),
        ],
        correct_index: 0,
        explanation:
          'Normal adult WBC counts fall around 5,000 to 9,000 per mm³ (broad clinical reference ~4,500–11,000 per mm³). Platelets are ~150,000–400,000 per mm³, and RBCs are measured in millions per mm³. / सामान्य वयस्क में WBC संख्या लगभग 5,000 से 9,000 प्रति mm³ (व्यापक संदर्भ ~4,500–11,000 प्रति mm³) होती है। प्लेटलेट्स 1,50,000–4,00,000 प्रति mm³ और RBC लाखों प्रति mm³ में होते हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1016),
        question_text:
          "Who propounded the Trial and Error theory of learning? / अधिगम के 'प्रयत्न एवं भूल' (Trial and Error) सिद्धांत का प्रतिपादन किसने किया था?",
        topic: 'Psychology, Learning & Philosophy',
        difficulty: 'Easy',
        options: [
          'Ivan Pavlov / इवान पावलोव',
          'Edward L. Thorndike / एडवर्ड एल. थार्नडाइक',
          'Kurt Lewin / कर्ट लेविन',
          'B. F. Skinner / बी. एफ. स्किनर',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1061),
          makeUuid('66666666-6666-4666-8666-66666666', 1062),
          makeUuid('66666666-6666-4666-8666-66666666', 1063),
          makeUuid('66666666-6666-4666-8666-66666666', 1064),
        ],
        correct_index: 1,
        explanation:
          'Edward L. Thorndike formulated the Trial and Error learning theory using puzzle-box experiments. Pavlov is known for classical conditioning; Kurt Lewin for field theory; B. F. Skinner for operant conditioning. / एडवर्ड एल. थार्नडाइक ने प्रयत्न एवं भूल सिद्धांत दिया। पावलोव शास्त्रीय अनुबंधन, कर्ट लेविन क्षेत्र सिद्धांत और बी. एफ. स्किनर क्रिया-प्रसूत अनुबंधन से संबंधित हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1017),
        question_text:
          "What is a strain in sports injuries? / खेल चोटों में 'स्ट्रेन' (Strain) क्या है?",
        topic: 'Health, Nutrition & Sports Medicine',
        difficulty: 'Easy',
        options: [
          'Stretching or tearing of a ligament / स्नायुबंधन (लिगामेंट) का खिंचना या फटना',
          'Stretching or tearing of a muscle or tendon / पेशी या कंडरा (टेंडन) का खिंचना या फटना',
          'Complete fracture of a long bone / लंबी अस्थि का पूर्ण फ्रैक्चर',
          'Dislocation of a synovial joint / साइनोवियल संधि का विस्थापन',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1065),
          makeUuid('66666666-6666-4666-8666-66666666', 1066),
          makeUuid('66666666-6666-4666-8666-66666666', 1067),
          makeUuid('66666666-6666-4666-8666-66666666', 1068),
        ],
        correct_index: 1,
        explanation:
          'A strain is an injury to a muscle or tendon (muscle pull or tear), whereas a sprain is an injury to a ligament. Fractures involve bone breaks, and dislocations involve joint displacement. / स्ट्रेन पेशी या कंडरा (टेंडन) की चोट है, जबकि स्प्रेन लिगामेंट की चोट है। फ्रैक्चर अस्थि टूटने और डिसलोकेशन जोड़ खिसकने से जुड़ा है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1018),
        question_text:
          'What are the standard dimensions (length × width) of a basketball court under FIBA and international rules? / FIBA एवं अंतरराष्ट्रीय नियमों के अंतर्गत बास्केटबॉल कोर्ट के मानक आयाम (लंबाई × चौड़ाई) क्या हैं?',
        topic: 'Games, Athletics & Sports Rules',
        difficulty: 'Easy',
        options: ['20 m × 10 m', '28 m × 15 m', '30 m × 18 m', '24 m × 12 m'],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1069),
          makeUuid('66666666-6666-4666-8666-66666666', 1070),
          makeUuid('66666666-6666-4666-8666-66666666', 1071),
          makeUuid('66666666-6666-4666-8666-66666666', 1072),
        ],
        correct_index: 1,
        explanation:
          'Standard basketball court dimensions are 28 m × 15 m (with a center circle diameter of 3.6 m). Other listed dimensions do not match standard basketball court measurements. / बास्केटबॉल कोर्ट के मानक आयाम 28 मीटर × 15 मीटर (केंद्रीय वृत्त व्यास 3.6 मीटर) होते हैं। अन्य दिए गए माप मानक कोर्ट के नहीं हैं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1019),
        question_text:
          'Which blood group is traditionally termed the "universal donor" for red blood cells? / किस रक्त समूह को पारंपरिक रूप से लाल रक्त कोशिकाओं के लिए "सार्वभौमिक दाता" (Universal Donor) कहा जाता है?',
        topic: 'Anatomy & Physiology',
        difficulty: 'Easy',
        options: [
          'Group A / वर्ग A',
          'Group B / वर्ग B',
          'Group AB / वर्ग AB',
          'Group O / वर्ग O',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1073),
          makeUuid('66666666-6666-4666-8666-66666666', 1074),
          makeUuid('66666666-6666-4666-8666-66666666', 1075),
          makeUuid('66666666-6666-4666-8666-66666666', 1076),
        ],
        correct_index: 3,
        explanation:
          'Group O lacks A and B antigens on red blood cells (particularly O-negative for universal red-cell donation), whereas Group AB is the universal recipient for red cells. / रक्त समूह O की लाल रक्त कणिकाओं पर A व B प्रतिजन नहीं होते (विशेषतः O-नेगेटिव सार्वभौमिक दाता), जबकि AB सार्वभौमिक ग्राही है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1020),
        question_text:
          'Which joint type connects the first metacarpal with the trapezium carpal bone at the base of the thumb? / अंगूठे के आधार पर पहली मेटाकार्पल और ट्रैपीज़ियम कार्पल अस्थि को कौन-सा संधि प्रकार जोड़ता है?',
        topic: 'Kinesiology & Biomechanics',
        difficulty: 'Medium',
        options: [
          'Saddle joint / सैडल संधि',
          'Pivot joint / पिवट संधि',
          'Hinge joint / हिंज संधि',
          'Ball-and-socket joint / कंदुक-खल्लिका संधि',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1077),
          makeUuid('66666666-6666-4666-8666-66666666', 1078),
          makeUuid('66666666-6666-4666-8666-66666666', 1079),
          makeUuid('66666666-6666-4666-8666-66666666', 1080),
        ],
        correct_index: 0,
        explanation:
          'The carpometacarpal joint of the thumb (between the first metacarpal and trapezium) is a classic saddle joint, allowing flexion, extension, abduction, adduction, and opposition. / अंगूठे की कार्पोमेटाकार्पल संधि (पहली मेटाकार्पल व ट्रैपीजियम के बीच) सैडल संधि का प्रमुख उदाहरण है, जो अंगूठे की बहु-दिशात्मक गति व सम्मुखीकरण में सहायक है।',
      },
    ],
  },
  {
    exam_id: '33333333-3333-4333-8333-333333331005',
    section_id: '44444444-4444-4444-8444-444444441005',
    section_name: 'Section A: Physical Education MCQs (Q1–10)',
    exam_name: 'Physical Education Free Mock Test – Set 3 (30 Marks)',
    duration_minutes: 10,
    created_at: '2026-12-07T18:10:00.000Z',
    instructions:
      'Set 3 — 10 Bilingual Physical Education MCQs (TGT / PGT / KVS / NVS / DSSSB / EMRS pattern).\nOfficial +3 / -1 marking: +3 marks per correct answer (Total: 30 Marks) and -1 negative marking for wrong answers.\nCovers Bacterial Pathogens, Sports Nutrition, Maslow Hierarchy, Olympic History, Hockey Cards, Hurdles & Endocrine Pancreas.\nInstant bilingual answer key & rationales available immediately after submission.',
    questions: [
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1021),
        question_text:
          "Match the following bacterial diseases with their causative pathogens: (1) Whooping cough [Pertussis] — (i) Mycobacterium leprae; (2) Leprosy [Hansen's disease] — (ii) Clostridium tetani; (3) Tetanus — (iii) Bordetella pertussis; (4) Tuberculosis — (iv) Mycobacterium tuberculosis / निम्नलिखित जीवाणु जनित रोगों का उनके रोगजनक कारकों से मिलान कीजिए: (1) काली खांसी — (i) माइकोबैक्टीरियम लेप्री; (2) कुष्ठ रोग — (ii) क्लॉस्ट्रिडियम टिटेनाई; (3) धनुस्तंभ (टिटनेस) — (iii) बोर्डेटेला पर्टुसिस; (4) क्षय रोग (टीबी) — (iv) माइकोबैक्टीरियम ट्यूबरकुलोसिस",
        topic: 'Health, Nutrition & Sports Medicine',
        difficulty: 'Medium',
        options: [
          '1-(iii), 2-(i), 3-(ii), 4-(iv)',
          '1-(i), 2-(iii), 3-(iv), 4-(ii)',
          '1-(ii), 2-(iv), 3-(i), 4-(iii)',
          '1-(iv), 2-(ii), 3-(iii), 4-(i)',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1081),
          makeUuid('66666666-6666-4666-8666-66666666', 1082),
          makeUuid('66666666-6666-4666-8666-66666666', 1083),
          makeUuid('66666666-6666-4666-8666-66666666', 1084),
        ],
        correct_index: 0,
        explanation:
          "Whooping cough is caused by Bordetella pertussis; leprosy (Hansen's disease) by Mycobacterium leprae; tetanus by Clostridium tetani; tuberculosis by Mycobacterium tuberculosis. / काली खांसी बोर्डेटेला पर्टुसिस, कुष्ठ रोग माइकोबैक्टीरियम लेप्री, टिटनेस क्लॉस्ट्रिडियम टिटेनाई और क्षय रोग माइकोबैक्टीरियम ट्यूबरकुलोसिस से होता है।",
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1022),
        question_text:
          'Which of the following foods contains the highest carbohydrate content per equal weight? / समान मात्रा में सेवन करने पर निम्नलिखित में से किस खाद्य पदार्थ में कार्बोहाइड्रेट की मात्रा सर्वाधिक होती है?',
        topic: 'Health, Nutrition & Sports Medicine',
        difficulty: 'Medium',
        options: [
          'Sweet potato / शकरकंद',
          'Potato / आलू',
          'Ripe banana / पका केला',
          'Sapodilla (Chiku) / चीकू',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1085),
          makeUuid('66666666-6666-4666-8666-66666666', 1086),
          makeUuid('66666666-6666-4666-8666-66666666', 1087),
          makeUuid('66666666-6666-4666-8666-66666666', 1088),
        ],
        correct_index: 0,
        explanation:
          'Among these options, sweet potato has a higher carbohydrate concentration per unit weight than regular potato, ripe banana, and sapodilla. / दिए गए विकल्पों में शकरकंद में सामान्य आलू, पके केले और चीकू की तुलना में प्रति इकाई भार कार्बोहाइड्रेट की मात्रा अधिक होती है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1023),
        question_text:
          "According to Abraham Maslow's hierarchy of needs, which category forms the foundational basic level? / अब्राहम मैस्लो के आवश्यकता पदानुक्रम (hierarchy of needs) के अनुसार, कौन-सी श्रेणी मूलभूत आधार स्तर बनाती है?",
        topic: 'Psychology, Learning & Philosophy',
        difficulty: 'Easy',
        options: [
          'Safety needs / सुरक्षा आवश्यकताएं',
          'Physiological needs / दैहिक (शारीरिक) आवश्यकताएं',
          'Esteem needs / सम्मान आवश्यकताएं',
          'Self-actualization needs / आत्म-सिद्धि आवश्यकताएं',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1089),
          makeUuid('66666666-6666-4666-8666-66666666', 1090),
          makeUuid('66666666-6666-4666-8666-66666666', 1091),
          makeUuid('66666666-6666-4666-8666-66666666', 1092),
        ],
        correct_index: 1,
        explanation:
          "Physiological needs (air, water, food, shelter, sleep) sit at the base of Maslow's hierarchy, followed by safety, love and belonging, esteem, and self-actualization. / मैस्लो के पदानुक्रम के आधार पर दैहिक आवश्यकताएं (भोजन, जल, निद्रा, आश्रय) होती हैं, जिनके बाद सुरक्षा, स्नेह व संबद्धता, सम्मान और आत्म-सिद्धि आती हैं।",
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1024),
        question_text:
          'Which stadium in New Delhi was formerly known as Irwin Amphitheatre? / नई दिल्ली स्थित किस स्टेडियम को पहले इरविन एम्फीथियेटर (Irwin Amphitheatre) के नाम से जाना जाता था?',
        topic: 'History, Institutions & Awards',
        difficulty: 'Easy',
        options: [
          'Jawaharlal Nehru Stadium / जवाहरलाल नेहरू स्टेडियम',
          'Major Dhyan Chand National Stadium / मेजर ध्यानचंद नेशनल स्टेडियम',
          'Indira Gandhi Arena / इंदिरा गांधी एरिना',
          'Karni Singh Shooting Range / कर्णी सिंह शूटिंग रेंज',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1093),
          makeUuid('66666666-6666-4666-8666-66666666', 1094),
          makeUuid('66666666-6666-4666-8666-66666666', 1095),
          makeUuid('66666666-6666-4666-8666-66666666', 1096),
        ],
        correct_index: 1,
        explanation:
          'Major Dhyan Chand National Stadium in New Delhi was originally built as Irwin Amphitheatre and hosted hockey events during the 2010 Commonwealth Games. / नई दिल्ली का मेजर ध्यानचंद नेशनल स्टेडियम पहले इरविन एम्फीथियेटर के नाम से जाना जाता था।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1025),
        question_text:
          'Which sport term refers to a temporary warning card shown by an umpire in field hockey? / मैदानी हॉकी में अंपायर द्वारा दिखाई जाने वाली अस्थायी चेतावनी कार्ड को किस रूप में जाना जाता है?',
        topic: 'Games, Athletics & Sports Rules',
        difficulty: 'Easy',
        options: [
          'Green card / ग्रीन कार्ड',
          'Yellow card / येलो कार्ड',
          'Red card / रेड कार्ड',
          'White card / व्हाइट कार्ड',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1097),
          makeUuid('66666666-6666-4666-8666-66666666', 1098),
          makeUuid('66666666-6666-4666-8666-66666666', 1099),
          makeUuid('66666666-6666-4666-8666-66666666', 1100),
        ],
        correct_index: 0,
        explanation:
          'In field hockey, a green card is an official warning (temporary suspension in modern rules), a yellow card is a temporary suspension, and a red card is permanent expulsion from the match. / हॉकी में ग्रीन कार्ड चेतावनी (आधुनिक नियमों में अस्थायी निलंबन), येलो कार्ड अस्थायी निलंबन और रेड कार्ड स्थायी निष्कासन दर्शाता है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1026),
        question_text:
          'Which mosquito vector transmits yellow fever, dengue, and chikungunya? / येलो फीवर (पीत ज्वर), डेंगू और चिकनगुनिया का संचरण किस मच्छर वाहक द्वारा होता है?',
        topic: 'Health, Nutrition & Sports Medicine',
        difficulty: 'Easy',
        options: [
          'Anopheles mosquito / एनोफिलीज मच्छर',
          'Culex mosquito / क्यूलेक्स मच्छर',
          'Aedes aegypti mosquito / एडीज इजिप्टी मच्छर',
          'Housefly / घरेलू मक्खी',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1101),
          makeUuid('66666666-6666-4666-8666-66666666', 1102),
          makeUuid('66666666-6666-4666-8666-66666666', 1103),
          makeUuid('66666666-6666-4666-8666-66666666', 1104),
        ],
        correct_index: 2,
        explanation:
          'The Aedes aegypti mosquito transmits dengue, chikungunya, and yellow fever. Anopheles transmits malaria; houseflies mechanically spread enteric pathogens like cholera and typhoid rather than arboviral yellow fever. / एडीज इजिप्टी मच्छर डेंगू, चिकनगुनिया और येलो फीवर फैलाता है। एनोफिलीज मलेरिया फैलाता है; घरेलू मक्खी येलो फीवर की वाहक नहीं है।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1027),
        question_text:
          'In which Olympic Games were synthetic tracks first introduced alongside early anti-doping testing? / किस ओलंपिक खेलों में सिंथेटिक ट्रैक की शुरुआत और प्रारंभिक डोपिंग परीक्षण एक साथ देखने को मिले?',
        topic: 'History, Institutions & Awards',
        difficulty: 'Medium',
        options: [
          '1964 Tokyo Olympics / 1964 टोक्यो ओलंपिक',
          '1968 Mexico City Olympics / 1968 मेक्सिको सिटी ओलंपिक',
          '1972 Munich Olympics / 1972 म्यूनिख ओलंपिक',
          '1976 Montreal Olympics / 1976 मॉन्ट्रियल ओलंपिक',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1105),
          makeUuid('66666666-6666-4666-8666-66666666', 1106),
          makeUuid('66666666-6666-4666-8666-66666666', 1107),
          makeUuid('66666666-6666-4666-8666-66666666', 1108),
        ],
        correct_index: 1,
        explanation:
          'The 1968 Mexico City Olympics featured the first synthetic running track and introduced early Olympic anti-doping testing, alongside high-altitude sprint and jump records. / 1968 के मेक्सिको सिटी ओलंपिक में पहली बार सिंथेटिक ट्रैक और प्रारंभिक डोपिंग परीक्षण देखने को मिले।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1028),
        question_text:
          'In the 110 m hurdles event for men, what is the minimum standard height of a hurdle? / पुरुषों की 110 मीटर बाधा दौड़ (110 m hurdles) स्पर्धा में बाधा की न्यूनतम मानक ऊँचाई कितनी होती है?',
        topic: 'Games, Athletics & Sports Rules',
        difficulty: 'Medium',
        options: ['0.840 m', '0.914 m', '1.067 m', '1.140 m'],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1109),
          makeUuid('66666666-6666-4666-8666-66666666', 1110),
          makeUuid('66666666-6666-4666-8666-66666666', 1111),
          makeUuid('66666666-6666-4666-8666-66666666', 1112),
        ],
        correct_index: 2,
        explanation:
          "The standard hurdle height for the men's 110 m hurdles is 1.067 m (42 inches). Other heights (0.840 m, 0.914 m, 1.140 m) do not match the men's 110 m hurdle specification. / पुरुषों की 110 मीटर बाधा दौड़ के लिए मानक बाधा ऊँचाई 1.067 मीटर होती है। अन्य ऊंचाइयां इस स्पर्धा के मानक से भिन्न हैं।",
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1029),
        question_text:
          'Who was the first Indian male swimmer to swim across the English Channel? / इंग्लिश चैनल को तैरकर पार करने वाले पहले भारतीय पुरुष तैराक कौन थे?',
        topic: 'History, Institutions & Awards',
        difficulty: 'Easy',
        options: [
          'Arati Saha / आरती साहा',
          'Khajan Singh / खजान सिंह',
          'Mihir Sen / मिहिर सेन',
          'Sandeep Sejwal / संदीप सेजवाल',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1113),
          makeUuid('66666666-6666-4666-8666-66666666', 1114),
          makeUuid('66666666-6666-4666-8666-66666666', 1115),
          makeUuid('66666666-6666-4666-8666-66666666', 1116),
        ],
        correct_index: 2,
        explanation:
          'Mihir Sen was the first Indian man to swim across the English Channel (1958); Arati Saha was the first Indian woman to accomplish the feat (1959). / मिहिर सेन इंग्लिश चैनल पार करने वाले पहले भारतीय पुरुष तैराक थे; आरती साहा पहली भारतीय महिला तैराक थीं।',
      },
      {
        question_id: makeUuid('55555555-5555-4555-8555-55555555', 1030),
        question_text:
          'Which hormones are secreted by the islets of Langerhans in the endocrine pancreas? / अंतःस्रावी अग्न्याशय की लैंगरहैन्स द्वीपिकाओं (islets of Langerhans) द्वारा कौन-से हार्मोन स्रावित किए जाते हैं?',
        topic: 'Anatomy & Physiology',
        difficulty: 'Easy',
        options: [
          'Thyroxine and calcitonin / थायरॉक्सिन और कैल्सीटोनिन',
          'Insulin and glucagon / इंसुलिन और ग्लूकागॉन',
          'Adrenaline and cortisol / एड्रेनालिन और कॉर्टिसोल',
          'Melatonin and oxytocin / मेलाटोनिन और ऑक्सीटोसिन',
        ],
        option_ids: [
          makeUuid('66666666-6666-4666-8666-66666666', 1117),
          makeUuid('66666666-6666-4666-8666-66666666', 1118),
          makeUuid('66666666-6666-4666-8666-66666666', 1119),
          makeUuid('66666666-6666-4666-8666-66666666', 1120),
        ],
        correct_index: 1,
        explanation:
          'The islets of Langerhans in the pancreas secrete insulin (lowers blood glucose) and glucagon (raises blood glucose). Thyroxine and calcitonin come from the thyroid; adrenaline and cortisol from the adrenal glands. / अग्न्याशय की लैंगरहैन्स द्वीपिकाएं इंसुलिन (रक्त शर्करा घटाता है) और ग्लूकागॉन (रक्त शर्करा बढ़ाता है) स्रावित करती हैं।',
      },
    ],
  },
];

export function buildFreeTenMarkSeedRecords(): {
  category: ExamCategory;
  exams: Exam[];
  sections: ExamSection[];
  questions: Question[];
  options: QuestionOption[];
  answerKeys: QuestionAnswerKey[];
  mappings: ExamQuestionMap[];
} {
  const exams: Exam[] = [];
  const sections: ExamSection[] = [];
  const questions: Question[] = [];
  const options: QuestionOption[] = [];
  const answerKeys: QuestionAnswerKey[] = [];
  const mappings: ExamQuestionMap[] = [];

  for (const blueprint of [...FREE_TEN_MARK_EXAMS, FREE_NINETY_MOCK_EXAM]) {
    exams.push({
      exam_id: blueprint.exam_id,
      category_id: FREE_MOCK_CATEGORY_ID,
      exam_name: blueprint.exam_name,
      duration_minutes: blueprint.duration_minutes,
      total_marks: blueprint.questions.length * 3,
      instructions: blueprint.instructions,
      is_published: true,
      created_at: blueprint.created_at,
    });

    sections.push({
      section_id: blueprint.section_id,
      exam_id: blueprint.exam_id,
      section_name: blueprint.section_name,
      section_order: 1,
    });

    blueprint.questions.forEach((q, idx) => {
      questions.push({
        question_id: q.question_id,
        question_text: q.question_text,
        question_type: 'MCQ',
        image_url: null,
        topic: q.topic,
        difficulty: q.difficulty,
        is_active: true,
        created_at: blueprint.created_at,
      });

      q.options.forEach((optText, oIdx) => {
        options.push({
          option_id: q.option_ids[oIdx],
          question_id: q.question_id,
          option_text: optText,
          option_order: oIdx + 1,
        });
      });

      answerKeys.push({
        question_id: q.question_id,
        correct_option_id: q.option_ids[q.correct_index],
        explanation: q.explanation,
      });

      mappings.push({
        exam_id: blueprint.exam_id,
        question_id: q.question_id,
        section_id: blueprint.section_id,
        question_number: idx + 1,
        marks: 3,
        negative_marks: 1,
      });
    });
  }

  return {
    category: FREE_MOCK_CATEGORY,
    exams,
    sections,
    questions,
    options,
    answerKeys,
    mappings,
  };
}
