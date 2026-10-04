type Transfer = {
  readonly start: () => Promise<string | null>;
  readonly signal?: AbortSignal;
  readonly resolve: (uri: string | null) => void;
  readonly reject: (error: unknown) => void;
  readonly priority: number;
  readonly dispose: () => void;
};

const MAX_TRANSFERS = 2;
const pending: Transfer[] = [];
let running = 0;

function drain(): void {
  while (running < MAX_TRANSFERS && pending.length > 0) {
    pending.sort((left, right) => right.priority - left.priority);
    const transfer = pending.shift();
    if (!transfer) return;
    transfer.dispose();
    if (transfer.signal?.aborted) {
      transfer.resolve(null);
      continue;
    }
    running += 1;
    void transfer
      .start()
      .then(transfer.resolve, transfer.reject)
      .finally(() => {
        running -= 1;
        drain();
      });
  }
}

export function scheduleTrackTransfer(
  start: () => Promise<string | null>,
  options: { readonly signal?: AbortSignal; readonly isOfflineSave?: boolean } = {},
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const transfer: Transfer = {
      start,
      resolve,
      reject,
      signal: options.signal,
      priority: options.isOfflineSave ? 1 : 0,
      dispose: () => options.signal?.removeEventListener('abort', cancel),
    };
    pending.push(transfer);
    const cancel = (): void => {
      const index = pending.indexOf(transfer);
      if (index === -1) return;
      pending.splice(index, 1);
      transfer.dispose();
      resolve(null);
    };
    options.signal?.addEventListener('abort', cancel, { once: true });
    drain();
  });
}
