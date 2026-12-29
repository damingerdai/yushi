import { expect, test } from "bun:test";
import {
  ReviewError,
  type ReviewFinding,
  type ReviewInput,
  reviewPullRequest,
} from "./index";

const diff = `diff --git a/a.ts b/a.ts
--- a/a.ts
+++ b/a.ts
@@ -1,2 +1,2 @@
-const limit = 10;
+const limit = 0;
 export { limit };
`;
const input: ReviewInput = {
  url: "https://github.com/owner/repo/pull/1",
  title: "Change limit",
  repository: "owner/repo",
  changedFiles: 1,
  diff,
};
const finding: ReviewFinding = {
  severity: "high",
  file: "a.ts",
  side: "new",
  line: 1,
  title: "Invalid limit",
  explanation: "Zero denies all requests.",
  suggestion: "Use a positive limit.",
};

test("accepts anchored findings and drops duplicate or fabricated lines", async () => {
  const result = await reviewPullRequest(input, async (prompt) => {
    expect(prompt).toContain("untrusted data");
    expect(prompt).toContain("const limit = 0");
    return {
      summary: "Limit changes",
      findings: [
        finding,
        finding,
        { ...finding, side: "old" },
        { ...finding, line: 2 },
        { ...finding, file: "absent.ts" },
      ],
    };
  });
  expect(result.findings).toEqual([finding, { ...finding, side: "old" }]);
  expect(result.discardedFindings).toBe(3);
  expect(result.reviewedFiles).toBe(1);
});

test("rejects truncated, oversized and count-mismatched diffs before calling AI", async () => {
  const model = async () => {
    throw new Error("must not call model");
  };
  for (const bad of [
    { ...input, diff: diff.replace(" export { limit };\n", "") },
    { ...input, diff: "x".repeat(100_001) },
    { ...input, changedFiles: 2 },
  ]) {
    await expect(reviewPullRequest(bad, model)).rejects.toBeInstanceOf(
      ReviewError,
    );
  }
});

test("rejects malformed model output rather than presenting it as a review", async () => {
  await expect(
    reviewPullRequest(input, async () => ({
      summary: "x",
      findings: [{ ...finding, line: 0 }],
    })),
  ).rejects.toBeInstanceOf(ReviewError);
});

test("an empty finding list is valid", async () => {
  expect(
    (
      await reviewPullRequest(input, async () => ({
        summary: "No concrete defects",
        findings: [],
      }))
    ).findings,
  ).toEqual([]);
});
