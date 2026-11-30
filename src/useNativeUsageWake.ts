import { useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { invoke, isTauri } from '@tauri-apps/api/core';

function setWake(deadline: number | null) {
  // The renderer's ordinary timer and resume listeners remain available if the bridge fails.
  void invoke('set_usage_wake', { deadline }).catch(() => {});
}

export function useNativeUsageWake(nextDeadline: number, recheck: () => void) {
  const latest = useRef(recheck);
  latest.current = recheck;
  const nativeMac = isTauri() && document.documentElement.classList.contains('native-macos');
  const deadline = Number.isFinite(nextDeadline) ? Math.ceil(nextDeadline) : null;
  useLayoutEffect(() => {
    if (!nativeMac) return;
    // WebKit can suspend both timers and queued React work while the panel is closed.
    // Evaluate the clock and commit the resulting status while native code has woken it.
    const wake = () => flushSync(() => latest.current());
    window.addEventListener('meterluma-usage-wake', wake);
    return () => { window.removeEventListener('meterluma-usage-wake', wake); setWake(null); };
  }, [nativeMac]);
  useLayoutEffect(() => {
    if (nativeMac) setWake(deadline);
  }, [nativeMac, deadline]);
}
