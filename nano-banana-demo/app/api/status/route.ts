import { getIdentity } from "../../../cursor/identity.js";
import { getServerApiKey, MODEL } from "../../../lib/gemini";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await getIdentity(request);
  return Response.json(
    {
      model: MODEL,
      hasServerKey: Boolean(getServerApiKey()),
      viewer: identity.verified
        ? { name: identity.name || "signed-in", simulated: Boolean(identity.simulated) }
        : null,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
