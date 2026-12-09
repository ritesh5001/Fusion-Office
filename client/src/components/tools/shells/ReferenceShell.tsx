"use client";

/**
 * Layout for references (status codes, MIME types, shortcuts): search, group
 * filters and a list where every entry has its own link (#404). The full list
 * is in the page's HTML, so it's readable and searchable without JavaScript.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ReferenceSpec<R> {
  rows: R[];
  id: (row: R) => string;
  group: (row: R) => string;
  groups: { id: string; label: string; blurb?: string }[];
  /** Text the search box matches. */
  haystack: (row: R) => string;
  Row: (p: { row: R; active: boolean }) => ReactNode;
  placeholder: string;
}

export function ReferenceShell<R>({ spec }: { spec: ReferenceSpec<R> }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);

  // A link like /tools/http-status#429 jumps to that entry.
  useEffect(() => {
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      setActive(id);
      requestAnimationFrame(() => document.getElementById(`ref-${id}`)?.scrollIntoView({ block: "center" }));
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => spec.rows.filter((r) => (!group || spec.group(r) === group) && (!q || spec.haystack(r).toLowerCase().includes(q))), [spec, group, q]);

  return (
    <div className="space-y-4">
      <div className="card space-y-3 px-4 py-3.5">
        <label className="relative flex h-11 items-center rounded-lg bg-sunken ring-1 ring-line-strong focus-within:ring-2 focus-within:ring-brand-500">
          <span className="sr-only">Search</span>
          <Search className="ml-3 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={spec.placeholder} className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-fg outline-none placeholder:text-fg-subtle [&::-webkit-search-cancel-button]:hidden" />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="mr-1 flex h-8 w-8 items-center justify-center rounded-md text-fg-muted hover:bg-raised" aria-label="Clear search">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
          {[{ id: null, label: "All" }, ...spec.groups].map((g) => (
            <button
              key={g.id ?? "all"}
              type="button"
              aria-pressed={group === g.id}
              onClick={() => setGroup(g.id)}
              className={cn("rounded-full px-3 py-1 text-[12.5px] ring-1 ring-inset", group === g.id ? "bg-fg text-app ring-fg" : "text-fg-muted ring-line-strong hover:bg-raised hover:text-fg")}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {q ? `${shown.length} matches` : ""}
      </p>

      {shown.length === 0 ? (
        <p className="card px-4 py-6 text-center text-[14px] text-fg-muted">Nothing matches “{query}”.</p>
      ) : (
        spec.groups
          .filter((g) => shown.some((r) => spec.group(r) === g.id))
          .map((g) => (
            <section key={g.id} aria-labelledby={`refgroup-${g.id}`} className="card overflow-hidden">
              <header className="border-b border-line px-4 py-3">
                <h2 id={`refgroup-${g.id}`} className="text-[15px] font-semibold text-fg">
                  {g.label}
                </h2>
                {g.blurb && <p className="text-[12.5px] text-fg-muted">{g.blurb}</p>}
              </header>
              <ul className="divide-y divide-line">
                {shown
                  .filter((r) => spec.group(r) === g.id)
                  .map((r) => {
                    const id = spec.id(r);
                    return (
                      <li key={id} id={`ref-${id}`} className={cn("scroll-mt-24 px-4 py-3 transition-colors", active === id && "bg-accent/[0.07]")}>
                        <spec.Row row={r} active={active === id} />
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))
      )}
    </div>
  );
}
