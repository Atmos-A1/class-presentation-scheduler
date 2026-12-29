import { recordUsageEvent } from "@/lib/usage-store";
import { validateUsageEvent } from "@/lib/usage";

// Anonymous usage beacon. Deliberately ignores IP, user-agent and cookies:
// only the validated kind/path/label/duration bucket is stored.
export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 2048) {
    return Response.json({ ok: false }, { status: 413 });
  }
  let body: unknown = null;
  try {
    const text = await request.text();
    if (text.length > 2048) {
      return Response.json({ ok: false }, { status: 413 });
    }
    body = JSON.parse(text) as unknown;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  if (!validateUsageEvent(body)) {
    return Response.json({ ok: false }, { status: 400 });
  }
  await recordUsageEvent(body);
  return Response.json({ ok: true });
}
