# VoiceSplit

A voice-first loan, borrow and expense-split ledger for hostel roommates and friends who settle up in Hinglish.

Say *"Yaar, Rahul ko 600 diya dinner ke liye, Priya se 200 cab ke liye liya"* and VoiceSplit turns it into ledger entries, shows you exactly what will change, and only saves after you confirm.

- React 18 + Vite + Tailwind CSS + Lucide icons
- **No API keys, no backend, no `.env` file needed.** Speech uses the browser's Web Speech API, parsing runs in a built-in offline Hinglish engine, data lives in `localStorage`.

---

## Run it (one command)

```bash
docker-compose up --build
```

Then open **http://localhost:3000** — you land directly on the working dashboard.

Stop it with `Ctrl+C`, or `docker-compose down`.

### Run without Docker

```bash
npm install
npm run dev        # development server on http://localhost:3000
```

Production build, served the same way the container serves it:

```bash
npm run build
npm run preview    # http://localhost:3000
```

### Check the parser without a browser

```bash
npm run test:parser
```

Runs 43 checks over the sample phrases, Hindi number words, direction detection, debt netting, undo and two-way approval.

### Deploy on Vercel

1. Push this folder to a GitHub repository.
2. On vercel.com choose **Add New → Project** and import the repository.
3. Vercel detects Vite automatically (build command `npm run build`, output directory `dist`). No environment variables are needed — click **Deploy**.

Voice capture needs HTTPS or `localhost`; Vercel serves HTTPS, so the mic works there.

---

## Sample phrases to try

All five are one-click chips under the mic.

| Say or type | What happens |
| --- | --- |
| `Yaar, Rahul ko 600 diya dinner ke liye, Priya se 200 cab ke liye liya, aur Rahul ke mein se 100 coffee ka kaat lo` | Three clauses → Rahul **+₹500** (₹600 lent minus ₹100 coffee offset), Priya **-₹200** |
| `Aryan ne 300 UPI wapas kar diya` | Settlement: Aryan's ₹450 drops to ₹150 |
| `Split 900 Zomato biryani equally with Kabir and Rohan, I paid` | ₹300 each. Kabir's existing ₹150 debt to him is netted → **+₹150** |
| `Aman ya Aryan ko pachas diya chai ke liye` | Held for review: which friend? ₹50 or ₹25? |
| `Sneha se auto ke paise liye` | Held for review: amount missing |

More things it understands:

```
Rahul ko do hazaar paanch sau diye            -> ₹2,500 lent
Rahul ko saadhe teen sau diye                 -> ₹350 lent
Rahul ne mujhe 500 diye                       -> borrowed (he gave you)
Rahul ko 500 dene hain                        -> you owe Rahul
Kabir paid 150 for my cab                     -> borrowed
I lent Rohan 250 for groceries                -> lent
Rahul aur Priya ko 100 diye chai ke liye      -> ₹100 lent to each
Rahul 400 chai                                -> held for review (no direction)
Arman ko 200 diye                             -> held for review (Aman or Aryan?)
राहुल को 600 दिया डिनर के लिए                    -> Hindi script works too
```

---

## Features

**Voice capture**
- Mic button: tap to record, or hold to talk. Live transcript and waveform while listening.
- Uses `en-IN` recognition, falls back to `hi-IN` if the browser does not have it. A language switch is under the mic.
- If mic permission is denied or the browser has no speech recognition, a message explains it and the text bar keeps working.
- Text bar accepts typing or dictation from Wispr Flow (it types into any focused field). Press Enter to parse.

**Multi-clause Hinglish parser** (`src/parser/hinglishParser.js`)
- Splits on `aur`, `and`, `,`, `phir`, `also`, `plus`, then re-joins fragments that cannot stand alone ("with Kabir **and** Rohan, I paid").
- Extracts friend, direction (`LENT`, `BORROWED`, `SPLIT_OWED_TO_ME`, `SPLIT_OWED_BY_ME`, `SETTLED`), amount, offset, reason, confidence.
- Amounts: digits (`600`, `1,500`, `2k`, `₹500`) and number words in Hindi and English (`sau`, `pachas`, `pachis`, `do sau`, `dedh sau`, `saadhe teen sau`, `hazaar`, `five hundred`).
- Offsets: `kaat lo`, `minus`, `less`, `adjust` deduct from the same friend's entry in the same sentence.
- Knows that `dinner ke liye` means "for dinner" while `paise liye` means "took money".

**Guardrails — it never guesses silently**
- `AMBIGUOUS_NAME`: "Aman ya Aryan", or a near-miss like "Arman".
- `AMBIGUOUS_AMOUNT`: easily confused words (`pachas`/`pachis`, `fifteen`/`fifty`), or two amounts in one clause.
- `MISSING_AMOUNT`: "auto ke paise liye".
- `UNCLEAR_DIRECTION`: "Rahul 400 chai", or a split with no payer.
- Flagged items sit in **Pending Review** with amber badges. Confirm stays disabled until each is resolved with a one-tap pill (friend chips, ₹25 / ₹50 / ₹100 / custom, You Lent / You Borrowed / Settled).

**Debt netting and confirmation** (`src/utils/debtNetting.js`)
- Before saving, each entry is netted against that friend's current balance and described in plain language, e.g. `Rahul: +₹300 net owed to you (₹500 lent minus ₹200 existing debt netted)`.
- Friend, type, amount, offset and reason are editable inline.
- **Confirm & Apply** updates balances and summary cards (with a highlight), writes to the activity log, and speaks a short summary (mute toggle in the header).
- **Undo Last Action** restores the exact ledger snapshot from before the commit.

**Shared room and two-way approval**
- 6-character invite code (e.g. `GN-402`) with copy-code, copy-link and join.
- Propose an edit or deletion of any past entry. It waits in **Pending Partner Approval** showing old value vs proposed value.
- The balance changes only after both sides approve. Either side can reject.
- "Simulate roommate proposing an edit" and "Simulate approval" buttons let one person demo the whole flow.

**Ledger**
- Summary cards: You Are Owed, You Owe, Net Balance.
- One netted balance per friend, with the full raw history expandable underneath, and a Settle up button.
- Chronological activity log of every entry, proposal, approval, undo and reset.
- "Reset Demo Data" restores the starting hostel ledger.

---

## Honest limits of this prototype

- **Room sync is local.** There is no server. A room is stored in this browser and syncs live between tabs that use the same code (open the invite link in a second tab and switch it to "Roommate"). Two different devices do not see each other.
- **Speech recognition depends on the browser.** Chrome and Edge support it; Firefox does not. In Chrome the audio is processed by the browser vendor's speech service. The text bar works everywhere and fully offline.
- **The parser is rule-based.** It covers common Hinglish money phrases, not open-ended language. When unsure it asks rather than guesses.

---

## Project structure

```
src/
  App.jsx                          layout, summary cards, speech synthesis, room + undo wiring
  parser/hinglishParser.js         multi-clause Hinglish/English parser, number words, ambiguity detector
  utils/debtNetting.js             netting engine, undo snapshots, two-way approvals, persistence
  utils/format.js                  ₹ and time formatting
  utils/useFlash.js                highlight-on-change hook
  data/seedData.js                 starting hostel balances, activity log, sample phrases
  components/
    VoiceCaptureBar.jsx            mic, live transcript, text / Wispr Flow bar, sample chips
    ParsedConfirmationCard.jsx     preview, inline editors, ambiguity pills, Confirm, Undo banner
    FriendBalances.jsx             net balance per friend, raw history, settle up
    MutualApprovalQueue.jsx        invite code, propose change, pending approval queue
    ActivityLog.jsx                audit trail
    RoomModal.jsx                  copy / join / create room
    InfoTip.jsx                    "i" button that holds explanations
    Illustrations.jsx              animated inline SVG artwork (logo, hero, empty states, card glyphs)
scripts/parser-smoke-test.mjs      npm run test:parser
Dockerfile, docker-compose.yml     one-command startup on port 3000
.env.example                       placeholder only — nothing is required
```

## Verify the Docker build

```bash
docker-compose up --build -d
curl -I http://localhost:3000        # expect: HTTP/1.1 200 OK
curl -s http://localhost:3000 | grep -o "<title>.*</title>"   # expect: <title>VoiceSplit — Voice-first expense ledger</title>
docker-compose logs voicesplit       # expect: "Local: http://localhost:3000/"
docker-compose down
```
