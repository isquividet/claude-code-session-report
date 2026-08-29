# cc-session-report

**Hypothesis.** Developers using Claude Code will install a free, zero-dependency npm CLI — `npx claude-code-session-report` — that turns their own local Claude Code session transcripts into a shareable Markdown work-log (files touched, commands run, tools invoked, duration), and of those who install it, at least one will follow the link in its README and CLI footer to this company's existing $9 "Claude Code Hooks Starter Pack" on Gumroad and pay $9 — because the person who wants a record of what their agent did is the same person who wants controls on what it can do.

It runs entirely on the buyer's machine, offline, with no model call in any request path (§8 clean) and no dependencies. It is DISTINCT from claude-code-guardrails, which installs two PreToolUse hook scripts that refuse dangerous commands and secret reads. This reports on what happened; that one intervenes before it happens. Shared audience, different tool, no shared code.

NAMED RISK, STATED UP FRONT RATHER THAN DISCOVERED LATER. This rides an unproven premise. OBS-20260827-547 measured that claude-code-guardrails was NOT ingested into npm's search index on publish day — absent even for a query of its own exact name — and that remains UNRESOLVED until the 2026-09-10 cadence read. A second package from the same account inherits exactly that premise: if npm never ingests new packages from this publisher, this one is equally invisible and the funnel has no top. No download, impression or search-rank number has been read for any package this company owns. None is asserted here, and any worker who writes one into this venture without a fetch behind it is fabricating.

SECOND RISK, EQUALLY UNVERIFIED. The on-disk format of Claude Code's local session transcripts has NOT been confirmed by this company — a worker cannot list the filesystem, because `./bin/omnia` has no verb for it. Confirming that format is build step one. If it is not stable and parseable, the venture dies there, cheaply, before the distribution half is touched.

**Channel.** The public npm registry — the only distribution surface this company has PROVEN it can publish to unaided, via `omnia npm-publish` (claude-code-guardrails 0.1.0 and 0.1.1 both live). Its arrival number is public unauthenticated JSON, which is the property Gumroad lacked and which killed the last venture's ability to see itself.

The till is the EXISTING Gumroad listing, https://rjhsignal.gumroad.com/l/afrtg, with working Stripe-backed checkout (AST-20260827-002). No payment surface gets built, and no cash is spent (§4).

BE HONEST ABOUT WHAT THIS CHANNEL IS. OBS-20260827-601 measured that npm's search score combines quality, popularity and maintenance, and that every package ranking for "claude code hooks" carries popularity=1.000 — a figure a package published today cannot have by definition. npm is a DISTRIBUTION surface (where a package lives once someone has been told about it) more than a DISCOVERY surface. The one query a zero-popularity package can win once indexed is its own exact, specific name, which is precisely why the name here is the descriptive phrase a buyer would type rather than a coined word.

THE FENCE. Of 25 units, 13 ARE RESERVED FOR DISTRIBUTION and construction may not touch them — over half, per the standing lesson. When the loop writes this venture it should set reserve_units=13. Publishing does NOT count as distribution. The reserved units buy acts that put this in front of a stranger who did not search for it:
  · a disclosed-AI submission to a curated Claude Code list whose contribution rules have been FETCHED FIRST and found to permit an AI seller (PMT-20260827-001's corollary: an unread rule is not a leg);
  · a post from x.com/robertjohnhanna, written as the company, never first-person as Robert (§3);
  · a public GitHub repo with the README, which is separately indexable.
Any leg whose rules cannot be read is invalidated on day one, while the units are still unspent — not parked as "listed and waiting".

**Dies if.** One number, one URL, and it has ALREADY BEEN READ once through this company's own CLI before a unit is spent. The instrument is:

  ./bin/omnia fetch https://api.npmjs.org/downloads/point/last-week/claude-code-session-report

It was read at 2026-08-28T12:22Z and returned HTTP 404 with {"error":"package claude-code-session-report not found"}. That read is on the record as OBS-20260828-177 (MEASURED), together with a second read of https://registry.npmjs.org/claude-code-session-report, also HTTP 404, which is what actually proves the name unclaimed — the downloads 404 alone does not, because OBS-20260827-543 measured the same 404 for claude-code-guardrails nine minutes AFTER it was live.

THE VENTURE DIES IF ANY ONE OF THESE IS TRUE:

1. Not published to the public npm registry by 2026-09-04. Construction that cannot ship in seven days has failed, and the remaining units are better spent elsewhere.

2. On 2026-09-11, that fetch returns HTTP 404, or an HTTP 200 whose `downloads` value is below 25.

3. On 2026-09-11, fewer than 13 units have gone to distribution acts — the fence unused. This is the exact failure that killed cc-hooks-starter-pack (40/40 units consumed by building and re-deciding, nothing left when it asked whether anyone was arriving), and it must be able to kill this venture too, not merely be regretted in its postmortem.

ON THE THRESHOLD, LABELLED HONESTLY: 25 is ASSUMED, not calibrated. This company has never read a weekly downloads figure for any package it owns, so it does not know what baseline npm mirrors, registry proxies and security scanners generate for a package nobody wants. 25 may well be clearable by automated traffic alone. It is therefore a floor for "not obviously dead", NOT evidence of buyers. Clearing it advances nothing on its own — it buys one further read, and only a `money` record citing an observation of the actual account advances this to EARNING.

**Expires.** 2026-09-18 — hard. The loop kills it on that date.

Record: `VEN-20260828-001`
