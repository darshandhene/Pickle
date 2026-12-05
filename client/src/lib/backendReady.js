const DEFAULT_WAIT_MS = 75_000;
const REQUEST_TIMEOUT_MS = 5_000;
const RETRY_INTERVAL_MS = 2_500;

function pause(ms, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish, { once: true });
  });
}

export async function waitForBackend(check, signal, {
  timeoutMs = DEFAULT_WAIT_MS,
  intervalMs = RETRY_INTERVAL_MS,
} = {}) {
  const end = Date.now() + timeoutMs;
  while (!signal.aborted && Date.now() < end) {
    const requestSignal = AbortSignal.any([
      signal,
      AbortSignal.timeout(Math.max(1, Math.min(REQUEST_TIMEOUT_MS, end - Date.now()))),
    ]);
    try {
      if (await check(requestSignal)) return !signal.aborted;
    } catch {
      // A network error or timed-out request can happen while the backend wakes.
    }
    await pause(Math.max(0, Math.min(intervalMs, end - Date.now())), signal);
  }
  return false;
}
