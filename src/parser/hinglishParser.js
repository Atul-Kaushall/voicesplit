/**
 * VoiceSplit — deterministic Hinglish / English multi-clause parser.
 *
 * Runs 100% in the browser (no API key, no network). Given a spoken or typed
 * utterance it returns a list of structured ledger actions:
 *
 *   { id, friend_name, direction, amount_inr, offset_inr, reason,
 *     confidence, ambiguities, ... }
 *
 * The parser is deliberately conservative: whenever a name, amount or direction
 * is uncertain it attaches an ambiguity code instead of guessing silently, and
 * the UI refuses to commit the action until the user resolves it.
 */

export const KNOWN_CONTACTS = ['Rahul', 'Priya', 'Aryan', 'Aman', 'Kabir', 'Rohan', 'Sneha'];

export const DIRECTIONS = {
  LENT: 'LENT',
  BORROWED: 'BORROWED',
  SPLIT_OWED_TO_ME: 'SPLIT_OWED_TO_ME',
  SPLIT_OWED_BY_ME: 'SPLIT_OWED_BY_ME',
  SETTLED: 'SETTLED',
};

export const AMBIGUITY = {
  NAME: 'AMBIGUOUS_NAME',
  AMOUNT: 'AMBIGUOUS_AMOUNT',
  MISSING_AMOUNT: 'MISSING_AMOUNT',
  DIRECTION: 'UNCLEAR_DIRECTION',
};

const DEFAULT_REASON = 'General';
const DEFAULT_SPLIT_REASON = 'General split';

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

const words = (s) => s.trim().split(/\s+/);

// Number words that are only numbers when followed by a multiplier or a
// currency word ("do sau", "paanch rupaye"). On their own they are far too
// ambiguous: "do" is also "give", "char"/"teen" appear in normal speech.
const UNITS = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, cheh: 6, chhah: 6,
  saat: 7, aath: 8, aat: 8, nau: 9,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
};
const EN_UNITS = new Set(words('one two three four five six seven eight nine'));

// Number words that are safe to read on their own.
const STANDALONE = {
  das: 10, dus: 10, gyarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20,
  pachis: 25, pachees: 25, pacchis: 25, pachchis: 25, pachhis: 25, pacchees: 25,
  tees: 30, paintis: 35, chalis: 40, chaalis: 40, chalees: 40, paintalis: 45,
  pachas: 50, pachaas: 50, pachass: 50, pachhas: 50, pachaass: 50,
  sattar: 70, pachattar: 75, assi: 80, nabbe: 90,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const EN_TENS = new Set(words('twenty thirty forty fourty fifty sixty seventy eighty ninety'));

const MULTIPLIERS = {
  sau: 100, hundred: 100,
  hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, thousand: 1000,
  lakh: 100000, lac: 100000,
};
const FRACTIONS = { dedh: 1.5, dhai: 2.5, adhai: 2.5 };
const HALF_WORDS = new Set(words('saadhe sadhe sade'));
const CURRENCY_WORDS = new Set(words('rs rupaye rupay rupaya rupiya rupee rupees rupe bucks inr'));

// Words that speech recognition (and Indian-English accents) routinely swap.
// value = [what we heard, the likely alternative]
const CONFUSABLE = {};
for (const w of words('pachas pachaas pachass pachhas pachaass')) CONFUSABLE[w] = [50, 25];
for (const w of words('pachis pachees pacchis pachchis pachhis pacchees')) CONFUSABLE[w] = [25, 50];
Object.assign(CONFUSABLE, {
  thirteen: [13, 30], thirty: [30, 13],
  fourteen: [14, 40], forty: [40, 14], fourty: [40, 14],
  fifteen: [15, 50], fifty: [50, 15],
  sixteen: [16, 60], sixty: [60, 16],
  seventeen: [17, 70], seventy: [70, 17],
  eighteen: [18, 80], eighty: [80, 18],
  nineteen: [19, 90], ninety: [90, 19],
});

const NAME_OR_WORDS = new Set(['ya', 'yaa', 'or']);

// Things people actually pay for in a hostel. Used for reason extraction.
const REASON_LEXICON = new Set(
  words(`
  dinner lunch breakfast nashta khana food snacks party treat canteen mess tiffin
  chai tea coffee maggi momos samosa biryani pizza burger paratha dosa rolls shawarma juice
  zomato swiggy blinkit zepto dominos
  cab auto uber ola rapido rickshaw metro bus petrol fuel taxi ride
  movie tickets ticket trip outing
  groceries grocery ration sabzi milk doodh
  rent wifi recharge bijli electricity laundry xerox printout printouts stationery books
  upi gpay paytm phonepe cash
  `),
);

// Function words, verbs and fillers. A token in VOCAB that is not in the reason
// lexicon can never be a friend name or part of a reason phrase.
const VOCAB = new Set(
  words(`
  i ive im me my mine we us our you your he she they them it its the a an this that these those
  is am are was were be been has have had will would should can could did do does done
  to from with for of on in at by as into back again still just only now today yesterday kal aaj abhi
  and or but so then also plus minus less adjust adjusted adjustment deduct deducted deduction
  yaar bhai bro dude arre arey accha acha haan nahi na ok okay please pls suno dekho hey hi hello
  ko se ne ka ke ki mein par pe tak bhi hi toh to tha thi the hai hain ho hoga hua hue
  mujhe mujhko mujhse mujh mere mera meri main maine mene hum humne hamne tum tumne aap aapne
  us usko usse usne unko unse unhone isko isse inko sab sabko apna apne
  diya diye diyaa dia diy di de dediya dena dene deni
  liya liye liyaa lia li le leliya lena lene leni lo
  bheja bheje bheji bhej bhejdiya mila mile mili
  kiya kiye kar karo karna kardiya kiya
  wapas waapis waapas wapis vapas vaapas wapsi lauta lautaya lautaye chuka chukaya chukta
  kaat kaato kaatlo kat kato kaatna ghata ghatao
  udhaar udhar hisaab hisab baaki baki paise paisa kharcha bill amount total
  split splitting baant baanta baantna bant equally barabar divide divided aadha half each per head person
  paid pay pays payed gave give given lent lend loaned sent send transferred transfer covered spotted
  borrowed borrow took take taken got received owe owes owed returned return repaid repay settle settled settles
  cleared clear
  rs rupaye rupay rupaya rupiya rupee rupees rupe bucks inr
  ya yaa aur phir fir tatha saath sath liy lie
  saadhe sadhe sade dedh dhai adhai
  `),
);
for (const w of REASON_LEXICON) VOCAB.add(w);
for (const dict of [UNITS, STANDALONE, MULTIPLIERS]) for (const w of Object.keys(dict)) VOCAB.add(w);

/* ------------------------------------------------------------------ */
/* Devanagari support (hi-IN speech recognition returns Hindi script)  */
/* ------------------------------------------------------------------ */

const DEVANAGARI_MAP = {
  राहुल: 'Rahul', प्रिया: 'Priya', आर्यन: 'Aryan', अमन: 'Aman', कबीर: 'Kabir', रोहन: 'Rohan', स्नेहा: 'Sneha',
  को: 'ko', से: 'se', ने: 'ne', का: 'ka', के: 'ke', की: 'ki', में: 'mein', लिए: 'liye', लिये: 'liye',
  और: 'aur', या: 'ya', फिर: 'phir', यार: 'yaar', मैंने: 'maine', मैने: 'maine', मुझे: 'mujhe',
  दिया: 'diya', दिए: 'diye', दिये: 'diye', दी: 'di', लिया: 'liya', ली: 'li', भेजा: 'bheja', भेजे: 'bheje',
  मिले: 'mile', मिला: 'mila', किया: 'kiya', किए: 'kiye', कर: 'kar', देने: 'dene', लेने: 'lene',
  है: 'hai', हैं: 'hain', था: 'tha', थे: 'the',
  वापस: 'wapas', वापिस: 'waapis', काट: 'kaat', लो: 'lo', उधार: 'udhaar', हिसाब: 'hisaab', बाकी: 'baaki',
  बराबर: 'barabar', साथ: 'saath', पैसे: 'paise', पैसा: 'paisa', रुपये: 'rupaye', रुपए: 'rupaye', रुपया: 'rupaye',
  सौ: 'sau', हज़ार: 'hazaar', हजार: 'hazaar', पचास: 'pachas', पच्चीस: 'pachis', दस: 'das', बीस: 'bees',
  तीस: 'tees', चालीस: 'chalis', एक: 'ek', दो: 'do', तीन: 'teen', चार: 'char', पांच: 'paanch', पाँच: 'paanch',
  छह: 'chhe', सात: 'saat', आठ: 'aath', नौ: 'nau', डेढ़: 'dedh', ढाई: 'dhai', साढ़े: 'saadhe',
  चाय: 'chai', कॉफी: 'coffee', कॉफ़ी: 'coffee', कैब: 'cab', ऑटो: 'auto', डिनर: 'dinner', लंच: 'lunch',
  खाना: 'khana', बिरयानी: 'biryani', यूपीआई: 'UPI',
};
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

function transliterateDevanagari(text) {
  return text
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
    .replace(/[ऀ-ॿ]+/g, (w) => DEVANAGARI_MAP[w] || w);
}

/* ------------------------------------------------------------------ */
/* Low-level helpers                                                   */
/* ------------------------------------------------------------------ */

let idCounter = 0;
function nextId() {
  idCounter += 1;
  return `act_${Date.now().toString(36)}_${idCounter}`;
}

const round2 = (n) => Math.round(n * 100) / 100;
const cap = (w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w);

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = row;
  }
  return prev[b.length];
}

/** Known contacts that sound close to a heard token ("Arman" -> Aman, Aryan). */
function fuzzyMatches(token, known) {
  const hits = [];
  for (const name of known) {
    const lower = name.toLowerCase();
    const distance = levenshtein(token, lower);
    const threshold = lower.length <= 4 ? 1 : 2;
    if (distance > 0 && distance <= threshold && (distance <= 1 || token[0] === lower[0])) {
      hits.push({ name, distance });
    }
  }
  return hits.sort((a, b) => a.distance - b.distance).map((h) => h.name);
}

export function normalizeTranscript(raw) {
  let t = transliterateDevanagari(String(raw || ''));
  t = t.replace(/[’'`]/g, ''); // I've -> Ive
  t = t.replace(/[“”"]/g, ' ');
  t = t.replace(/(\d),(?=\d{2,3}\b)/g, '$1'); // 1,500 -> 1500 ; 1,00,000 -> 100000
  t = t.replace(/₹\s*/g, ' rs ');
  t = t.replace(/\brs\.?(?=\s|\d|$)/gi, 'rs ');
  t = t.replace(/\/-/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

function tokenize(clause) {
  const tokens = clause.match(/\d+(?:\.\d+)?k?(?![\p{L}])|\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) || [];
  return { tokens, lower: tokens.map((t) => t.toLowerCase()) };
}

/* ------------------------------------------------------------------ */
/* Amount extraction (digits + Hindi/English number words)             */
/* ------------------------------------------------------------------ */

function readNumberWords(lower, start) {
  let j = start;
  let total = 0;
  let current = 0;
  let half = false;
  let any = false;
  let prevKind = null;

  for (; j < lower.length; j += 1) {
    const w = lower[j];
    if (HALF_WORDS.has(w)) {
      half = true;
      prevKind = 'half';
      continue;
    }
    if (FRACTIONS[w] !== undefined) {
      if (!MULTIPLIERS[lower[j + 1]]) break;
      current = FRACTIONS[w];
      any = true;
      prevKind = 'fraction';
      continue;
    }
    if (UNITS[w] !== undefined) {
      const next = lower[j + 1];
      const leadsMultiplier = Boolean(next && (MULTIPLIERS[next] || CURRENCY_WORDS.has(next)));
      const englishCompound = prevKind === 'tens' && EN_UNITS.has(w) && EN_TENS.has(lower[j - 1]);
      if (!leadsMultiplier && !englishCompound) break;
      current += UNITS[w];
      any = true;
      prevKind = 'unit';
      continue;
    }
    if (STANDALONE[w] !== undefined) {
      if (prevKind === 'tens' || prevKind === 'unit') break;
      current += STANDALONE[w];
      any = true;
      prevKind = 'tens';
      continue;
    }
    if (MULTIPLIERS[w] !== undefined) {
      let base = current || 1;
      if (half) {
        base += 0.5;
        half = false;
      }
      if (MULTIPLIERS[w] === 100) {
        current = base * 100;
      } else {
        total += base * MULTIPLIERS[w];
        current = 0;
      }
      any = true;
      prevKind = 'multiplier';
      continue;
    }
    break;
  }

  if (!any) return null;
  const end = j - 1;
  const single = end === start ? lower[start] : null;
  return {
    value: round2(total + current),
    start,
    end,
    source: 'words',
    confusable: single && CONFUSABLE[single] ? CONFUSABLE[single] : null,
    heard: lower.slice(start, end + 1).join(' '),
  };
}

export function extractAmounts(lower) {
  const amounts = [];
  let i = 0;
  while (i < lower.length) {
    const w = lower[i];
    if (/^\d/.test(w)) {
      let value = parseFloat(w);
      let end = i;
      if (/k$/.test(w)) {
        value *= 1000;
      } else if (MULTIPLIERS[lower[i + 1]]) {
        value *= MULTIPLIERS[lower[i + 1]];
        end = i + 1;
      }
      amounts.push({ value: round2(value), start: i, end, source: 'digits', confusable: null, heard: w });
      i = end + 1;
      continue;
    }
    const run = readNumberWords(lower, i);
    if (run) {
      amounts.push(run);
      i = run.end + 1;
      continue;
    }
    i += 1;
  }
  return amounts.filter((a) => a.value > 0);
}

/* ------------------------------------------------------------------ */
/* Friend-name detection                                               */
/* ------------------------------------------------------------------ */

function findNames(tokens, lower, known) {
  const knownMap = new Map(known.map((k) => [k.toLowerCase(), k]));
  const exact = [];
  lower.forEach((w, idx) => {
    if (knownMap.has(w) && !exact.some((e) => e.name === knownMap.get(w))) {
      exact.push({ name: knownMap.get(w), idx });
    }
  });

  // "Aman ya Aryan", "Aman or Aryan" — the speaker (or the recogniser) is unsure.
  for (let k = 0; k < exact.length - 1; k += 1) {
    const a = exact[k];
    const b = exact[k + 1];
    if (b.idx - a.idx === 2 && NAME_OR_WORDS.has(lower[a.idx + 1])) {
      return {
        names: exact.filter((_, x) => x !== k && x !== k + 1),
        ambiguous: {
          heard: `${a.name} ${lower[a.idx + 1]} ${b.name}`,
          candidates: [a.name, b.name],
          idx: b.idx,
          kind: 'EITHER_OR',
        },
      };
    }
  }
  if (exact.length) return { names: exact, ambiguous: null };

  // No exact contact: look for tokens sitting in a "name slot".
  const candidates = [];
  lower.forEach((w, idx) => {
    if (w.length < 3 || !/^\p{L}+$/u.test(w) || VOCAB.has(w)) return;
    const next = lower[idx + 1];
    const prev = lower[idx - 1];
    const strong =
      ['ko', 'se', 'ne'].includes(next) ||
      ['to', 'from', 'with', 'by'].includes(prev) ||
      ['owes', 'paid', 'gave', 'lent', 'returned', 'borrowed', 'sent'].includes(next);
    const weak = ['ka', 'ke', 'ki'].includes(next) || idx === 0;
    const capital = idx > 0 && /^\p{Lu}/u.test(tokens[idx]);
    if (strong || weak || capital) candidates.push({ w, idx, strong, capital });
  });

  for (const c of candidates) {
    const near = fuzzyMatches(c.w, known);
    if (near.length) {
      return {
        names: [],
        ambiguous: { heard: cap(c.w), candidates: [...near, cap(c.w)], idx: c.idx, kind: 'PHONETIC' },
      };
    }
  }

  const fresh = candidates.find((c) => c.strong) || candidates.find((c) => c.capital);
  if (fresh) return { names: [{ name: cap(fresh.w), idx: fresh.idx, isNew: true }], ambiguous: null };
  return { names: [], ambiguous: null };
}

/* ------------------------------------------------------------------ */
/* Direction detection                                                 */
/* ------------------------------------------------------------------ */

const SETTLE_RE =
  /\b(wapas|waapis|waapas|wapis|vapas|vaapas|wapsi|lauta|lautaya|lautaye|returned|return|repaid|repay|settle|settled|settles|chuka|chukaya|chukta|cleared|clear)\b|\b(paid|pay|gave|give)\s+(\w+\s+)?back\b|\bhis+aa?b\s+barabar\b/;
const OFFSET_RE =
  /\b(kaat|kaato|kaatlo|kat|kato|kaatna|minus|less|adjust|adjusted|adjustment|ghata|ghatao|deduct|deducted|deduction)\b/;
const SPLIT_RE = /\b(split|splitting|baant|baanta|baantna|bant|equally|barabar|divide|divided|aadha)\b/;
const HINDI_GIVE_RE =
  /\b(diya|diye|diyaa|dia|diy|di|de|dediya|bheja|bheje|bheji|bhej|bhejdiya)\b|\b(pay|transfer|upi|gpay|paytm|phonepe|send)\s+(kiya|kiye|kar|kardiya)\b/;
const HINDI_TAKE_RE = /\b(liya|liye|liyaa|lia|li|le|leliya|mila|mile|mili)\b/;
const HINDI_OWE_RE = /\b(dena|dene|deni)\b/; // "Rahul ko 500 dene hain" -> I owe Rahul
const HINDI_DUE_RE = /\b(lena|lene|leni)\b/; // "Rahul se 500 lene hain" -> Rahul owes me
const EN_GIVE_VERBS = new Set(words('paid pay gave give given lent lend loaned sent send transferred covered spotted'));
const EN_TAKE_VERBS = new Set(words('borrowed borrow took take taken'));
const FIRST_PERSON = new Set(words('i ive im we maine mene main humne hamne'));
const ANY_VERB_RE = new RegExp(
  [SETTLE_RE, OFFSET_RE, SPLIT_RE, HINDI_GIVE_RE, HINDI_TAKE_RE, HINDI_OWE_RE, HINDI_DUE_RE]
    .map((r) => r.source)
    .concat('\\b(paid|pay|gave|give|lent|lend|loaned|sent|send|transferred|covered|borrowed|borrow|took|owe|owes|got|received)\\b')
    .join('|'),
);

/** "dinner ke liye" is a postposition ("for dinner"), not the verb "liye" (took). */
function directionText(lower) {
  return ` ${lower.join(' ')} `.replace(/ (ke|k) (liye|lie|liy) /g, ' _for_ ');
}

function detectDirection(lower, nameIdx) {
  const text = directionText(lower);
  const after = nameIdx >= 0 ? lower[nameIdx + 1] : null;
  let marker = ['ko', 'se', 'ne'].includes(after) ? after : null;
  if (!marker) {
    if (text.includes(' ko ')) marker = 'ko';
    else if (text.includes(' se ')) marker = 'se';
    else if (text.includes(' ne ')) marker = 'ne';
  }
  const firstPersonBefore = (idx) => lower.slice(0, idx).some((t) => FIRST_PERSON.has(t));

  if (SETTLE_RE.test(text) && !SPLIT_RE.test(text.replace(/his+aa?b barabar/, ''))) {
    let by = null;
    if (marker === 'ne' || marker === 'se') by = 'friend';
    else if (marker === 'ko') by = 'me';
    else if (/ (paid|pay|gave|returned|sent|repaid) me /.test(text) || / me back /.test(text)) by = 'friend';
    else if (lower.some((t) => FIRST_PERSON.has(t)) || (nameIdx > 0 && lower[nameIdx - 1] === 'to')) by = 'me';
    else if (nameIdx > 0 && lower[nameIdx - 1] === 'from') by = 'friend';
    else if (nameIdx === 0) by = 'friend';
    return { direction: DIRECTIONS.SETTLED, settled_by: by, unclear: false };
  }

  if (HINDI_OWE_RE.test(text)) return { direction: DIRECTIONS.BORROWED, unclear: false };
  if (HINDI_DUE_RE.test(text)) return { direction: DIRECTIONS.LENT, unclear: false };

  const gives = HINDI_GIVE_RE.test(text);
  const takes = HINDI_TAKE_RE.test(text);
  if (gives && takes) {
    if (marker === 'ko') return { direction: DIRECTIONS.LENT, unclear: false };
    if (marker === 'se') return { direction: DIRECTIONS.BORROWED, unclear: false };
    return { direction: DIRECTIONS.LENT, unclear: true };
  }
  // "<friend> ne diya" = friend gave me; "<friend> ne liya" = friend took from me.
  if (gives) return { direction: marker === 'ne' ? DIRECTIONS.BORROWED : DIRECTIONS.LENT, unclear: false };
  if (takes) return { direction: marker === 'ne' ? DIRECTIONS.LENT : DIRECTIONS.BORROWED, unclear: false };

  if (/ (udhaar|udhar) /.test(text) && marker) {
    return { direction: marker === 'ko' ? DIRECTIONS.LENT : DIRECTIONS.BORROWED, unclear: false };
  }

  // English
  if (/ owes /.test(text)) return { direction: DIRECTIONS.LENT, unclear: false };
  if (/ owe /.test(text)) return { direction: DIRECTIONS.BORROWED, unclear: false };

  const giveIdx = lower.findIndex((t) => EN_GIVE_VERBS.has(t));
  if (giveIdx >= 0) {
    const toMe = lower[giveIdx + 1] === 'me' || / for (me|my) /.test(text);
    const friendIsSubject = nameIdx >= 0 && nameIdx < giveIdx && !firstPersonBefore(giveIdx);
    return { direction: toMe || friendIsSubject ? DIRECTIONS.BORROWED : DIRECTIONS.LENT, unclear: false };
  }
  const takeIdx = lower.findIndex((t) => EN_TAKE_VERBS.has(t));
  if (takeIdx >= 0) {
    const friendIsSubject = nameIdx >= 0 && nameIdx < takeIdx && !firstPersonBefore(takeIdx);
    return { direction: friendIsSubject ? DIRECTIONS.LENT : DIRECTIONS.BORROWED, unclear: false };
  }
  if (/ (got|received) /.test(text) && / from /.test(text)) {
    return { direction: DIRECTIONS.BORROWED, unclear: false };
  }

  // Nothing decisive: keep a best guess but force a review.
  return { direction: marker === 'se' ? DIRECTIONS.BORROWED : DIRECTIONS.LENT, unclear: true };
}

/* ------------------------------------------------------------------ */
/* Reason extraction                                                   */
/* ------------------------------------------------------------------ */

function extractReason(tokens, lower, nameIdxSet, amountIdxSet) {
  const usable = (i) =>
    i >= 0 &&
    i < lower.length &&
    !nameIdxSet.has(i) &&
    !amountIdxSet.has(i) &&
    !/^\d/.test(lower[i]) &&
    (!VOCAB.has(lower[i]) || REASON_LEXICON.has(lower[i]));

  const collectBack = (from, max) => {
    const out = [];
    for (let i = from; i >= 0 && out.length < max && usable(i); i -= 1) out.unshift(tokens[i]);
    return out;
  };
  const collectForward = (from, max) => {
    const out = [];
    for (let i = from; i < lower.length && out.length < max; i += 1) {
      if (['my', 'the', 'a', 'our'].includes(lower[i]) && !out.length) continue;
      if (!usable(i)) break;
      out.push(tokens[i]);
    }
    return out;
  };

  // 1. "dinner ke liye"
  for (let i = 1; i < lower.length - 1; i += 1) {
    if (['ke', 'k'].includes(lower[i]) && ['liye', 'lie', 'liy'].includes(lower[i + 1])) {
      const got = collectBack(i - 1, 2);
      if (got.length) return got.join(' ');
    }
  }
  // 2. "coffee ka kaat lo", "auto ke paise"
  for (let i = 1; i < lower.length - 1; i += 1) {
    if (
      ['ka', 'ke', 'ki'].includes(lower[i]) &&
      ['kaat', 'kaato', 'kat', 'paise', 'paisa', 'kharcha', 'bill', 'hisaab', 'hisab'].includes(lower[i + 1])
    ) {
      const got = collectBack(i - 1, 2);
      if (got.length) return got.join(' ');
    }
  }
  // 3. "for Zomato biryani"
  for (let i = 0; i < lower.length - 1; i += 1) {
    if (lower[i] === 'for') {
      const got = collectForward(i + 1, 3);
      if (got.length) return got.join(' ');
    }
  }
  // 4. Any known expense words, in spoken order ("Zomato biryani").
  const lexical = [];
  lower.forEach((w, i) => {
    if (REASON_LEXICON.has(w) && !nameIdxSet.has(i) && lexical.length < 3) lexical.push(tokens[i]);
  });
  return lexical.length ? lexical.join(' ') : null;
}

function settleReason(found) {
  if (!found) return 'Settle up';
  if (/\bupi\b/i.test(found)) return 'UPI settle';
  return `${found} settle`;
}

/* ------------------------------------------------------------------ */
/* Action construction                                                 */
/* ------------------------------------------------------------------ */

export function createAction(overrides = {}) {
  return {
    id: nextId(),
    friend_name: null,
    direction: DIRECTIONS.LENT,
    amount_inr: null,
    offset_inr: 0,
    offset_reason: '',
    reason: DEFAULT_REASON,
    settled_by: null,
    split_total: null,
    split_people: null,
    is_new_friend: false,
    confidence: 0.95,
    ambiguities: [],
    ambiguity_details: {},
    notes: [],
    source_clause: '',
    ...overrides,
  };
}

function flag(action, code, details) {
  if (!action.ambiguities.includes(code)) action.ambiguities.push(code);
  action.ambiguity_details[code] = { ...(action.ambiguity_details[code] || {}), ...details };
}

function scoreConfidence(action) {
  let score = 0.96;
  score -= 0.28 * action.ambiguities.length;
  if (action.is_new_friend) score -= 0.12;
  if (action.reason === DEFAULT_REASON || action.reason === DEFAULT_SPLIT_REASON) score -= 0.04;
  if (action.direction === DIRECTIONS.SETTLED && !action.settled_by) score -= 0.05;
  return Math.max(0.1, Math.min(0.99, round2(score)));
}

function applyNameInfo(action, target, nameInfo, known) {
  if (target.ambiguous) {
    action.friend_name = nameInfo.ambiguous.candidates[0];
    flag(action, AMBIGUITY.NAME, {
      candidates: nameInfo.ambiguous.candidates,
      message:
        nameInfo.ambiguous.kind === 'EITHER_OR'
          ? `Heard "${nameInfo.ambiguous.heard}" — which friend is it?`
          : `Heard "${nameInfo.ambiguous.heard}" — sounds like ${nameInfo.ambiguous.candidates
              .slice(0, -1)
              .join(' / ')}. Pick the right friend.`,
    });
  } else if (target.missing) {
    action.friend_name = null;
    flag(action, AMBIGUITY.NAME, { candidates: [...known], message: 'No friend name detected — who is this with?' });
  } else {
    action.friend_name = target.name;
    if (target.isNew) {
      action.is_new_friend = true;
      action.notes.push(`"${target.name}" is not in your contacts — will be added as a new friend.`);
    }
  }
}

function applyAmountInfo(action, amounts, { allowSecondAsOffset = false } = {}) {
  if (!amounts.length) {
    action.amount_inr = null;
    flag(action, AMBIGUITY.MISSING_AMOUNT, { options: [], message: 'No amount heard — how much was it?' });
    return;
  }
  const first = amounts[0];
  action.amount_inr = first.value;
  if (first.confusable) {
    flag(action, AMBIGUITY.AMOUNT, {
      options: first.confusable,
      message: `"${first.heard}" is easy to mishear — ₹${first.confusable[0]} or ₹${first.confusable[1]}?`,
    });
  }
  if (amounts.length > 1 && !allowSecondAsOffset) {
    flag(action, AMBIGUITY.AMOUNT, {
      options: amounts.map((a) => a.value),
      message: `Heard more than one amount (${amounts.map((a) => `₹${a.value}`).join(', ')}) — which one applies?`,
    });
  }
}

function analyzeClause(clause, known) {
  const { tokens, lower } = tokenize(clause);
  const amounts = extractAmounts(lower);
  const nameInfo = findNames(tokens, lower, known);
  const text = directionText(lower);
  return {
    clause,
    tokens,
    lower,
    amounts,
    nameInfo,
    text,
    hasName: nameInfo.names.length > 0 || Boolean(nameInfo.ambiguous),
    hasAmount: amounts.length > 0,
    hasVerb: ANY_VERB_RE.test(text),
    isSplit: SPLIT_RE.test(text.replace(/his+aa?b barabar/, '')),
    isOffset: OFFSET_RE.test(text),
  };
}

function indexSets(info) {
  const nameIdxSet = new Set(info.nameInfo.names.map((n) => n.idx));
  if (info.nameInfo.ambiguous) {
    info.lower.forEach((w, i) => {
      if (info.nameInfo.ambiguous.candidates.some((c) => c.toLowerCase() === w)) nameIdxSet.add(i);
    });
    nameIdxSet.add(info.nameInfo.ambiguous.idx);
  }
  const amountIdxSet = new Set();
  info.amounts.forEach((a) => {
    for (let i = a.start; i <= a.end; i += 1) amountIdxSet.add(i);
  });
  return { nameIdxSet, amountIdxSet };
}

function targetsFor(nameInfo) {
  const targets = nameInfo.names.map((n) => ({ ...n }));
  if (nameInfo.ambiguous) targets.push({ name: null, idx: nameInfo.ambiguous.idx, ambiguous: true });
  if (!targets.length) targets.push({ name: null, idx: -1, missing: true });
  return targets;
}

/** A normal lend / borrow / settle clause. May yield one action per named friend. */
function parseSimpleClause(info, known) {
  const { tokens, lower, amounts, nameInfo, clause } = info;
  const { nameIdxSet, amountIdxSet } = indexSets(info);
  const reasonFound = extractReason(tokens, lower, nameIdxSet, amountIdxSet);
  const inlineOffset = info.isOffset && amounts.length >= 2;
  const targets = targetsFor(nameInfo);

  return targets.map((target) => {
    const action = createAction({ source_clause: clause });
    applyNameInfo(action, target, nameInfo, known);

    const dir = detectDirection(lower, target.idx);
    action.direction = dir.direction;
    action.settled_by = dir.settled_by || null;
    if (dir.unclear) {
      flag(action, AMBIGUITY.DIRECTION, {
        message: 'Could not tell who paid whom — did you lend, borrow or settle?',
      });
    }

    applyAmountInfo(action, amounts, { allowSecondAsOffset: inlineOffset });
    if (inlineOffset) {
      action.offset_inr = amounts[1].value;
      action.offset_reason = 'adjustment';
      if (amounts[1].value > amounts[0].value) {
        flag(action, AMBIGUITY.AMOUNT, {
          options: [amounts[0].value, amounts[1].value],
          message: `Offset ₹${amounts[1].value} is larger than the amount ₹${amounts[0].value} — please check.`,
        });
      }
    }

    action.reason =
      action.direction === DIRECTIONS.SETTLED ? settleReason(reasonFound) : reasonFound || DEFAULT_REASON;
    if (targets.length > 1) action.notes.push('Same amount applied to each friend named in this clause.');
    action.confidence = scoreConfidence(action);
    return action;
  });
}

/** "Split 900 Zomato biryani equally with Kabir and Rohan, I paid" */
function parseSplitClause(info, known) {
  const { tokens, lower, amounts, nameInfo, clause, text } = info;
  const { nameIdxSet, amountIdxSet } = indexSets(info);
  const reason = extractReason(tokens, lower, nameIdxSet, amountIdxSet) || DEFAULT_SPLIT_REASON;
  const targets = targetsFor(nameInfo);
  const named = targets.filter((t) => !t.missing);

  const iPaid =
    / (i|ive|we) (have |already |just )?(paid|pay|payed) /.test(text) ||
    / paid by me /.test(text) ||
    / (maine|mene|humne|hamne) /.test(text) ||
    / main ne /.test(text);
  const friendPayer = nameInfo.names.find(
    (n) => ['paid', 'pays', 'payed', 'ne'].includes(lower[n.idx + 1]) || lower[n.idx - 1] === 'by',
  );
  const payerUnclear = !iPaid && !friendPayer;

  const perHead = / (each|har ek|per head|per person) /.test(text);
  const total = amounts.length ? amounts[0].value : null;
  const people = named.length + 1;
  const share = total === null ? null : perHead ? total : round2(total / people);

  const build = (target, direction) => {
    const action = createAction({
      source_clause: clause,
      direction,
      reason,
      split_total: perHead ? null : total,
      split_people: perHead ? null : people,
    });
    applyNameInfo(action, target, nameInfo, known);
    applyAmountInfo(action, amounts);
    if (share !== null) action.amount_inr = share;
    if (payerUnclear) {
      flag(action, AMBIGUITY.DIRECTION, {
        message: 'Split detected, but not who paid — did you pay (they owe you) or did they pay (you owe)?',
      });
    }
    if (total !== null && !perHead) {
      action.notes.push(`₹${total} split ${people} ways = ₹${share} each.`);
    }
    action.confidence = scoreConfidence(action);
    return action;
  };

  if (friendPayer && !iPaid) {
    // A friend paid the bill: only my share to the payer touches my ledger.
    return [build({ ...friendPayer }, DIRECTIONS.SPLIT_OWED_BY_ME)];
  }
  return targets.map((t) => build(t, DIRECTIONS.SPLIT_OWED_TO_ME));
}

/** "Rahul ke mein se 100 coffee ka kaat lo" — deduct from an earlier action. */
function parseOffsetClause(info) {
  const { tokens, lower, amounts, nameInfo, clause } = info;
  const { nameIdxSet, amountIdxSet } = indexSets(info);
  return {
    clause,
    friend: nameInfo.names[0]?.name || null,
    amount: amounts[0] || null,
    reason: extractReason(tokens, lower, nameIdxSet, amountIdxSet),
    info,
  };
}

/* ------------------------------------------------------------------ */
/* Clause splitting                                                    */
/* ------------------------------------------------------------------ */

const CLAUSE_SPLIT_RE = /\s*(?:[,;\n]|\.(?!\d)|\b(?:aur|and|phir|fir|also|plus|then|tatha)\b)\s*/i;

export function splitClauses(normalized) {
  return normalized
    .split(CLAUSE_SPLIT_RE)
    .map((c) => c.trim())
    .filter(Boolean);
}

/**
 * Conjunctions also sit inside a single thought ("with Kabir and Rohan, I paid").
 * Fragments that cannot stand alone are folded into the neighbouring clause.
 */
function mergeDependentClauses(rawClauses, known) {
  const infos = rawClauses.map((c) => analyzeClause(c, known));
  const merged = [];
  let carry = '';

  for (let i = 0; i < infos.length; i += 1) {
    const info = infos[i];
    const text = carry ? `${carry}, ${info.clause}` : info.clause;
    const prev = merged[merged.length - 1];
    const next = infos[i + 1];
    const nameOnly = info.hasName && !info.hasAmount && !info.hasVerb;
    const filler = !info.hasName && !info.hasAmount;

    if (nameOnly) {
      const prevIsSplit = prev && analyzeClause(prev, known).isSplit;
      const nextIsFull = next && next.hasName && (next.hasAmount || next.hasVerb);
      if (prev && (prevIsSplit || !nextIsFull)) {
        merged[merged.length - 1] = `${prev}, ${text}`;
        carry = '';
      } else if (next) {
        carry = text;
      } else {
        merged.push(text);
        carry = '';
      }
    } else if (filler) {
      if (prev) {
        merged[merged.length - 1] = `${prev}, ${text}`;
        carry = '';
      } else if (next) {
        carry = text;
      } else {
        merged.push(text);
        carry = '';
      }
    } else {
      merged.push(text);
      carry = '';
    }
  }
  if (carry) merged.push(carry);
  return merged;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/**
 * Parse a full utterance into ledger actions.
 * @param {string} raw            spoken / typed transcript
 * @param {string[]} knownFriends contacts to match names against
 */
export function parseUtterance(raw, knownFriends = KNOWN_CONTACTS) {
  const transcript = String(raw || '').trim();
  const normalized = normalizeTranscript(transcript);
  const result = { transcript, normalized, clauses: [], actions: [], needsReview: false, error: null };
  if (!normalized) {
    result.error = 'EMPTY';
    return result;
  }

  const known = knownFriends && knownFriends.length ? knownFriends : KNOWN_CONTACTS;
  result.clauses = mergeDependentClauses(splitClauses(normalized), known);

  for (const clause of result.clauses) {
    const info = analyzeClause(clause, known);
    if (!info.hasName && !info.hasAmount && !info.hasVerb) continue; // pure filler

    if (info.isSplit) {
      result.actions.push(...parseSplitClause(info, known));
      continue;
    }

    if (info.isOffset && info.amounts.length <= 1) {
      const offset = parseOffsetClause(info);
      const adjustable = (a) => a.direction !== DIRECTIONS.SETTLED;
      let target = null;
      if (offset.friend) {
        target = [...result.actions].reverse().find((a) => a.friend_name === offset.friend && adjustable(a));
      } else if (result.actions.length) {
        const last = result.actions[result.actions.length - 1];
        if (adjustable(last)) target = last;
      }

      if (target && offset.amount) {
        target.offset_inr = round2((target.offset_inr || 0) + offset.amount.value);
        target.offset_reason = offset.reason || 'adjustment';
        target.source_clause = `${target.source_clause} + ${clause}`;
        if (offset.amount.confusable) {
          flag(target, AMBIGUITY.AMOUNT, {
            options: offset.amount.confusable,
            message: `Offset "${offset.amount.heard}" is easy to mishear — check the offset amount.`,
          });
        }
        if (target.amount_inr !== null && target.offset_inr > target.amount_inr) {
          flag(target, AMBIGUITY.AMOUNT, {
            options: [target.amount_inr],
            message: `Offset ₹${target.offset_inr} is larger than the amount ₹${target.amount_inr} — please check.`,
          });
        }
        target.confidence = scoreConfidence(target);
        continue;
      }

      // No earlier action to deduct from: record it as money the friend is owed back.
      const [standalone] = parseSimpleClause(info, known);
      standalone.direction = DIRECTIONS.BORROWED;
      standalone.reason = `${offset.reason || 'General'} adjustment`;
      standalone.ambiguities = standalone.ambiguities.filter((c) => c !== AMBIGUITY.DIRECTION);
      standalone.notes.push('Deduction with nothing earlier in this sentence to deduct from — recorded as a reduction of what they owe you.');
      standalone.confidence = scoreConfidence(standalone);
      result.actions.push(standalone);
      continue;
    }

    result.actions.push(...parseSimpleClause(info, known));
  }

  if (!result.actions.length) result.error = 'NO_ACTION';
  result.needsReview = result.actions.some((a) => a.ambiguities.length > 0);
  return result;
}

/**
 * Apply a user edit (from a resolution pill or an inline editor) to a parsed
 * action. Editing a field counts as the user resolving that field's ambiguity.
 */
export function resolveActionField(action, patch) {
  const next = { ...action, ...patch, ambiguity_details: { ...action.ambiguity_details } };
  let ambiguities = [...action.ambiguities];
  const drop = (...codes) => {
    ambiguities = ambiguities.filter((c) => !codes.includes(c));
  };

  if ('friend_name' in patch) {
    if (String(patch.friend_name || '').trim()) drop(AMBIGUITY.NAME);
    next.is_new_friend = false;
  }
  if ('amount_inr' in patch) {
    const value = Number(patch.amount_inr);
    if (value > 0) {
      next.amount_inr = round2(value);
      drop(AMBIGUITY.AMOUNT, AMBIGUITY.MISSING_AMOUNT);
    } else {
      next.amount_inr = null;
      drop(AMBIGUITY.AMOUNT);
      if (!ambiguities.includes(AMBIGUITY.MISSING_AMOUNT)) ambiguities.push(AMBIGUITY.MISSING_AMOUNT);
      next.ambiguity_details[AMBIGUITY.MISSING_AMOUNT] = {
        options: [],
        message: 'Amount is empty — how much was it?',
      };
    }
    // The share was edited by hand, so the "total ÷ people" breakdown no longer holds.
    next.split_total = null;
    next.split_people = null;
  }
  if ('offset_inr' in patch) {
    next.offset_inr = Math.max(0, round2(Number(patch.offset_inr) || 0));
  }
  if ('direction' in patch) {
    drop(AMBIGUITY.DIRECTION);
    if (patch.direction !== DIRECTIONS.SETTLED) next.settled_by = null;
    else if (!('settled_by' in patch)) next.settled_by = action.direction === DIRECTIONS.SETTLED ? action.settled_by : null;
  }

  next.ambiguities = ambiguities;
  next.confidence = scoreConfidence(next);
  return next;
}

export const AMBIGUITY_LABELS = {
  [AMBIGUITY.NAME]: 'Ambiguous name',
  [AMBIGUITY.AMOUNT]: 'Ambiguous amount',
  [AMBIGUITY.MISSING_AMOUNT]: 'Missing amount',
  [AMBIGUITY.DIRECTION]: 'Unclear direction',
};
