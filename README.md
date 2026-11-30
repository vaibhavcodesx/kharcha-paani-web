# Kharcha-Paani (web)

Say what you spent, in Hinglish or English, several expenses at once. Check one card at a time. Save once.
A mobile-first web edition of the [Kharcha Paani Android app](https://github.com/vaibhavcodesx/kharcha-paani),
built for Scaler × Wispr Flow Round 2 (**Everyday access for all**), extending the Round 1 idea.

## Run it

```bash
docker compose up
```

Open <http://localhost:3000>. No `.env` file and no keys are needed.

Without Docker (Node 22): `npm ci`, then `npm run dev`.

## Try it in a minute

1. Tap **Try sample** (or dictate it with Wispr Flow):
   *"Kal Aryan ke saath Domino's mein ₹600 ka khana khaya. Usne poora bill pay kiya tha, hum dono ka half-half hai.
   Phir ghar aane ke liye maine auto ke ₹120 diye."*
2. **Review**: two cards. Dinner ₹600, paid by Aryan, ₹300 each. Auto ₹120, yours. Move between them with the
   arrows or a swipe; edits stay. **Cancel** writes nothing.
3. Review again, **Save all 2**: spent ₹720, you owe Aryan ₹300.
4. **Splits → Settle**: the debt clears, spending stays ₹720, and it survives a refresh.
5. **Insights**: *"Iss mahine food pe kitna kharcha hua?"* → ₹520 with its three entries. Then
   **Where did I overspend?** → Food, ₹130 above its usual ₹390 (the sample ledger has three earlier months).
   Also: *Where can I save?*, *How do I avoid overspending?*, *How did my month go?*

The full script is in [DEMO.md](DEMO.md). The demo ledger's "today" is pinned to 28 November 2026.

## Ways in

| Way | Needs | What reads it |
|---|---|---|
| Typing, pasting, sample | nothing | On-device parser; Groq, then Gemini, when keys are set |
| [Wispr Flow](https://wisprflow.ai) dictation | the app installed | It types into a normal text box; same path as typing. No Wispr API or key |
| Built-in mic | `GEMINI_API_KEY`, HTTPS or localhost | Gemini hears the audio (30 s at most) |
| **+** button | nothing | A blank card, by hand |

The on-device reader understands English and Hinglish in Latin script. Devanagari and looser phrasing need the AI;
`tests/fixtures/phrases-2.json` is a harder sentence set it largely does not pass yet.

## Keys (optional)

Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` and/or `GROQ_API_KEY`. They are read only by the
server route; the browser never receives them.

## How it holds together

- **Money is whole paise.** Equal shares round down and the leftover goes to the payer, so shares always add up.
- **Everything read is untrusted.** Parser and model output both become drafts through one validator; unknown
  names and an unclear payer are asked about, not guessed. A model amount that the typed message never says is
  rejected (one model returned the ₹300 share for a ₹600 bill).
- **Saving is one IndexedDB transaction** with a batch id, so a double tap or retry cannot write twice.
- **Ask anything.** With keys, Groq (then Gemini) answers from a ledger summary whose totals and comparisons
  the app has already worked out; a figure that isn't in the summary is flagged on screen. Without keys, or if
  the AI fails, the app computes answers to spending, balance and saving questions itself.
- **The public demo is capped**: 8 AI requests a minute and 60 a day per visitor, 400 a day per server
  instance (best effort, in memory), 1,000 characters, 30 seconds of audio, same-origin pages only.

## Privacy

The ledger stays in your browser (IndexedDB). With AI keys set, the text you review or the audio you record is
sent through this app's server to Groq or Google, along with your friends' and groups' names. Asking a question
sends a summary of the ledger: totals, balances and recent entries. Providers' free
tiers may retain or review what is sent, so don't put anything sensitive in the demo. Nothing is logged by this
app beyond provider error codes.

## Tests

```bash
npm test            # money, parser, drafts, ledger, server limits, 40 held-out sentences
npm run typecheck
npm run build && npm run e2e   # the demo in a phone-sized browser
```

`BASE_URL=https://… npm run e2e` runs the same demo against any deployment. CI runs it against
`docker compose up` on a clean machine with no `.env`.

## What was reused

The Android app is the author's own earlier work. Ported or adapted from commit `e87849cc`:

| Here | From the Android app |
|---|---|
| `lib/money.ts` | `domain/Money.kt`, `domain/SplitRounding.kt` |
| `lib/ledger.ts` (group positions, debt simplifying) | `domain/GroupBalances.kt`, `domain/DebtSimplifier.kt` |
| `lib/parser.ts` (amounts, category and payment keywords) | `domain/LocalHeuristicParser.kt` |
| `lib/server/ai.ts` (prompt base, Groq→Gemini routing) | `data/repository/GeminiRepository.kt`, `supabase/functions/gemini-proxy/groq.ts` |
| Colours, fonts (OFL, licences in `app/fonts/`), screen structure | `ui/theme`, `ui/screens`, `ConfirmBottomSheet.kt` |

New for the web edition: several expenses from one message, spoken payer attribution and pronouns, the one-card
review batch, the IndexedDB ledger, the web mic and audio conversion, the capped server route, bounded questions,
the whole web interface and its tests. The Android app and its backend are not used or changed.

## Not in this prototype

Accounts, cloud sync, guest links, receipt photos, UPI payments, unequal or item-wise splits, income.
