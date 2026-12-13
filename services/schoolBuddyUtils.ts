import { AppLanguage, Message, SchoolCircular } from '../types';

export interface SchoolQuickAction {
  id: string;
  category: 'news' | 'schedule';
  labelEn: string;
  labelTa: string;
  queryEn: string;
  queryTa: string;
}

export const SCHOOL_QUICK_ACTIONS: SchoolQuickAction[] = [
  {
    id: 'today-news',
    category: 'news',
    labelEn: "Today's News",
    labelTa: 'இன்றைய செய்தி',
    queryEn: "What is today's news?",
    queryTa: 'இன்றைய செய்தி என்ன?',
  },
  {
    id: 'all-news',
    category: 'news',
    labelEn: 'All Student News',
    labelTa: 'மாணவர் செய்திகள்',
    queryEn: 'today daily student news',
    queryTa: 'இன்றைய மாணவர் செய்திகள்',
  },
  {
    id: 'tn-news',
    category: 'news',
    labelEn: 'Tamil Nadu',
    labelTa: 'தமிழ்நாடு',
    queryEn: 'tamil nadu news',
    queryTa: 'தமிழ்நாடு செய்திகள்',
  },
  {
    id: 'sports-news',
    category: 'news',
    labelEn: 'Sports',
    labelTa: 'விளையாட்டு',
    queryEn: 'sports news',
    queryTa: 'விளையாட்டு செய்திகள்',
  },
  {
    id: 'recent-circulars',
    category: 'schedule',
    labelEn: 'Recent Circulars',
    labelTa: 'சுற்றறிக்கைகள்',
    queryEn: 'List all recent circulars',
    queryTa: 'சமீபத்திய சுற்றறிக்கைகளைக் காட்டு',
  },
  {
    id: 'exam-circular',
    category: 'schedule',
    labelEn: 'Exam Circular',
    labelTa: 'தேர்வுச் சுற்றறிக்கை',
    queryEn: 'Show me the Half-Yearly exam circular',
    queryTa: 'அரையாண்டுத் தேர்வுச் சுற்றறிக்கையைக் காட்டு',
  },
  {
    id: 'class9-math-date',
    category: 'schedule',
    labelEn: 'Class 9 Math Date',
    labelTa: '9ஆம் வகுப்பு கணிதம்',
    queryEn: 'When is the half-yearly maths exam for Class 9?',
    queryTa: '9ஆம் வகுப்புக் கணித அரையாண்டுத் தேர்வு எப்போது?',
  },
];

export function mapAppLanguageToCode(language: AppLanguage): 'en' | 'ta' {
  return language === 'Tamil' ? 'ta' : 'en';
}

export function getSchoolWelcomeMessage(language: AppLanguage): string {
  return language === 'Tamil'
    ? 'வணக்கம்! AGMHSS பட்டீஸ்வரம் செய்திகள் & தேர்வு அட்டவணைப் பகுதிக்கு வரவேற்கிறேன். சுற்றறிக்கைகள், தேர்வுத் தேதிகள் அல்லது இன்றைய செய்திகள் பற்றி கேளுங்கள்!'
    : "Welcome to AGMHSS News & Schedule! Ask me about school circulars, exam dates, or today's student news.";
}

export function getSchoolFirstTalkWelcome(language: AppLanguage): string {
  return language === 'Tamil'
    ? 'வணக்கம்! எந்தச் சுற்றறிக்கை, தேர்வு அட்டவணை அல்லது இன்றைய செய்தி பற்றி தெரிந்து கொள்ள வேண்டும்?'
    : 'Hi there! Which school circular, exam schedule date, or daily news update would you like to know?';
}

export function isGreetingOnly(text: string): boolean {
  const q = String(text || '').trim().toLowerCase();
  return /^(hi+|hello+|hey+|good\s*(morning|afternoon|evening)|வணக்கம்|ஹாய்|ஹலோ)[!.?]*$/i.test(q);
}

/**
 * Extracts at most the last 4 previous USER questions from the school channel.
 * Never sends assistant replies or any personal user information.
 */
export function buildSchoolHistory(messages: Message[]): { role: 'user'; content: string }[] {
  return messages
    .filter((m) => m.role === 'user' && m.source === 'school' && typeof m.content === 'string' && m.content.trim().length > 0)
    .slice(-4)
    .map((m) => ({
      role: 'user' as const,
      content: m.content.trim().slice(0, 500),
    }));
}

/**
 * Validates and sanitizes circular document links returned by the Apps Script backend.
 * Strictly allows only http: and https: URLs to prevent javascript:/data: XSS.
 */
export function sanitizeCirculars(raw: unknown): SchoolCircular[] {
  if (!Array.isArray(raw)) return [];
  const results: SchoolCircular[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const rawName = typeof record.name === 'string' ? record.name.trim() : '';
    const rawUrl = typeof record.url === 'string' ? record.url.trim() : '';
    if (!rawName || !rawUrl) continue;

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        continue;
      }
      const normalizedUrl = parsed.toString();
      if (seen.has(normalizedUrl)) continue;
      seen.add(normalizedUrl);
      results.push({
        name: rawName.slice(0, 200),
        url: normalizedUrl,
      });
    } catch {
      continue;
    }
  }

  return results.slice(0, 25);
}

export interface ValidatedSchoolBuddyRequest {
  question: string;
  lang: 'en' | 'ta';
  history: { role: 'user'; content: string }[];
}

export function validateSchoolBuddyRequest(body: unknown): ValidatedSchoolBuddyRequest | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid request payload.' };
  }
  const record = body as Record<string, unknown>;
  const question = typeof record.question === 'string' ? record.question.trim() : '';
  if (!question) {
    return { error: 'Please enter a question.' };
  }
  if (question.length > 1000) {
    return { error: 'Question is too long (maximum 1000 characters).' };
  }

  const lang: 'en' | 'ta' = record.lang === 'ta' ? 'ta' : 'en';

  const history: { role: 'user'; content: string }[] = [];
  if (Array.isArray(record.history)) {
    for (const entry of record.history.slice(-4)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      if (e.role === 'user' && typeof e.content === 'string') {
        const trimmed = e.content.trim();
        if (trimmed) {
          history.push({ role: 'user', content: trimmed.slice(0, 500) });
        }
      }
    }
  }

  return { question, lang, history };
}

export const DEFAULT_SCHOOL_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzfSILaIfa-mtYfusCtSDSb2D2NOYL_gWnd-tTI2pLjWE5dbswQUrRgkE7XJ_vjTPed/exec';

/**
 * Determines whether a response from /api/school-buddy indicates a static host
 * (such as GitHub Pages) where server API routes do not exist.
 */
export function shouldFallbackToDirectAppsScript(status: number, contentType: string | null): boolean {
  if (status === 404 || status === 405) return true;
  if (contentType && !contentType.toLowerCase().includes('application/json')) return true;
  return false;
}
