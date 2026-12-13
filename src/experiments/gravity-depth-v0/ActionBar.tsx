import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface BarAction {
  id: string;
  label: string;
  /** Single key, case-insensitive ('Enter' allowed). Shown as a hint on wide screens. */
  hotkey?: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'danger' | 'quiet';
  /** When set, the first press arms the action and shows this text; a second press within 3 s runs it. */
  confirm?: string;
}

const TONE: Record<NonNullable<BarAction['tone']>, string> = {
  primary: 'bg-amber-500 text-black border-amber-400 hover:bg-amber-400 flex-[2]',
  danger: 'bg-rose-600 text-white border-rose-500 hover:bg-rose-500 flex-[2]',
  secondary: 'bg-[#1A1D21] text-[#E0E2E4] border-[#3B4046] hover:border-[#6B7079] flex-1',
  quiet: 'bg-transparent text-[#8A8F98] border-[#2D3135] hover:text-[#E0E2E4] hover:border-[#3B4046] flex-none px-4',
};

function isTyping(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  return !!element && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.tagName === 'SELECT' || element.isContentEditable);
}

/**
 * Fixed bottom command bar: frequent commands always sit in the same place,
 * inside thumb reach on phones and on a screen edge on desktop.
 * Order is consistent: back / secondary on the left, the forward action on the right.
 */
export function ActionBar({ actions, note }: { actions: BarAction[]; note?: React.ReactNode }) {
  const [armed, setArmed] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => { setArmed(null); }, [actions.map((action) => action.id).join('|')]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const run = useCallback((action: BarAction) => {
    if (action.disabled) return;
    if (action.confirm && armed !== action.id) {
      setArmed(action.id);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setArmed(null), 3000);
      return;
    }
    setArmed(null);
    action.onClick();
  }, [armed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || isTyping(event.target)) return;
      const action = actions.find((candidate) => candidate.hotkey && candidate.hotkey.toLowerCase() === event.key.toLowerCase());
      if (!action) return;
      event.preventDefault();
      run(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, run]);

  if (actions.length === 0 && !note) return null;
  return <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2D3135] bg-[#121417]/95 backdrop-blur">
    <div className="max-w-3xl mx-auto px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
      {note && <div className="text-center font-mono text-[11px] text-amber-300">{note}</div>}
      <div className="flex gap-2">
        {actions.map((action) => {
          const isArmed = armed === action.id;
          return <button key={action.id} type="button" disabled={action.disabled} onClick={() => run(action)}
            className={`min-h-14 rounded-sm border px-3 font-mono text-sm font-bold tracking-wide transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${TONE[action.tone ?? 'secondary']} ${isArmed ? 'ring-2 ring-rose-300 animate-pulse' : ''}`}>
            <span>{isArmed ? action.confirm : action.label}</span>
            {action.hotkey && <kbd className="hidden md:inline ml-2 px-1.5 py-0.5 rounded-xs border border-current/30 text-[10px] font-normal opacity-60">{action.hotkey === 'Enter' ? '↵' : action.hotkey.toUpperCase()}</kbd>}
          </button>;
        })}
      </div>
    </div>
  </div>;
}
