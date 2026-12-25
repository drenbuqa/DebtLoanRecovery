# DLR — How the dashboard works (business logic)

Internal debt-collection dashboard (NestJS API in `api/`, Next.js frontend in `web/`, PostgreSQL on Neon, hosted on Hetzner). Employees only.
**This file is the source of truth for business rules. If code and this file disagree, ask before changing either.**
Status markers: ✅ verified against the code on 2026-12-20 · ❓ not yet verified / needs confirmation from the owner.

---

## 1. Core objects
| Object | Meaning |
|---|---|
| **Case** (`cases`, "klient/rast") | One debt file = one loan = one borrower. Has a primary officer (`assignedOfficer`), optional secondary officer, an office, a status. |
| **Activity** | One thing an employee did (call, visit, SMS, note …) with an optional outcome. Never hard-deleted — soft-deleted with a reason (admin only). |
| **Promise** (`promises_to_pay`) | "Client says he will pay €X on date D". Always created from an activity or from the payment form. |
| **Payment** | Money received. Never deleted — **voided** with a reason. Voiding restores the loan balance. |
| **Agreement** | Monthly installment plan (N installments). Installments are PENDING / PAID / OVERDUE / WAIVED. |
| **Legal proceeding** | Court file attached to a case. |

All amounts are EUR. There is no payment method/channel, no collection stage/phase (D1–D4) and no "collection status" any more — these were removed.

## 2. Roles ✅
- **ADMIN**: everything, incl. users, offices, import, monitoring, deleting activities/documents, archiving cases.
- **MANAGER**: sees only **their own office's** data; can create/assign cases, log activities/payments/agreements, upload HR docs, see monitoring for their office. Cannot create or change users (passwords included) or institutions, or import.
- **OFFICER**: sees only **their own** cases/activities/payments; can log activities, payments, agreements, legal entries, edit cases.
- **VIEWER**: read-only (dashboard, cases, reports, performance …).
Scoping is enforced on the server (controllers), not just hidden in the UI: a manager's request for another office or for an officer of another office is ignored (Performance, Analytics, Klientët list, report downloads).
- **Manager report downloads** (decided by the owner): the download window asks *Të dhënat për* — the whole office (default), only my own, or one officer of the office; applies to every report. For payments and activities, one person means what that person recorded. The home-page download buttons give the whole office. Permission lists: `web/src/lib/permissions.ts`.

## 3. Promises ✅ (decided by the owner, implemented in `api/src/promises/promise-logic.ts`)
**A case shows exactly one current promise.**
1. A promise is created when an activity is `PROMISE_TO_PAY`, or has outcome `PROMISE_RECEIVED`, or when the payment form is filled with a "next payment" date+amount. A promise **must have a date**.
2. **Latest conversation wins**, even if its date is earlier than the previous promise. (Latest = the activity's date; for the payment form, the time it was saved.)
3. The replaced promise stays in the client's history:
   - was `PENDING` → becomes **`RESCHEDULED`** (neutral: not made / kept / missed in performance, no "broken" notification).
   - was already `BROKEN` → stays BROKEN (a real miss) but is no longer the current one.
4. A refusal, no-answer or dispute activity does **not** touch the current promise. When its date passes the case is *late*; the nightly job (01:45) marks it `BROKEN` and notifies the officer, manager and admin.
5. **Payments resolve promises** (company rule, `reevaluatePromisePayments`): payments dated **strictly after the day the promise was registered** are added up (a payment on the same day does not count; a payment dated before the promise date still counts).
   - total ≥ promised amount → `KEPT`, and the case leaves Premtimet / Vonesat / Dështimet — even if the promise was already late.
   - less than the promised amount → the promise **stays listed** (still PENDING/BROKEN); `fulfilledAmount` records what was paid so far; further payments add up.
   - voiding or editing a payment re-evaluates: a KEPT promise no longer covered is re-opened.
   - This runs after: a payment is registered/edited/voided, an installment is paid, payments are imported/rolled back, a promise is created.
   - Legacy `PARTIAL` status (old rule) still counts as kept in performance; new partial payments no longer set it.
6. Deleting a promise activity (admin) cancels its promise (`CANCELLED`, ignored by all stats — even if payments had marked it KEPT; the payments stay) and, if it was the current one, **revives the one it had replaced**.
7. Excel import of activities: rows are applied oldest-conversation-first, so the newest conversation of each case ends up current; rolling the import back cancels its promises and revives earlier ones.

### Agreements + promises ✅
Unpaid installments are also obligations. The current promise **takes the place of the nearest unpaid installment**; the following installments keep their normal dates. The case shows **whichever of these is due next**.
Example: installments 1 Jan / 1 Feb / 1 Mar. Client postpones January to 10 Jan → list shows 10 Jan; after it is resolved it shows 1 Feb.

### Which list a case appears in (based on its one current date) ✅
| View ("Premtimet" tabs) | Rule |
|---|---|
| `promises_today` | current date = today |
| `promises_soon` | today … today+7 days |
| `all_promises` ("Premtimet") | current date ≥ today (on time) |
| `vonesa` ("Vonesat") | late by 1–30 days |
| `premtime_thyera` ("Dështimet") | late by more than 30 days |
Day boundary = Kosovo date (Europe/Belgrade). Dashboard "promises today" uses the same rule.

### Promise statuses
`PENDING` (waiting) · `KEPT` · `PARTIAL` · `BROKEN` (date passed, unpaid) · `RESCHEDULED` (replaced by a newer promise) · `CANCELLED` (activity deleted/import rolled back).

## 4. Follow-up date ("Ndjekja e radhës") ✅
Separate from promises. `case.nextActionDate` / `nextActionNote` (recomputed by `recomputeFollowUp` after every activity, payment, promise change or deletion):
- It is the follow-up date of the **latest** call/visit/meeting (borrower or guarantor) that set one. A newer activity with another date **replaces** it (postponing removes the case from the old month). A later activity *without* a date (e.g. no answer, SMS, note) does not erase a date that is still in the future.
- Promise and payment activities never set it. The payment form's "next payment" never touches it.
- **Overdue** date: stays listed until the officer logs any newer activity on the case, then it is dropped (the activity "handles" it).
- Cleared when a promise is **fully paid** (KEPT) by a payment dated after the activity that set the follow-up. A partial payment does not clear it.
- Deleting the activity that set it restores the previous one.

## 5. Activities ✅
- Selectable types in forms: calls/visits/meetings with borrower or guarantor, SMS, warning letter, promise to pay, note. Calls/visits/meetings require an outcome (no answer, contacted without promise, contacted with promise, refused, dispute, deceased — meetings: successful with/without promise, refused, dispute).
- `PAYMENT_RECEIVED` activities are created automatically by payments/installment payments (their `promiseAmount` column holds the payment amount — naming quirk).
- Legacy types (`CALL`, `VISIT`, `EMAIL`, `LETTER`, `FIELD_VISIT`, `LEGAL_ACTION`) and outcomes (`PARTIAL_PAYMENT`, `FULL_PAYMENT`, `OTHER`) exist only for old/imported data; no form offers them.
- Only ADMIN/MANAGER can edit notes/channel/date of an activity; only ADMIN can delete (with reason).

## 6. Payments ✅
Registering: creates the payment, a `PAYMENT_RECEIVED` activity, lowers the loan balance (never below 0), sets `lastPaymentDate`, writes balance history, completes an active agreement if total paid ≥ agreement total (remaining installments → WAIVED), fulfils the due promise (§3.5), optionally creates the next promise. Void restores the balance. A voided payment is not shown or counted anywhere, including the client page (where the trash button on the Pagesa tab voids it, with a reason). 
**Every payment lowers the debt** — hand-entered, installment and imported (`api/src/payments/balance.ts`). Each payment stores how much it really took off (`balance_applied`; less than the amount if the debt was smaller), and deleting, editing or undoing it gives back exactly that. Payments imported before 2026-12-22 have no record and never lowered the debt, so deleting them changes nothing.

## 7. Agreements ✅
Created with total, number of installments, start date → equal monthly installments. Paying an installment (full or partial ≤ amount) creates a payment + activity and lowers the balance. Nightly job (01:30) marks past-due PENDING installments OVERDUE; at 01:40 officers/managers/admins are notified of newly broken agreements. Agreement becomes BROKEN when an installment is overdue, COMPLETED when all are paid/waived.

## 8. Case statuses ✅
`ACTIVE`, `SUSPENDED`, `CLOSED`, `LEGAL` (setting LEGAL notifies the officer), `ANKES` (debtor appeal), `AKTGJYKIM` (court judgment). Status changes are written to case history. "Joaktive" view = CLOSED/SUSPENDED/ANKES/AKTGJYKIM. "Sinjal 90+" = ACTIVE cases with no activity and no payment in 90 days.
Changing the primary officer (case edit screen) closes the previous assignment, records the new one in assignment history and notifies the new officer (unless they did it themselves). ✅

## 9. Performance & monitoring
- Promise fulfilment rate per officer = kept ÷ (kept + missed), counting promises *recorded* in the period for the case's primary officer; RESCHEDULED and CANCELLED excluded; installments due in the period count as implicit promises. ✅
- "Promises made" counts on the performance page come from activities (not deleted). ✅
- Primary officer gets full credit; secondary officer also sees the case in their stats (Primar/Sekondar tabs). ❓
- Monitoring page (Monitorimi): admin sees every officer, a manager only the officers of their own office, officers have no access (enforced by the API). ✅
  - An officer's page shows the same list, tabs, columns and period rules as the Klientët page, limited to clients where they are the primary officer (it calls the same code, `CasesService.findAll`). Activities are those the officer logged, as on the Aktivitetet page.
  - Cards: active clients and portfolio = clients with status Aktiv; open / late (1–30 days) / failed (31+ days) promises = the Premtimet / Vonesat / Dështimet tabs for all periods, one current promise per client; kept = all KEPT promises; activities = this month. Archived clients never count.
- Days past due: ❓ (rules in the old notes: from last payment date, else disbursement date, else case creation — not re-verified).

## 9b. Performance & Analytics charts ✅ (company request, premium redesign)
Definitions: **collected by an officer** = non-voided payments on that officer's own (primary) clients, whoever registered them; **activities of an officer** = non-deleted calls/visits/meetings/SMS/letters/legal actions they logged (notes and payments are not counted).
- **This month by default** (company request): Analytics and Performance both open on *Ky muaj*, and every graph that counts something over time follows the period filter. Exceptions, which always show the situation today: clients with a passed date, debt by institution, active clients / current debt, and payment history (always this month).
- **Trend graphs** (Performance trend, Analytics collections and number of payments): one bar per week for periods up to about three months, otherwise one per month; choose *12 muajt e fundit* for the long view.
- **Performance** (all roles): one page, one **Periudha** filter that drives the whole page. The trend is one card (switch € / number of payments). Order — officers: cards (collected, activities, promises kept %, rank), trend, then collections and activities per officer **for every officer of DLR** (own bar marked "Ju"). Managers/admins: cards (collected, payments, activities, promises kept %), trend, offices (admin with no office filter only), officer leaderboard and activities by type, promise fulfilment, full table.
  - Cards show the change against the **previous period** (`web/src/lib/previous-period.ts`): *Ky muaj* → same days of last month; *Muaji i kaluar* → month before; *Ky vit* → same days last year; otherwise the equal stretch just before. No comparison when the previous value is 0.
  - **Promises kept %** = all kept ÷ all that came due (not an average of officers' percentages). The promise ranking treats each officer as also having 5 promises at the team average, so 37/39 ranks above 2/2.
- **Scope:** officers see every officer of DLR in the two per-officer charts (company decision), for any period. **Managers** see their own office (enforced by the server on every Performance endpoint, whatever the request asks for); the one exception is the trend card, where they can switch to *Gjithë DLR* (totals only). **Admins / viewers** pick an office with the *Zyra* filter. Period dates include both the first and the last day.
- **Design rules for charts:** one card style and one palette — green = money, violet = counts/activity, amber→red only for overdue; KPI cards have no hover effect (like the rest of the site); every chart has an "i" help text.
- **Analytics for officers** (menu item now visible to officers): own KPIs; the four *date passed* cards; activity-result donut; payment-history groups — all limited to the officer's own clients.
- **Analytics for manager / admin / viewer**: KPIs; collections for the chosen period (bars, months start on the 1st so totals match); **number of payments** in the same period (replaces the collection-rate chart); **filter monitor** (replaces the aging chart); activity results; payment history; debt by institution; branch comparison (admin).
- **One officer on Analytics** (company request: seeing each officer matters more than company totals): admins and managers have an **Oficeri** filter; every graph then shows only that officer (their primary clients; activities they logged) and the branch comparison is hidden. A manager can only pick officers of their own office (enforced by the server).
- **Passed dates officer by officer** (admin / manager / viewer): the filter monitor opens on *Sipas zyrtarit* — every officer with *Ndjekja*, *Vonesat*, *Dështimet* (by the client's primary officer), plus a total row; *Gjithsej* shows the four-bar chart.
- **"Date passed" counts** use the same rules as the Klientët tabs, so numbers match when clicked: *Ndjekja e radhës* = follow-up date before today; *Premtimet* = current promise date passed and unpaid (= Vonesat + Dështimet); *Vonesat* = 1–30 days late; *Dështimet* = more than 30 days late. Cards link to the tab with all periods (`?period=all`); follow-up links use `?period=passed` so the list holds only passed dates, and `&officer=` / `&office=` limit it to the officer or office shown (the list page shows a removable chip).
- **Payment history** groups clients by when their last payment *before this month* was: first-ever payment (this month), within 3 months, 3–6, 6–12, more than 12 months — and shows how many of each group paid this month (green; the violet rest has not paid yet).
- Endpoints: `GET /performance/monthly-series`, `team-month`, `overdue-monitor`, `payment-history`.

## 10. Import ✅ (admin only — enforced by the server)
Every upload is **checked first** (rows that will be saved, rows with problems and why, totals) and saved only after confirmation. Code: `api/src/import/` (`parse.ts` reads files and values).

**Reading files** — Excel or CSV (`,` or `;`, UTF-8 or Windows encoding), max 20 MB / 50,000 rows. Nothing is guessed: dates are Excel date cells, `YYYY-MM-DD` or `DD.MM.YYYY` (**day first**, impossible dates rejected, time of day ignored); amounts `1234.50`, `1.234,50`, `1,234.50`, `4,500`; anything else is an error for that row. Unknown officer, office, institution or status is an error (never silently replaced or created).

**Safety** — one import at a time; payments, activities and bulk changes are saved all-or-nothing; client imports save each client completely or not at all; an import cut off by a server restart is marked failed. Uploading the same file again never creates duplicates.

- **Clients**: adds new loans only; loans that already exist are skipped and **not updated**. A personal ID belonging to someone with a different name is an error (nobody is renamed).
- **Activities**: a row with the same client, type, day and notes as an existing activity is rejected. A promise needs a date and an amount. Future activity dates are rejected.
- **Payments**: a row with the same client, amount and date as a non-deleted payment (in the system or earlier in the file) is rejected; a real second payment like that is entered by hand. Future dates rejected. Imported payments lower the debt and set the last payment date; the check screen shows each client's debt before → after.
- **Partial changes**: column A = case reference (payment reference for the two payment types). Officer, office and status changes are written to case history; a status change needs the status in column B. *Ndrysho Pagesa*: new amount/date/note (0 not allowed); the debt moves with the new amount (except old imports, see §6). *Fshi Pagesa*: column A only, other columns ignored.
- **Undo** (*Anulo*): clients and activities within 48 h; **payment imports at any time** (all payments of that upload are voided). A client with any payment, activity, promise, agreement, document or legal entry is never deleted. Partial changes have no undo.

The `currency` column is accepted but ignored (EUR only).

## 11. Other areas
- ❓ **Leave/HR**: annual leave accrues 1.5 days on the 1st of each month; balance above 9 days is cut on 1 June; Kosovo public holidays are excluded from working days; admin approves/rejects. Leave does not affect performance stats. (Accrual and cap read from code; the approval workflow not re-verified.)
  - **Half day**: an annual/sick/unpaid request may be a single day of only the **morning** or only the **afternoon** (`dayPart`), counting **0.5** day. Half days are single-day only. A morning and an afternoon half day on the same date may both exist; same half twice, or a half plus a full day on that date, is refused. A half day needs ≥ 0.5 available.
  - **Available days** = balance − pending requests − approved leave of a month that has not started yet (that leave is only deducted from `balance` from the 1st of its month, but is already spoken for). Cancelling approved leave of a future month refunds nothing (it was never deducted).
  - Request dates are stored as plain calendar dates (no time-zone shift).
- ❓ **Legal (Juridike)**: proceedings with court, hearing dates, status INITIATED → IN_PROGRESS → JUDGMENT → ENFORCEMENT → CLOSED. The period filter uses the initiation date ("Data e Inicimit"); a search ignores it.
- ✅ **Two case numbers** per proceeding (company request): **C.nr.** (court case number, `legal_case_number`, locked to the first proceeding's value when more proceedings are added to the same client) and **P.nr.** (enforcement agent / përmbarues number, `legal_case_number_p`, never locked, can be added or changed later in "Ndrysho Procedimin"). Both optional, both searchable, both shown in the list, the client's legal tab and the legal-cases Excel export (`legal_case_number_p` column).
- ❓ **Reports**: PDF (case, portfolio), CSV (payments, activities), Excel (case status, collections, agreement status, overdue installments, legal cases, activity log, overdue clients, promises). Generated on the server.
- ✅ **Security**: JWT + refresh cookie, optional TOTP MFA, login throttling, audit log of important actions, confidentiality acceptance per user.

## 12. Clients page — period filter ("Periudha") ✅
**Të gjitha** and **Ndjekja e radhës** show this month by default, the other sections show everything; staff can change the period. Each section filters by **its own date**:
| Section | Date used | Default |
|---|---|---|
| Të gjitha | the client's **latest** activity or payment falls in the period (nothing newer after it); clients with no activity/payment at all show when added in the period | this month |
| Ndjekja e radhës | follow-up date (`nextActionDate`) | this month (to end of month; "this week" also runs to Sunday) |
| Premtimet | date of the current promise | **no month limit** — every open promise; a picked week/month runs to its end |
| Vonesat / Dështimet | date of the current promise (past) | **no month limit** — they are backlogs of unresolved late promises, so every late client stays visible; staff may still pick a period |
| Sinjal 90+ / Joaktive | date the client was added | **no month limit** unless the user picks a period |
The promise tabs (Premtimet, Vonesat, Dështimet) show the **promise** column and do **not** have the "Ndjekja e Radhës" column. "Premtimet" lists current promises still on time (late ones are in Vonesat).
Searching by name / loan number / ID **ignores the period**, so a client can always be found. The same period is used by the Excel export.

## 13. Search bars ✅
One shared search (`api/src/common/case-search.ts`) is used by the top-bar search, Klientët, Pagesat, Aktivitetet, Marrëveshjet, Juridike and every "pick a client" box. Rules:
- A client matches when **every word typed** appears in its **name + surname**, **bank loan number**, DLR reference or personal ID. Words can be in any order ("Hoxha Arben" = "Arben Hoxha").
- Upper/lower case and Albanian letters are ignored ("Perparim" finds "Përparim", "cerimi" finds "Çerimi").
- Search runs on the **server over all rows** (not just the page loaded in the browser). It ignores the period filter.
- Aktivitetet also matches words in the activity notes; Juridike also matches court and legal case number.
- **Best match first** (while a search is typed; the clients list otherwise stays ordered by debt): 1) exact loan number / ID / DLR ref, 2) names (or loan numbers) that *start* with what was typed, 3) every word starts a word of the name, 4) words anywhere; inside each tier active clients before closed, then alphabetical.
- Top-bar search: starts at 2 letters; ↑/↓ moves, Enter opens the highlighted (first = best) match, Esc closes; typed letters are highlighted; shows bank and personal ID to tell same-name clients apart; "Shiko të gjitha N rezultatet" opens the clients page with the same search. Out-of-date answers are ignored while typing fast.
- Results show the **name and the bank loan number** (not the DLR reference). The DLR reference is still searchable, and still shown on the client's own page and in Excel exports.
- **Finding a client is company-wide** (company request): any officer or manager who searches finds **every client in DLR**, not only their own — in the top bar, in the Klientët page on the "Të gjitha" tab, and in every "pick a client" box (register payment / activity / agreement / legal proceeding). Results show who handles the client (Zyrtari). Plain lists and work-queue tabs (Premtimet, Vonesat, Dështimet, Ndjekja, Sinjal 90+, Joaktive) stay limited to the user's own clients (officer) or office (manager); searching inside such a tab shows a hint to switch to "Të gjitha". Server rule: `GET /cases?search=…` without `view` ignores the officer/office limit (`cases.controller.ts`).
- The record lists (Pagesat, Aktivitetet, Marrëveshjet, Juridike) still show only the user's own records (privacy of other officers' work). If a search finds none of the user's own records, the page still looks the client up in all of DLR and lists it with its officer, so the client can always be found (`ClientSearchFallback`).
- Employee searches (users, monitoring) and dropdown searches are separate and unchanged.

## 15. Dates on screen ✅
All dates shown on the website go through `web/src/lib/date.ts` (own Albanian month names — never the browser's, which differ). Styles: **long** `23 Dhjetor 2026` (modals, detail pages, headers), **short** `23 Dhj 2026` (tables, lists, cards; default), **dayMonth** `23 Dhj` (tight spots), **numeric** `23.12.2026` (Excel exports only). Notification texts written by the server use `api/src/common/date-format.ts` (`23 Dhj 2026`). Do not call `toLocaleDateString` for display. All date inputs use `components/ui/DatePicker`.

## 16. Help ("?" button) ✅
Each page has its own help panel, filtered by role, plus a few general questions. A search box looks through the questions of every page the role can open, and **Trego në faqe** closes the panel and puts a ring around the button the answer is about (only when that button is on the screen). Closing the panel keeps the person's place on each page (open question, search, scroll) until the website is refreshed. Texts: `web/src/lib/help.ts` (Albanian, button names written exactly as on screen; `phone` holds the wording for phones).

Pictures are cut to the part that matters, with red numbered rings that match the steps: computer ones in `web/public/help/`, phone ones in `web/public/help/phone/`. They are retaken with `node web/scripts/help-screenshots.mjs` **only on a local test copy with made-up data** — never real clients. **When a screen or a rule changes, update the help text (and retake its picture).**

## 14. Known unused leftovers (not removed on purpose)
`cases.priority_score` (always 0), `users.failed_login_attempts/locked_until` (lockout not built), `cases.closed_at`, table `legal_activities`, a few unused enum values. Dropping them needs a migration on the live Neon DB and gives no benefit now.
