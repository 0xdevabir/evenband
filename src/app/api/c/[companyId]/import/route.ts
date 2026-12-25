import { importSchema } from "@/import/validate";
import { readLimited } from "@/server/body";
import { ownedCompany } from "@/server/companies";
import { importDataset } from "@/server/datasets";
import { currentUser, sameOrigin } from "@/server/session";

const MAX_BODY = 6 * 1024 * 1024;
const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request, { params }: RouteContext<"/api/c/[companyId]/import">) {
  if (!sameOrigin(request)) return fail(403, "This request came from another site and was refused.");
  const user = await currentUser();
  if (!user) return fail(401, "You were signed out. Sign in and import the file again.");
  const company = ownedCompany(user.id, (await params).companyId);
  if (!company) return fail(404, "This company does not exist.");
  if (user.isDemo) return fail(403, "Imports are switched off in the sample workspace. Create an account to import your own file.");

  const body = await readLimited(request, MAX_BODY);
  if (body === null) return fail(413, "The file is too large. Import 5 MB or less.");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return fail(400, "The data did not arrive complete. Try the import again.");
  }
  const payload = importSchema.safeParse(json);
  if (!payload.success) return fail(400, payload.error.issues[0]?.message ?? "The data could not be read.");

  const outcome = importDataset(company, user.id, payload.data);
  if (!outcome.ok) return Response.json({ error: "The server found problems in the file.", issues: outcome.check.errors }, { status: 422 });
  return Response.json({ datasetId: outcome.datasetId, categorySource: outcome.categorySource });
}
