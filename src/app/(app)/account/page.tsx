import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DeleteForm } from "@/components/delete-form";
import { plural } from "@/components/format";
import { listCompanies } from "@/server/companies";
import { requireUser } from "@/server/session";
import { deleteAccountAction } from "./actions";

export const metadata: Metadata = { title: "Your account" };

export default async function Account() {
  const user = await requireUser();
  if (user.isDemo) redirect("/companies");
  const companies = listCompanies(user.id).length;
  return (
    <main id="main" className="mx-auto w-full max-w-[82rem] px-4 py-10 sm:px-6">
      <h1>Your account</h1>
      <p className="mt-3">Signed in as {user.email}.</p>
      <p className="measure mt-3 text-muted">EvenBand sends no email. If you forget your password, the person who runs this server can set a new one.</p>
      <section className="mt-10 max-w-[44rem]">
        <h2>Delete your account</h2>
        <div className="mt-3 border-t border-rule">
          <DeleteForm title="Delete the account and everything in it" expected={user.email} what="email address" button="Delete the account" action={deleteAccountAction}>
            <p>
              {companies ? `${plural(companies, "company", "companies")} with every payroll file, saved report, information request and log go.` : "Your sign-in goes. There are no companies in this account."}{" "}
              This cannot be undone.
            </p>
            <p>EvenBand cannot reach backups of the server, or files and printouts you saved elsewhere. Those are yours to delete.</p>
          </DeleteForm>
        </div>
      </section>
    </main>
  );
}
