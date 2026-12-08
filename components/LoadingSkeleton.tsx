function SkeletonContent() {
  return (
    <>
      <div className="ui-skeleton-heading">
        <span className="ui-skeleton-block ui-skeleton-title" />
        <span className="ui-skeleton-block ui-skeleton-copy" />
      </div>
      <div className="ui-skeleton-metrics">
        {[0, 1, 2].map((item) => <span className="ui-skeleton-block" key={item} />)}
      </div>
      <div className="ui-skeleton-panel">
        <span className="ui-skeleton-block ui-skeleton-panel-title" />
        {[0, 1, 2, 3, 4].map((item) => <span className="ui-skeleton-block ui-skeleton-row" key={item} />)}
      </div>
    </>
  );
}

export function PageContentSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <section
      className={`ui-page-skeleton${compact ? " compact" : ""}`}
      role="status"
      aria-label="Loading page content"
      aria-busy="true"
    >
      <span className="ui-skeleton-sr-only">Loading page content</span>
      <SkeletonContent />
    </section>
  );
}

export function PublicRouteSkeleton() {
  return (
    <div className="public-root-wrapper ui-public-route-skeleton" role="status" aria-label="Loading page" aria-busy="true">
      <span className="ui-skeleton-sr-only">Loading page</span>
      <header className="ui-skeleton-public-nav">
        <span className="ui-skeleton-block" />
        <span className="ui-skeleton-block" />
      </header>
      <main className="public-container">
        <SkeletonContent />
      </main>
    </div>
  );
}
