// Small formatting helpers shared by the netting engine and the UI.

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/** ₹1,500 style formatting (Indian digit grouping). `sign: true` prefixes + / -. */
export function formatINR(value, { sign = false } = {}) {
  const n = round2(value);
  const body = `₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  if (!sign) return body;
  if (n > 0) return `+${body}`;
  if (n < 0) return `-${body}`;
  return body;
}

export function timeAgo(ts, now = Date.now()) {
  const diff = Math.max(0, now - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatDateTime(ts) {
  return new Date(ts).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function initials(name) {
  return String(name || '?')
    .trim()
    .slice(0, 2)
    .toUpperCase();
}
