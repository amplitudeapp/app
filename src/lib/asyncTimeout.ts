export const AUTH_REQUEST_TIMEOUT_MS = 15_000;
export const AUTH_TIMEOUT_ERROR = 'AUTH_TIMEOUT';

export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutError = AUTH_TIMEOUT_ERROR
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutError)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
