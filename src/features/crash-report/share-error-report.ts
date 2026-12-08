import { type ErrorReport, mailDraftUrl } from '@/features/crash-report/error-report.service';
import { openExternalUrl, openShareSheet } from '@/lib/external-share';

export type ShareOutcome = 'opened' | 'failed';

export async function shareErrorReport(report: ErrorReport): Promise<ShareOutcome> {
  try {
    await openExternalUrl(mailDraftUrl(report));
    return 'opened';
  } catch {
    // No mail app can open the draft, so the share sheet is the next channel.
  }
  try {
    await openShareSheet({ message: report.body, subject: report.subject });
    return 'opened';
  } catch {
    return 'failed';
  }
}
