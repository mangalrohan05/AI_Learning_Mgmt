'use client';

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export function BackendWakeBanner() {
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let settled = false;

    const slowTimer = setTimeout(() => {
      if (!settled) {
        setWaking(true);
      }
    }, 3000);

    fetch(`${API_BASE_URL}/health`, { signal: controller.signal })
      .catch(() => {
        // Ignore abort/network failures here; individual pages handle request errors
      })
      .finally(() => {
        settled = true;
        clearTimeout(slowTimer);
        setWaking(false);
      });

    return () => {
      settled = true;
      clearTimeout(slowTimer);
      controller.abort();
    };
  }, []);

  if (!waking) return null;

  return (
    <div className="border-b border-border bg-muted/60 px-6 py-2 text-xs text-muted-foreground flex items-center gap-2">
      <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
      <span>
        Waking up backend server — first request after inactivity may take up to 30 seconds.
      </span>
    </div>
  );
}
