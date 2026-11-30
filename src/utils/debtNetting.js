/**
 * VoiceSplit — debt-netting engine, undo snapshot manager, two-way approval
 * workflow and localStorage persistence.
 *
 * Ledger shape:
 *   { version, roomCode, friends[], transactions[], activity[], proposals[] }
 *
 * Every transaction carries a signed `delta` from MY point of view:
 *   delta > 0  -> the friend owes me more
 *   delta < 0  -> I owe the friend more
 * A friend's net balance is simply the sum of their deltas, so the raw history
 * stays inspectable while the UI only ever shows one netted number per friend.
 */

import { DIRECTIONS } from '../parser/hinglishParser.js';
import { formatINR, round2 } from './format.js';

export const LEDGER_VERSION = 1;
export const DEFAULT_ROOM_CODE = 'GN-402';
const ROOM_KEY_PREFIX = 'voicesplit:room:';
export const ACTIVE_ROOM_KEY = 'voicesplit:activeRoom';
export const MUTE_KEY = 'voicesplit:muted';
const MAX_UNDO_DEPTH = 20;

export const DIRECTION_META = {
  [DIRECTIONS.LENT]: { label: 'You lent', short: 'Lent', tone: 'emerald' },
  [DIRECTIONS.BORROWED]: { label: 'You borrowed', short: 'Borrowed', tone: 'rose' },
  [DIRECTIONS.SPLIT_OWED_TO_ME]: { label: 'Split — they owe you', short: 'Split (owed to you)', tone: 'emerald' },
  [DIRECTIONS.SPLIT_OWED_BY_ME]: { label: 'Split — you owe', short: 'Split (you owe)', tone: 'rose' },
  [DIRECTIONS.SETTLED]: { label: 'Settled', short: 'Settled', tone: 'slate' },
};

let uidCounter = 0;
export function uid(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

const clone = (value) => JSON.parse(JSON.stringify(value));

/* ------------------------------------------------------------------ */
/* Core netting maths                                                  */
/* ------------------------------------------------------------------ */

/** Who is paying in a settlement: explicit if the parser heard it, else towards zero. */
export function resolveSettledBy(action, balanceBefore) {
  if (action.settled_by === 'friend' || action.settled_by === 'me') return action.settled_by;
  return balanceBefore >= 0 ? 'friend' : 'me';
}

/** Signed effect of one action on a friend's balance. */
export function computeDelta(action, balanceBefore = 0) {
  const amount = Math.max(0, Number(action.amount_inr ?? action.amount) || 0);
  const offset = Math.max(0, Number(action.offset_inr ?? action.offset) || 0);
  switch (action.direction) {
    case DIRECTIONS.LENT:
    case DIRECTIONS.SPLIT_OWED_TO_ME:
      return round2(amount - offset);
    case DIRECTIONS.BORROWED:
    case DIRECTIONS.SPLIT_OWED_BY_ME:
      return -round2(amount - offset);
    case DIRECTIONS.SETTLED:
      return resolveSettledBy(action, balanceBefore) === 'friend' ? -round2(amount) : round2(amount);
    default:
      return 0;
  }
}

export function computeBalances(ledger) {
  const balances = {};
  for (const friend of ledger.friends) balances[friend] = 0;
  for (const tx of ledger.transactions) {
    balances[tx.friend] = round2((balances[tx.friend] || 0) + tx.delta);
  }
  return balances;
}

export function summarize(balances) {
  let owed = 0;
  let owe = 0;
  for (const value of Object.values(balances)) {
    if (value > 0) owed += value;
    else owe += -value;
  }
  return { owed: round2(owed), owe: round2(owe), net: round2(owed - owe) };
}

/* ------------------------------------------------------------------ */
/* Plain-language preview                                              */
/* ------------------------------------------------------------------ */

const hasReason = (reason) => reason && !/^general( split)?$/i.test(reason);

function describePart(action, settledBy) {
  const amount = formatINR(action.amount_inr);
  const forReason = hasReason(action.reason) ? ` for ${action.reason}` : '';
  const offset =
    action.offset_inr > 0
      ? ` minus ${formatINR(action.offset_inr)} ${
          action.offset_reason && action.offset_reason !== 'adjustment' ? `${action.offset_reason} ` : ''
        }offset`
      : '';
  switch (action.direction) {
    case DIRECTIONS.LENT:
      return `${amount} lent${forReason}${offset}`;
    case DIRECTIONS.BORROWED:
      return `${amount} borrowed${forReason}${offset}`;
    case DIRECTIONS.SPLIT_OWED_TO_ME:
      return action.split_total
        ? `${amount} share of ${formatINR(action.split_total)} split${forReason}${offset}`
        : `${amount} split share${forReason}${offset}`;
    case DIRECTIONS.SPLIT_OWED_BY_ME:
      return action.split_total
        ? `your ${amount} share of ${formatINR(action.split_total)} split${forReason}${offset}`
        : `your ${amount} split share${forReason}${offset}`;
    case DIRECTIONS.SETTLED:
      return settledBy === 'friend'
        ? `${amount} paid back to you${hasReason(action.reason) ? ` — ${action.reason}` : ''}`
        : `${amount} you paid back${hasReason(action.reason) ? ` — ${action.reason}` : ''}`;
    default:
      return amount;
  }
}

export function describeStanding(balance) {
  if (balance > 0) return `${formatINR(balance, { sign: true })} net owed to you`;
  if (balance < 0) return `${formatINR(balance, { sign: true })} owed by you`;
  return '₹0 — all settled';
}

function nettingPhrase(before, delta) {
  if (!before || !delta) return '';
  if (before < 0 && delta > 0) return ` minus ${formatINR(before)} existing debt netted`;
  if (before > 0 && delta < 0) return `, netted against ${formatINR(before)} they already owed you`;
  if (before > 0) return `, on top of ${formatINR(before)} already owed to you`;
  return `, on top of ${formatINR(before)} you already owed`;
}

const isComplete = (action) =>
  Boolean(action.friend_name && String(action.friend_name).trim()) && Number(action.amount_inr) > 0;

/**
 * Work out how a batch of parsed actions nets against the current ledger.
 * Returns one entry per friend with before / delta / after and a headline like
 * "Rahul: +₹500 net owed to you (₹600 lent for dinner minus ₹100 coffee offset)".
 */
export function previewNetting(actions, balances) {
  const running = { ...balances };
  const groups = new Map();

  for (const action of actions) {
    if (!isComplete(action)) continue;
    const friend = String(action.friend_name).trim();
    const before = running[friend] || 0;
    const settledBy = action.direction === DIRECTIONS.SETTLED ? resolveSettledBy(action, before) : null;
    const delta = computeDelta({ ...action, settled_by: settledBy }, before);
    running[friend] = round2(before + delta);

    if (!groups.has(friend)) {
      groups.set(friend, { friend, before: balances[friend] || 0, delta: 0, parts: [], actionIds: [] });
    }
    const group = groups.get(friend);
    group.delta = round2(group.delta + delta);
    group.parts.push(describePart(action, settledBy));
    group.actionIds.push(action.id);
  }

  return [...groups.values()].map((group) => {
    const after = round2(group.before + group.delta);
    const explain = `${group.parts.join(', ')}${nettingPhrase(group.before, group.delta)}`;
    return { ...group, after, headline: `${group.friend}: ${describeStanding(after)} (${explain})` };
  });
}

/** Short sentence for window.speechSynthesis after a commit. */
export function buildSpokenSummary(groups) {
  if (!groups.length) return 'Nothing was applied.';
  const lines = groups.map((g) => {
    if (g.after > 0) return `${g.friend} now owes you ${Math.round(g.after)} rupees`;
    if (g.after < 0) return `you now owe ${g.friend} ${Math.round(-g.after)} rupees`;
    return `you and ${g.friend} are all settled`;
  });
  return `Done. ${lines.join('. ')}.`;
}

/* ------------------------------------------------------------------ */
/* Committing actions                                                  */
/* ------------------------------------------------------------------ */

function activityTitle(tx) {
  const amount = formatINR(tx.amount);
  switch (tx.direction) {
    case DIRECTIONS.LENT:
      return `You lent ${amount} to ${tx.friend}`;
    case DIRECTIONS.BORROWED:
      return `You borrowed ${amount} from ${tx.friend}`;
    case DIRECTIONS.SPLIT_OWED_TO_ME:
      return `${tx.friend} owes you ${amount} from a split`;
    case DIRECTIONS.SPLIT_OWED_BY_ME:
      return `You owe ${tx.friend} ${amount} from a split`;
    case DIRECTIONS.SETTLED:
      return tx.settled_by === 'friend'
        ? `${tx.friend} paid you back ${amount}`
        : `You paid ${tx.friend} back ${amount}`;
    default:
      return `${tx.friend}: ${amount}`;
  }
}

function activityDetail(tx) {
  const bits = [tx.reason];
  if (tx.offset > 0) bits.push(`${formatINR(tx.offset)} ${tx.offset_reason || 'adjustment'} offset`);
  if (tx.split_total) bits.push(`${formatINR(tx.split_total)} bill`);
  return bits.filter(Boolean).join(' · ');
}

export function makeActivity(entry) {
  return { id: uid('log'), ts: Date.now(), type: 'INFO', title: '', detail: '', friend: null, delta: null, ...entry };
}

export function appendActivity(ledger, entry) {
  return { ...ledger, activity: [makeActivity(entry), ...ledger.activity] };
}

/** Build a stored transaction from a (parsed or manual) action. */
export function buildTransaction(action, balanceBefore, extra = {}) {
  const settledBy = action.direction === DIRECTIONS.SETTLED ? resolveSettledBy(action, balanceBefore) : null;
  const tx = {
    id: uid('tx'),
    friend: String(action.friend_name).trim(),
    direction: action.direction,
    amount: round2(Number(action.amount_inr) || 0),
    offset: round2(Number(action.offset_inr) || 0),
    offset_reason: action.offset_reason || '',
    reason: String(action.reason || '').trim() || 'General',
    settled_by: settledBy,
    split_total: action.split_total || null,
    ts: Date.now(),
    transcript: '',
    ...extra,
  };
  tx.delta = computeDelta({ ...tx, settled_by: settledBy }, balanceBefore);
  return tx;
}

/**
 * Commit a batch of confirmed actions. Pure: returns a new ledger plus the
 * netting groups (for the toast and the spoken summary).
 */
export function applyActions(ledger, actions, transcript = '') {
  const valid = actions.filter(isComplete);
  const balances = computeBalances(ledger);
  const groups = previewNetting(valid, balances);
  const running = { ...balances };
  const friends = [...ledger.friends];
  const transactions = [];
  const activity = [];
  const now = Date.now();

  valid.forEach((action, index) => {
    const friend = String(action.friend_name).trim();
    if (!friends.includes(friend)) {
      friends.push(friend);
      activity.unshift(makeActivity({ ts: now + index, type: 'FRIEND', title: `Added ${friend} to the room`, friend }));
    }
    const before = running[friend] || 0;
    const tx = buildTransaction(action, before, { ts: now + index, transcript });
    running[friend] = round2(before + tx.delta);
    transactions.push(tx);
    activity.unshift(
      makeActivity({
        ts: now + index,
        type: tx.direction === DIRECTIONS.SETTLED ? 'SETTLE' : 'TXN',
        title: activityTitle(tx),
        detail: `${activityDetail(tx)} · balance ${formatINR(before, { sign: true })} → ${formatINR(running[friend], { sign: true })}`,
        friend,
        delta: tx.delta,
        txId: tx.id,
      }),
    );
  });

  return {
    ledger: {
      ...ledger,
      friends,
      transactions: [...ledger.transactions, ...transactions],
      activity: [...activity, ...ledger.activity],
    },
    groups,
    spoken: buildSpokenSummary(groups),
  };
}

/* ------------------------------------------------------------------ */
/* Undo snapshot manager                                               */
/* ------------------------------------------------------------------ */

export function takeSnapshot(ledger, label) {
  return { id: uid('snap'), label, ts: Date.now(), ledger: clone(ledger) };
}

export function pushSnapshot(stack, snapshot) {
  return [...stack, snapshot].slice(-MAX_UNDO_DEPTH);
}

/** Pop the latest snapshot. Returns { snapshot, stack } (snapshot is null when empty). */
export function popSnapshot(stack) {
  if (!stack.length) return { snapshot: null, stack };
  return { snapshot: stack[stack.length - 1], stack: stack.slice(0, -1) };
}

/** Restore a snapshot exactly, then leave a note in the audit trail. */
export function restoreSnapshot(snapshot) {
  return appendActivity(clone(snapshot.ledger), {
    type: 'UNDO',
    title: 'Undid last action',
    detail: snapshot.label,
  });
}

/* ------------------------------------------------------------------ */
/* Two-way mutual approval                                             */
/* ------------------------------------------------------------------ */

export const PARTIES = { me: 'You', partner: 'Roommate' };

const otherParty = (who) => (who === 'me' ? 'partner' : 'me');

function describeTx(tx) {
  return `${DIRECTION_META[tx.direction].short} ${formatINR(tx.amount)} · ${tx.friend} · ${tx.reason}`;
}

/**
 * Propose an edit or deletion of an existing transaction. The balance does NOT
 * change here — the proposal waits in the queue until both parties approve.
 */
export function createProposal(ledger, { txId, kind, amount, reason, proposedBy = 'me' }) {
  const tx = ledger.transactions.find((t) => t.id === txId);
  if (!tx) throw new Error('That transaction no longer exists.');
  if (ledger.proposals.some((p) => p.txId === txId && p.status === 'PENDING')) {
    throw new Error('This transaction already has a pending proposal.');
  }

  let proposed = null;
  if (kind === 'EDIT') {
    const nextAmount = round2(Number(amount));
    const nextReason = String(reason || '').trim() || tx.reason;
    if (!(nextAmount > 0)) throw new Error('Enter a proposed amount greater than zero.');
    if (nextAmount < tx.offset) throw new Error('Proposed amount cannot be smaller than the existing offset.');
    if (nextAmount === tx.amount && nextReason === tx.reason) {
      throw new Error('Nothing changed — edit the amount or the reason first.');
    }
    const candidate = { ...tx, amount: nextAmount, reason: nextReason };
    proposed = { amount: nextAmount, reason: nextReason, delta: computeDelta(candidate, 0) };
  }

  const proposal = {
    id: uid('prop'),
    txId,
    kind,
    friend: tx.friend,
    direction: tx.direction,
    proposedBy,
    old: { amount: tx.amount, reason: tx.reason, delta: tx.delta },
    proposed,
    approvals: { me: proposedBy === 'me', partner: proposedBy === 'partner' },
    status: 'PENDING',
    ts: Date.now(),
    resolvedAt: null,
  };

  const next = { ...ledger, proposals: [proposal, ...ledger.proposals] };
  return appendActivity(next, {
    type: 'PROPOSAL',
    title: `${PARTIES[proposedBy]} proposed ${kind === 'DELETE' ? 'deleting' : 'editing'} a transaction`,
    detail:
      kind === 'DELETE'
        ? `${describeTx(tx)} — waiting for ${PARTIES[otherParty(proposedBy)]}`
        : `${describeTx(tx)} → ${formatINR(proposed.amount)} · ${proposed.reason} — waiting for ${PARTIES[otherParty(proposedBy)]}`,
    friend: tx.friend,
  });
}

function applyProposal(ledger, proposal) {
  if (proposal.kind === 'DELETE') {
    return { ...ledger, transactions: ledger.transactions.filter((t) => t.id !== proposal.txId) };
  }
  return {
    ...ledger,
    transactions: ledger.transactions.map((t) =>
      t.id === proposal.txId
        ? { ...t, amount: proposal.proposed.amount, reason: proposal.proposed.reason, delta: proposal.proposed.delta, edited: true }
        : t,
    ),
  };
}

/** Record one party's approval. Only when BOTH have approved does the ledger change. */
export function approveProposal(ledger, proposalId, who) {
  const proposal = ledger.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== 'PENDING') throw new Error('That proposal is no longer pending.');
  if (proposal.approvals[who]) throw new Error(`${PARTIES[who]} already approved this.`);

  const approvals = { ...proposal.approvals, [who]: true };
  const both = approvals.me && approvals.partner;
  let next = {
    ...ledger,
    proposals: ledger.proposals.map((p) =>
      p.id === proposalId
        ? { ...p, approvals, status: both ? 'APPLIED' : 'PENDING', resolvedAt: both ? Date.now() : null }
        : p,
    ),
  };

  if (!both) {
    return appendActivity(next, {
      type: 'APPROVAL',
      title: `${PARTIES[who]} approved a proposal`,
      detail: `Still waiting for ${PARTIES[otherParty(who)]}`,
      friend: proposal.friend,
    });
  }

  if (!ledger.transactions.some((t) => t.id === proposal.txId)) {
    throw new Error('The transaction behind this proposal no longer exists.');
  }
  next = applyProposal(next, proposal);
  const change = proposal.kind === 'DELETE' ? -proposal.old.delta : round2(proposal.proposed.delta - proposal.old.delta);
  return appendActivity(next, {
    type: 'APPLIED',
    title: `Both approved — ${proposal.kind === 'DELETE' ? 'transaction deleted' : 'transaction updated'}`,
    detail:
      proposal.kind === 'DELETE'
        ? `${proposal.friend}: ${formatINR(proposal.old.amount)} · ${proposal.old.reason} removed`
        : `${proposal.friend}: ${formatINR(proposal.old.amount)} · ${proposal.old.reason} → ${formatINR(proposal.proposed.amount)} · ${proposal.proposed.reason}`,
    friend: proposal.friend,
    delta: change,
  });
}

export function rejectProposal(ledger, proposalId, who) {
  const proposal = ledger.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== 'PENDING') throw new Error('That proposal is no longer pending.');
  const next = {
    ...ledger,
    proposals: ledger.proposals.map((p) =>
      p.id === proposalId ? { ...p, status: 'REJECTED', rejectedBy: who, resolvedAt: Date.now() } : p,
    ),
  };
  return appendActivity(next, {
    type: 'REJECTED',
    title: `${PARTIES[who]} rejected a proposal`,
    detail: `${proposal.friend}: ${formatINR(proposal.old.amount)} · ${proposal.old.reason} stays unchanged`,
    friend: proposal.friend,
  });
}

/** Demo helper: the roommate proposes a change to the most recent free transaction. */
export function simulatePartnerProposal(ledger) {
  const busy = new Set(ledger.proposals.filter((p) => p.status === 'PENDING').map((p) => p.txId));
  const free = ledger.transactions.filter((t) => !busy.has(t.id)).sort((a, b) => b.ts - a.ts);
  if (!free.length) throw new Error('Every transaction already has a pending proposal.');
  const tx = free[0];
  const bump = tx.amount > 100 ? -50 : 20;
  const amount = Math.max(tx.offset + 10, tx.amount + bump);
  return createProposal(ledger, { txId: tx.id, kind: 'EDIT', amount, reason: tx.reason, proposedBy: 'partner' });
}

/* ------------------------------------------------------------------ */
/* Room codes + persistence                                            */
/* ------------------------------------------------------------------ */

/** Normalise an invite code to the 6-character "GN-402" form, or null if invalid. */
export function normalizeRoomCode(input) {
  const compact = String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (compact.length !== 5) return null;
  return `${compact.slice(0, 2)}-${compact.slice(2)}`;
}

export function generateRoomCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const pick = () => letters[Math.floor(Math.random() * letters.length)];
  return `${pick()}${pick()}-${String(Math.floor(100 + Math.random() * 900))}`;
}

export const roomStorageKey = (code) => `${ROOM_KEY_PREFIX}${code}`;

export function isValidLedger(value) {
  return Boolean(
    value &&
      Array.isArray(value.friends) &&
      Array.isArray(value.transactions) &&
      Array.isArray(value.activity) &&
      Array.isArray(value.proposals),
  );
}

export function parseStoredLedger(raw) {
  try {
    const parsed = JSON.parse(raw);
    return isValidLedger(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function loadLedger(code) {
  try {
    const raw = window.localStorage.getItem(roomStorageKey(code));
    return raw ? parseStoredLedger(raw) : null;
  } catch {
    return null;
  }
}

export function saveLedger(code, ledger) {
  try {
    window.localStorage.setItem(roomStorageKey(code), JSON.stringify(ledger));
    window.localStorage.setItem(ACTIVE_ROOM_KEY, code);
    return true;
  } catch {
    return false;
  }
}

export function readSetting(key, fallback = null) {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeSetting(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode) — the app still works in memory */
  }
}

/** Room from ?room=XX-123 invite link, else the last active room, else the demo room. */
export function getInitialRoomCode() {
  try {
    const fromUrl = normalizeRoomCode(new URLSearchParams(window.location.search).get('room'));
    if (fromUrl) return fromUrl;
  } catch {
    /* no window (tests) */
  }
  return normalizeRoomCode(readSetting(ACTIVE_ROOM_KEY)) || DEFAULT_ROOM_CODE;
}

export function buildInviteLink(code) {
  try {
    return `${window.location.origin}${window.location.pathname}?room=${code}`;
  } catch {
    return `?room=${code}`;
  }
}
