import { expect, test } from "bun:test";
import type { GitProvider } from "@yushi/review";
import { githubProvider } from "./github-provider";
import {
  type ChatReviewRequest,
  createReviewBot,
  findPullRequests,
} from "./review-bot";

const url = "https://github.com/example/project/pull/12";
const mockProvider: GitProvider = {
  ...githubProvider,
  async fetchPullRequest(canonicalUrl) {
    return {
      url: canonicalUrl,
      title: "Example",
      repository: "example/project",
      changedFiles: 1,
      diff: "diff --git a/app.ts b/app.ts\n--- a/app.ts\n+++ b/app.ts\n@@ -1 +1 @@\n-const x = 1;\n+const x = 2;\n",
    };
  },
};

test("extracts and deduplicates valid public PR URLs, including Teams HTML links", () => {
  expect(
    findPullRequests(`<at>YuShi</at> <a href="${url}/files">${url}</a>`, [
      githubProvider,
    ]).map(({ url }) => url),
  ).toEqual([url]);
  expect(
    findPullRequests(
      "https://github.com.evil.test/a/b/pull/1 https://localhost/a/b/pull/1",
      [githubProvider],
    ),
  ).toEqual([]);
  expect(findPullRequests(`${url}。`, [githubProvider])).toHaveLength(1);
});

test("acknowledges quickly, returns results asynchronously, and dedupes retries", async () => {
  const ack: string[] = [],
    outputs: string[] = [];
  let resolveModel: (value: unknown) => void = () => {};
  const response = new Promise<unknown>((resolve) => {
    resolveModel = resolve;
  });
  let calls = 0;
  const bot = createReviewBot({
    providers: [mockProvider],
    model: () => {
      calls++;
      return response;
    },
  });
  const request: ChatReviewRequest = {
    requestId: "teams:test",
    text: url,
    acknowledge: async (text) => {
      ack.push(text);
    },
    respond: async (text) => {
      outputs.push(text);
    },
  };
  await bot.handle(request);
  expect(ack).toHaveLength(1);
  expect(outputs).toHaveLength(0);
  await bot.handle(request);
  resolveModel({ summary: "No concrete defects", findings: [] });
  await bot.drain();
  await bot.handle(request);
  expect(calls).toBe(1);
  expect(outputs).toHaveLength(1);
  expect(outputs[0]).toContain("human review is still required");
  expect(ack).toHaveLength(1);
});

test("unsupported and multiple links do not start a review", async () => {
  const ack: string[] = [];
  const bot = createReviewBot({
    providers: [mockProvider],
    model: async () => {
      throw new Error("unexpected model call");
    },
  });
  for (const [index, text] of [
    "not a PR",
    `${url} https://github.com/a/b/pull/1`,
  ].entries())
    await bot.handle({
      requestId: String(index),
      text,
      acknowledge: async (message) => {
        ack.push(message);
      },
      respond: async () => {
        throw new Error("unexpected result");
      },
    });
  expect(ack[0]).toContain("supported public");
  expect(ack[1]).toContain("just one");
});

test("caps concurrent requests without calling the model on rejected requests", async () => {
  let resolve: (value: unknown) => void = () => {};
  const pending = new Promise<unknown>((r) => {
    resolve = r;
  });
  const bot = createReviewBot({
    providers: [mockProvider],
    model: () => pending,
    maxConcurrent: 1,
  });
  const ack: string[] = [];
  const create = (id: string) => ({
    requestId: id,
    text: url,
    acknowledge: async (text: string) => {
      ack.push(text);
    },
    respond: async () => {},
  });
  await bot.handle(create("one"));
  await bot.handle(create("two"));
  expect(ack[1]).toContain("busy");
  resolve({ summary: "Done", findings: [] });
  await bot.drain();
});
