# Owner setup and readback

Target: `Johnson-Dev-Agent-Management/viture-liquid-custom-apps` (GitHub repository ID `1486568032`). Use the organization repository. Joshbomb75 administers it and reviews the work. codexcodemachine implements changes on topic branches. On December 7, 2026, read-only GitHub lookups reported admin and write respectively. These files describe proposed settings. A merged workflow, CODEOWNERS file or instruction file alone cannot enforce them.

## First PR

The owner seeded `main` with a README at `34c034c6b26f5f7d821af3fa47a2fcaccfb2ab3f`. For the initial bootstrap, Josh reviews the draft's exact latest commit, inspects the workflow before running PR code, waits for both native jobs and the aggregate check, resolves comments, then approves and squash-merges after the PR is ready. This first review is manual because the base branch lacks CODEOWNERS. Keep owner credentials outside the build and agent session. After the first merge, check the push run on `main` to register the check and enable the following controls in an owner administration context.

## Proposed GitHub settings

1. **Settings → General**. Enable squash merging only. Disable merge commits, rebase merging and auto-merge. Delete merged head branches. Keep deployment, publishing and release credentials out of Actions.
2. **Actions → General**. Set the default workflow token to read-only. Disable workflow creation/approval of PRs using the Actions token. Keep fork PR tokens read-only and secrets unavailable. Review external-contributor workflow changes before allowing runs. Under code security enable vulnerability alerts, secret scanning and push protection where available.
3. **Rules → Rulesets**. Create an **active branch ruleset** targeting exactly `refs/heads/main`. Keep its bypass list **empty**, including admins. Require a PR, one approval, a code-owner review, dismissal of stale approvals, approval after the latest reviewable push, and all conversations resolved. Require linear history, block deletion and force pushes, and allow only squash. Require up-to-date `repository-checks` and select GitHub Actions as its expected source (app ID `15368`). Require the check on creation as well. The aggregate runs even when a matrix leg fails or is cancelled.
4. **Branches → Classic branch protection**, exact pattern `main`. Enable **Restrict who can push to matching branches** and allow only `Joshbomb75` with no team or app entries. Enable **Do not allow bypassing the above settings**. Leave force pushes/deletions off. Keep the reviews and required check in the separate no-bypass ruleset. This matches the QuestOS PR #5 design and lets the allowed owner do an ordinary reviewed merge. It relies on the organization’s protected-branch push restrictions.
5. **Rules → Rulesets**. Add a separate active **tag** ruleset for all tags. Restrict creation, updates and deletions, block force pushes, and allow only repository administrators to bypass this tag rule. Do not add this exception to the branch review ruleset. Audit who actually holds admin and which installed apps have write or admin access.
6. Confirm `.github/CODEOWNERS` on `main` contains `* @Joshbomb75` with no syntax error. The PR author cannot approve their own PR. Keep the implementation PR and its latest reviewable push under the bot so Josh can review it. Only Josh performs merges and release actions under the project workflow.

## Read back in the owner's GitHub CLI

Run these **GET** requests after setup. The owner should use a separate admin session and inspect the responses locally. No token values or credential files belong in the project.

```sh
gh api user --jq .login
gh api repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps --jq '{id,full_name,default_branch,allow_squash_merge,allow_rebase_merge,allow_merge_commit,allow_auto_merge,delete_branch_on_merge,security_and_analysis}'
gh api repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/actions/permissions/workflow
gh api repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/collaborators/Joshbomb75/permission --jq .permission
gh api repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/collaborators/codexcodemachine/permission --jq .permission
gh api 'repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/rulesets?includes_parents=true'
gh api repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/rules/branches/main
gh api repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/branches/main/protection
gh api repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/commits/main/check-runs --jq '.check_runs[] | [.name,.app.id,.conclusion]'
```

For each branch/tag ruleset ID returned, open its detail in Settings or GET `repos/Johnson-Dev-Agent-Management/viture-liquid-custom-apps/rulesets/ID`. Compare target, includes/excludes, enforcement, bypass actors, every review flag, check source and strictness against the plan above. Compare classic `restrictions.users`, `teams`, `apps` and `enforce_admins.enabled` with step 4. Inspect inherited and overlapping rules too. Verify the check came from current main and succeeded. Open a subsequent bot-authored PR and confirm GitHub requests Josh, blocks merging before his latest approval and CI, and offers him the normal squash merge afterward. A missing setting, inaccessible API or skipped run leaves the corresponding control unverified.

## Permission boundary

Classic named push restrictions apply on eligible organization repositories. Personally owned repositories give collaborators write access and lack that classic organization push allowlist. The project’s target is organization-owned. The no-bypass review rule still matters because administrators can manage policy and classic restrictions have admin exceptions.

A write-role bot can have rights over releases on existing tags even with tag creation restricted. For enforceable separation from all upstream content writes, Josh can separately choose public read access for the bot, remove upstream write grants including team/app paths, and allow bot-authored branches in a fork with PRs back to this repository. Recheck effective permissions, installed apps and tokens before treating that boundary as established. Keep routine merges and releases human-operated in either model. Nothing here creates a fork or changes grants.

References: [QuestOS setup](https://github.com/Johnson-Dev-Agent-Management/questos/blob/2e3261633c22e77c8d3487f2192ab523467f5b55/docs/repository-setup.md), [policy](https://github.com/Johnson-Dev-Agent-Management/questos/blob/2e3261633c22e77c8d3487f2192ab523467f5b55/.github/repository-policy.json), [owner update design in PR #5](https://github.com/Johnson-Dev-Agent-Management/questos/pull/5), [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), [personal repository roles](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository).
