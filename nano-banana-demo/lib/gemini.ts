import { GoogleGenAI } from "@google/genai";

export const MODEL = "gemini-2.5-flash-image";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_PROMPT_CHARS = 1500;

export function getServerApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const trimmed = key?.trim();
  return trimmed ? trimmed : undefined;
}

export function isAllowedMime(mimeType: string): boolean {
  return ALLOWED_MIME.has(mimeType);
}

export function parseImagePayload(image: string, mimeType: string): {
  data: string;
  mimeType: string;
  bytes: number;
} {
  let data = image.trim();
  let resolvedMime = mimeType;

  const dataUrl = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/.exec(data);
  if (dataUrl) {
    resolvedMime = dataUrl[1];
    data = dataUrl[2];
  }

  if (!isAllowedMime(resolvedMime)) {
    throw new Error("unsupported_image_type");
  }

  const pad = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  const bytes = Math.floor((data.length * 3) / 4) - pad;
  if (bytes <= 0 || bytes > MAX_IMAGE_BYTES) {
    throw new Error("image_too_large");
  }

  return { data, mimeType: resolvedMime, bytes };
}

export function sanitizePrompt(prompt: string): string {
  const text = prompt.replace(/\s+/g, " ").trim();
  if (!text) throw new Error("prompt_required");
  if (text.length > MAX_PROMPT_CHARS) throw new Error("prompt_too_long");
  return text;
}

export async function restyleWithNanoBanana(opts: {
  apiKey: string;
  imageBase64: string;
  mimeType: string;
  prompt: string;
}): Promise<{ imageBase64: string; mimeType: string; caption?: string }> {
  const ai = new GoogleGenAI({ apiKey: opts.apiKey });
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        inlineData: {
          mimeType: opts.mimeType,
          data: opts.imageBase64,
        },
      },
      { text: opts.prompt },
    ],
    config: {
      responseModalities: ["TEXT", "IMAGE"],
    },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  let imageBase64: string | undefined;
  let outMime = "image/png";
  const captions: string[] = [];

  for (const part of parts) {
    if (part.text) captions.push(part.text);
    const inline = part.inlineData;
    if (inline?.data) {
      imageBase64 = inline.data;
      if (inline.mimeType) outMime = inline.mimeType;
    }
  }

  if (!imageBase64) {
    const blocked = response.candidates?.[0]?.finishReason;
    const err = new Error("no_image_in_response");
    (err as Error & { finishReason?: string; caption?: string }).finishReason =
      blocked;
    (err as Error & { caption?: string }).caption = captions.join(" ").trim();
    throw err;
  }

  return {
    imageBase64,
    mimeType: outMime,
    caption: captions.join(" ").trim() || undefined,
  };
}
