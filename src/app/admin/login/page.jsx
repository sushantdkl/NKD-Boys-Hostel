import React, { Suspense } from "react";
import LoginForm from "./LoginForm";

export const metadata = {
  title: "Sign in · NKD Boys Hostel Console",
};

/* The form reads `?next=` to return the user where they were headed, which
   makes it a useSearchParams consumer — hence the Suspense boundary here rather
   than opting the whole route out of prerendering. */
export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div data-scope="admin" className="min-h-screen bg-bg" />}>
      <LoginForm />
    </Suspense>
  );
}
