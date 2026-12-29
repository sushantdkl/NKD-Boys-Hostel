"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { visitorAction } from "@/server/actions/visitors";
import { Button, Card } from "../ui";

export default function VisitorDesk({ rows, page, more, manage }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const key = useRef(null);
  async function run(command, id, form) {
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      const data = form ? { ...Object.fromEntries(new FormData(form)), id: key.current ??= crypto.randomUUID() } : id;
      const result = await visitorAction(command, data);
      if (!result.ok) return setMessage(Object.values(result.error.fields ?? {}).flat().join(" ") || result.error.message);
      form?.reset();
      key.current = null;
      setMessage(command === "exit" ? "Visitor checked out." : "Pass issued · " + result.data.id.slice(0, 8));
    } catch {
      setMessage("Connection lost. Retry to confirm the pass status.");
    } finally {
      setPending(false);
    }
  }
  const href = n => "/admin/notices?tab=visitors&page=" + n;
  return <div className="space-y-4 text-sm">
    {manage && <Card>
      <h2 className="mb-4 font-semibold">Issue a visitor pass</h2>
      <form onChange={() => { key.current = null; }} onSubmit={event => { event.preventDefault(); run("entry", null, event.currentTarget); }}>
        <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[["fullName","Visitor name"],["phone","Phone"],["residentCode","Resident code"]].map(([name,label]) =>
            <label key={name}>{label}<input className="mt-1 block w-full rounded-lg border border-line bg-bg p-2" name={name} required maxLength={100} /></label>)}
          <label>Visit purpose<select name="purpose" className="mt-1 block w-full rounded-lg border border-line bg-bg p-2">
            {["Family","Delivery","Appointment","Other"].map(purpose => <option key={purpose}>{purpose}</option>)}
          </select></label>
          <label className="sm:col-span-2"><input type="checkbox" required name="verified" /> I verified the visit and obtained consent to record these details.</label>
          <div><Button type="submit">Check in visitor</Button></div>
        </fieldset>
      </form>
    </Card>}
    <p role="status">{message}</p>
    <Card>
      <h2 className="font-semibold">Open passes</h2>
      {!rows.length && <p className="mt-3 text-muted">No open passes on this page.</p>}
      {rows.map(row => <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3" key={row.id}>
        <div className="min-w-0 break-words"><strong>{row.fullName}</strong> · {row.purpose}
          <p className="text-xs text-muted">Pass {row.id.slice(0, 8)} · {row.code} · {row.time}</p>
        </div>
        {manage && <Button disabled={pending} onClick={() => run("exit", row.id)}>Check out</Button>}
      </div>)}
      <div className="mt-2 flex gap-4">{page > 1 && <Link href={href(page - 1)}>Previous</Link>}{more && <Link href={href(page + 1)}>Next</Link>}</div>
    </Card>
  </div>;
}
