"use client";

import { useId, useState, type ReactNode } from "react";
import { PrintButton } from "@/components/print-button";

/** The contact line lives only on this page until it is printed. It is not sent or stored. */
export function NoticeContact({ children, foot }: { children: ReactNode; foot: ReactNode }) {
  const [contact, setContact] = useState("");
  const id = useId();
  return (
    <>
      <div className="no-print mb-8 max-w-[34rem] space-y-4">
        <div>
          <label className="label" htmlFor={id}>Who should people contact?</label>
          <p className="hint mb-1.5" id={`${id}-hint`}>For example a team, a room and an email address. It appears in the notice below and is not stored.</p>
          <input id={id} className="input" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} aria-describedby={`${id}-hint`} autoComplete="off" />
        </div>
        <PrintButton />
      </div>
      <article className="sheet">
        {children}
        <div className="measure mt-5">
          <p>
            Send your request to:{" "}
            {contact.trim() ? <strong>{contact}</strong> : <span className="inline-block w-64 max-w-full border-b border-ink align-baseline"><span className="sr-only">fill in by hand</span>&nbsp;</span>}
          </p>
        </div>
        {foot}
      </article>
    </>
  );
}
