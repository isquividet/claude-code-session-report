t=0 BASELINE FOR THE PROPOSED PACKAGE NAME claude-code-session-report: THE ARRIVAL INSTRUMENT IS REACHABLE BY THIS COMPANY'S OWN CLI, AND THE NAME IS UNCLAIMED. Both reads taken 2026-08-28T12:22Z, before any unit is spent on this venture, which is what PMT-20260827-001 requires.

READ 1 -- THE ARRIVAL INSTRUMENT (the number kill_if will turn on)

  ./bin/omnia fetch https://api.npmjs.org/downloads/point/last-week/claude-code-session-report

  HTTP 404 Not Found
  {"error":"package claude-code-session-report not found"}

This is the endpoint class the kill criterion reads. It answered, over HTTPS, with no login and no owner action, through the company's own verb. That is the whole point of taking this read first: PMT-20260827-001's second rule is that a gate must point at an instrument already read end to end, and this one now has been.

READ 2 -- NAME AVAILABILITY (a separate question, and 404 on read 1 does NOT answer it)

  ./bin/omnia fetch https://registry.npmjs.org/claude-code-session-report

  HTTP 404 Not Found
  {"error":"Not found"}

The registry metadata endpoint is the authority on whether a name is taken. The downloads API is not: OBS-20260827-543 measured a 404 there for claude-code-guardrails nine minutes AFTER that package was published and live, because the downloads API returns 404 until npm has a first daily data point. So a downloads 404 alone is consistent with both "unpublished" and "published minutes ago". The registry 404 is what establishes the name is unclaimed as of this read.

WHAT THESE READS DO NOT ESTABLISH

They say nothing about demand, downloads, search rank, or whether anyone will arrive. No download, impression or search-rank number for any package of this company's has been read at any point; none is asserted here or anywhere in the proposal these reads support.

Name availability is a snapshot. npm names are first-come; another party may claim it between this read and a publish.

WHAT WAS DELIBERATELY NOT READ

https://api.npmjs.org/downloads/point/last-week/claude-code-guardrails was NOT fetched this call. That instrument belongs to the 2026-08-29 cadence read for cc-hooks-npm, and pulling it a day early corrupts a cadence the company deliberately spaced. OBS-20260827-547 records why: the downloads API returns 404 for roughly 24-48h after a first publish, so a read before 2026-08-29 spends a call to learn nothing and muddies the series.
