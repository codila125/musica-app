import { type ErrorReport, mailDraftUrl } from '@/features/crash-report/error-report.service';
import { openExternalUrl } from '@/lib/external-share';

export function shareErrorReport(report: ErrorReport): Promise<void> {
  return openExternalUrl(mailDraftUrl(report)).then(() => undefined);
}
