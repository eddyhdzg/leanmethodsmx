import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { AdminDashboard, AdminDenied } from "@/components/admin/dashboard";
import type { Range } from "@/lib/admin-range";
import { DEFAULT_RANGE, isRange } from "@/lib/admin-range";
import { m } from "@/paraglide/messages.js";
import { baseLocale, getLocale } from "@/paraglide/runtime.js";

// Private, Spanish only, never prerendered (vite.config.ts) or listed. Every
// option here but the component ships in the public bundle, so it stays
// small: a type guard for `?rango=`, not a schema library, and the gate's
// server function (with Start's RPC client) loads only on the way in.
export const Route = createFileRoute("/admin/")({
  // Optional, so a bare /admin is not first redirected to `?rango=7d`.
  validateSearch: (search: Record<string, unknown>): { rango?: Range } =>
    isRange(search.rango) ? { rango: search.rango } : {},
  beforeLoad: async () => {
    if (getLocale() !== baseLocale) {
      throw notFound();
    }
    const { getAdminGate } = await import("@/server/admin/functions");
    const access = await getAdminGate();
    if (access === "signed-out") {
      throw redirect({ to: "/admin/entrar" });
    }
    return { access };
  },
  head: () => ({
    meta: [
      { title: m.admin_head_title() },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { access } = Route.useRouteContext();
  const { rango = DEFAULT_RANGE } = Route.useSearch();
  return access === "admin" ? (
    <AdminDashboard range={rango} />
  ) : (
    <AdminDenied />
  );
}
