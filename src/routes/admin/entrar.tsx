import { createFileRoute, notFound } from "@tanstack/react-router";
import { AdminSignIn } from "@/components/admin/sign-in";
import { m } from "@/paraglide/messages.js";
import { baseLocale, getLocale } from "@/paraglide/runtime.js";

const MAX_PARAM = 256;

const param = (value: unknown) =>
  typeof value === "string" && value.length <= MAX_PARAM ? value : undefined;

interface SignInSearch {
  error?: string | undefined;
  token?: string | undefined;
}

// The magic link lands here (`?token=`), and a failed redeem comes back with
// `?error=`. Opening the page redeems nothing: only its button does.
export const Route = createFileRoute("/admin/entrar")({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    token: param(search.token),
    error: param(search.error),
  }),
  beforeLoad: () => {
    if (getLocale() !== baseLocale) {
      throw notFound();
    }
  },
  head: () => ({
    meta: [
      { title: m.admin_signin_head_title() },
      { name: "description", content: m.admin_signin_body() },
      { name: "robots", content: "noindex, nofollow" },
      // The token is in this page's address: never send it to another site.
      // Not `no-referrer`: then the Entrar POST carries `Origin: null` and
      // the redeem's origin check refuses it.
      { name: "referrer", content: "same-origin" },
    ],
  }),
  component: SignInPage,
});

function SignInPage() {
  const { token, error } = Route.useSearch();
  return <AdminSignIn failed={Boolean(error)} token={token ?? null} />;
}
