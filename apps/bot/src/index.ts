import { MessageActivityInput } from "@microsoft/teams.api";
import { App } from "@microsoft/teams.apps";
import { githubProvider } from "./github-provider";
import { createReviewBot } from "./review-bot";

export async function startTeamsBot() {
  const tenantId = process.env.TENANT_ID?.trim();
  const clientId = process.env.CLIENT_ID?.trim();
  const clientSecret = process.env.CLIENT_SECRET?.trim();
  const modelKey = process.env.DEEPSEEK_API_KEY?.trim();
  const port = Number(process.env.PORT ?? "3978");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  if (!tenantId || !clientId || !clientSecret || !modelKey) {
    throw new Error(
      "Set TENANT_ID, CLIENT_ID, CLIENT_SECRET and DEEPSEEK_API_KEY before starting YuShi Bot.",
    );
  }
  const { generateCodeReview } = await import("@yushi/core/review");
  const app = new App({
    tenantId,
    clientId,
    clientSecret,
    dangerouslyAllowUnauthenticatedRequests: false,
  });
  const bot = createReviewBot({
    providers: [githubProvider],
    model: generateCodeReview,
    onError: () => console.error("YuShi could not deliver a review result."),
  });

  app.on("message", async ({ activity, reply }) => {
    // The SDK authenticates Teams requests; restrict reviews to the configured tenant.
    if (activity.channelData?.tenant?.id !== tenantId) return;
    if (
      !activity.id ||
      !activity.conversation?.id ||
      !activity.serviceUrl ||
      !activity.text
    )
      return;
    const channelId = activity.channelData?.channel?.id;
    const chatId = activity.channelData?.chat?.id;
    const rootId =
      activity.channelData?.replyChain?.id ?? activity.replyToId ?? activity.id;
    const threadContainer =
      channelId ?? (activity.channelData?.replyChain?.id ? chatId : undefined);
    const conversationId = activity.conversation.id;
    const serviceUrl = activity.serviceUrl;
    const plainMessage = (text: string) =>
      new MessageActivityInput(text).withTextFormat("plain");
    await bot.handle({
      requestId: `${tenantId}:${conversationId}:${activity.id}`,
      text: activity.text,
      acknowledge: async (text) => {
        await reply(plainMessage(text));
      },
      respond: async (text) => {
        // Reuse only the authenticated activity's routing information.
        if (threadContainer && rootId)
          await app.reply(threadContainer, rootId, plainMessage(text), {
            serviceUrl,
          });
        else await app.send(conversationId, plainMessage(text), { serviceUrl });
      },
    });
  });
  await app.start(port);
  console.log("YuShi Teams Bot is listening on /api/messages.");
  return app;
}

if (import.meta.main) {
  startTeamsBot().catch(() => {
    console.error(
      "YuShi Teams Bot failed to start. Check configuration and server logs.",
    );
    process.exitCode = 1;
  });
}
