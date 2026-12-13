import React from 'react';
import { FileText, ExternalLink } from 'lucide-react';
import { AppLanguage, SchoolCircular } from '../types';

interface CircularLinksProps {
  circulars: SchoolCircular[];
  language: AppLanguage;
}

export const CircularLinks: React.FC<CircularLinksProps> = ({ circulars, language }) => {
  if (!circulars || circulars.length === 0) return null;

  const isTamil = language === 'Tamil';

  return (
    <div className="mt-3 space-y-2">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {isTamil ? 'இணைக்கப்பட்ட சுற்றறிக்கைகள்' : 'Attached School Circulars'} ({circulars.length})
      </p>
      <div className="flex flex-wrap gap-2">
        {circulars.map((circular) => (
          <a
            key={circular.url}
            href={circular.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-950 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30 transition-colors max-w-full"
          >
            <FileText className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <span className="truncate max-w-[240px] sm:max-w-[320px]">{circular.name}</span>
            <ExternalLink className="w-3 h-3 shrink-0 opacity-70" aria-hidden="true" />
          </a>
        ))}
      </div>
    </div>
  );
};
