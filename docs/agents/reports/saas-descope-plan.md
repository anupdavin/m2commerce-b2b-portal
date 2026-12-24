# De-scope Plan: Remove SaaS Surfaces, Focus on Trading

Date: 2026-12-24. Decision: trading first, SupplyOS internal, not SaaS
(see docs/decisions/2026-12-24-business-model-and-targets.md).
Owner instruction: update roadmap and portal accordingly, pass to
agents, remove SaaS components, focus on the real business.

## Critique before deletion

Deleting everything B2B-shaped in one pass would be blind obedience,
not business judgment:

- Auth and role checks protect internal cost and supplier data. Keep
  sign-in and an owner/admin gate even though there are no tenants.
- Supplier isolation logic is the seed of a future quote-intake flow.
  Removing the UI surface is right; deleting tested rules logic now
  destroys option value for zero revenue gain.
- Gemini is already working audit fixes (issue #1) touching these
  components. Parallel deletion creates merge conflicts and wasted
  work. Sequence: Gemini PR reviewed first, de-scope PR second.
- The repository name contains b2b-portal. Renaming breaks links,
  Pages URL, and agent references. Rename only with a redirect plan,
  or keep the name as a historical artifact. Name is not the business.

## Remove or hide from the product surface (de-scope PR)

1. Supplier View preview: role switch, supplier picker, supplier
   portal views (renderSupplierPortal), supplier nav.
2. Access Control admin UI (renderAccessControl) beyond a minimal
   owner-only user list, if needed at all.
3. API and integrations page in Supply Operations; public OpenAPI
   promotion in README. API code stays undeployed and unadvertised
   until an internal integration needs it.
4. B2B branding: title, meta description, brand subtitles, README
   headline. Replace with internal trading language: M2Commerce
   SupplyOS, internal procurement and unit-economics ledger.
5. Buyer Admin / Buyer Analyst role theatre in copy. Roles collapse
   to owner and helper, or owner only, in UI language.

## Keep (real business instruments)

- Control Tower with cap guard, contribution, qualification status.
- Suppliers directory, SKU catalog and cost studio, RFQ compare with
  EN/ZH briefs, purchase orders, audit ledger, inventory.
- Money engine invariants and tests; Firestore rules protecting data;
  supplier-margin suppression in any exported or shared view.
- Demo-data separation, confirmation dialogs, accessibility, CI
  parity from the audit (issue #1).

## Roadmap updates (agent task, separate issue)

1. roadmapGoal: outcome ownerConfirmed true with trading-first text;
   launchDefinition replaced by staged targets (30-day qualification,
   60-day pilot sell-through, scale target from measured data);
   targetDate replaced by Stage A date; budget and hard gates kept.
2. Remove or park the separate B2B arrangements section; mark SaaS
   productization as a conditional future branch with its review
   trigger (two positive pilot cycles plus three external sellers).
3. Stage status honesty: current stage, PAN-Aadhaar, name clearance
   unchanged unless evidence changes. No fake completion.
4. Preserve permanent task IDs and structural tests; update tests
   with the content, run full suite, verify live Pages deployment.

## Acceptance tests

- No Supplier View, Access Control, or API page reachable in UI nav.
- No B2B or SaaS claim in title, meta, README headline, or auth copy.
- npm test and npm run lint green; screenshot tests pass.
- Internal flows unchanged: qualify SKU, compare RFQ, approve PO
  within cap, export with demo flag.
- Roadmap goal shows staged targets; structural and browser tests
  green; live deployment verified, not assumed.
