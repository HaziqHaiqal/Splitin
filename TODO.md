# TODO

## Optional accounts

### The rule

Splitin must keep working fully without an account: anyone can create, join, edit and settle a bill from a link. Signing in only adds privileges on top. Never put something signed-out users can do today behind sign-in, and never block a flow with a sign-up prompt. At most, show a gentle hint after sharing a bill ("Sign in to keep this bill").

### How it works today

- **No accounts.** People are recognised by the `splitin-browser` cookie, stored as a hash ([browser-key.ts](src/lib/browser-key.ts)). That hash decides who can edit a bill, leave it, or set bank details.
- **Most of what's worth keeping lives only on the phone.** The owner token, which person you are in each bill, the "last seen" time and the last shared bill are all in `localStorage` ([store.ts](src/lib/store.ts)). Clearing the browser or switching phones loses them.
- **There is no list of past bills.** The home page only remembers the last bill you shared.
- **Bills are deleted after 30 days.** `expires_at` defaults to `now() + 30 days`, and the daily `delete_old_bills()` job removes them.
- **Bank details are typed in again for every bill**, because they belong to a person within one bill.
- **All reads and writes go through server actions using the secret key.** Every table has row-level security switched on with no client access.

### What signing in adds

- Your bills on any device.
- A "My bills" list with your balance in each.
- A saved profile that fills in your name and bank details.
- Owner rights that follow you rather than one phone.
- Bills that outlive the 30-day expiry.

### Decisions

- **Supabase Auth**, since the database is already on Supabase.
- **Sign in with Google or an emailed one-time code.** Phone codes cost money per SMS in Malaysia, so they're left out for now.
- **Keep the current server setup.** A login just tells the server actions who you are, so no row-level security rules are needed.
- **Retention:** bills linked to an account expire 1 year after their last activity. Bills with no account keep the 30-day expiry they have today, so nobody loses anything.

### Steps

#### 0. Testing groundwork
- [ ] Recreate a local schema for the end-to-end tests (`supabase db dump` from the hosted project, or test against a Supabase branch). The tests can't run since the local migrations were removed, and every later step needs them.

#### 1. Sign-in
- [ ] Turn on Google and email OTP in Supabase Auth.
- [ ] Add `@supabase/ssr` for cookie sessions.
- [ ] Add session refresh on each request. Read `node_modules/next/dist/docs/` first: Next 16 changed how request middleware is set up.
- [ ] Sign-in sheet, sign-out and an account item in the menu. Nothing else in the UI changes for signed-out users.
- [ ] A server helper that returns the signed-in user, or null.

#### 2. Database
- [ ] `profiles`: `user_id`, `name`, `bank`, `account_no`, `pay_qr`. Saves your details once.
- [ ] `bill_members`: `bill_id`, `user_id`, `person_id`, `is_owner`, `last_seen_at`, `pinned`. Links your account to "you" in each bill, replacing the per-bill `me`, `owner` and `seen` keys in `localStorage` for signed-in users.
- [ ] `bills.owner_user_id`, next to the existing owner token, so the owner can manage a bill from any device. Owner links keep working.
- [ ] Rights checks accept the browser hash or the user id, so items added before signing in stay yours.

#### 3. Claim what this phone already knows
- [ ] On first sign-in, copy the owner tokens, "me" choices, seen times and last shared bill from `localStorage` into `bill_members`, so nothing is lost when you start using an account.
- [ ] Keep `localStorage` as the signed-out source and the offline fallback.

#### 4. My bills
- [ ] A list of every bill you're in, newest first, with your balance in each (you owe, you're owed, settled). Tapping a bill opens it.
- [ ] Signed out, show the last shared bill as today.

#### 5. Saved profile
- [ ] Fill in your name and bank details from your profile when you join a bill.
- [ ] When you change your details, offer to update them in your open bills.

#### 6. Retention and privacy
- [ ] `delete_old_bills()`: bills with members expire 1 year after the last activity. Other bills keep 30 days.
- [ ] "Delete my account and data".
- [ ] A short privacy note on keeping bank details long-term (Malaysia's PDPA).

#### Later
- [ ] Totals across bills ("Afiq owes you RM 84 across 3 bills").
- [ ] A saved friends list for faster bill setup.
- [ ] Archive old bills.

## AI helper for creating and updating bills

### The idea

Type what happened in plain words and the AI turns it into bill changes, for example:

- "Dinner at Mamak RM 86, Afiq paid, split with everyone except Najmi"
- "Najmi tak makan ayam" (Najmi didn't have the chicken) on a scanned receipt
- "Change the Grab to RM 23 and add Siti"

It works with no account, like the rest of the app (see the rule above). Signing in only raises the usage limits.

### How it fits today's code

- **Reuse the Gemini set-up** in [gemini.ts](src/lib/gemini.ts) (same endpoint, `store: false`, model from `GEMINI_MODEL`). It gets its own prompt and a JSON schema, like `SCAN_PROMPT` and `SCAN_SCHEMA` in [receipt-scan.ts](src/lib/receipt-scan.ts).
- **Reuse the scan rate limits.** The scan route counts requests per phone and per IP in `receipt_scans`. Do the same for the helper, with its own counters.
- **The AI only proposes; the existing server actions apply.** Every change still goes through the same actions as manual edits, so locked bills, own edits, owner rights and the payers-must-add-up check all keep holding.

### Decisions

- **Text first.** Voice input comes later.
- **The AI never applies anything by itself.** It returns a list of proposed changes, shown as a preview ("Add Dinner · RM 86 · Afiq paid · split 4 ways"). Nothing changes until you tap Apply.
- **The AI picks people and amounts, and the code does the maths.** It returns who paid, who shares and the amounts as written. Equal splits, charges and rounding are worked out by the existing money code, never by the model.
- **Only send the AI what it needs:** person names and ids, and item names, ids and amounts. Never bank details, account numbers or pay QR codes.
- **The AI asks when unsure.** If a name doesn't match anyone ("Mira" when the bill has "Amira"), or the amount is unclear, it asks a short question instead of guessing.
- **Every language the app supports**, including mixed Malay and English.

### Steps

#### 1. Change format
- [ ] Define the proposed changes as a zod schema: add or remove a person, add an item (name, amount, payers, who shares), change an item's name, amount, payers or shares, remove an item, set service charge and tax. Plus a `question` reply for when the AI needs to ask.
- [ ] Turn names into ids in code, and reject a reply whose ids aren't in the bill.
- [ ] Unit tests: each change applied to a sample bill gives the expected bill.

#### 2. Server
- [ ] A server action that takes the text plus the current bill (or draft) and returns proposed changes or a question.
- [ ] Rate limits per phone and per IP, higher when signed in.
- [ ] Clear errors for busy, over the limit, and couldn't understand.

#### 3. New bill on the home page
- [ ] A "Describe the bill" box on the new-bill form. Its proposed changes fill in the draft, and you check and edit them there before sharing.

#### 4. Open bill
- [ ] An "Ask AI" entry in the bill menu that opens a text box.
- [ ] The preview list with Apply and Cancel. Apply runs the changes through the existing actions and logs them in the history as normal.
- [ ] Changes the AI proposes that you aren't allowed to make (locked bill, someone else's item with own edits on) are shown as not allowed, not silently dropped.

#### 5. With receipt scans
- [ ] After a scan, let people say who had what ("Afiq and Siti shared the nasi goreng, Najmi had the teh tarik") and split each line by it.

#### Later
- [ ] Voice input.
- [ ] Follow-up questions in a short chat ("and the drinks?").
