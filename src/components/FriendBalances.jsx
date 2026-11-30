import { useState } from 'react';
import { ChevronDown, Clock, HandCoins, Pencil, Trash2, Users } from 'lucide-react';
import { DIRECTION_META } from '../utils/debtNetting.js';
import { formatDateTime, formatINR, initials } from '../utils/format.js';
import useFlash from '../utils/useFlash.js';
import InfoTip from './InfoTip.jsx';

function standing(balance) {
  if (balance > 0) return { text: 'Owes you', tone: 'text-emerald-700', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  if (balance < 0) return { text: 'You owe', tone: 'text-rose-700', chip: 'bg-rose-50 text-rose-700 border-rose-200' };
  return { text: 'Settled', tone: 'text-slate-500', chip: 'bg-slate-50 text-slate-600 border-slate-200' };
}

function FriendCard({ friend, balance, transactions, pendingTxIds, onSettle, onProposeChange }) {
  const [open, setOpen] = useState(false);
  const flash = useFlash(balance);
  const state = standing(balance);
  const history = [...transactions].sort((a, b) => b.ts - a.ts);

  return (
    <li className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${flash ? 'animate-flash' : ''}`}>
      <div className="flex items-center gap-3 p-3 sm:p-4">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${state.chip}`}>
          {initials(friend)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{friend}</p>
          <p className={`text-xs ${state.tone}`}>{state.text}</p>
        </div>
        <p className={`text-lg font-semibold tabular-nums ${state.tone}`}>
          {balance === 0 ? '₹0' : formatINR(balance, { sign: true })}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 sm:px-4">
        <button
          type="button"
          className="btn-ghost px-2 py-1 text-xs"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          disabled={!history.length}
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          History ({history.length})
        </button>
        <button
          type="button"
          className="btn-outline px-2.5 py-1 text-xs"
          onClick={() => onSettle(friend)}
          disabled={balance === 0}
          title={balance === 0 ? 'Nothing to settle' : `Settle ${formatINR(balance)} with ${friend}`}
        >
          <HandCoins className="h-3.5 w-3.5" /> Settle up
        </button>
      </div>

      {open && (
        <ul className="divide-y divide-slate-100 rounded-b-2xl border-t border-slate-100 bg-slate-50/60">
          {history.map((tx) => {
            const pending = pendingTxIds.has(tx.id);
            return (
              <li key={tx.id} className="flex items-start gap-2 px-3 py-2.5 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800">
                    <span className="font-medium">{DIRECTION_META[tx.direction].short}</span> {formatINR(tx.amount)}
                    <span className="text-slate-500"> · {tx.reason}</span>
                    {tx.offset > 0 && <span className="text-slate-500"> · −{formatINR(tx.offset)} {tx.offset_reason || 'offset'}</span>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                    <span>{formatDateTime(tx.ts)}</span>
                    {tx.edited && <span className="rounded bg-slate-200 px-1 text-slate-600">Edited</span>}
                    {pending && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 text-amber-800">
                        <Clock className="h-3 w-3" /> Pending approval
                      </span>
                    )}
                  </p>
                </div>
                <span className={`shrink-0 text-sm font-medium tabular-nums ${tx.delta > 0 ? 'text-emerald-700' : tx.delta < 0 ? 'text-rose-700' : 'text-slate-500'}`}>
                  {formatINR(tx.delta, { sign: true })}
                </span>
                <div className="flex shrink-0">
                  <button
                    type="button"
                    className="btn-ghost p-1"
                    disabled={pending}
                    onClick={() => onProposeChange(tx.id, 'EDIT')}
                    aria-label="Propose an edit to this entry"
                    title="Propose an edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost p-1"
                    disabled={pending}
                    onClick={() => onProposeChange(tx.id, 'DELETE')}
                    aria-label="Propose deleting this entry"
                    title="Propose deletion"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export default function FriendBalances({ friends, balances, transactions, proposals, onSettle, onProposeChange }) {
  const pendingTxIds = new Set(proposals.filter((p) => p.status === 'PENDING').map((p) => p.txId));
  const byFriend = {};
  for (const tx of transactions) (byFriend[tx.friend] ||= []).push(tx);

  return (
    <section aria-label="Friend balances">
      <h2 className="section-title mb-3 flex items-center gap-2">
        <Users className="h-4 w-4 text-slate-500" /> Balances
        <InfoTip label="About balances" align="left">
          One net figure per friend: everything lent, borrowed, split and settled is combined. Open History to see each
          entry, or to propose an edit or deletion, which needs approval from both sides.
        </InfoTip>
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {friends.map((friend) => (
          <FriendCard
            key={friend}
            friend={friend}
            balance={balances[friend] || 0}
            transactions={byFriend[friend] || []}
            pendingTxIds={pendingTxIds}
            onSettle={onSettle}
            onProposeChange={onProposeChange}
          />
        ))}
      </ul>
    </section>
  );
}
