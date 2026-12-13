import { AppLanguage, SchoolCircular } from '../types';
import {
  DEFAULT_SCHOOL_APPS_SCRIPT_URL,
  mapAppLanguageToCode,
  sanitizeCirculars,
  shouldFallbackToDirectAppsScript,
} from './schoolBuddyUtils';

export interface SchoolBuddyAnswer {
  text: string;
  circulars: SchoolCircular[];
  sourceLabel: string;
  isError?: boolean;
}

export async function askSchoolBuddy(params: {
  question: string;
  language: AppLanguage;
  history: { role: 'user'; content: string }[];
}): Promise<SchoolBuddyAnswer> {
  const { question, language, history } = params;
  const lang = mapAppLanguageToCode(language);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 90000);

  try {
    let response = await fetch('/api/school-buddy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, lang, history }),
      signal: controller.signal,
    });

    // On static hosts like GitHub Pages, /api/school-buddy does not exist (404/405/HTML).
    // Automatically fall back to the public AGMHSS Apps Script Web App endpoint.
    if (shouldFallbackToDirectAppsScript(response.status, response.headers.get('content-type'))) {
      response = await fetch(DEFAULT_SCHOOL_APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ask', question, lang, history }),
        signal: controller.signal,
      });
    }

    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.ok) {
      const errMsg =
        data?.error ||
        (language === 'Tamil'
          ? 'பள்ளி செய்தி சேவையகத்தை இணைக்க முடியவில்லை. சிறிது நேரம் கழித்து முயற்சிக்கவும்.'
          : 'Could not reach the school news & circulars service right now. Please try again.');
      return {
        text: errMsg,
        circulars: [],
        sourceLabel: language === 'Tamil' ? 'பிழை' : 'Connection issue',
        isError: true,
      };
    }

    return {
      text: typeof data.answer === 'string' && data.answer.trim() ? data.answer.trim() : 'No answer received.',
      circulars: sanitizeCirculars(data.circulars),
      sourceLabel: language === 'Tamil' ? 'சுற்றறிக்கைகள் & செய்திகள் · AGMHSS' : 'Circulars & News · AGMHSS',
    };
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const message = isAbort
      ? language === 'Tamil'
        ? 'சேவையகம் பதிலளிக்க அதிக நேரம் எடுத்தது. மீண்டும் முயற்சிக்கவும்.'
        : 'The school service took too long to respond. Please try again.'
      : language === 'Tamil'
        ? 'இணைப்பில் சிக்கல் உள்ளது. உங்கள் இணையத்தைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'
        : 'Sorry, there was a connection problem reaching the school news service.';
    return {
      text: message,
      circulars: [],
      sourceLabel: language === 'Tamil' ? 'பிழை' : 'Connection issue',
      isError: true,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function isWebSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopWebSpeech(): void {
  if (!isWebSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors
  }
}

export function speakWithWebSpeech(
  text: string,
  language: AppLanguage,
  options: {
    volume?: number;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  } = {}
): boolean {
  if (!text || !isWebSpeechSupported()) return false;

  try {
    window.speechSynthesis.cancel();
    const langCode = mapAppLanguageToCode(language);
    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.replace('_', '-') === `${langCode}-IN`) ||
      voices.find((v) => v.lang.startsWith(langCode));

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = `${langCode}-IN`;
    if (matchedVoice) utterance.voice = matchedVoice;
    utterance.rate = options.rate ?? 0.95;
    utterance.volume = options.volume ?? 1.0;

    utterance.onstart = () => options.onStart?.();
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = () => options.onError?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onError?.();
    return false;
  }
}
