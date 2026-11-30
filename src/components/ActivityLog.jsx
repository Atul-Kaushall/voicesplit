import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  DoorOpen,
  FileClock,
  HandCoins,
  History,
  RotateCcw,
  ThumbsUp,
  Undo2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { formatDateTime, formatINR, timeAgo } from '../utils/format.js';
import InfoTip from './InfoTip.jsx';
import { ReceiptArt } from './Illustrations.jsx';

const TYPE_STYLE = {
  SETTLE: { icon: HandCoins, tone: 'bg-slate-100 text-slate-600' },
  PROPOSAL: { icon: FileClock, tone: 'bg-amber-100 text-amber-700' },
  APPROVAL: { icon: ThumbsUp, tone: 'bg-sky-100 text-sky-700' },
  APPLIED: { icon: CheckCheck, tone: 'bg-emerald-100 text-emerald-700' },
  REJECTED: { icon: XCircle, tone: 'bg-rose-100 text-rose-700' },
  UNDO: { icon: Undo2, tone: 'bg-slate-100 text-slate-600' },
  RESET: { icon: RotateCcw, tone: 'bg-slate-100 text-slate-600' },
  ROOM: { icon: DoorOpen, tone: 'bg-slate-100 text-slate-600' },
  FRIEND: { icon: UserPlus, tone: 'bg-sky-100 text-sky-700' },
  INFO: { icon: History, tone: 'bg-slate-100 text-slate-600' },
};

function styleFor(entry) {
  if (entry.type === 'TXN') {
    return entry.delta >= 0
      ? { icon: ArrowUpRight, tone: 'bg-emerald-100 text-emerald-700' }
      : { icon: ArrowDownLeft, tone: 'bg-rose-100 text-rose-700' };
  }
  return TYPE_STYLE[entry.type] || TYPE_STYLE.INFO;
}

const PAGE = 8;

export default function ActivityLog({ activity }) {
  const [limit, setLimit] = useState(PAGE);
  const sorted = [...activity].sort((a, b) => b.ts - a.ts);
  const visible = sorted.slice(0, limit);

  return (
    <section className="card p-4 sm:p-5" aria-label="Activity log">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="section-title flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" /> Activity Log
          <InfoTip label="About the activity log" align="left">
            A permanent, newest-first record of every transaction, settlement, proposal, approval, undo and reset.
          </InfoTip>
        </h2>
        <p className="text-xs tabular-nums text-slate-500">{sorted.length}</p>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-3 py-5 text-center">
          <ReceiptArt className="mx-auto h-20" />
          <p className="mt-1 text-sm text-slate-500">No activity yet</p>
        </div>
      ) : (
        <ol className="space-y-3">
          {visible.map((entry) => {
            const { icon: Icon, tone } = styleFor(entry);
            return (
              <li key={entry.id} className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${tone}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">{entry.title}</p>
                  {entry.detail && <p className="break-words text-xs text-slate-500">{entry.detail}</p>}
                  <p className="text-[11px] text-slate-400" title={formatDateTime(entry.ts)}>
                    {timeAgo(entry.ts)}
                  </p>
                </div>
                {typeof entry.delta === 'number' && entry.delta !== 0 && (
                  <span className={`shrink-0 text-sm font-medium tabular-nums ${entry.delta > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatINR(entry.delta, { sign: true })}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {sorted.length > PAGE && (
        <button
          type="button"
          className="btn-ghost mt-3 w-full text-xs"
          onClick={() => setLimit(limit >= sorted.length ? PAGE : sorted.length)}
        >
          {limit >= sorted.length ? 'Show less' : `Show all ${sorted.length}`}
        </button>
      )}
    </section>
  );
}
