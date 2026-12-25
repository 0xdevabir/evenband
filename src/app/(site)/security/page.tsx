import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { defaultSettings } from "@/rules/settings";

export const metadata: Metadata = { title: "Your data", description: "What EvenBand stores, how it is deleted, and what it does not protect." };

const Topic = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-x-10 gap-y-2 border-t border-rule py-7 md:grid-cols-[16rem_minmax(0,1fr)]">
    <h2 className="text-lg">{title}</h2>
    <div className="measure space-y-3">{children}</div>
  </section>
);

export default function Security() {
  return (
    <div className="page py-10 sm:py-14">
      <h1>What happens to your payroll data</h1>
      <p className="measure mt-4 text-lg">
        Payroll data is sensitive, so this page says what EvenBand does with it and what it does not do. The code is public, so you can check each point.
      </p>

      <div className="note note-flag measure mt-8">
        <p className="font-semibold">The database file is not encrypted by EvenBand.</p>
        <p>
          Pay rows sit in one SQLite file on the server, readable by the system user that runs EvenBand. Turn on disk encryption on that machine, limit who can sign in to it,
          and serve EvenBand over https. Anyone who can read the file can read the pay in it.
        </p>
      </div>

      <div className="mt-10">
        <Topic title="What leaves your computer">
          <p>Your browser reads the payroll file. Only the columns you match are sent, and the screen lists them first. The file itself is never uploaded or kept.</p>
          <p>
            Columns that look like a name, email, phone, address, birth date, bank account, tax number or national ID cannot be matched, so they are not sent. This works on the column
            headings, so check that a column with an odd heading holds what you expect.
          </p>
          <p>
            Worker IDs are replaced with codes such as W-0001 unless you switch that off. The key that links codes to people is saved on your computer and is never sent. Without
            names, a job title and a start date can still point to one person, so treat the data as personal data.
          </p>
        </Topic>
        <Topic title="What is stored">
          <p>
            For each worker: code, gender, job title, pay, hours, and if you match them category, location, performance rating, and start and end dates. EvenBand works out
            everything else when you open a page.
          </p>
          <p>A saved report holds averages, counts, recorded reasons and settings. It holds no worker codes. An average over a very small group can still show what someone earns, which is why the version for workers has its own rule for small groups.</p>
          <p>For your account: an email address and a scrypt hash of your password. One cookie keeps you signed in, for 14 days at most.</p>
        </Topic>
        <Topic title="When it is deleted">
          <p>
            Pay rows are deleted {defaultSettings().retentionDays} days after the import, or after the number of days you set. The overview shows the date. EvenBand checks when it starts, about once
            an hour while people use it, and each time a file is opened.
          </p>
          <p>
            You can delete the pay rows, a file, a company or your account at any time. The deleted parts of the database are overwritten, not only marked as free. Sample
            workspaces go after 24 hours.
          </p>
          <p>Backups of the server, and files or printouts you saved, are outside EvenBand&apos;s reach. Delete those yourself.</p>
        </Topic>
        <Topic title="Who can see it">
          <p>Only the account that added a company can open it. There is no sharing between accounts and no administrator screen. Someone else&apos;s address gives the same &quot;does not exist&quot; page as a wrong one.</p>
          <p>The person who runs the server can read the database file and can set a new password for an account.</p>
          <p>After five wrong passwords within 15 minutes, sign-in for that email stops for 15 minutes.</p>
        </Topic>
        <Topic title="What is not collected">
          <p>EvenBand has no analytics, no advertising and no error tracking. Fonts and scripts come from the same server, and pages make no requests to other sites.</p>
          <p>Pay figures and worker codes are kept out of page addresses, page titles and the activity log. The log lists imports, downloads, deletions and changes, so you can show what was done.</p>
        </Topic>
        <Topic title="What you may use it for">
          <p>
            Personal data from pay transparency work may only be used to apply the principle of equal pay (Article 12(2)). EvenBand has no other use for it. You stay responsible for
            the data under data protection law, so tell your data protection officer before you import real payroll data.
          </p>
        </Topic>
        <Topic title="What we do not claim">
          <p>EvenBand has no security certificate and has not been tested by an outside security company.</p>
        </Topic>
      </div>
      <p className="mt-4">See also <Link href="/method">how every figure is worked out</Link>.</p>
    </div>
  );
}
