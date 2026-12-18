import Link from "next/link";

export default function OfflinePage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#f5f7f5",
        color: "#23332a",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <section style={{ maxWidth: 480, textAlign: "center" }}>
        <p style={{ color: "#157b55", fontWeight: 700 }}>POS for Shops</p>
        <h1>You&apos;re offline</h1>
        <p>
          A reconnect screen is available, but live inventory and sales require
          an internet connection. Reconnect to continue; unsaved changes are
          not stored offline.
        </p>
        <Link href="/" style={{ color: "#157b55", fontWeight: 700 }}>
          Try again
        </Link>
      </section>
    </main>
  );
}
