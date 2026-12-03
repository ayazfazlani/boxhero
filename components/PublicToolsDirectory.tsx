"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PublicTool } from "@/lib/public-tools";

export function PublicToolsDirectory({ tools }: { tools: PublicTool[] }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) return tools;
    return tools.filter((tool) =>
      [tool.name, tool.category, tool.summary, ...tool.useCases]
        .some((value) => value.toLocaleLowerCase().includes(search))
    );
  }, [query, tools]);

  return (
    <>
      <label className="public-tools-search">
        <span>Find a tool</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search barcode, stock, price…"
        />
      </label>
      <p className="public-tools-count" aria-live="polite">
        Showing {filtered.length} of {tools.length} free browser tools
      </p>
      {filtered.length ? (
        <div className="public-tools-grid">
          {filtered.map((tool) => (
            <article className="public-tool-card" key={tool.slug}>
              <span>{tool.category}</span>
              <h2><Link href={`/tools/${tool.slug}`}>{tool.name}</Link></h2>
              <p>{tool.summary}</p>
              <Link className="public-tool-card-link" href={`/tools/${tool.slug}`}>
                Open tool <span aria-hidden="true">→</span>
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <p className="public-pricing-empty" role="status">No tools match that search. Try another product or stock term.</p>
      )}
    </>
  );
}
