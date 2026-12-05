'use client';

import { Flame, FlaskConical, Radio } from 'lucide-react';
import { useExecutionMode, type ExecutionMode } from '@/lib/executionMode';

const MODE_OPTIONS: Array<{
  id: ExecutionMode;
  label: string;
  shortLabel: string;
  Icon: typeof Radio;
  active: string;
  inactive: string;
}> = [
  {
    id: 'devnet', label: 'Devnet', shortLabel: 'Devnet', Icon: Radio,
    active: 'bg-[#14F195]/20 text-[#14F195] shadow-[0_0_12px_rgba(20,241,149,.12)]',
    inactive: 'text-slate-400 hover:text-[#14F195]',
  },
  {
    id: 'burner', label: 'Burner', shortLabel: 'Burn', Icon: Flame,
    active: 'bg-amber-400/20 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,.12)]',
    inactive: 'text-slate-400 hover:text-amber-300',
  },
  {
    id: 'paper', label: 'Paper', shortLabel: 'Paper', Icon: FlaskConical,
    active: 'bg-[#00F0FF]/20 text-[#00F0FF] shadow-[0_0_12px_rgba(0,240,255,.12)]',
    inactive: 'text-slate-400 hover:text-[#00F0FF]',
  },
];

/** Global, mutually-exclusive execution mode selector in the top navbar. */
export function ModeSwitcher() {
  const { mode, setMode } = useExecutionMode();
  return (
    <div
      role="radiogroup"
      aria-label="Execution mode — exactly one active"
      className="inline-flex h-9 items-center rounded-xl border border-white/15 bg-black/40 p-0.5"
    >
      {MODE_OPTIONS.map(({ id, label, shortLabel, Icon, active, inactive }) => {
        const selected = mode === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setMode(id)}
            title={`${label} execution mode${selected ? ' (active)' : ''}`}
            className={`inline-flex h-8 items-center gap-1 rounded-[9px] px-1.5 font-mono text-[10px] font-bold transition active:scale-95 sm:px-2 ${selected ? active : inactive}`}
          >
            <Icon className="h-3 w-3 shrink-0" />
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
