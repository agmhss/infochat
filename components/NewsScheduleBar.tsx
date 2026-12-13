import React from 'react';
import { BookOpen, Newspaper, Calendar, Pause, RotateCcw } from 'lucide-react';
import { AppLanguage, AssistantMode } from '../types';
import { SCHOOL_QUICK_ACTIONS } from '../services/schoolBuddyUtils';

interface NewsScheduleBarProps {
  activeMode: AssistantMode;
  language: AppLanguage;
  isLoading: boolean;
  isSpeaking: boolean;
  canRepeat: boolean;
  onModeChange: (mode: AssistantMode) => void;
  onQuickQuery: (query: string) => void;
  onPauseSpeech: () => void;
  onRepeatSpeech: () => void;
}

export const NewsScheduleBar: React.FC<NewsScheduleBarProps> = ({
  activeMode,
  language,
  isLoading,
  isSpeaking,
  canRepeat,
  onModeChange,
  onQuickQuery,
  onPauseSpeech,
  onRepeatSpeech,
}) => {
  const isTamil = language === 'Tamil';
  const newsActions = SCHOOL_QUICK_ACTIONS.filter((a) => a.category === 'news');
  const scheduleActions = SCHOOL_QUICK_ACTIONS.filter((a) => a.category === 'schedule');

  return (
    <section
      aria-label={isTamil ? 'பயன்முறை மற்றும் பள்ளி செய்திகள்' : 'Assistant Mode and School News'}
      className="shrink-0 z-30 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 backdrop-blur-md"
    >
      <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2 space-y-2">
        {/* Top Row: Segmented Mode Switcher + Contextual Controls */}
        <div className="flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label={isTamil ? 'உதவியாளர் பயன்முறை' : 'Assistant Mode'}
            className="inline-flex items-center p-0.5 sm:p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'study'}
              onClick={() => onModeChange('study')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                activeMode === 'study'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isTamil ? 'படிப்பு' : 'Study Assistant'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'school'}
              onClick={() => onModeChange('school')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                activeMode === 'school'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Newspaper className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isTamil ? 'செய்திகள் & அட்டவணை' : 'News & Schedule'}</span>
            </button>
          </div>

          {activeMode === 'school' ? (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {isSpeaking
                  ? isTamil
                    ? 'பதில் வாசிக்கப்படுகிறது...'
                    : 'Reading reply aloud...'
                  : isTamil
                    ? 'AGMHSS பட்டீஸ்வரம் · சுற்றறிக்கைகள் & செய்திகள்'
                    : 'AGMHSS Patteeswaram · Circulars & Daily News'}
              </span>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={onPauseSpeech}
                  aria-label={isTamil ? 'வாசிப்பை நிறுத்து' : 'Pause reading'}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{isTamil ? 'நிறுத்து' : 'Pause'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onRepeatSpeech}
                disabled={!canRepeat}
                aria-label={isTamil ? 'கடைசி பதிலை மீண்டும் கேள்' : 'Repeat Last Reply'}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                title={isTamil ? 'கடைசி பதிலை மீண்டும் கேள்' : 'Repeat Last Reply'}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{isTamil ? 'மீண்டும்' : 'Repeat'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onModeChange('school');
                onQuickQuery(isTamil ? 'இன்றைய செய்தி என்ன?' : "What is today's news?");
              }}
              disabled={isLoading}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isTamil ? 'இன்றைய பள்ளி செய்தி & தேர்வு அட்டவணை' : "Today's School News & Exam Dates"}</span>
            </button>
          )}
        </div>

        {/* Second Row (News & Schedule Quick Queries) */}
        {activeMode === 'school' && (
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto md:overflow-visible md:flex-wrap no-scrollbar pb-0.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {isTamil ? 'செய்திகள்:' : 'News:'}
            </span>
            {newsActions.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={isLoading}
                onClick={() => onQuickQuery(isTamil ? action.queryTa : action.queryEn)}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-500/20 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/40 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {isTamil ? action.labelTa : action.labelEn}
              </button>
            ))}

            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 shrink-0 select-none">
              |
            </span>

            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {isTamil ? 'அட்டவணை:' : 'Schedule:'}
            </span>
            {scheduleActions.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={isLoading}
                onClick={() => onQuickQuery(isTamil ? action.queryTa : action.queryEn)}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-amber-50 dark:bg-slate-800 dark:hover:bg-amber-500/20 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-500/40 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {isTamil ? action.labelTa : action.labelEn}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
