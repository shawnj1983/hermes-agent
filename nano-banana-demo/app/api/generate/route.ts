import { requireIdentity } from "../../../cursor/identity.js";
import {
  getServerApiKey,
  MODEL,
  parseImagePayload,
  restyleWithNanoBanana,
  sanitizePrompt,
} from "../../../lib/gemini";
import { rateLimit } from "../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Body = {
  image?: unknown;
  mimeType?: unknown;
  prompt?: unknown;
  clientKey?: unknown;
};

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const limited = rateLimit(identity.sub);
  if (!limited.ok) {
    return Response.json(
      { error: "Too many restyles. Try again in a minute." },
      {
        status: 429,
        headers: {
          "cache-control": "private, no-store",
          "retry-after": String(limited.retryAfter),
        },
      },
    );
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return jsonError(400, "Send a JSON body with image, mimeType, and prompt.");
  }

  if (typeof body.image !== "string" || typeof body.prompt !== "string") {
    return jsonError(400, "image and prompt are required.");
  }

  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/png";

  let parsed;
  let prompt: string;
  try {
    parsed = parseImagePayload(body.image, mimeType);
    prompt = sanitizePrompt(body.prompt);
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "unsupported_image_type") {
      return jsonError(400, "Use a JPEG, PNG, WebP, or GIF.");
    }
    if (code === "image_too_large") {
      return jsonError(400, "Keep the image under 4 MB.");
    }
    if (code === "prompt_required") {
      return jsonError(400, "Write a short restyle prompt.");
    }
    if (code === "prompt_too_long") {
      return jsonError(400, "Prompt is too long (1500 characters max).");
    }
    return jsonError(400, "Could not read that image.");
  }

  const serverKey = getServerApiKey();
  const clientKey =
    !serverKey && typeof body.clientKey === "string" ? body.clientKey.trim() : "";
  const apiKey = serverKey || clientKey || undefined;

  if (!apiKey) {
    return Response.json(
      {
        mode: "sample",
        model: MODEL,
        mimeType: parsed.mimeType,
        image: parsed.data,
        note: "No Gemini key on this server. Showing a local sample restyle. Add GEMINI_API_KEY in Apps → App Secrets, a .env.local file, or paste a free AI Studio key in the page.",
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  }

  try {
    const result = await restyleWithNanoBanana({
      apiKey,
      imageBase64: parsed.data,
      mimeType: parsed.mimeType,
      prompt,
    });
    return Response.json(
      {
        mode: "live",
        model: MODEL,
        mimeType: result.mimeType,
        image: result.imageBase64,
        caption: result.caption,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "generate_failed";
    if (message === "no_image_in_response") {
      const extra = err as Error & { caption?: string; finishReason?: string };
      return jsonError(
        502,
        extra.caption ||
          extra.finishReason ||
          "Gemini returned text but no image. Try a simpler prompt.",
      );
    }
    const status =
      /api.?key|permission|401|403/i.test(message) ? 401 : 502;
    return jsonError(
      status,
      status === 401
        ? "Gemini rejected the API key. Get a free key at aistudio.google.com/apikey."
        : "Gemini could not restyle that image. Try again in a moment.",
    );
  }
}

function jsonError(status: number, error: string) {
  return Response.json(
    { error },
    { status, headers: { "cache-control": "private, no-store" } },
  );
}
