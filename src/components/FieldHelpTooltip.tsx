import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface FieldHelpTooltipProps {
  text: string;
  title?: string;
  steps?: string[];
  example?: string;
  label?: string;
  align?: 'start' | 'center' | 'end';
}

/**
 * Accessible `?` help badge for every Admin Panel setting, code/API guide, and tool.
 * Supports plain short explanations as well as step-by-step guides (`steps`) and examples (`example`).
 */
export const FieldHelpTooltip: React.FC<FieldHelpTooltipProps> = ({
  text,
  title,
  steps,
  example,
  label = 'توضیح و راهنمای این گزینه',
  align = 'start',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!text && (!steps || steps.length === 0)) return null;

  const posClass =
    align === 'end'
      ? 'left-0'
      : align === 'center'
      ? 'right-1/2 translate-x-1/2'
      : 'right-0';

  const hasRichGuide = Boolean(title || (steps && steps.length > 0) || example);

  return (
    <span
      ref={containerRef}
      className="relative inline-flex items-center align-middle mr-1"
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        title={text}
        aria-label={label}
        aria-expanded={open}
        className={`inline-flex items-center justify-center w-4 h-4 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/50 cursor-pointer ${
          open
            ? 'text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60'
            : 'text-stone-400 hover:text-emerald-700 dark:text-stone-500 dark:hover:text-emerald-300'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-full mb-1.5 ${posClass} z-[80] ${
            hasRichGuide ? 'w-72 sm:w-80' : 'w-60 sm:w-64'
          } max-w-[90vw] p-3 rounded-xl bg-stone-900 dark:bg-stone-800 text-stone-50 text-[11px] font-normal leading-relaxed shadow-2xl border border-stone-700 text-right whitespace-normal block`}
        >
          <span className="flex items-start justify-between gap-2 mb-1">
            <span className="font-extrabold text-amber-300 text-[11.5px]">
              {title || 'راهنمای گزینه'}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-stone-400 hover:text-white p-0.5 rounded"
              aria-label="بستن راهنما"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
          {text && <span className="block text-stone-100">{text}</span>}
          {steps && steps.length > 0 && (
            <span className="mt-2 pt-1.5 border-t border-stone-700/80 block space-y-1">
              <span className="block font-bold text-emerald-300 text-[10.5px]">
                مراحل انجام / دریافت کد یا API:
              </span>
              {steps.map((step, i) => (
                <span key={i} className="block text-[10.5px] text-stone-200 leading-5">
                  {(i + 1).toLocaleString('fa-IR')}. {step}
                </span>
              ))}
            </span>
          )}
          {example && (
            <span className="mt-2 pt-1.5 border-t border-stone-700/80 block text-[10px] text-sky-300 font-mono break-all" dir="ltr">
              مثال: {example}
            </span>
          )}
        </span>
      )}
    </span>
  );
};
