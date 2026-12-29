# YuShi Bot (Microsoft Teams)

Send a public GitHub pull request URL to YuShi in a private chat, or mention YuShi with one PR link in a group chat or channel. The bot acknowledges the request, reviews the diff asynchronously, and replies to the conversation. It never approves a PR or posts to GitHub. Review results are suggestions for a human reviewer.

## Local development

From the repository root, install the locked dependencies with Bun 1.4.2:

```sh
bun install --frozen-lockfile
bun test apps/bot packages/review packages/github
```

Create a Teams app registration in a tenant that permits custom app installation. Keep credentials outside version control. See Microsoft's [Teams SDK quickstart](https://learn.microsoft.com/en-us/microsoftteams/platform/teams-sdk/get-started/quickstart-register) and [CLI reference](https://learn.microsoft.com/en-us/microsoftteams/platform/reference/teams-developer-cli/app). You will need Node.js (22.12+ supported by the pinned SDK; current CLI may require a newer version) for the Teams CLI, and a reachable HTTPS messaging endpoint.

1. For local development, use an HTTPS dev tunnel to port 3978, or deploy the runtime behind HTTPS. Teams must be able to send requests to `https://<your-host>/api/messages`. Do not disable SDK request authentication.
2. Create the app with the Microsoft Teams developer CLI (or the Teams Developer Portal). From the repository root, after signing in to the CLI:
   ```sh
   teams app create --name "YuShi" --messaging-mode http --endpoint "https://<your-host>/api/messages" --env .env
   ```
   Keep the personal/team/group chat scopes. If the CLI generated credentials in another location, copy the values into the repository root `.env` locally; never paste them into a PR or chat. If using the Developer Portal, register the messaging endpoint with the Bot and add the Bot capability to the app manifest using the same scopes. No all-chat read permissions are needed.
3. Set `DEEPSEEK_API_KEY` in `.env` and verify that `CLIENT_ID`, `CLIENT_SECRET` and `TENANT_ID` are present. `PORT` is optional (defaults to 3978).
4. Start the bot:
   ```sh
   bun run dev:bot
   ```
5. Install the registered Teams app in your test tenant. In a personal chat send a public PR link, or in a group chat/channel send `@YuShi https://github.com/owner/repo/pull/123` using Teams' mention control. Expect an acknowledgment, then an AI review in the same conversation or thread. Use a small PR that has text changes.

The review model sends the **public PR diff** and basic metadata to DeepSeek using the existing YuShi configuration. Only use a model provider approved for the information you are reviewing. All tests use a fake model and incur no model API charges.

## Architecture

- `apps/bot/src/index.ts`: authenticated Teams adapter, tenant restriction, routing and plain-text responses.
- `apps/bot/src/review-bot.ts`: platform-neutral message handler, duplicate request detection, concurrency limit, result formatting.
- `apps/bot/src/github-provider.ts`: adapts `@yushi/github` to the `GitProvider` interface.
- `packages/review`: platform-neutral review workflow, schema, changed-line validation and `ReviewModel` / `GitProvider` contracts.
- `packages/diff`: shared diff parser (also used by Portal).
- `packages/core/src/review.ts`: a separate Mastra review agent; commit generation is unchanged.

To add Slack, implement its message/authentication and reply mechanics using `ChatReviewRequest`. To add GitLab, implement `GitProvider`: validate its host and PR URL, enforce repository access, and return a normalized complete diff. Never forward credentials to arbitrary user-supplied URLs.

## MVP limits

- Public github.com PRs only; no private repos, SSO, enterprise hosts or Git writes. Never assume a user who can message the bot can access a private repository.
- At most 100 KB per diff. The review is based on a fetched diff, not the full repository, and is not pinned to an immutable commit SHA. Verify the PR after updates. Binary/rename-only files are not reviewed as code.
- The process handles at most two concurrent reviews and remembers up to 1,000 activity IDs for ten minutes; excess requests are rejected. Jobs run in memory and do not survive a restart. Use a single persistent process for this POC; for production, implement a durable queue, per-user/team quotas, job recovery, audit, tenant/repository authorization, and commit-SHA snapshots.
- The output is validated for schema, path and changed-line location; that does not establish the AI's correctness. This is not a merge gate.

## Checks

```sh
bun run --cwd apps/bot typecheck
bun run test
bun run check
```

The unit tests cover supported links, invalid/duplicate requests, concurrency, malformed/oversized diffs, invalid model output, and exact changed-line anchoring. A live Teams tenant setup and a real DeepSeek review must be validated separately before wider use.
