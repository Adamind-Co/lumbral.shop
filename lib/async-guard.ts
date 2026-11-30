/**
 * Envuelve una promesa con un timeout máximo para evitar "loadings eternos"
 * si la base de datos o una llamada externa no responde a tiempo.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  ms = 8000,
  label = "Database query"
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`[Luma Timeout] ${label} superó ${ms}ms`));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
