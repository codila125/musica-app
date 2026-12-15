import {
  act,
  type RenderHookOptions,
  type RenderHookResult,
  renderHook,
} from '@testing-library/react';

/** Renders a hook and flushes its initial asynchronous effects inside act. */
export async function renderHookAct<Result, Props>(
  callback: (initialProps: Props) => Result,
  options?: RenderHookOptions<Props>,
): Promise<RenderHookResult<Result, Props>> {
  let view!: RenderHookResult<Result, Props>;
  await act(async () => {
    view = renderHook(callback, options);
  });
  return view;
}

/** Runs an update and flushes the asynchronous effects it starts inside act. */
export async function actAsync(callback: () => void): Promise<void> {
  await act(async () => {
    callback();
  });
}
