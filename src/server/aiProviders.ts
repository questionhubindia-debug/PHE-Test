import { GoogleGenAI, Type } from '@google/genai';
import type { AiProviderId } from '../types/admin.ts';
import type { QuestionDifficulty } from '../types/database.ts';

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const DEFAULT_NVIDIA_MODEL = process.env.NVIDIA_NIM_MODEL?.trim() || 'meta/llama-3.3-70b-instruct';
const MAX_PDF_BYTES = 12 * 1024 * 1024; // 12 MB

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '').trim();
}

function getNvidiaApiKey(): string {
  return (process.env.NVIDIA_NIM_API_KEY || '').trim();
}

export function getAiProviderStatus(): {
  gemini_configured: boolean;
  nvidia_nim_configured: boolean;
  default_gemini_model: string;
  default_nvidia_model: string;
} {
  return {
    gemini_configured: Boolean(getGeminiApiKey()),
    nvidia_nim_configured: Boolean(getNvidiaApiKey()),
    default_gemini_model: DEFAULT_GEMINI_MODEL,
    default_nvidia_model: DEFAULT_NVIDIA_MODEL,
  };
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Google Gemini API key is not configured on the server (Settings > Secrets).');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Sliding-window in-memory rate limiter for AI endpoints
const rateWindows = new Map<string, number[]>();

export function assertAiRateLimit(actorKey: string, maxPerHour: number): void {
  const limit = Math.max(5, Math.min(200, maxPerHour || 30));
  const now = Date.now();
  const oneHourAgo = now - 60 * 60 * 1000;
  const recent = (rateWindows.get(actorKey) ?? []).filter((ts) => ts > oneHourAgo);
  if (recent.length >= limit) {
    throw new Error(`AI rate limit reached (${limit} requests/hour). Please wait before retrying.`);
  }
  recent.push(now);
  rateWindows.set(actorKey, recent);
}

export interface GeneratedMcqCandidate {
  question_text: string;
  options: [string, string, string, string];
  correct_index: number;
  difficulty: QuestionDifficulty;
  explanation: string;
  validation_status: 'valid' | 'warning' | 'invalid';
  validation_notes: string[];
}

export function validateMcqCandidate(raw: {
  question_text?: unknown;
  options?: unknown;
  correct_index?: unknown;
  difficulty?: unknown;
  explanation?: unknown;
}, fallbackDifficulty: QuestionDifficulty): GeneratedMcqCandidate {
  const notes: string[] = [];
  const question_text = typeof raw.question_text === 'string' ? raw.question_text.trim() : '';
  const rawOpts = Array.isArray(raw.options) ? raw.options.map((o) => String(o ?? '').trim()) : [];
  const options: [string, string, string, string] = [
    rawOpts[0] ?? '',
    rawOpts[1] ?? '',
    rawOpts[2] ?? '',
    rawOpts[3] ?? '',
  ];

  const correct_index =
    typeof raw.correct_index === 'number' && Number.isInteger(raw.correct_index) && raw.correct_index >= 0 && raw.correct_index <= 3
      ? raw.correct_index
      : 0;

  const validDiffs: QuestionDifficulty[] = ['Easy', 'Medium', 'Hard'];
  const difficulty: QuestionDifficulty = validDiffs.includes(raw.difficulty as QuestionDifficulty)
    ? (raw.difficulty as QuestionDifficulty)
    : fallbackDifficulty;

  const explanation = typeof raw.explanation === 'string' ? raw.explanation.trim() : '';

  let hasHardError = false;
  if (question_text.length < 10) {
    notes.push('Question text is too short.');
    hasHardError = true;
  }
  if (options.some((o) => !o)) {
    notes.push('All 4 options must be non-empty.');
    hasHardError = true;
  }
  const uniqueOpts = new Set(options.map((o) => o.toLowerCase()));
  if (uniqueOpts.size < 4) {
    notes.push('Duplicate option text detected.');
    hasHardError = true;
  }
  if (typeof raw.correct_index !== 'number' || raw.correct_index < 0 || raw.correct_index > 3) {
    notes.push('Correct option index was out of range; verify carefully.');
  }
  if (explanation.length < 15) {
    notes.push('Explanation is missing or too brief.');
  }

  const validation_status: 'valid' | 'warning' | 'invalid' = hasHardError
    ? 'invalid'
    : notes.length > 0
      ? 'warning'
      : 'valid';

  return {
    question_text,
    options,
    correct_index,
    difficulty,
    explanation,
    validation_status,
    validation_notes: notes,
  };
}

// ---- 1. Student Answer Explanations (Google Gemini — Server-Side Only) ----

export async function generateStudentExplanationWithGemini(input: {
  question_text: string;
  options: string[];
  correct_option_text: string;
  selected_option_text: string | null;
  stored_explanation: string;
  topic: string;
  model?: string;
}): Promise<{ explanation: string; model: string; tokens_estimate: number }> {
  const ai = createGeminiClient();
  const model = input.model?.trim() || DEFAULT_GEMINI_MODEL;

  const prompt = [
    `Topic: ${input.topic}`,
    `Question: ${input.question_text}`,
    `Options:\n${input.options.map((opt, idx) => `${String.fromCharCode(65 + idx)}. ${opt}`).join('\n')}`,
    `Verified Correct Answer: ${input.correct_option_text}`,
    `Student Selected: ${input.selected_option_text ?? 'Unanswered'}`,
    `Reference Explanation: ${input.stored_explanation || 'None provided'}`,
    '',
    'Write a clear, concise Physical Education exam explanation (110-160 words):',
    '1) Explain why the verified correct answer is right using sports science / anatomy / training terminology.',
    '2) Briefly note why the student choice or main distractor is incorrect (if applicable).',
    '3) End with a 1-sentence exam memory tip.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a Physical Education and Sports Science exam tutor. Always stay strictly faithful to the verified correct answer provided by the CBT server. Never contradict the verified answer key.',
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty explanation.');
  }

  return {
    explanation: text,
    model,
    tokens_estimate: Math.round((prompt.length + text.length) / 4),
  };
}

// ---- 2. PDF Question Extraction & Semantic Structuring (Google Gemini Multimodal) ----

export interface ExtractedPdfQuestion {
  source_page: string;
  source_excerpt: string;
  question_text: string;
  options: [string, string, string, string];
  correct_index: number | null;
  explanation: string;
  topic: string;
  difficulty: QuestionDifficulty;
  confidence: number;
  warnings: string[];
}

export async function extractQuestionsFromPdfWithGemini(input: {
  base64Pdf: string;
  fileName: string;
  defaultSubject: string;
  defaultTopic: string;
  model?: string;
}): Promise<{ items: ExtractedPdfQuestion[]; model: string; tokens_estimate: number }> {
  const cleanBase64 = input.base64Pdf.replace(/^data:application\/pdf;base64,/i, '').trim();
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded PDF file is empty.');
  }
  if (buffer.length > MAX_PDF_BYTES) {
    throw new Error('PDF exceeds maximum allowed size of 12 MB.');
  }
  const header = buffer.subarray(0, 5).toString('ascii');
  if (!header.startsWith('%PDF')) {
    throw new Error('Invalid file format. Please upload a valid PDF document.');
  }

  const ai = createGeminiClient();
  const model = input.model?.trim() || DEFAULT_GEMINI_MODEL;

  const instruction = [
    `Analyze this Physical Education PDF document ("${input.fileName}") — supporting both embedded text and scanned/image pages via visual OCR.`,
    'Extract multiple-choice questions into structured JSON.',
    'STRICT RULES:',
    '1. Extract exact question text and up to 4 options (A, B, C, D).',
    '2. Include the page number (source_page) and a short verbatim source_excerpt.',
    '3. NEVER invent or guess an answer key! Set correct_index to -1 if the PDF does NOT explicitly state the answer key for that question, and add "No explicit answer key found in PDF — manual verification required" to warnings.',
    '4. If an answer is ambiguous or an option is blurry/incomplete, set confidence below 0.7 and describe the issue in warnings.',
    `5. Default topic to "${input.defaultTopic || input.defaultSubject}" if not explicitly labeled.`,
    '6. Extract up to 25 questions per PDF upload.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: cleanBase64,
          },
        },
        { text: instruction },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            source_page: { type: Type.STRING, description: 'Page number or range, e.g. Page 1' },
            source_excerpt: { type: Type.STRING, description: 'Short snippet from source PDF' },
            question_text: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            correct_index: {
              type: Type.INTEGER,
              description: '0-3 ONLY if explicitly stated in PDF, otherwise -1',
            },
            explanation: { type: Type.STRING, description: 'Explanation if present in PDF, else empty string' },
            topic: { type: Type.STRING },
            difficulty: { type: Type.STRING, description: 'Easy, Medium, or Hard' },
            confidence: { type: Type.NUMBER, description: 'Confidence 0.0 to 1.0' },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['question_text', 'options', 'correct_index'],
        },
      },
    },
  });

  const rawText = (response.text ?? '[]').trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not parse structured questions from Gemini PDF response.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Unexpected PDF extraction structure.');
  }

  const validDiffs: QuestionDifficulty[] = ['Easy', 'Medium', 'Hard'];
  const items: ExtractedPdfQuestion[] = parsed.slice(0, 25).map((entry: Record<string, unknown>, idx) => {
    const optsRaw = Array.isArray(entry.options) ? entry.options.map((o) => String(o ?? '').trim()) : [];
    const options: [string, string, string, string] = [
      optsRaw[0] ?? '',
      optsRaw[1] ?? '',
      optsRaw[2] ?? '',
      optsRaw[3] ?? '',
    ];
    const rawIdx = typeof entry.correct_index === 'number' && Number.isInteger(entry.correct_index) ? entry.correct_index : -1;
    const correct_index = rawIdx >= 0 && rawIdx <= 3 ? rawIdx : null;
    const warnings = Array.isArray(entry.warnings)
      ? entry.warnings.map((w) => String(w)).filter(Boolean)
      : [];
    if (correct_index === null && !warnings.some((w) => w.toLowerCase().includes('answer'))) {
      warnings.push('No explicit answer key found in PDF — verify and select the correct option.');
    }
    if (options.some((o) => !o)) {
      warnings.push('Fewer than 4 options were extracted; fill in missing options before approving.');
    }

    const diff = validDiffs.includes(entry.difficulty as QuestionDifficulty)
      ? (entry.difficulty as QuestionDifficulty)
      : 'Medium';

    const confRaw = typeof entry.confidence === 'number' ? entry.confidence : 0.75;
    const confidence = Math.max(0, Math.min(1, Number(confRaw.toFixed(2))));

    return {
      source_page: typeof entry.source_page === 'string' && entry.source_page.trim() ? entry.source_page.trim() : `Page ${idx + 1}`,
      source_excerpt: typeof entry.source_excerpt === 'string' ? entry.source_excerpt.trim().slice(0, 220) : '',
      question_text: typeof entry.question_text === 'string' ? entry.question_text.trim() : '',
      options,
      correct_index,
      explanation: typeof entry.explanation === 'string' ? entry.explanation.trim() : '',
      topic: typeof entry.topic === 'string' && entry.topic.trim() ? entry.topic.trim() : input.defaultTopic || input.defaultSubject,
      difficulty: diff,
      confidence,
      warnings,
    };
  });

  return {
    items,
    model,
    tokens_estimate: Math.round((buffer.length / 100 + rawText.length) / 4),
  };
}

// ---- 3. Admin MCQ Generation (NVIDIA NIM default, Google Gemini optional) ----

export async function generateMcqsWithProvider(input: {
  provider: AiProviderId;
  model?: string;
  subject: string;
  topic: string;
  difficulty: QuestionDifficulty;
  count: number;
  language: string;
  source_context: string;
  instructions: string;
}): Promise<{
  provider: AiProviderId;
  model: string;
  items: GeneratedMcqCandidate[];
  tokens_estimate: number;
}> {
  const safeCount = Math.max(1, Math.min(15, Math.floor(input.count || 5)));

  const prompt = [
    `Generate exactly ${safeCount} high-quality, exam-grade single-answer MCQs for a Physical Education CBT test.`,
    `Subject: ${input.subject}`,
    `Topic: ${input.topic}`,
    `Difficulty: ${input.difficulty}`,
    `Language: ${input.language || 'English'}`,
    input.source_context.trim() ? `Reference Notes / Source Context:\n${input.source_context.trim().slice(0, 4000)}` : '',
    input.instructions.trim() ? `Additional Admin Instructions:\n${input.instructions.trim().slice(0, 1000)}` : '',
    '',
    'Rules:',
    '- Exactly 4 distinct, plausible options per question (no "All of the above" shortcuts unless pedagogically essential).',
    '- Exactly one unambiguous correct_index (integer 0, 1, 2, or 3).',
    '- Provide a factual, concise explanation (2-3 sentences) referencing the underlying PE / sports science principle.',
  ]
    .filter(Boolean)
    .join('\n');

  if (input.provider === 'nvidia') {
    const apiKey = getNvidiaApiKey();
    if (!apiKey) {
      throw new Error(
        'NVIDIA_NIM_API_KEY is not configured in Settings > Secrets. Add your NVIDIA NIM key or switch the generator provider to Google Gemini.'
      );
    }

    const model = input.model?.trim() || DEFAULT_NVIDIA_MODEL;
    const nimResponse = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are a Physical Education exam item writer. Respond ONLY with a valid JSON object matching {"questions":[{"question_text":string,"options":[string,string,string,string],"correct_index":0|1|2|3,"difficulty":"Easy"|"Medium"|"Hard","explanation":string}]}. Do not wrap in markdown fences.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
        max_tokens: 3200,
      }),
    });

    if (!nimResponse.ok) {
      const errText = await nimResponse.text().catch(() => '');
      throw new Error(`NVIDIA NIM request failed (${nimResponse.status}): ${errText.slice(0, 180) || nimResponse.statusText}`);
    }

    const data = (await nimResponse.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const content = (data.choices?.[0]?.message?.content ?? '').trim();
    const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error('NVIDIA NIM returned malformed JSON. Try regenerating with a smaller batch.');
    }

    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { questions?: unknown }).questions)
        ? (parsed as { questions: unknown[] }).questions
        : [];

    if (list.length === 0) {
      throw new Error('NVIDIA NIM did not return any questions.');
    }

    const items = list.slice(0, safeCount).map((entry) =>
      validateMcqCandidate(entry as Record<string, unknown>, input.difficulty)
    );

    return {
      provider: 'nvidia',
      model,
      items,
      tokens_estimate: data.usage?.total_tokens ?? Math.round((prompt.length + cleaned.length) / 4),
    };
  }

  // Google Gemini structured JSON generation
  const ai = createGeminiClient();
  const model = input.model?.trim() || DEFAULT_GEMINI_MODEL;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a Physical Education and Sports Science examination author creating rigorous single-answer MCQs.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question_text: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correct_index: { type: Type.INTEGER, description: '0, 1, 2, or 3' },
            difficulty: { type: Type.STRING, description: 'Easy, Medium, or Hard' },
            explanation: { type: Type.STRING },
          },
          required: ['question_text', 'options', 'correct_index', 'explanation'],
        },
      },
    },
  });

  const rawText = (response.text ?? '[]').trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Gemini returned malformed JSON for MCQ generation.');
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Gemini did not return any MCQ items.');
  }

  const items = parsed
    .slice(0, safeCount)
    .map((entry) => validateMcqCandidate(entry as Record<string, unknown>, input.difficulty));

  return {
    provider: 'google',
    model,
    items,
    tokens_estimate: Math.round((prompt.length + rawText.length) / 4),
  };
}
