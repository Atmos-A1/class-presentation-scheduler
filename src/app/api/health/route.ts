// Lightweight reachability probe for uptime monitors (no DB dependency).
export function GET() {
  return Response.json({ ok: true, service: "class-presentation-scheduler" });
}
