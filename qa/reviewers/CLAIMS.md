# Reviewer file claims — claim BEFORE editing, one line per file

Format: `area | file | what you're changing | time HKT`. Check this file + `git diff --stat`
+ file mtimes before editing; build/recon swarms are editing concurrently. Small targeted
edits only; if a file is hot (mtime <2 min or claimed), wait or fix around it and note it.

| area | file | change | time |
|---|---|---|---|
| coordinator | qa/reviewers/harness.mjs | shared Playwright-style harness (puppeteer-core) | 02:20 |
| coordinator | .gitignore | unignore qa/reviewers screenshots | 02:25 |
