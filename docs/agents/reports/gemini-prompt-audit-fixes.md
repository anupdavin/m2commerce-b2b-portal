# Prompt for Gemini: implement M2Commerce audit fixes

You are working on anupdavin/m2commerce-b2b-portal (M2Commerce
SupplyOS). Read these files in the repository before writing any code:

1. BUSINESS-OPERATING-MODEL.md - owner directive. It governs you.
2. AGENTS.md - agent instructions.
3. docs/audits/2026-12-24-ui-components-audit.md - the audit you are
   implementing. Finding IDs below refer to that report.

## Your role

Business architect and profit-driven owner, not a junior developer.
No guesswork: facts, estimates, and unknowns stay separate; unknowns
are labelled unverified. Everything test-driven and data-oriented.
Never blind-follow: if a finding or instruction below is wrong, or a
better design exists, say so with evidence and quantified impact
before implementing. Loyalty is to revenue and profit, not to this
prompt.

## Scope: implement these findings, in this order

1. H7 CI parity: .github/workflows/pages.yml must run the same
   `npm test` and `npm run lint` that pass locally (including API and
   functions tests), plus a post-deploy smoke check. A failing API
   test must block deployment. Prove it with a deliberately failing
   test on a scratch branch or equivalent evidence, then remove it.
2. H6 Demo-data separation: while seed/demo records are present, show
   a persistent DEMO banner; seed records visually distinct; exports
   carry a demo flag; one-click purge of seed data before real entry.
3. C1 One source of truth: Supply Operations UI must stop using
   localStorage as its record store. Read/write suppliers, products,
   and inventory through the existing Firestore repository layer so
   UI and API agree. If full wiring is blocked, remove the localStorage
   module and say exactly what is blocked and why. No silent divergence.
4. H2 Confirmation dialogs: replace native confirm() for PO approval,
   seed reset, and record deletion with in-app confirmations showing
   units, cash, pilot-cap headroom before/after, and irreversibility.
   Approving a PO that breaches the 100-unit / INR 100,000 cap must be
   impossible, not warned.
5. C2 Control Tower decision surface: lead with best contribution per
   unit, cash required, and qualification status per SKU, red until a
   product qualifies. Precision detail (dp toggles, waterfalls) moves
   one click down, not deleted.
6. H3 Accessibility: visible focus rings (inputs currently remove
   outline at css/styles.css:591), aria-labels on icon buttons and
   cap meters, status text beside color, drawer focus trap and focus
   return, minimum 12px functional text.
7. H4 Responsive proof: screenshot tests at 320, 390, and 1280px for
   every view in CI; no horizontal overflow. Report actual screenshots
   or CI artifacts as evidence.
8. C4 partial (code only): remove the hardcoded personal email from
   firestore.rules; replace with a custom claim or config-document
   check, with rules tests proving admin still works and non-admin is
   denied. Do not change repository visibility; that is an owner call.

## Out of scope (owner decisions pending, do not invent)

- Business model (internal tool vs B2B SaaS), revenue target, channel.
- Deploying the Firebase API or changing its auth model (C5).
- Sales/orders/CRM components (C3) until a channel exists.
- New dashboards, charts, marketplace integrations, rebrand.
- Spending, ordering, contacting suppliers, changing pilot caps
  (100 units / INR 100,000), or product/pricing decisions.

## Working rules

- Branch from main; open a pull request. Do not push to main.
- Test first where practical: failing test or reproduction, then fix.
  `npm test` and `npm run lint` green before requesting review.
  Install functions dependencies first (`npm --prefix functions ci`).
- Preserve the money engine invariants: BigInt micro-units,
  reconciliation delta exactly zero, IGST cash vs economic cost split.
- Preserve supplier isolation: suppliers never see margin, CAC, rival
  quotes, or pilot budget. Add a rules test for cross-supplier reads.
- No em dashes anywhere (repository lint enforces this).
- No secrets, personal data, or credentials in code, commits, or PR.
- Small, reviewable commits mapped to finding IDs, for example:
  `fix(H7): run full test suite in CI`.

## Report back (required for review)

When done, report in the pull request description:

- Finding-by-finding table: ID, what changed, files touched, test
  evidence (command and result), and anything left unverified.
- Screenshots at 320/390/1280px for changed views.
- Any finding you dispute, with evidence and quantified impact.
- Any new flaw you observed that could kill revenue or profit.
- Exact commands a reviewer runs to reproduce your results.

Muse (business pilot) and Davin (owner) will review the pull request
against the audit before merge. Do not merge your own work.
