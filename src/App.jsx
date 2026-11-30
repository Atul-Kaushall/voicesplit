import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DoorOpen, RotateCcw, Volume2, VolumeX, WifiOff } from 'lucide-react';

import VoiceCaptureBar from './components/VoiceCaptureBar.jsx';
import ParsedConfirmationCard, { UndoBanner } from './components/ParsedConfirmationCard.jsx';
import FriendBalances from './components/FriendBalances.jsx';
import MutualApprovalQueue from './components/MutualApprovalQueue.jsx';
import ActivityLog from './components/ActivityLog.jsx';
import RoomModal from './components/RoomModal.jsx';
import InfoTip from './components/InfoTip.jsx';
import { LogoMark, OweGlyph, OwedGlyph, ScaleGlyph } from './components/Illustrations.jsx';

import { DIRECTIONS, createAction, parseUtterance, resolveActionField } from './parser/hinglishParser.js';
import { createSeedLedger } from './data/seedData.js';
import {
  MUTE_KEY,
  appendActivity,
  applyActions,
  approveProposal,
  buildInviteLink,
  computeBalances,
  createProposal,
  generateRoomCode,
  getInitialRoomCode,
  loadLedger,
  parseStoredLedger,
  popSnapshot,
  pushSnapshot,
  readSetting,
  rejectProposal,
  restoreSnapshot,
  roomStorageKey,
  saveLedger,
  simulatePartnerProposal,
  summarize,
  takeSnapshot,
  writeSetting,
} from './utils/debtNetting.js';
import { formatINR } from './utils/format.js';
import useFlash from './utils/useFlash.js';

const PARSE_ERRORS = {
  EMPTY: 'Enter or record a transaction first.',
  NO_ACTION: "No transaction detected. Include a friend's name and an amount.",
};

function SummaryCard({ title, value, info, glyph, tone }) {
  const flash = useFlash(value);
  const tones = {
    emerald: { ring: 'border-emerald-200', value: 'text-emerald-700' },
    rose: { ring: 'border-rose-200', value: 'text-rose-700' },
    slate: { ring: 'border-slate-200', value: 'text-slate-900' },
  }[tone];
  return (
    <div className={`rounded-2xl border bg-white p-4 shadow-sm sm:p-5 ${tones.ring} ${flash ? 'animate-flash' : ''}`}>
      <div className="flex items-start justify-between">
        <p className="flex items-center gap-1 text-sm font-medium text-slate-600">
          {title}
          <InfoTip label={`About ${title}`} align="left">{info}</InfoTip>
        </p>
        {glyph}
      </div>
      <p className={`mt-1 text-3xl font-semibold tabular-nums tracking-tight ${tones.value}`}>{value}</p>
    </div>
  );
}

export default function App() {
  const [roomCode, setRoomCode] = useState(getInitialRoomCode);
  const [ledger, setLedger] = useState(() => loadLedger(roomCode) || createSeedLedger(roomCode));
  const [pending, setPending] = useState(null); // { transcript, source, actions }
  const [parseError, setParseError] = useState('');
  const [undoStack, setUndoStack] = useState([]);
  const [banner, setBanner] = useState(null);
  const [toast, setToast] = useState(null);
  const [muted, setMuted] = useState(() => readSetting(MUTE_KEY) === '1');
  const [roomOpen, setRoomOpen] = useState(false);
  const [actingAs, setActingAs] = useState('me');
  const [draft, setDraft] = useState({ txId: '', kind: 'EDIT' });
  const confirmRef = useRef(null);

  const balances = useMemo(() => computeBalances(ledger), [ledger]);
  const totals = useMemo(() => summarize(balances), [balances]);
  const inviteLink = useMemo(() => buildInviteLink(roomCode), [roomCode]);
  const hasOptionalKey = Boolean(import.meta.env.VITE_OPTIONAL_AI_KEY || import.meta.env.VITE_AI_API_KEY);

  /* ---------- persistence + live sync between tabs in the same room ---------- */
  useEffect(() => {
    saveLedger(roomCode, ledger);
  }, [roomCode, ledger]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== roomStorageKey(roomCode) || !event.newValue) return;
      const incoming = parseStoredLedger(event.newValue);
      if (incoming) setLedger(incoming);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [roomCode]);

  /* ---------- feedback: toast + speech ---------- */
  const notify = useCallback((message, tone = 'info') => setToast({ message, tone, key: Date.now() }), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const speak = useCallback(
    (text) => {
      if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-IN';
        utterance.rate = 1.03;
        window.speechSynthesis.speak(utterance);
      } catch {
        /* speech is a nice-to-have */
      }
    },
    [muted],
  );

  const toggleMute = () => {
    setMuted((current) => {
      const next = !current;
      writeSetting(MUTE_KEY, next ? '1' : '0');
      if (next) {
        try {
          window.speechSynthesis?.cancel();
        } catch {
          /* ignore */
        }
      }
      return next;
    });
  };

  const copy = useCallback(
    async (text, message) => {
      try {
        await navigator.clipboard.writeText(text);
        notify(message, 'success');
      } catch {
        notify(`Copy failed: ${text}`, 'error');
      }
    },
    [notify],
  );

  /* ---------- parse -> review -> confirm ---------- */
  const showPending = (next) => {
    setPending(next);
    setParseError('');
    setTimeout(() => confirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
  };

  const handleParse = useCallback(
    (text, source) => {
      const result = parseUtterance(text, ledger.friends);
      if (result.error) {
        setParseError(PARSE_ERRORS[result.error]);
        setPending(null);
        return;
      }
      showPending({ transcript: result.transcript, source, actions: result.actions });
    },
    [ledger.friends],
  );

  const updateAction = (id, patch) =>
    setPending((current) =>
      current ? { ...current, actions: current.actions.map((a) => (a.id === id ? resolveActionField(a, patch) : a)) } : current,
    );

  const removeAction = (id) =>
    setPending((current) => (current ? { ...current, actions: current.actions.filter((a) => a.id !== id) } : current));

  const confirmPending = () => {
    if (!pending) return;
    const { ledger: next, groups, spoken } = applyActions(ledger, pending.actions, pending.transcript);
    const label = groups.map((g) => `${g.friend} ${formatINR(g.delta, { sign: true })}`).join(' · ');
    setUndoStack((stack) => pushSnapshot(stack, takeSnapshot(ledger, label)));
    setLedger(next);
    setPending(null);
    setBanner({ label: groups.map((g) => g.headline).join('  •  ') });
    speak(spoken);
  };

  const undoLast = () => {
    const { snapshot, stack } = popSnapshot(undoStack);
    if (!snapshot) return;
    setLedger(restoreSnapshot(snapshot));
    setUndoStack(stack);
    setBanner(null);
    notify(`Undone: ${snapshot.label}`, 'success');
    speak('Undone. Balances restored.');
  };

  const settleUp = (friend) => {
    const balance = balances[friend] || 0;
    if (!balance) return;
    const action = createAction({
      friend_name: friend,
      direction: DIRECTIONS.SETTLED,
      amount_inr: Math.abs(balance),
      settled_by: balance > 0 ? 'friend' : 'me',
      reason: 'Settle up',
      confidence: 0.99,
      source_clause: `Settle up with ${friend}`,
    });
    showPending({
      transcript: balance > 0 ? `${friend} settles ${formatINR(balance)} with you` : `You settle ${formatINR(balance)} with ${friend}`,
      source: 'manual',
      actions: [action],
    });
  };

  /* ---------- two-way approval ---------- */
  const mutateLedger = (fn, successMessage) => {
    try {
      const next = fn(ledger);
      setLedger(next);
      if (successMessage) notify(successMessage, 'success');
      return next;
    } catch (error) {
      notify(error.message, 'error');
      return null;
    }
  };

  const propose = (input) => Boolean(mutateLedger((l) => createProposal(l, input), 'Sent for approval.'));

  const approve = (id, who) => {
    const next = mutateLedger((l) => approveProposal(l, id, who));
    const proposal = next?.proposals.find((p) => p.id === id);
    if (proposal?.status === 'APPLIED') {
      notify('Approved by both. Balances updated.', 'success');
      speak('Both approved. Balances updated.');
    } else if (next) {
      notify('Approval recorded.', 'info');
    }
  };

  const reject = (id, who) => mutateLedger((l) => rejectProposal(l, id, who), 'Proposal rejected.');
  const simulatePartner = () => mutateLedger(simulatePartnerProposal, 'Roommate proposed an edit.');

  const startProposal = (txId, kind) => {
    setDraft({ txId, kind });
    document.getElementById('approval-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /* ---------- rooms + reset ---------- */
  const switchRoom = (code, message) => {
    const next = loadLedger(code) || createSeedLedger(code);
    setRoomCode(code);
    setLedger(next);
    setPending(null);
    setBanner(null);
    setUndoStack([]);
    setDraft({ txId: '', kind: 'EDIT' });
    setRoomOpen(false);
    notify(message, 'success');
  };

  const resetDemo = () => {
    if (!window.confirm(`Reset room #${roomCode} to the demo data? Everything added here will be removed.`)) return;
    setLedger(appendActivity(createSeedLedger(roomCode), { type: 'RESET', title: 'Demo data reset', detail: `Room #${roomCode}` }));
    setPending(null);
    setBanner(null);
    setUndoStack([]);
    setDraft({ txId: '', kind: 'EDIT' });
    setParseError('');
    notify('Demo data restored.', 'success');
  };

  const toastTone = {
    info: 'bg-slate-900 text-white',
    success: 'bg-emerald-700 text-white',
    error: 'bg-rose-700 text-white',
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <p className="text-lg font-semibold tracking-tight text-slate-900">VoiceSplit</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className="pill hidden border-emerald-200 bg-emerald-50 text-emerald-800 lg:inline-flex"
              title={
                hasOptionalKey
                  ? 'An optional AI key is set, but parsing still runs entirely in your browser.'
                  : 'All parsing runs in your browser. Nothing is sent anywhere.'
              }
            >
              <WifiOff className="h-3 w-3" /> Offline Hinglish Engine Active — No API Key Required
            </span>
            <button type="button" className="btn-outline font-mono" onClick={() => setRoomOpen(true)} title="Copy or join a room">
              <DoorOpen className="h-4 w-4" /> Room #{roomCode}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={toggleMute}
              aria-pressed={muted}
              title={muted ? 'Spoken confirmations are off' : 'Spoken confirmations are on'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{muted ? 'Unmute' : 'Mute'}</span>
            </button>
            <button type="button" className="btn-outline" onClick={resetDemo}>
              <RotateCcw className="h-4 w-4" />
              <span className="hidden sm:inline">Reset Demo Data</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:py-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <SummaryCard
            title="You Are Owed"
            value={formatINR(totals.owed)}
            info="The total of every positive balance: money friends currently owe you."
            glyph={<OwedGlyph />}
            tone="emerald"
          />
          <SummaryCard
            title="You Owe"
            value={formatINR(totals.owe)}
            info="The total of every negative balance: money you currently owe friends."
            glyph={<OweGlyph />}
            tone="rose"
          />
          <SummaryCard
            title="Net Balance"
            value={formatINR(totals.net, { sign: true })}
            info="What you are owed minus what you owe. Positive means you are ahead overall."
            glyph={<ScaleGlyph net={totals.net} />}
            tone={totals.net > 0 ? 'emerald' : totals.net < 0 ? 'rose' : 'slate'}
          />
        </div>

        <VoiceCaptureBar onParse={handleParse} parseError={parseError} />

        <div ref={confirmRef} className="scroll-mt-20 space-y-3 empty:hidden">
          {pending && (
            <ParsedConfirmationCard
              transcript={pending.transcript}
              source={pending.source}
              actions={pending.actions}
              balances={balances}
              friends={ledger.friends}
              onUpdate={updateAction}
              onRemove={removeAction}
              onConfirm={confirmPending}
              onDiscard={() => setPending(null)}
            />
          )}
          {banner && undoStack.length > 0 && (
            <UndoBanner label={banner.label} depth={undoStack.length} onUndo={undoLast} onDismiss={() => setBanner(null)} />
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-5">
          <div className="space-y-5 lg:col-span-3">
            <FriendBalances
              friends={ledger.friends}
              balances={balances}
              transactions={ledger.transactions}
              proposals={ledger.proposals}
              onSettle={settleUp}
              onProposeChange={startProposal}
            />
          </div>
          <div className="space-y-5 lg:col-span-2">
            <MutualApprovalQueue
              roomCode={roomCode}
              inviteLink={inviteLink}
              transactions={ledger.transactions}
              proposals={ledger.proposals}
              actingAs={actingAs}
              onActingAsChange={setActingAs}
              draft={draft}
              onDraftChange={setDraft}
              onPropose={propose}
              onApprove={approve}
              onReject={reject}
              onSimulatePartner={simulatePartner}
              onCopy={copy}
              onOpenRoom={() => setRoomOpen(true)}
            />
            <ActivityLog activity={ledger.activity} />
          </div>
        </div>

      </main>

      {roomOpen && (
        <RoomModal
          roomCode={roomCode}
          inviteLink={inviteLink}
          onClose={() => setRoomOpen(false)}
          onJoin={(code) => switchRoom(code, `Joined room #${code}`)}
          onCreate={() => {
            const code = generateRoomCode();
            switchRoom(code, `Created room #${code}`);
          }}
          onCopy={copy}
        />
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
          <div key={toast.key} role="status" className={`animate-rise max-w-md rounded-xl px-4 py-2.5 text-sm shadow-lg ${toastTone[toast.tone]}`}>
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
