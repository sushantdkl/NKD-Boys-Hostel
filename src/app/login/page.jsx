import { redirect } from "next/navigation";

/** Convenience alias so /login lands on the console sign-in. */
export default function LoginAlias() {
  redirect("/admin/login");
}
