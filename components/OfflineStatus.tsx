"use client";

import { useEffect, useState } from "react";

export default function OfflineStatus() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const updateStatus = () => setOffline(!navigator.onLine);
    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="offline-status" role="status" aria-live="polite">
      You&apos;re offline. Live inventory and sales need a connection; reconnect before saving changes.
    </div>
  );
}
