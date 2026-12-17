// Pure time helpers for the reminder bot. No `sdk` imports, so Node can test
// this file directly: `node --test test/`.
//
// All user-facing times are Asia/Seoul (UTC+9, no DST since 1988). The platform
// cron runs in UTC, so we convert user input to unix seconds once and store that.

export const KST_OFFSET_MS = 540 * 60 * 1000;

const UNIT_MS = {
  d: 86400000, day: 86400000, days: 86400000,
  h: 3600000, hr: 3600000, hrs: 3600000, hour: 3600000, hours: 3600000,
  m: 60000, min: 60000, mins: 60000, minute: 60000, minutes: 60000,
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const kstDate = (ms) => new Date(ms + KST_OFFSET_MS);
const fromKst = (y, mo, d, hh, mi) => Date.UTC(y, mo, d, hh, mi) - KST_OFFSET_MS;
const pad = (n) => String(n).padStart(2, '0');

/** "Fri 18 Dec, 09:00 KST" */
export function formatWhen(ms) {
  const d = kstDate(ms);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} KST`;
}

/** "in 2h 15m" / "in 3d 4h" / "in 45s" */
export function formatIn(ms, nowMs = Date.now()) {
  let s = Math.max(0, Math.round((ms - nowMs) / 1000));
  if (s < 60) return `in ${s}s`;
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.round(s / 60);
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m && !d) parts.push(`${m}m`);
  return `in ${parts.join(' ')}`;
}

/** Parse one duration token like "2h", "30m", "1d", "2h30m". Returns ms or null. */
function durationTokenMs(token) {
  let total = 0;
  let consumed = 0;
  const re = /(\d+)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m)/gi;
  let m;
  while ((m = re.exec(token)) !== null) {
    total += Number(m[1]) * UNIT_MS[m[2].toLowerCase()];
    consumed += m[0].length;
  }
  if (consumed !== token.length || consumed === 0) return null;
  return total;
}

function finish(dueMs, nowMs, rest) {
  if (!Number.isFinite(dueMs)) return { error: 'bad-date' };
  if (dueMs <= nowMs) return { error: 'past' };
  return { dueMs, rest: (rest ?? '').trim() };
}

/**
 * Parse the "when" prefix of a /remind argument.
 * Supported: "in 2h", "in 1h 30m", "in 3 days", "today 21:30",
 * "tomorrow 09:00", "2026-12-24 18:00", "21:30" (today or tomorrow).
 * Returns { dueMs, rest } or { error }.
 */
export function parseWhen(input, nowMs = Date.now()) {
  const s = (input ?? '').trim();
  if (!s) return { error: 'empty' };

  // Relative: "in 2h take the lab", "in 3 days pay rent", "in 1h 30m tea"
  if (/^in\s/i.test(s)) {
    const m = /^in\s+((?:\d+\s*(?:days?|d|hours?|hrs?|h|minutes?|mins?|m)\s*)+)(.*)$/i.exec(s);
    if (!m) return { error: 'bad-duration' };
    let total = 0;
    for (const part of m[1].match(/(\d+)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m)/gi) ?? []) {
      total += durationTokenMs(part) ?? 0;
    }
    if (total <= 0) return { error: 'past' };
    return { dueMs: nowMs + total, rest: m[2].trim() };
  }

  const base = kstDate(nowMs);

  // "tomorrow 09:00" / "today 21:30"
  let m = /^(today|tomorrow)\s+(\d{1,2}):(\d{2})(?:\s+(.*))?$/i.exec(s);
  if (m) {
    const hh = Number(m[2]);
    const mi = Number(m[3]);
    if (hh > 23 || mi > 59) return { error: 'bad-time' };
    const offset = m[1].toLowerCase() === 'tomorrow' ? 1 : 0;
    const dueMs = fromKst(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + offset, hh, mi);
    return finish(dueMs, nowMs, m[4] ?? '');
  }

  // "2026-12-24 18:00"
  m = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})(?:\s+(.*))?$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const hh = Number(m[4]);
    const mi = Number(m[5]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mi > 59) return { error: 'bad-date' };
    const dueMs = fromKst(y, mo - 1, d, hh, mi);
    const back = kstDate(dueMs);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
      return { error: 'bad-date' };
    }
    return finish(dueMs, nowMs, m[6] ?? '');
  }

  // Bare time "21:30" — today, or tomorrow if it already passed.
  m = /^(\d{1,2}):(\d{2})(?:\s+(.*))?$/.exec(s);
  if (m) {
    const hh = Number(m[1]);
    const mi = Number(m[2]);
    if (hh > 23 || mi > 59) return { error: 'bad-time' };
    let dueMs = fromKst(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), hh, mi);
    if (dueMs <= nowMs) dueMs += 86400000;
    return finish(dueMs, nowMs, m[3] ?? '');
  }

  return { error: 'unrecognised' };
}
