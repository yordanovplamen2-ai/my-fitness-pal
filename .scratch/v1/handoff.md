# Handoff: finish the v1 tickets

You are the main agent. Take the open tickets in `.scratch/v1/issues/` to `done`, one at a time, each through its own subagent. You coordinate; you don't write code.

Read first: `AGENTS.md`, `docs/agents/issue-tracker.md` and `.scratch/v1/spec.md`.

## Main loop

1. Update `main`. Pick the lowest-numbered ticket that isn't `done` and whose blockers are merged. Never run two at once.
2. Check "Needs the user" below. If something is missing, ask for it, and take the next ticket that isn't blocked.
3. Start one general-purpose subagent with the ticket's path and the text of "Subagent steps". Wait for it to finish.
4. Confirm its report yourself: the pull request is merged, the run on `main` passed, and the ticket's status is right.
5. Tell the user in two or three lines what was merged and what they have to do, then go to 1.

Continue without asking between tickets. Stop when every ticket is done, when all remaining ones wait for the user, or when "Stop and report" applies.

Ticket 03 is first. Its branch, `feature/test-site`, already exists with commits that aren't pushed. Use it.

## Subagent steps

1. **Branch.** Create `feature/<ticket-slug>` from an up-to-date `main`.
2. **Implement.** The implement skill can't be called with the Skill tool. Read and follow `~/.claude/plugins/cache/claude-plugins-official/mattpocock-skills/*/skills/engineering/implement/SKILL.md`, but skip its code-review step, because step 3 covers it. Commit locally.
3. **Review.** Call the `review` skill with base `main`. It runs three reviewers: bugs and security, standards, and spec. If you can't start subagents, stop and say so: the main agent then runs the review and sends you the findings.
4. **Fix** every confirmed finding. If you reject one, say why in your report. Review again after a large fix.
5. **Check.** Lint, type check and build pass locally, and so do the tests that you added or changed, or believe are necessary. The pull request's check runs the full suite. Then call the `verify` skill, and fix what it shows.
6. **Ticket.** Tick the criteria that are met, and record manual checks under `## Comments`. Set the status to `done`, or to `ready-for-human` when only a check by the user is left.
7. **Pull request.** Commit, push, and open a pull request into `main` with `gh pr create`. Keep the description short.
8. **Wait for the check** with `gh pr checks <number> --watch`. If it fails, read the log, fix the cause, and push again. Never skip, weaken or delete a test to make it pass.
9. **Merge** when the check has passed and no finding is open. Run this on its own, because a hook blocks any other form:
   `gh pr merge <number> -R yordanovplamen2-ai/my-fitness-pal --rebase --match-head-commit <full sha>`
10. **After the merge**, wait for the run on `main`. From ticket 03 on, that includes the deploy, and the `verify` skill then runs against the test site. If either fails, fix it with a new pull request before you finish.
11. **Report** in under 200 words: the pull request, what was built, findings rejected and why, and what the user has to do.

## Rules

- Merge only pull requests opened for these tickets, and only into `main`.
- Never deploy to the live site, merge into `release`, or tag a version. The user does that.
- Don't change rulesets, repo settings or anything in `~/.claude`, unless the ticket asks for it and the user has agreed.
- Never print or commit secrets. The repo is public. `.env.local` holds the connection to the Neon test database.
- Stay on the free plans. Never upgrade or add a payment method.
- No AI attribution in commits or pull requests.
- Automated tests never use Neon, Google, USDA or Open Food Facts.

## Needs the user

Ask early, one question at a time. Build what you can with fakes while you wait.

| Ticket | Needed |
| --- | --- |
| 04 | Agreement to create the live Neon project, the `release` branch and its ruleset. The user runs the first live deploy. |
| 05 | Google sign-in credentials, added as repo secrets |
| 16 | A USDA API key, added as a repo secret |
| 19, 36 | Checks on a real Android phone and iPhone |
| 35 | The contact address to publish |
| 37 | Everything: the user releases v1.0 |

When only the user's check is left, merge the code, set the ticket to `ready-for-human`, and treat it as unblocking other tickets. Ticket 37 still waits for all of them.

## Stop and report

- The check still fails after three different fixes.
- The run or deploy on `main` is broken and can't be fixed with a pull request.
- A ticket contradicts the spec or an ADR, or needs a decision that neither covers.
- Something would cost money, or could delete data that isn't test data.
- A permission is denied. Don't look for a way around it.

## Suggested skills

`review`, `verify`, `mattpocock-skills:tdd`, `mattpocock-skills:diagnosing-bugs`, `neon:neon-postgres`
