<!--
Sync Impact Report
- Version change: 1.0.0 -> 2.0.0 (ADR 0003, pending human approval of the pull request)
- Redefined principle III: the site publishes a signed engine, it no longer owns one
- Redefined constraints: the site is a showcase, an account service, a collector and a reference;
  the Solo Draft Coach milestone leaves this repository
- Amended principles: II and V drop drafting examples
- Follow-up TODOs: none
-->

# DraftMaster Constitution

## Core Principles

### I. Specification Before Implementation

Every product change MUST begin with a GitHub Issue linked to its Spec Kit artifacts. A feature
MUST complete `specify`, `clarify`, `plan`, `checklist`, `tasks`, and `analyze` before
implementation starts. Requirements MUST describe observable behavior and acceptance criteria;
technical choices belong in the plan. When artifacts disagree, work stops and the conflict is
fixed at its source before code changes continue.

### II. Risk-Based Test-First

Domain rules, accounts, uploads, card data rules, and bug fixes MUST start with an automated test
that fails for the intended reason. Critical user journeys MUST have integration
or end-to-end scenarios defined before implementation. Visual work MUST include documented mobile
and desktop verification plus behavioral tests where practical. Coverage percentages are signals,
not targets; every critical invariant, boundary, and regression MUST be covered.

### III. Auditable Reference and Archives

DraftMaster is the reference for cubes and cards. Every card fact, power score and archetype MUST
keep its source, method and version, and MUST be reproducible from versioned data. The scoring
engine it distributes MUST be signed, and CI MUST refuse a packet that fails its signature or its
contract. The site MUST NOT score a deck or a pick itself. An archived draft is immutable and keeps
the score and engine version it was recorded with.

### IV. Human-Governed AI Delivery

Functional work MUST occur on a dedicated branch and enter `main` through a pull request linked to
its Issue and specification. The agent MUST report important decisions, trade-offs, tests, and known
limitations. Required CI checks and a Standards + Spec review MUST pass. A human MUST approve the
pull request; an agent MUST NOT merge its own functional change without an explicit instruction.

### V. User Quality

Critical flows MUST work on a 360 px-wide mobile viewport and remain keyboard-operable on desktop.
Meaning MUST NOT rely on color alone, controls MUST have accessible names, and content MUST meet
the project's contrast standard. Each feature plan MUST define measurable accessibility, responsiveness, and
performance acceptance criteria appropriate to its risk.

## Product and Quality Constraints

- The site showcases the cubes, holds the accounts, collects what players choose to send, and serves
  the card and cube reference. Drafting, playing and coaching belong to Veillée.
- Addresses used by installed applications MUST keep their contract or gain a new version.
- Player data is private by default and leaves an account only at its owner's request.
- Lighthouse CI MUST run three mobile-profile measurements on representative critical routes.
  The median Performance score MUST be at least 80, with 90 as the normal target. Accessibility
  MUST be at least 95 and Best Practices at least 90. SEO is informational.
- Performance optimization beyond the agreed budgets is optional; accessibility and functional
  correctness remain blocking.
- Secrets MUST remain outside version control. Generated data MUST retain its source, license,
  generation method, and version.

## Delivery Workflow and Gates

1. Qualify the GitHub Issue and mark it `ready-for-agent` only when its scope and acceptance
   criteria support autonomous work.
2. Create a feature branch and complete the Spec Kit quality path. Custom checklists are owned by
   the human reviewer and MUST NOT be self-approved by the implementation agent.
3. Implement in red-green-refactor slices for domain behavior and reproducible regressions.
4. Open a pull request containing linked artifacts, test evidence, visual evidence when relevant,
   and an explicit account of remaining risk.
5. Required gates MUST pass: formatting/linting, static analysis/types, unit tests, integration
   tests, affected end-to-end journeys, secret and dependency checks, Spec Kit analysis, and visual
   QA where applicable.
6. A red required gate blocks merge. Any exception requires a documented constitution amendment;
   silent waivers are forbidden.
7. After implementation, `converge` MUST compare code with the approved artifacts. Remaining work
   returns to `tasks.md` instead of being declared complete.

## Governance

This constitution supersedes conflicting repository practices and the archived legacy constitution.
Amendments require a dedicated pull request explaining the trade-off, migration impact, and semantic
version change. MAJOR versions remove or redefine a governing promise, MINOR versions add or
materially expand one, and PATCH versions clarify wording without changing obligations.

Every specification, plan, task set, review, and pull request MUST demonstrate compliance. Reviewers
MUST reject unjustified complexity, unauditable scoring, untested critical behavior, mixed engine
versions, or undocumented quality-gate exceptions. Operational guidance lives in `AGENTS.md`, domain
language in `CONTEXT.md`, and durable architectural trade-offs in `docs/adr/`.

**Version**: 2.0.0 | **Ratified**: 2026-09-01 | **Last Amended**: 2026-12-31
