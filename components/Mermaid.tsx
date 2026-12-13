import React, { useEffect, useRef } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: true,
  theme: 'default',
  securityLevel: 'loose',
  fontFamily: 'Inter',
  themeVariables: {
    primaryColor: '#4f46e5',
    primaryTextColor: '#fff',
    primaryBorderColor: '#4f46e5',
    lineColor: '#6366f1',
    secondaryColor: '#06b6d4',
    tertiaryColor: '#f8fafc'
  }
});

interface MermaidProps {
  chart: string;
}

const Mermaid: React.FC<MermaidProps> = ({ chart }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && chart) {
      const cleanChart = chart.trim();
      if (!cleanChart) return;

      ref.current.removeAttribute('data-processed');
      try {
        mermaid.render(`mermaid-${Math.random().toString(36).substr(2, 9)}`, cleanChart).then(({ svg }) => {
          if (ref.current) ref.current.innerHTML = svg;
        }).catch(err => {
          console.error('Mermaid render promise rejected:', err);
          if (ref.current) ref.current.innerHTML = '<div class="text-[10px] text-red-500 font-bold p-2">Invalid Diagram Syntax</div>';
        });
      } catch (err) {
        console.error('Mermaid render error:', err);
        if (ref.current) ref.current.innerHTML = '<div class="text-[10px] text-red-500 font-bold p-2">Diagram Failed</div>';
      }
    }
  }, [chart]);

  return <div key={chart} ref={ref} className="mermaid flex justify-center py-4 bg-white dark:bg-slate-800 rounded-2xl p-4 my-2 border border-slate-100 dark:border-white/5 shadow-sm overflow-x-auto min-h-[30px]" />;
};

export default Mermaid;
