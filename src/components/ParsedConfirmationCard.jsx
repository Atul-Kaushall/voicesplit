import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Quote, Trash2, Undo2, UserPlus, X } from 'lucide-react';
import { AMBIGUITY, AMBIGUITY_LABELS, DIRECTIONS } from '../parser/hinglishParser.js';
import { DIRECTION_META, previewNetting } from '../utils/debtNetting.js';
import { formatINR } from '../utils/format.js';
import InfoTip from './InfoTip.jsx';

const SOURCE_LABEL = { voice: 'Heard', text: 'Typed', sample: 'Sample', manual: 'Manual' };

function AmberBadge({ children }) {
  return (
    <span className="pill border-amber-300 bg-amber-100 text-amber-900">
      <AlertTriangle className="h-3 w-3" />
      {children}
    </span>
  );
}

function ResolutionRow({ message, children }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
      <p className="mb-2 flex items-start gap-1.5 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        {message}
      </p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

const pillButton =
  'pill border-amber-300 bg-white text-slate-800 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800';

function ActionRow({ action, index, friends, onUpdate, onRemove, canRemove }) {
  const [customAmount, setCustomAmount] = useState('');
  const has = (code) => action.ambiguities.includes(code);
  const details = action.ambiguity_details || {};
  const amountIssue = has(AMBIGUITY.AMOUNT) || has(AMBIGUITY.MISSING_AMOUNT);
  const isSplit = action.direction.startsWith('SPLIT');
  const listId = `friends-${action.id}`;

  const nameCandidates = details[AMBIGUITY.NAME]?.candidates?.length ? details[AMBIGUITY.NAME].candidates : friends;
  const heardOptions = (details[AMBIGUITY.AMOUNT]?.options || []).filter((n) => n > 0);
  const amountOptions = [...new Set([...heardOptions, 25, 50, 100])].sort((a, b) => a - b);

  const directionChoices = [
    { label: 'You Lent (+)', value: isSplit ? DIRECTIONS.SPLIT_OWED_TO_ME : DIRECTIONS.LENT },
    { label: 'You Borrowed (-)', value: isSplit ? DIRECTIONS.SPLIT_OWED_BY_ME : DIRECTIONS.BORROWED },
    { label: 'Settled', value: DIRECTIONS.SETTLED },
  ];

  return (
    <li className={`rounded-xl border p-3 sm:p-4 ${action.ambiguities.length ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-white'}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-slate-500" title={action.source_clause}>
          “{action.source_clause}”
        </span>
        {action.ambiguities.map((code) => (
          <AmberBadge key={code}>{AMBIGUITY_LABELS[code]}</AmberBadge>
        ))}
        {action.is_new_friend && (
          <span className="pill border-sky-200 bg-sky-50 text-sky-800">
            <UserPlus className="h-3 w-3" /> New friend
          </span>
        )}
        <span className="text-[11px] tabular-nums text-slate-400">{Math.round(action.confidence * 100)}% confidence</span>
        {canRemove && (
          <button type="button" onClick={() => onRemove(action.id)} className="btn-ghost p-1" aria-label={`Remove item ${index + 1}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Inline editors */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-12">
        <div className="col-span-2 md:col-span-3">
          <label className="label" htmlFor={`friend-${action.id}`}>Friend</label>
          <input
            id={`friend-${action.id}`}
            list={listId}
            value={action.friend_name || ''}
            onChange={(e) => onUpdate(action.id, { friend_name: e.target.value })}
            placeholder="Name"
            className={`field ${has(AMBIGUITY.NAME) || !action.friend_name ? 'field-warn' : ''}`}
          />
          <datalist id={listId}>
            {friends.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </div>
        <div className="col-span-2 md:col-span-3">
          <label className="label" htmlFor={`dir-${action.id}`}>Type</label>
          <select
            id={`dir-${action.id}`}
            value={action.direction}
            onChange={(e) => onUpdate(action.id, { direction: e.target.value })}
            className={`field ${has(AMBIGUITY.DIRECTION) ? 'field-warn' : ''}`}
          >
            {Object.entries(DIRECTION_META).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor={`amt-${action.id}`}>Amount ₹</label>
          <input
            id={`amt-${action.id}`}
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={action.amount_inr ?? ''}
            onChange={(e) => onUpdate(action.id, { amount_inr: e.target.value })}
            placeholder="0"
            className={`field tabular-nums ${amountIssue ? 'field-warn' : ''}`}
          />
        </div>
        <div className="md:col-span-1">
          <label className="label" htmlFor={`off-${action.id}`}>Offset ₹</label>
          <input
            id={`off-${action.id}`}
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={action.offset_inr || ''}
            onChange={(e) => onUpdate(action.id, { offset_inr: e.target.value })}
            placeholder="0"
            disabled={action.direction === DIRECTIONS.SETTLED}
            className="field tabular-nums"
          />
        </div>
        <div className="col-span-2 md:col-span-3">
          <label className="label" htmlFor={`reason-${action.id}`}>Reason</label>
          <input
            id={`reason-${action.id}`}
            value={action.reason}
            onChange={(e) => onUpdate(action.id, { reason: e.target.value })}
            placeholder="Purpose"
            className="field"
          />
        </div>
      </div>

      {/* One-tap resolution pills */}
      {action.ambiguities.length > 0 && (
        <div className="mt-3 space-y-2">
          {has(AMBIGUITY.NAME) && (
            <ResolutionRow message={details[AMBIGUITY.NAME]?.message || 'Which friend is this?'}>
              {nameCandidates.map((name) => (
                <button key={name} type="button" className={pillButton} onClick={() => onUpdate(action.id, { friend_name: name })}>
                  {name}
                  {!friends.includes(name) && <span className="text-slate-400">(new)</span>}
                </button>
              ))}
            </ResolutionRow>
          )}
          {amountIssue && (
            <ResolutionRow
              message={details[AMBIGUITY.AMOUNT]?.message || details[AMBIGUITY.MISSING_AMOUNT]?.message || 'How much was it?'}
            >
              {amountOptions.map((n) => (
                <button key={n} type="button" className={`${pillButton} tabular-nums`} onClick={() => onUpdate(action.id, { amount_inr: n })}>
                  {formatINR(n)}
                </button>
              ))}
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (Number(customAmount) > 0) onUpdate(action.id, { amount_inr: customAmount });
                }}
              >
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="Custom ₹"
                  aria-label="Custom amount"
                  className="field w-24 py-1 text-xs tabular-nums"
                />
                <button type="submit" className="btn-outline px-2 py-1 text-xs" disabled={!(Number(customAmount) > 0)}>
                  Set
                </button>
              </form>
            </ResolutionRow>
          )}
          {has(AMBIGUITY.DIRECTION) && (
            <ResolutionRow message={details[AMBIGUITY.DIRECTION]?.message || 'Who paid whom?'}>
              {directionChoices.map((choice) => (
                <button key={choice.label} type="button" className={pillButton} onClick={() => onUpdate(action.id, { direction: choice.value })}>
                  {choice.label}
                </button>
              ))}
            </ResolutionRow>
          )}
        </div>
      )}

      {action.notes.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-slate-500">
          {action.notes.map((note) => (
            <li key={note}>• {note}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

export default function ParsedConfirmationCard({
  transcript,
  source,
  actions,
  balances,
  friends,
  onUpdate,
  onRemove,
  onConfirm,
  onDiscard,
}) {
  // Only resolved items are previewed — an unresolved guess must never look like a result.
  const preview = useMemo(
    () => previewNetting(actions.filter((a) => a.ambiguities.length === 0), balances),
    [actions, balances],
  );
  const heldCount = actions.filter((a) => a.ambiguities.length > 0).length;
  const issueCount = actions.reduce((sum, a) => sum + a.ambiguities.length, 0);
  const incomplete = actions.filter((a) => !String(a.friend_name || '').trim() || !(Number(a.amount_inr) > 0)).length;
  const offsetTooBig = actions.some((a) => Number(a.offset_inr) > Number(a.amount_inr || 0) && a.direction !== DIRECTIONS.SETTLED);
  const blocked = issueCount > 0 || incomplete > 0 || offsetTooBig || actions.length === 0;

  let blockReason = '';
  if (issueCount > 0) blockReason = `Resolve ${issueCount} highlighted ${issueCount === 1 ? 'field' : 'fields'}.`;
  else if (incomplete > 0) blockReason = 'Every item needs a friend and an amount.';
  else if (offsetTooBig) blockReason = 'An offset is larger than its amount.';

  return (
    <section className="animate-rise space-y-3" aria-label="Parsed confirmation">
      {/* Raw transcript, shown above the card */}
      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <Quote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Raw transcript · {SOURCE_LABEL[source] || 'Input'}
          </p>
          <p className="break-words text-sm text-slate-800">{transcript}</p>
        </div>
      </div>

      <div className={`card overflow-hidden ${blocked ? 'border-amber-300' : 'border-emerald-300'}`}>
        <header className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 ${blocked ? 'bg-amber-50' : 'bg-emerald-50'}`}>
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
              Review and confirm
              <InfoTip label="About this step" align="left">
                This is what was understood from your input. Nothing is saved until you confirm. Fields the parser was
                unsure about are highlighted in amber and must be resolved first. Every field can be edited.
              </InfoTip>
            </h2>
            <p className="text-xs text-slate-600">
              {actions.length} {actions.length === 1 ? 'transaction' : 'transactions'}
            </p>
          </div>
          {blocked ? (
            <AmberBadge>Pending Review{issueCount ? ` · ${issueCount}` : ''}</AmberBadge>
          ) : (
            <span className="pill border-emerald-300 bg-white text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> Ready to apply
            </span>
          )}
        </header>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Plain-language netting preview */}
          <div>
            <h3 className="label flex items-center gap-1">
              Balance impact
              <InfoTip label="How balances are netted" align="left">
                Each transaction is netted against what you and that friend already owe each other, so you see one
                resulting balance per friend.
              </InfoTip>
            </h3>
            {heldCount > 0 && (
              <p className="mb-2 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {heldCount} {heldCount === 1 ? 'transaction needs' : 'transactions need'} review before balances can change.
              </p>
            )}
            {preview.length === 0 ? (
              heldCount === 0 && (
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
                  Add a friend and an amount to see the impact.
                </p>
              )
            ) : (
              <ul className="space-y-2">
                {preview.map((group) => (
                  <li key={group.friend} className="rounded-xl bg-slate-50 px-3 py-2.5">
                    <p className={`text-sm font-semibold ${group.after > 0 ? 'text-emerald-700' : group.after < 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                      {group.headline}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs tabular-nums text-slate-500">
                      Balance {formatINR(group.before, { sign: true })}
                      <ArrowRight className="h-3 w-3" />
                      <span className="font-medium text-slate-700">{formatINR(group.after, { sign: true })}</span>
                      <span>({formatINR(group.delta, { sign: true })})</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="label">Details</h3>
            <ul className="space-y-3">
              {actions.map((action, index) => (
                <ActionRow
                  key={action.id}
                  action={action}
                  index={index}
                  friends={friends}
                  onUpdate={onUpdate}
                  onRemove={onRemove}
                  canRemove={actions.length > 1}
                />
              ))}
            </ul>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <p className={`text-xs ${blocked ? 'text-amber-800' : 'text-slate-500'}`}>
            {blocked ? blockReason : 'Ready to apply.'}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-outline" onClick={onDiscard}>
              <X className="h-4 w-4" /> Discard
            </button>
            <button type="button" className="btn-primary" onClick={onConfirm} disabled={blocked}>
              <Check className="h-4 w-4" /> Confirm &amp; Apply
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}

/** Banner shown after a commit: one tap restores the previous ledger snapshot. */
export function UndoBanner({ label, depth, onUndo, onDismiss }) {
  return (
    <div
      className="animate-rise flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3"
      role="status"
    >
      <p className="flex min-w-0 items-start gap-2 text-sm text-emerald-900">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="break-words">
          <span className="font-semibold">Applied.</span> {label}
        </span>
      </p>
      <div className="flex shrink-0 gap-2">
        <button type="button" className="btn border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100" onClick={onUndo}>
          <Undo2 className="h-4 w-4" /> Undo Last Action{depth > 1 ? ` (${depth})` : ''}
        </button>
        <button type="button" className="btn-ghost p-2" onClick={onDismiss} aria-label="Dismiss">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
