import { useNavigate, useRouterState } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  CalendarDaysIcon,
  CopyIcon,
  FileTextIcon,
  GraduationCapIcon,
  LanguagesIcon,
  MailIcon,
  MoonIcon,
  RotateCwIcon,
  SunIcon,
} from "lucide-react";
import type { ComponentProps } from "react";
import {
  Suspense,
  use,
  useCallback,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Skeleton, SkeletonRows, SkeletonText } from "@/components/ui/skeleton";
import { normalize, queryTerms } from "@/lib/search/normalize";
import type { SearchIndex, SearchKind } from "@/lib/search/score";
import { isSearchIndex, liveDocs, search } from "@/lib/search/score";
import { isDarkTheme, setDarkTheme, subscribeTheme } from "@/lib/theme";
import { m } from "@/paraglide/messages.js";
import type { Locale } from "@/paraglide/runtime.js";
import { getLocale, localizeHref } from "@/paraglide/runtime.js";

/** Fetched on the first open, once per page view; `null` until a retry if it failed. */
let loading: Promise<SearchIndex | null> | null = null;

function loadIndex(locale: Locale): Promise<SearchIndex | null> {
  loading ??= fetch(`/search/${locale}.json`)
    .then(async (response) => {
      const data: unknown = response.ok ? await response.json() : null;
      return isSearchIndex(data) ? data : null;
    })
    .catch(() => null);
  return loading;
}

type Group = SearchKind | "action";

/** A row of the palette: a result from the index, or an action. */
interface Entry {
  group: Group;
  hint: string | null;
  Icon: LucideIcon;
  run: () => void;
  title: string;
  /** cmdk's key for the row. */
  value: string;
}

/** Páginas, Programas, Próximas fechas, Acciones. */
const HEADINGS: Record<Group, () => string> = {
  page: m.search_group_pages,
  program: m.search_group_programs,
  cohort: m.search_group_cohorts,
  action: m.search_group_actions,
};
const ICONS: Record<SearchKind, LucideIcon> = {
  page: FileTextIcon,
  program: GraduationCapIcon,
  cohort: CalendarDaysIcon,
};

/** Every query word starts a word of `title`, as the index matches. */
function fits(title: string, query: string): boolean {
  const words = normalize(title).split(" ");
  return queryTerms(query).every((term) =>
    words.some((word) => word.startsWith(term))
  );
}

/** The ranked results for `query`, or every live doc while it is empty. */
function resultEntries(
  index: SearchIndex,
  query: string,
  now: Date,
  go: (path: string) => void
): Entry[] {
  const docs = query.trim()
    ? search(index, query, now).map((hit) => hit.doc)
    : liveDocs(index, now);
  const ids = new Map(index.docs.map((doc, i) => [doc, i]));
  return docs.map((doc) => ({
    group: doc.kind,
    hint: doc.snippet,
    Icon: ICONS[doc.kind],
    run: () => go(doc.path),
    title: doc.title,
    value: `doc-${ids.get(doc)}`,
  }));
}

function Item({ entry }: Readonly<{ entry: Entry }>) {
  return (
    <CommandItem onSelect={entry.run} value={entry.value}>
      <entry.Icon aria-hidden />
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{entry.title}</span>
        {entry.hint ? (
          <span className="text-muted-foreground truncate text-xs">
            {entry.hint}
          </span>
        ) : null}
      </span>
    </CommandItem>
  );
}

function Results({
  actions,
  go,
  now,
  onRetry,
  query,
}: Readonly<{
  actions: Entry[];
  go: (path: string) => void;
  now: Date;
  onRetry: () => void;
  query: string;
}>) {
  const index = use(loadIndex(getLocale()));
  const entries: Entry[] = index
    ? [
        ...resultEntries(index, query, now, go),
        ...actions.filter((action) => fits(action.title, query)),
      ]
    : [
        {
          group: "action",
          hint: m.search_error(),
          Icon: RotateCwIcon,
          run: onRetry,
          title: m.search_retry(),
          value: "retry",
        },
      ];
  // Groups in the order of their best hit, so the first row, which cmdk
  // selects, is the ranking's first: "champion" must not open a page that
  // merely mentions it. With no query the index order holds (pages first),
  // and the actions, appended last, stay last.
  const groups = [...new Set(entries.map((entry) => entry.group))];
  return (
    <>
      {groups.map((group) => (
        <CommandGroup heading={HEADINGS[group]()} key={group}>
          {entries
            .filter((entry) => entry.group === group)
            .map((entry) => (
              <Item entry={entry} key={entry.value} />
            ))}
        </CommandGroup>
      ))}
    </>
  );
}

/** "Sin resultados" once the index is in, when cmdk counts no row. */
function NoResults() {
  use(loadIndex(getLocale()));
  return <CommandEmpty>{m.search_empty()}</CommandEmpty>;
}

/** The first screen of results while the index loads: a group's heading and
 * more rows than fit, cut where the list is (CommandList's max-h-72), so the
 * palette opens at the size it keeps. */
function ResultsSkeleton() {
  return (
    <div aria-hidden="true" className="max-h-72 overflow-hidden p-1">
      <div className="px-2 py-1.5 text-xs">
        <SkeletonText className="w-8" />
      </div>
      <SkeletonRows count={6}>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <Skeleton className="size-4" />
          <div className="grow">
            <div className="text-sm">
              <SkeletonText className="w-36" />
            </div>
            <div className="text-xs">
              <SkeletonText className="w-full" />
            </div>
          </div>
        </div>
      </SkeletonRows>
    </div>
  );
}

function lightOnServer() {
  return false;
}

/**
 * The search palette (brief 03), loaded on the first open by
 * search-launcher.tsx. Our own ranking (src/lib/search), not cmdk's filter:
 * it is accent blind and the same as /.well-known/search. Enter goes, Esc
 * closes. `email` adds "Copiar correo" once the site has a public address.
 */
export function CommandPalette({
  email,
  finalFocus,
  onOpenChange,
  open,
}: Readonly<{
  email: string | null;
  finalFocus: ComponentProps<typeof CommandDialog>["finalFocus"];
  onOpenChange: (open: boolean) => void;
  open: boolean;
}>) {
  const navigate = useNavigate();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, lightOnServer);
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);
  // One clock per open: a cohort ending tonight stays until the next open.
  const [now] = useState(() => new Date());

  const go = useCallback(
    (path: string) => {
      onOpenChange(false);
      // The public URL: the router's rewrite takes the locale back out.
      navigate({ href: localizeHref(path) });
    },
    [navigate, onOpenChange]
  );
  const retry = useCallback(() => {
    loading = null;
    setAttempt((count) => count + 1);
  }, []);
  const other: Locale = getLocale() === "es" ? "en" : "es";

  const contact: Entry = {
    group: "action",
    hint: null,
    Icon: MailIcon,
    run: () => go("/contacto"),
    title: m.search_action_contact(),
    value: "action-contact",
  };
  const language: Entry | null = __FEATURE_EN__
    ? {
        group: "action",
        hint: m.language_switch(),
        Icon: LanguagesIcon,
        // A full load, as the language switch does: the locale is the URL's.
        // The section's anchor is the same in both languages: it goes along.
        run: () =>
          window.location.assign(
            `${localizeHref(pathname, { locale: other })}${window.location.hash}`
          ),
        title: m.search_action_language(),
        value: "action-language",
      }
    : null;
  const theme: Entry = {
    group: "action",
    hint: null,
    Icon: dark ? SunIcon : MoonIcon,
    run: () => {
      setDarkTheme(!dark);
      onOpenChange(false);
    },
    title: dark ? m.search_action_theme_light() : m.theme_dark(),
    value: "action-theme",
  };
  const copyEmail: Entry | null = email
    ? {
        group: "action",
        // The title stays put, so a query that found the row keeps it.
        hint: copied ? m.search_copied() : email,
        Icon: CopyIcon,
        run: () => {
          navigator.clipboard.writeText(email).then(
            () => setCopied(true),
            () => setCopied(false)
          );
        },
        title: m.search_action_copy_email(),
        value: "action-email",
      }
    : null;
  const actions = [contact, language, theme, copyEmail].filter(
    (action) => action !== null
  );

  return (
    <CommandDialog
      className="sm:max-w-lg"
      finalFocus={finalFocus}
      onOpenChange={onOpenChange}
      open={open}
    >
      <Command label={m.ui_search_title()} loop shouldFilter={false}>
        <CommandInput
          onValueChange={setQuery}
          placeholder={m.search_placeholder()}
          value={query}
        />
        {/* cmdk labels the listbox "Suggestions" unless told otherwise. */}
        <CommandList label={m.search_results()}>
          <Suspense fallback={null}>
            <Results
              actions={actions}
              go={go}
              key={attempt}
              now={now}
              onRetry={retry}
              query={query}
            />
          </Suspense>
        </CommandList>
        {/* After the listbox, not in it: a listbox may hold only options and
            groups, and text in an empty one fails axe's
            aria-required-children. The list stays mounted, so the input's
            aria-controls always names it. */}
        <Suspense
          fallback={
            <>
              <p aria-live="polite" className="sr-only">
                {m.search_loading()}
              </p>
              <ResultsSkeleton />
            </>
          }
        >
          <NoResults key={attempt} />
        </Suspense>
        {/* Says "Correo copiado" to a screen reader as the label changes. */}
        <p aria-live="polite" className="sr-only">
          {copied ? m.search_copied() : ""}
        </p>
      </Command>
    </CommandDialog>
  );
}
