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

/** Answers every request with a fresh 200 JSON response, so a body is never read twice. */
export function respondWithJson(body: unknown): void {
  stubFetch(async () => new Response(JSON.stringify(body), { status: 200 }));
}

/** Like `respondWithJson`, and records the latest request in `capturedRequest`. */
export function respondWithCapturedJson(body: unknown): void {
  stubFetch(async (input, init) => {
    capturedRequest.url = input.toString();
    capturedRequest.init = init;
    return new Response(JSON.stringify(body), { status: 200 });
  });
}

export function respondWithCapturedUrl(response: Response): void {
  stubFetch(async (input, init) => {
    capturedRequest.url = input.toString();
    capturedRequest.init = init;
    return response;
  });
}

/** Never answers, but records the request so a test can inspect its abort signal. */
export function respondWithPending(): void {
  stubFetch(async (input, init) => {
    capturedRequest.url ||= input.toString();
    capturedRequest.init ??= init;
    return new Promise<Response>(() => {});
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
