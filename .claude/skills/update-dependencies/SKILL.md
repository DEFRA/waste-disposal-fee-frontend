---
name: update-dependencies
description: Combine Dependabot's open pull requests into one branch and one pull request, check it and get it ready for review. Use when asked to handle, combine or merge Dependabot PRs, or to update this repo's dependencies.
---

# Update dependencies

Every merge to `main` is a CDP release, so Dependabot's pull requests are combined into one branch and released together, not merged one by one.

There are no journey tests yet, so the unit tests alone aren't enough to trust an update. This skill adds its own smoke test, [smoke.mjs](smoke.mjs), which visits every page it can reach in the app. Once journey tests exist, run those instead.

Stop at every ⏸ and wait for the developer.

## Before you start

The team's developer practices are in `engineering-rules/` in the private repo [epr-manage-liabilities-documentation](https://github.com/DEFRA/epr-manage-liabilities-documentation), and they take precedence over this skill. Read them from `main`, once per session, and check that repo's open pull requests for changes to them. If you can't get access, stop and tell the developer.

## 1. Combine the updates

- Look at Dependabot's open pull requests, and at any other open pull request that touches the same files. Branch from an up-to-date `main`.
- Apply every update to the branch. Follow the repo's npm settings in `.npmrc`.
- Read the release notes of major updates and check their peer dependencies. Leave out anything that can't go in yet, and tell Dependabot to ignore its major updates with a one-line reason in `.github/dependabot.yml`.
- Run `npm audit fix` (never `--force`). For anything left, say what pulls it in and whether it reaches production. Don't add `overrides` without asking.

## 2. Check it

- Run the same checks as the pull request workflow.
- Run the smoke test against a local API with real data. The developer starts everything; check what's already running, then tell them which Docker containers need starting or building, ask whether they want to run the API with `dotnet` or in Docker, and wait. Copy `smoke.mjs` to your scratchpad, never into the repo, install Playwright there, and run it with `BASE_URL` set to the frontend. The developer signs in the first time; the script keeps the sign-in between runs, so pass `--sign-out` only on the last run.
- Anything in `result.json` that isn't a working page needs explaining. Compare with `main` only when something looks wrong, to see whether the update caused it.
- The smoke test can't reach pages behind a posted form, such as uploads. Say whether those need checking by hand.

## 3. ⏸ Review

Give the developer a short overview: what was updated, what was left out and why, what `npm audit` still reports, and what the checks found. Suggest a commit for the dependencies, one for workflow changes, and one for any change to Dependabot's config. The developer commits, or tells you to.

## 4. ⏸ Pull request

Don't list Dependabot's pull requests in the description; once the updates reach `main`, Dependabot closes its own. Close any it leaves open by hand.
