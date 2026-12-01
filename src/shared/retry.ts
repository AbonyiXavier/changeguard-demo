export interface RetryOptions {
  maxAttempts: number;
  shouldRetry: (error: unknown) => boolean;
  waitBeforeRetry: (attempt: number) => Promise<void>;
}

export async function retry<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  if (!Number.isSafeInteger(options.maxAttempts) || options.maxAttempts < 1) {
    throw new RangeError("maxAttempts must be a positive safe integer");
  }

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error: unknown) {
      if (attempt >= options.maxAttempts || !options.shouldRetry(error)) {
        throw error;
      }

      await options.waitBeforeRetry(attempt);
    }
  }
}
