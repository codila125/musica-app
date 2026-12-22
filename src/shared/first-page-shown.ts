import { createOneTimeSignal, type OneTimeSignal } from './utils/one-time-signal';

/** Sent when the first page has something to show, so the launch animation can make way for it. */
export const firstPageShown: OneTimeSignal = createOneTimeSignal();
