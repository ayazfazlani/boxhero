"use client";

import { useEffect } from "react";

export default function WorkspaceError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[workspace render] failed to load workspace:", error);
  }, [error]);

  return (
    <main className="saas-shell saas-error-page">
      <section className="saas-card" role="alert">
        <span className="muted">WORKSPACE UNAVAILABLE</span>
        <h1>We couldn’t load this page</h1>
        <p>
          A temporary error prevented this workspace from loading. Check your
          connection and try again. If it continues, contact support with this
          reference.
        </p>
        {error.digest && <small>Reference: {error.digest}</small>}
        <button className="button primary" type="button" onClick={retry}>
          Try again
        </button>
      </section>
    </main>
  );
}
