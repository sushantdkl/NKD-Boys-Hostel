"use client";

import { useRef, useState } from "react";
import { submitInquiry } from "@/server/actions/website";

export default function InquiryForm({ categories }) {
  const key = useRef(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    try {
      key.current ??= crypto.randomUUID();
      setResult(await submitInquiry({ ...data, requestId: key.current }));
    } catch {
      setResult({ error: { message: "Connection lost. Retry to confirm receipt." } });
    } finally {
      setPending(false);
    }
  }
  if (result?.ok) return <p role="status" className="rounded-panel bg-brand-soft p-5">Thank you. Your inquiry is on file. Staff will confirm availability by phone.</p>;
  return (
    <form onSubmit={submit} onChange={() => { key.current = null; }} className="grid content-start gap-4 text-sm font-medium sm:grid-cols-2">
      <label>Full name<input name="fullName" required minLength={2} maxLength={120} autoComplete="name" /></label>
      <label>Phone number<input name="phone" type="tel" required maxLength={35} autoComplete="tel" /></label>
      <label>Room preference<select name="roomTypeId"><option value="">No preference</option>
        {categories.map(room => <option value={room.id} key={room.id}>{room.name}</option>)}
      </select></label>
      <label>Move-in date<input type="date" name="expectedStart" /></label>
      <label className="sm:col-span-2">Message<textarea name="notes" maxLength={1000} rows={4} placeholder="When would you like to visit?" /></label>
      <label className="sm:col-span-2"><input type="checkbox" name="consent" required style={{width: 18, height: 18, verticalAlign: "middle"}} /> I agree to the hostel storing these details and contacting me about admission.</label>
      {result?.error && <p role="alert" className="text-bad sm:col-span-2">{Object.values(result.error.fields ?? {}).flat().join(" ") || result.error.message}</p>}
      <button disabled={pending} className="site-action sm:col-span-2" type="submit">{pending ? "Sending…" : "Send inquiry"}</button>
    </form>
  );
}
