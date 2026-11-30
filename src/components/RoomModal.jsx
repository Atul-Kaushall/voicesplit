import { useEffect, useRef, useState } from 'react';
import { Copy, Link2, LogIn, Plus, X } from 'lucide-react';
import { normalizeRoomCode } from '../utils/debtNetting.js';
import InfoTip from './InfoTip.jsx';

export default function RoomModal({ roomCode, inviteLink, onClose, onJoin, onCreate, onCopy }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const join = (event) => {
    event.preventDefault();
    const normalized = normalizeRoomCode(code);
    if (!normalized) {
      setError('Enter a code in the format GN-402.');
      return;
    }
    if (normalized === roomCode) {
      setError('You are already in this room.');
      return;
    }
    onJoin(normalized);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="room-modal-title" className="card animate-rise w-full max-w-md p-5">
        <div className="mb-4 flex items-start justify-between">
          <h2 id="room-modal-title" className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            Shared room
            <InfoTip label="About shared rooms" align="left">
              Share the code or link so you and your roommate keep one ledger. This prototype has no server: a room is
              stored in this browser and syncs between tabs that use the same code. A new code starts with demo data.
            </InfoTip>
          </h2>
          <button type="button" className="btn-ghost p-1.5" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Invite code</p>
          <p className="font-mono text-3xl font-semibold tracking-[0.25em] text-emerald-900">{roomCode}</p>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" className="btn-outline" onClick={() => onCopy(roomCode, 'Invite code copied')}>
              <Copy className="h-4 w-4" /> Copy code
            </button>
            <button type="button" className="btn-outline" onClick={() => onCopy(inviteLink, 'Invite link copied')}>
              <Link2 className="h-4 w-4" /> Copy link
            </button>
          </div>
          <p className="mt-2 break-all text-[11px] text-emerald-800/80">{inviteLink}</p>
        </div>

        <form onSubmit={join} className="mt-5">
          <label className="label" htmlFor="join-code">Join another room</label>
          <div className="flex gap-2">
            <input
              id="join-code"
              ref={inputRef}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError('');
              }}
              placeholder="HB-217"
              maxLength={6}
              className="field font-mono uppercase tracking-widest"
              autoComplete="off"
            />
            <button type="submit" className="btn-primary shrink-0" disabled={!code.trim()}>
              <LogIn className="h-4 w-4" /> Join
            </button>
          </div>
          {error && <p className="mt-1.5 text-xs text-rose-700" role="alert">{error}</p>}
        </form>

        <button type="button" className="btn-outline mt-3 w-full" onClick={onCreate}>
          <Plus className="h-4 w-4" /> Create new room
        </button>
      </div>
    </div>
  );
}
