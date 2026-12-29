import { type ReviewModel, reviewOutputSchema } from "@yushi/review";
import { reviewAgent } from "./agents/review-agent";

export const generateCodeReview: ReviewModel = async (prompt) => {
  const result = await reviewAgent.generate(prompt, {
    structuredOutput: {
      schema: reviewOutputSchema,
      jsonPromptInjection: true,
    },
    abortSignal: AbortSignal.timeout(90_000),
  });
  return result.object;
};
