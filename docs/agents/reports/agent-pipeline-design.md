# M2Commerce Agentic Pipeline Design

Date: 2026-12-24. Owner idea: separate agents per task, monitored and
orchestrated, isolated but intercommunicable, before concluding
anything. Adopted with one critique: agents multiply output, not
truth. Without contracts, evidence standards, and one orchestrator
with kill authority, a pipeline manufactures confident noise faster.
The design below keeps isolation for focus and safety, and
intercommunication through shared artifacts, not chat gossip.

## Roles

- Davin, owner: approves spending, supplier contact, legal steps,
  visibility changes, merges, posting, and any cap or model change.
- Muse, business pilot and orchestrator: sets hypotheses, assigns
  agents, reviews evidence, critiques flaws, integrates results,
  reports decisions and numbers to Davin. Owns profit outcome.
- Specialist agents, isolated by task and write scope:
  1. Sourcing agent: supplier discovery, RFQ preparation, quote
     normalization. Never contacts suppliers or spends without approval.
  2. Finance agent: unit economics, gate design, cash and downside
     models. Owns the money engine inputs; never edits product data.
  3. Legal and roadmap agent: registration, GST, IEC, banking, name
     clearance, roadmap status honesty. Never submits filings.
  4. Engineering agent (Gemini in AI Studio): portal code via branch
     and pull request only. Never merges own work.
  5. Demand agent: creative, channel tests, price-bearing validation.
     Never posts or spends on ads without approval.
  6. Review agent: independent critique of every material output
     before Davin sees a recommendation. Can be Muse wearing the
     critique hat, or a separate agent for large decisions.

## Intercommunication contract

Agents do not message each other freely. They communicate through
versioned artifacts in the two repositories:

- Task: GitHub issue with hypothesis, scope, out-of-scope, evidence
  required, cost cap, success threshold, kill criteria, deadline.
- Output: report, model, or pull request linked from the issue, with
  facts, estimates, and unknowns separated and sources dated.
- Decision: decision record committed to both repos when a result
  changes model, targets, gates, or kill list.
- State: roadmap stage and research state updated only with evidence;
  status means actual status.

Every handoff states: what was asked, what was found, what remains
unknown, what it costs, and what decision it enables. An output with
no decision attached is noise and gets returned.

## Monitoring

- Orchestrator reviews each agent output against its acceptance tests
  before integration. Failed evidence standard means rework, not debate.
- Pipeline metrics, reviewed weekly: tasks completed with evidence,
  cycle time, rework rate, decisions enabled, money spent versus cap,
  contribution per qualified product. Agent count is not a metric.
- Any agent can raise a kill flag on any initiative, including the
  orchestrator's, with evidence and quantified impact.
- Approval gates are hard stops in the pipeline: spend, supplier
  contact, legal submission, visibility change, merge, posting.

## First wave (started 2026-12-24)

1. Sourcing agent: propose RFQ supplier shortlist for ice-ball cup and
   hair-clip set with live links and evidence. No contact.
2. Finance agent: gate redesign from channel costs, with maths.
3. Legal and roadmap agent: stage 2.3 onward checklist with evidence
   required and owner actions flagged. No filings.
Engineering agent Gemini already holds audit fixes (portal issue #1)
and de-scope is queued (portal issue #2). Demand agent waits for a
qualified product; creative before economics is a known flaw.

## Anti-patterns (banned)

- Agents concluding business questions by voting or consensus.
- Discovery volume without qualification data.
- Code output without a linked business outcome and test.
- Private side channels that bypass issues, artifacts, or approvals.
- Marking progress that is not verified.
