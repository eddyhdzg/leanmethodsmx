import { createFileRoute } from "@tanstack/react-router";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { pageHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead({
      path: "/",
      locale: getLocale(),
      title: m.home_title(),
      description: m.home_description(),
    }),
  component: Home,
});

function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-6 py-16">
      <Logo className="h-14 w-auto self-start" />
      <h1 className="font-display text-primary text-4xl italic sm:text-5xl">
        {m.home_tagline()}
      </h1>
      <p className="text-muted-foreground text-lg">{m.home_description()}</p>
      <p>{m.home_status()}</p>
      {/* It navigates, so it stays an <a>, styled as a button. */}
      <a
        className={buttonVariants({ size: "lg", className: "self-start" })}
        href="https://leanmethods.com.mx"
      >
        {m.home_current_site()}
      </a>
    </main>
  );
}
