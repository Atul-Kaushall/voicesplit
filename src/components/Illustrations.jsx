/**
 * Inline SVG artwork for VoiceSplit. Everything is drawn in code (no image
 * files) and animated with the `vs-*` classes from index.css, which switch
 * off automatically when the user prefers reduced motion.
 */

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Brand mark: a microphone whose stand splits into two branches. */
export function LogoMark({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="#059669" />
      <rect x="15.5" y="7" width="9" height="15" rx="4.5" fill="#fff" />
      <path d="M11 19a9 9 0 0 0 18 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20 28v2.5M20 30.5l-6 4M20 30.5l6 4" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** Hero: speech goes in, one payment flows out and splits between two friends. */
export function VoiceToLedgerArt({ className = '' }) {
  const animate = !prefersReducedMotion();
  const upper = 'M78 80 C 112 80, 112 44, 150 44';
  const lower = 'M78 80 C 112 80, 112 116, 150 116';

  const coin = (path, delay) => (
    <g>
      <circle r="8" fill="#fbbf24" stroke="#d97706" strokeWidth="1.5" />
      <text y="3.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#92400e">₹</text>
      {animate ? (
        <animateMotion dur="2.8s" begin={delay} repeatCount="indefinite" path={path} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.4 0 0.2 1" />
      ) : (
        <animateMotion dur="0.001s" fill="freeze" path={path} keyPoints="0.55;0.55" keyTimes="0;1" />
      )}
    </g>
  );

  const friendCard = (y, tone, sign) => (
    <g className="vs-float" style={{ animationDelay: sign === '+' ? '0s' : '0.9s' }}>
      <rect x="152" y={y} width="78" height="40" rx="10" fill="#fff" stroke="#e2e8f0" strokeWidth="1.5" />
      <circle cx="170" cy={y + 20} r="9" fill={tone.soft} />
      <circle cx="170" cy={y + 17} r="3.2" fill={tone.strong} />
      <path d={`M164 ${y + 26} a6 5 0 0 1 12 0`} fill={tone.strong} />
      <rect x="186" y={y + 11} width="30" height="5" rx="2.5" fill="#e2e8f0" />
      <rect x="186" y={y + 22} width="34" height="10" rx="5" fill={tone.soft} />
      <text x="203" y={y + 30} textAnchor="middle" fontSize="8" fontWeight="700" fill={tone.strong}>{sign}₹</text>
    </g>
  );

  return (
    <svg viewBox="0 0 240 160" className={className} role="img" aria-label="A spoken payment being split between two friends">
      {/* speaker */}
      <circle cx="46" cy="80" r="30" fill="#10b981" opacity="0.25" className="vs-ring" />
      <circle cx="46" cy="80" r="30" fill="#10b981" opacity="0.25" className="vs-ring" style={{ animationDelay: '1.2s' }} />
      <circle cx="46" cy="80" r="26" fill="#059669" />
      <rect x="40" y="64" width="12" height="20" rx="6" fill="#fff" />
      <path d="M34 80a12 12 0 0 0 24 0" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M46 92v6" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />

      {/* flow */}
      <path d={upper} fill="none" stroke="#a7f3d0" strokeWidth="2.5" strokeDasharray="5 7" strokeLinecap="round" className="vs-dash" />
      <path d={lower} fill="none" stroke="#fecdd3" strokeWidth="2.5" strokeDasharray="5 7" strokeLinecap="round" className="vs-dash" />
      {coin(upper, '0s')}
      {coin(lower, '1.4s')}

      {/* friends */}
      {friendCard(24, { soft: '#d1fae5', strong: '#047857' }, '+')}
      {friendCard(96, { soft: '#ffe4e6', strong: '#be123c' }, '−')}
    </svg>
  );
}

/** Two people signing off the same entry. */
export function ApprovalArt({ className = '' }) {
  const person = (cx, fill) => (
    <g>
      <circle cx={cx} cy="50" r="17" fill={fill.soft} />
      <circle cx={cx} cy="45" r="6" fill={fill.strong} />
      <path d={`M${cx - 11} 61 a11 9 0 0 1 22 0`} fill={fill.strong} />
    </g>
  );
  const check = (cx, delay) => (
    <g className="vs-pop" style={{ animationDelay: delay }}>
      <circle cx={cx} cy="30" r="8" fill="#059669" stroke="#fff" strokeWidth="2" />
      <path d={`M${cx - 3.5} 30 l2.5 2.5 l4.5 -5`} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
  return (
    <svg viewBox="0 0 200 100" className={className} role="img" aria-label="Two people approving the same entry">
      <path d="M48 50 H78" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="4 6" strokeLinecap="round" className="vs-dash" />
      <path d="M152 50 H122" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="4 6" strokeLinecap="round" className="vs-dash" />
      {person(30, { soft: '#d1fae5', strong: '#047857' })}
      {person(170, { soft: '#e0f2fe', strong: '#0369a1' })}
      <g className="vs-float">
        <rect x="80" y="22" width="40" height="56" rx="7" fill="#fff" stroke="#cbd5e1" strokeWidth="1.5" />
        <rect x="87" y="32" width="26" height="4" rx="2" fill="#e2e8f0" />
        <rect x="87" y="42" width="18" height="4" rx="2" fill="#e2e8f0" />
        <rect x="87" y="56" width="26" height="12" rx="6" fill="#fef3c7" />
        <text x="100" y="65" textAnchor="middle" fontSize="8" fontWeight="700" fill="#b45309">₹</text>
      </g>
      {check(44, '0s')}
      {check(156, '0.5s')}
    </svg>
  );
}

/** Empty audit trail: a receipt waiting for its first line. */
export function ReceiptArt({ className = '' }) {
  return (
    <svg viewBox="0 0 120 100" className={className} role="img" aria-label="An empty receipt">
      <g className="vs-float">
        <path d="M34 14 h52 v70 l-8.7 -6 l-8.7 6 l-8.6 -6 l-8.7 6 l-8.6 -6 l-8.7 6 z" fill="#fff" stroke="#cbd5e1" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="44" y="26" width="32" height="4" rx="2" fill="#e2e8f0" />
        <rect x="44" y="38" width="22" height="4" rx="2" fill="#e2e8f0" />
        <rect x="44" y="50" width="28" height="4" rx="2" fill="#e2e8f0" />
        <rect x="44" y="62" width="14" height="4" rx="2" fill="#a7f3d0" />
      </g>
    </svg>
  );
}

/** Coins arriving. */
export function OwedGlyph({ className = 'h-10 w-10' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#d1fae5" />
      <ellipse cx="20" cy="29" rx="9" ry="3.5" fill="#34d399" />
      <ellipse cx="20" cy="25" rx="9" ry="3.5" fill="#10b981" />
      <g className="vs-drop">
        <ellipse cx="20" cy="15" rx="9" ry="3.5" fill="#059669" />
        <text x="20" y="17.4" textAnchor="middle" fontSize="6" fontWeight="700" fill="#fff">₹</text>
      </g>
    </svg>
  );
}

/** A coin leaving. */
export function OweGlyph({ className = 'h-10 w-10' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#ffe4e6" />
      <rect x="9" y="17" width="19" height="14" rx="4" fill="#fb7185" />
      <rect x="21" y="21.5" width="9" height="5" rx="2.5" fill="#be123c" />
      <g className="vs-leave">
        <circle cx="17" cy="12" r="5" fill="#e11d48" />
        <text x="17" y="14.3" textAnchor="middle" fontSize="6" fontWeight="700" fill="#fff">₹</text>
      </g>
    </svg>
  );
}

/** A balance scale that leans towards whoever is ahead. */
export function ScaleGlyph({ net = 0, className = 'h-10 w-10' }) {
  const tone =
    net > 0
      ? { bg: '#d1fae5', ink: '#047857' }
      : net < 0
        ? { bg: '#ffe4e6', ink: '#be123c' }
        : { bg: '#f1f5f9', ink: '#475569' };
  const tilt = net > 0 ? '-9deg' : net < 0 ? '9deg' : '0deg';
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="12" fill={tone.bg} />
      <path d="M20 11v19M14 31h12" stroke={tone.ink} strokeWidth="2" strokeLinecap="round" />
      <g className="vs-tilt" style={{ '--tilt': tilt, transformOrigin: '20px 13px', transformBox: 'view-box' }}>
        <path d="M9 13h22" stroke={tone.ink} strokeWidth="2" strokeLinecap="round" />
        <path d="M9 13l-3 7h6zM31 13l-3 7h6z" fill={tone.ink} opacity="0.85" />
      </g>
      <circle cx="20" cy="11" r="2" fill={tone.ink} />
    </svg>
  );
}
