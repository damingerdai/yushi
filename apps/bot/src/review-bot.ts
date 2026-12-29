import {
  type GitProvider,
  ReviewError,
  type ReviewModel,
  type ReviewResult,
  reviewPullRequest,
} from "@yushi/review";

// Chat adapter contract. Only adapters know conversation IDs and reply mechanics.
export interface ChatReviewRequest {
  requestId: string;
  text: string;
  acknowledge: (message: string) => Promise<void>;
  respond: (message: string) => Promise<void>;
}

export function findPullRequests(
  text: string,
  providers: readonly GitProvider[],
) {
  const result = new Map<string, GitProvider>();
  for (const match of text.matchAll(/https:\/\/[^\s<>"'()[\]]+/gi)) {
    const candidate = match[0].replace(/[.,;!?:，。；！？]+$/u, "");
    for (const provider of providers) {
      const url = provider.parseUrl(candidate);
      if (url) {
        result.set(url, provider);
        break;
      }
    }
  }
  return [...result].map(([url, provider]) => ({ url, provider }));
}

export function formatReview(result: ReviewResult): string[] {
  const {
    pullRequest,
    findings,
    discardedFindings,
    reviewedFiles,
    changedFiles,
  } = result;
  const summary = [
    `YuShi Code Review — ${pullRequest.repository}`,
    pullRequest.url,
    `Reviewed ${reviewedFiles}/${changedFiles} changed files with text changes. ${findings.length} validated finding(s).`,
    `Summary: ${result.summary}`,
    ...(discardedFindings
      ? [`${discardedFindings} duplicate or unanchored finding(s) omitted.`]
      : []),
    ...(findings.length === 0
      ? [
          "No validated findings were returned. This does not guarantee the code is safe.",
        ]
      : []),
    "AI-assisted review of the diff only; human review is still required. No PR changes were made.",
  ].join("\n");
  const blocks = findings.map((finding, i) =>
    `${i + 1}. [${finding.severity.toUpperCase()}] ${finding.title}\n${finding.file}:${finding.line} (${finding.side})\n${finding.explanation}\n${finding.suggestion ? `Suggestion: ${finding.suggestion}` : ""}`.trim(),
  );
  const messages: string[] = [summary];
  for (const block of blocks) {
    const previous = messages.at(-1)!;
    const combined = `${previous}\n\n${block}`;
    if (new TextEncoder().encode(combined).length <= 8_000)
      messages[messages.length - 1] = combined;
    else messages.push(block);
  }
  return messages;
}

export function createReviewBot({
  providers,
  model,
  maxConcurrent = 2,
  now = Date.now,
  onError = () => {},
}: {
  providers: readonly GitProvider[];
  model: ReviewModel;
  maxConcurrent?: number;
  now?: () => number;
  onError?: () => void;
}) {
  const jobs = new Set<Promise<void>>();
  const recent = new Map<string, number>();
  let active = 0;
  const dedupeTtl = 10 * 60_000;
  const maxRecent = 1_000;

  async function handle(request: ChatReviewRequest) {
    if (!request.requestId || request.text.length > 16_000) return;
    // Teams can retry an activity. Reserve before any asynchronous operation.
    const time = now();
    for (const [id, expiry] of recent) if (expiry <= time) recent.delete(id);
    if (recent.has(request.requestId)) return;
    const matches = findPullRequests(request.text, providers);
    if (matches.length !== 1) {
      await request.acknowledge(
        matches.length
          ? "Please send just one PR link per review."
          : "Send a supported public pull request link, e.g. https://github.com/owner/repo/pull/123.",
      );
      return;
    }
    if (active >= maxConcurrent || recent.size >= maxRecent) {
      await request.acknowledge("YuShi is busy. Please try again shortly.");
      return;
    }
    recent.set(request.requestId, time + dedupeTtl);
    active++;
    try {
      await request.acknowledge(
        `Review started: ${matches[0]!.url}\nOnly the public PR diff will be analyzed by the configured model.`,
      );
    } catch (error) {
      active--;
      recent.delete(request.requestId);
      throw error;
    }
    const { url, provider } = matches[0]!;
    const job = (async () => {
      try {
        const input = await provider.fetchPullRequest(url);
        const result = await reviewPullRequest(input, model);
        for (const message of formatReview(result))
          await request.respond(message);
      } catch (error) {
        try {
          await request.respond(
            error instanceof ReviewError
              ? error.message
              : "Review failed. Please check the bot configuration and try again.",
          );
        } catch {
          onError();
        }
      } finally {
        active--;
      }
    })();
    jobs.add(job);
    void job.then(
      () => jobs.delete(job),
      () => {
        jobs.delete(job);
        onError();
      },
    );
  }
  return {
    handle,
    drain: async () => {
      await Promise.all([...jobs]);
    },
  };
}
