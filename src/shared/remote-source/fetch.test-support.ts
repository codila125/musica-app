export const originalFetch: typeof fetch = globalThis.fetch;

export const capturedRequest: { url: string; init: RequestInit | undefined } = {
  url: '',
  init: undefined,
};

function stubFetch(
  handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
): void {
  globalThis.fetch = Object.assign(handler, { preconnect: originalFetch.preconnect });
}

export function restoreFetch(): void {
  globalThis.fetch = originalFetch;
  capturedRequest.url = '';
  capturedRequest.init = undefined;
}

export function respondWith(response: Response): void {
  stubFetch(async () => response);
}

export function rejectWith(error: Error): void {
  stubFetch(async () => {
    throw error;
  });
}

export function respondWithCapturedUrl(response: Response): void {
  stubFetch(async (input, init) => {
    capturedRequest.url = input.toString();
    capturedRequest.init = init;
    return response;
  });
}

export function respondInOrder(responses: readonly Response[]): void {
  let responseIndex = 0;
  stubFetch(async () => {
    const response = responses[responseIndex];
    if (response === undefined) throw new Error('unexpected request');
    responseIndex += 1;
    return response;
  });
}
