import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CornerDownLeft, Keyboard, Languages, Mic, Square } from 'lucide-react';
import { SAMPLE_PHRASES } from '../data/seedData.js';
import InfoTip from './InfoTip.jsx';
import { VoiceToLedgerArt } from './Illustrations.jsx';

const MIC_ERRORS = {
  'not-allowed': 'Microphone access was denied. Use the text field instead.',
  'service-not-allowed': 'Speech recognition is blocked in this browser. Use the text field instead.',
  'audio-capture': 'No microphone found. Use the text field instead.',
  'no-speech': 'No speech detected. Try again or use the text field.',
  network: 'This browser cannot reach the speech service. Open the app in Google Chrome or Microsoft Edge, or use the text field.',
  unsupported: 'Voice capture is unavailable in this browser. Use the text field, or try Chrome or Edge.',
};

const getRecognition = () =>
  typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null;

function Waveform({ active }) {
  return (
    <div className="flex h-5 items-center gap-1" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <span
          key={i}
          className={`w-1 origin-center rounded-full ${active ? 'animate-wave bg-rose-500' : 'bg-slate-300'}`}
          style={{ height: active ? '100%' : `${30 + ((i * 37) % 40)}%`, animationDelay: `${i * 0.11}s` }}
        />
      ))}
    </div>
  );
}

export default function VoiceCaptureBar({ onParse, parseError }) {
  const [text, setText] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState(null);
  const [lang, setLang] = useState('en-IN');

  const recognitionRef = useRef(null);
  const heardRef = useRef('');
  const retryInHindiRef = useRef(false);
  const pressRef = useRef({ downAt: 0, startedNow: false });
  const onParseRef = useRef(onParse);
  onParseRef.current = onParse;

  const supported = Boolean(getRecognition());

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* already stopped */
    }
  }, []);

  const start = useCallback(
    (langOverride) => {
      const Recognition = getRecognition();
      if (!Recognition) {
        setMicError(MIC_ERRORS.unsupported);
        return;
      }
      try {
        const recognition = new Recognition();
        recognition.lang = langOverride || lang;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;
        heardRef.current = '';

        recognition.onstart = () => {
          setListening(true);
          setMicError(null);
          setLiveTranscript('');
        };
        recognition.onresult = (event) => {
          let heard = '';
          for (let i = 0; i < event.results.length; i += 1) heard += `${event.results[i][0].transcript} `;
          heardRef.current = heard.trim();
          setLiveTranscript(heardRef.current);
        };
        recognition.onerror = (event) => {
          if (event.error === 'aborted') return;
          if (event.error === 'language-not-supported' && recognition.lang !== 'hi-IN') {
            retryInHindiRef.current = true; // en-IN unavailable -> fall back to hi-IN
            return;
          }
          setMicError(MIC_ERRORS[event.error] || `Voice capture stopped (${event.error}). Use the text field instead.`);
        };
        recognition.onend = () => {
          setListening(false);
          recognitionRef.current = null;
          if (retryInHindiRef.current) {
            retryInHindiRef.current = false;
            setLang('hi-IN');
            start('hi-IN');
            return;
          }
          const said = heardRef.current;
          if (said) {
            setText(said);
            onParseRef.current(said, 'voice');
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setListening(false);
        setMicError(MIC_ERRORS['service-not-allowed']);
      }
    },
    [lang],
  );

  useEffect(
    () => () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        /* nothing to abort */
      }
    },
    [],
  );

  // Hold = push-to-talk (release to stop). Quick tap = click-to-record (tap again to stop).
  const handlePointerDown = () => {
    pressRef.current = { downAt: Date.now(), startedNow: !listening };
    if (!listening) start();
  };
  const handlePointerUp = () => {
    const { downAt, startedNow } = pressRef.current;
    if (!downAt) return;
    pressRef.current.downAt = 0;
    if (!startedNow || Date.now() - downAt > 450) stop();
  };
  const handleKeyboardClick = (event) => {
    if (event.detail !== 0) return; // pointer clicks are handled above
    if (listening) stop();
    else start();
  };

  const submit = (value, source) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onParse(trimmed, source);
  };

  return (
    <section className="card overflow-visible bg-gradient-to-br from-white via-white to-emerald-50/60 p-5 sm:p-6" aria-label="Voice capture">
      <div className="flex flex-col gap-6 md:flex-row md:items-center">
        {/* Mic */}
        <div className="flex shrink-0 flex-row items-center gap-4 md:w-40 md:flex-col md:gap-3">
          <div className="relative">
            <span
              className={`absolute inset-0 rounded-full ${listening ? 'animate-ping bg-rose-400/40' : 'scale-125 bg-emerald-500/10'}`}
              aria-hidden="true"
            />
            <button
              type="button"
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onClick={handleKeyboardClick}
              aria-pressed={listening}
              aria-label={listening ? 'Stop recording' : 'Start recording'}
              className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 ${
                listening ? 'bg-rose-500 hover:bg-rose-600' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {listening ? <Square className="h-7 w-7 fill-current" /> : <Mic className="h-8 w-8" />}
            </button>
          </div>
          <div className="flex flex-col items-start gap-1.5 md:items-center">
            <Waveform active={listening} />
            <p className="flex items-center gap-1 text-xs font-medium text-slate-600">
              {listening ? 'Listening' : 'Tap to record'}
              <InfoTip label="How recording works" align="left">
                Tap once to start and again to stop, or press and hold to talk and release to finish. The transcript is
                parsed automatically when you stop.
              </InfoTip>
            </p>
            <label className="flex items-center gap-1 text-[11px] text-slate-500">
              <Languages className="h-3.5 w-3.5" />
              <span className="sr-only">Recognition language</span>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                disabled={listening}
                className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[11px] text-slate-700"
              >
                <option value="en-IN">English (India)</option>
                <option value="hi-IN">Hindi</option>
              </select>
            </label>
          </div>
        </div>

        {/* Transcript + text bar */}
        <div className="min-w-0 flex-1 space-y-3">
          <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            Record a transaction
            <InfoTip label="What you can say" align="left">
              Say who paid whom, how much and what for. English, Hindi or a mix of both. Several transactions in one
              sentence are fine. Nothing is saved until you confirm.
            </InfoTip>
          </h2>

          <div
            className={`min-h-[44px] rounded-xl border px-3 py-2.5 text-sm ${
              listening ? 'border-rose-200 bg-rose-50 text-slate-800' : 'border-dashed border-slate-200 bg-white/70 text-slate-400'
            }`}
            aria-live="polite"
          >
            {liveTranscript || (listening ? 'Listening…' : supported ? 'Live transcript' : 'Voice capture unavailable — use the text field')}
          </div>

          {micError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{micError}</span>
            </div>
          )}

          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              submit(text, 'text');
            }}
          >
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type or dictate with Wispr Flow"
                aria-label="Transcript input (type or dictate with Wispr Flow)"
                className="field py-2.5 pl-9"
                autoComplete="off"
                spellCheck="false"
              />
            </div>
            <button type="submit" className="btn-primary px-4 py-2.5" disabled={!text.trim()}>
              Parse
              <CornerDownLeft className="h-4 w-4" />
            </button>
          </form>

          {parseError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
              {parseError}
            </p>
          )}

          <div>
            <p className="label mb-1.5 flex items-center gap-1">
              Samples
              <InfoTip label="About the samples" align="left">
                One-click test phrases in the mixed Hindi-English people actually speak. Amber samples are deliberately
                ambiguous and open a review step.
              </InfoTip>
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_PHRASES.map((phrase, index) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => {
                    setText(phrase);
                    submit(phrase, 'sample');
                  }}
                  className={`pill max-w-[17rem] ${
                    index >= 3
                      ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                  }`}
                  title={phrase}
                >
                  {index >= 3 && <AlertTriangle className="h-3 w-3 shrink-0" />}
                  <span className="truncate">{phrase}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <VoiceToLedgerArt className="hidden w-56 shrink-0 xl:block" />
      </div>
    </section>
  );
}
