---
name: move-pages-to-cdp
description: Move pages from the .NET epr-calculator-frontend to this Node frontend with strict parity. Use for the "CDP FE - Move ... to CDP" tickets under ECV-936 (e.g. ECV-937, ECV-938), or whenever asked to port, migrate or match a .NET page here.
---

# Move pages to CDP

The team's developer guides are the source of truth for this skill. They live in `engineering-rules/` in the private repo [epr-manage-liabilities-documentation](https://github.com/DEFRA/epr-manage-liabilities-documentation).

1. **Get the guides from `main`.** If you already have a clone of the repo, `git pull` on `main`. If not, clone it with `gh repo clone DEFRA/epr-manage-liabilities-documentation`. If you can't get access, stop and tell the developer; don't fall back to memory.
2. **Check for changes in progress.** Run `gh pr list -R DEFRA/epr-manage-liabilities-documentation --state open` and look for PRs that change `engineering-rules/` or `AGENTS.md`. If there are any, tell the developer what they change, and ask whether to follow `main` or the PR's branch.
3. **Read the guides in full.** Read `AGENTS.md` and everything in `engineering-rules/`, once per session. They get updated and moved, so don't rely on an earlier reading.
4. **Follow the checklist** in `engineering-rules/moving-pages-to-cdp.md`. Copy it into `docs/local/<ticket>-checklist.md`, tick items off as you go, and stop at every ⏸ for the developer's review.
5. **Fix the guides, not this skill.** If something in the guides is wrong, missing or out of date, say so, and propose a change to them when the checklist asks. This skill should stay a pointer.
