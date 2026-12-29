import {
  fetchPublicPullRequest,
  PullRequestError,
  parsePullRequestUrl,
} from "@yushi/github";
import { type GitProvider, ReviewError } from "@yushi/review";

export const githubProvider: GitProvider = {
  parseUrl(url) {
    try {
      return parsePullRequestUrl(url).url;
    } catch {
      return null;
    }
  },
  async fetchPullRequest(url) {
    try {
      const { pr, raw } = await fetchPublicPullRequest(url);
      return {
        url: pr.url,
        title: pr.title,
        repository: pr.repository,
        changedFiles: pr.changedFiles,
        diff: raw,
      };
    } catch (error) {
      if (error instanceof PullRequestError)
        throw new ReviewError(error.message);
      throw error;
    }
  },
};
