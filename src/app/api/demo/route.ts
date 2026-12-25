import { createDemo } from "@/server/demo";
import { demoEnabled } from "@/server/env";
import { sameOrigin, startSession } from "@/server/session";

const refuse = (status: number, message: string) => new Response(message, { status });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return refuse(403, "This request came from another site and was refused.");
  if (!demoEnabled()) return refuse(404, "The sample company is switched off on this server.");
  const demo = createDemo();
  if (!demo) return refuse(503, "Too many sample companies are open right now. Try again later.");
  await startSession(demo.user);
  return new Response(null, { status: 303, headers: { Location: `/c/${demo.company.id}` } });
}
