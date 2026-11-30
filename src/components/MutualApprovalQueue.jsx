import { useEffect, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Clock, Copy, Link2, Send, ShieldCheck, X, XCircle } from 'lucide-react';
import { DIRECTION_META, PARTIES } from '../utils/debtNetting.js';
import { formatINR, timeAgo } from '../utils/format.js';
import InfoTip from './InfoTip.jsx';
import { ApprovalArt } from './Illustrations.jsx';

function ApprovalChip({ who, approved }) {
  return (
    <span className={`pill ${approved ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-500'}`}>
      {approved ? <Check className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
      {PARTIES[who]} {approved ? 'approved' : 'pending'}
    </span>
  );
}

function ValueBox({ title, amount, reason, delta, tone, strike }) {
  return (
    <div className={`min-w-0 flex-1 rounded-lg border px-2.5 py-2 ${tone}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide opacity-70">{title}</p>
      {amount === null ? (
        <p className="text-sm font-semibold">Deleted</p>
      ) : (
        <>
          <p className={`text-sm font-semibold tabular-nums ${strike ? 'line-through decoration-1' : ''}`}>{formatINR(amount)}</p>
          <p className="truncate text-xs opacity-80">{reason}</p>
        </>
      )}
      <p className="mt-0.5 text-[11px] tabular-nums opacity-70">Balance {formatINR(delta, { sign: true })}</p>
    </div>
  );
}

function Segmented({ label, value, options, onChange }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          aria-pressed={value === key}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
            value === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function ProposalCard({ proposal, actingAs, onApprove, onReject }) {
  const other = actingAs === 'me' ? 'partner' : 'me';
  const pending = proposal.status === 'PENDING';
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-900">
          {proposal.kind === 'DELETE' ? 'Delete' : 'Edit'} · {proposal.friend}
          <span className="font-normal text-slate-500"> · {DIRECTION_META[proposal.direction].short}</span>
        </p>
        <p className="text-[11px] text-slate-500">
          {PARTIES[proposal.proposedBy]} · {timeAgo(proposal.ts)}
        </p>
      </div>

      <div className="flex items-stretch gap-2">
        <ValueBox
          title="Old value"
          amount={proposal.old.amount}
          reason={proposal.old.reason}
          delta={proposal.old.delta}
          tone="border-slate-200 bg-slate-50 text-slate-700"
          strike={pending}
        />
        <ArrowRight className="h-4 w-4 shrink-0 self-center text-slate-400" />
        <ValueBox
          title="Proposed value"
          amount={proposal.proposed ? proposal.proposed.amount : null}
          reason={proposal.proposed?.reason}
          delta={proposal.proposed ? proposal.proposed.delta : 0}
          tone="border-amber-200 bg-amber-50 text-amber-900"
        />
      </div>

      {pending ? (
        <>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <ApprovalChip who="me" approved={proposal.approvals.me} />
            <ApprovalChip who="partner" approved={proposal.approvals.partner} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {!proposal.approvals[actingAs] && (
              <button type="button" className="btn-primary px-2.5 py-1.5 text-xs" onClick={() => onApprove(proposal.id, actingAs)}>
                <Check className="h-3.5 w-3.5" /> Approve as {PARTIES[actingAs]}
              </button>
            )}
            {!proposal.approvals[other] && (
              <button type="button" className="btn-outline px-2.5 py-1.5 text-xs" onClick={() => onApprove(proposal.id, other)}>
                Simulate {PARTIES[other]} approval
              </button>
            )}
            <button type="button" className="btn-danger px-2.5 py-1.5 text-xs" onClick={() => onReject(proposal.id, actingAs)}>
              <X className="h-3.5 w-3.5" /> Reject
            </button>
          </div>
        </>
      ) : (
        <p className={`mt-2 flex items-center gap-1 text-xs font-medium ${proposal.status === 'APPLIED' ? 'text-emerald-700' : 'text-rose-700'}`}>
          {proposal.status === 'APPLIED' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
          {proposal.status === 'APPLIED' ? 'Approved by both — applied' : `Rejected by ${PARTIES[proposal.rejectedBy] || 'a member'}`}
        </p>
      )}
    </li>
  );
}

export default function MutualApprovalQueue({
  roomCode,
  inviteLink,
  transactions,
  proposals,
  actingAs,
  onActingAsChange,
  draft,
  onDraftChange,
  onPropose,
  onApprove,
  onReject,
  onSimulatePartner,
  onCopy,
  onOpenRoom,
}) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const pending = proposals.filter((p) => p.status === 'PENDING');
  const resolved = proposals.filter((p) => p.status !== 'PENDING').slice(0, 3);
  const busy = new Set(pending.map((p) => p.txId));
  const options = [...transactions].sort((a, b) => b.ts - a.ts);
  const selected = transactions.find((t) => t.id === draft.txId) || null;

  // Prefill the form with the chosen transaction's current values.
  useEffect(() => {
    if (selected) {
      setAmount(String(selected.amount));
      setReason(selected.reason);
    } else {
      setAmount('');
      setReason('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.txId]);

  const submit = (event) => {
    event.preventDefault();
    if (!selected) return;
    const ok = onPropose({ txId: selected.id, kind: draft.kind, amount, reason, proposedBy: actingAs });
    if (ok) onDraftChange({ txId: '', kind: 'EDIT' });
  };

  return (
    <section id="approval-panel" className="card scroll-mt-20 p-4 sm:p-5" aria-label="Shared room and two-way approval">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="section-title flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-slate-500" /> Shared Room &amp; Two-Way Approval
          <InfoTip label="How two-way approval works" align="right">
            Changing or deleting a saved entry needs approval from both members. Until then the entry and the balance
            stay exactly as they are. Either member can reject.
          </InfoTip>
        </h2>
        {pending.length > 0 && <span className="pill border-amber-300 bg-amber-100 text-amber-900">{pending.length} pending</span>}
      </div>

      {/* Invite code */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="label mb-0">Invite code</p>
            <p className="font-mono text-lg font-semibold tracking-widest text-slate-900">{roomCode}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className="btn-outline px-2 py-1 text-xs" onClick={() => onCopy(roomCode, 'Invite code copied')}>
              <Copy className="h-3.5 w-3.5" /> Code
            </button>
            <button type="button" className="btn-outline px-2 py-1 text-xs" onClick={() => onCopy(inviteLink, 'Invite link copied')}>
              <Link2 className="h-3.5 w-3.5" /> Link
            </button>
            <button type="button" className="btn-outline px-2 py-1 text-xs" onClick={onOpenRoom}>
              Join
            </button>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-slate-600">Acting as</span>
          <Segmented
            label="Acting as"
            value={actingAs}
            onChange={onActingAsChange}
            options={[
              ['me', PARTIES.me],
              ['partner', PARTIES.partner],
            ]}
          />
          <InfoTip label="About acting as" align="right">
            This prototype has no server. To try both sides, open the invite link in a second tab of this browser and
            set that tab to Roommate. Both tabs stay in sync.
          </InfoTip>
        </div>
      </div>

      {/* Propose a change */}
      <form onSubmit={submit} className="mt-4 space-y-2">
        <h3 className="label">Propose a change</h3>
        <select
          value={draft.txId}
          onChange={(e) => onDraftChange({ ...draft, txId: e.target.value })}
          className="field"
          aria-label="Transaction to change"
        >
          <option value="">Select an entry</option>
          {options.map((tx) => (
            <option key={tx.id} value={tx.id} disabled={busy.has(tx.id)}>
              {tx.friend} · {DIRECTION_META[tx.direction].short} {formatINR(tx.amount)} · {tx.reason}
              {busy.has(tx.id) ? ' (pending)' : ''}
            </option>
          ))}
        </select>

        {selected && (
          <>
            <Segmented
              label="Kind of change"
              value={draft.kind}
              onChange={(kind) => onDraftChange({ ...draft, kind })}
              options={[
                ['EDIT', 'Edit'],
                ['DELETE', 'Delete'],
              ]}
            />
            {draft.kind === 'EDIT' ? (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="label" htmlFor="proposal-amount">Amount ₹</label>
                  <input
                    id="proposal-amount"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="field tabular-nums"
                  />
                </div>
                <div className="col-span-2">
                  <label className="label" htmlFor="proposal-reason">Reason</label>
                  <input id="proposal-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="field" />
                </div>
              </div>
            ) : (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                Removes this entry ({formatINR(selected.delta, { sign: true })} for {selected.friend}).
              </p>
            )}
            <button type="submit" className="btn-primary w-full">
              <Send className="h-4 w-4" /> Send for approval
            </button>
          </>
        )}
      </form>

      {/* Queue */}
      <div className="mt-4">
        <h3 className="label">Pending Partner Approval</h3>
        {pending.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center">
            <ApprovalArt className="mx-auto h-20" />
            <p className="mt-1 text-xs text-slate-500">No pending approvals</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {pending.map((p) => (
              <ProposalCard key={p.id} proposal={p} actingAs={actingAs} onApprove={onApprove} onReject={onReject} />
            ))}
          </ul>
        )}
        <div className="mt-2 flex items-center justify-center gap-1">
          <button type="button" className="btn-ghost text-xs" onClick={onSimulatePartner}>
            Simulate roommate edit
          </button>
          <InfoTip label="About the simulation" align="right">
            Creates an edit proposal from your roommate on the most recent entry, so you can try approving or rejecting
            without a second person.
          </InfoTip>
        </div>
      </div>

      {resolved.length > 0 && (
        <div className="mt-4">
          <h3 className="label">Recently resolved</h3>
          <ul className="space-y-2">
            {resolved.map((p) => (
              <ProposalCard key={p.id} proposal={p} actingAs={actingAs} onApprove={onApprove} onReject={onReject} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
