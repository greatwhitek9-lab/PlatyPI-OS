import {
  CaptureRecord,
  ExportFormatSelection,
  ProtocolCategory,
} from '../../data/seedData';
import { ExportBundleItem, filterCaptures, formatCaptureExport } from '../../utils/workbenchLogic';
import { CaptureManagerInterface } from './types';

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function createSharedCaptureManager(
  defaultFolder: string,
  supportedProtocols: ProtocolCategory[]
): CaptureManagerInterface {
  return {
    defaultFolder,
    supportedProtocols,
    filterOwnedCaptures(captures: CaptureRecord[], query = ''): CaptureRecord[] {
      const scoped = captures.filter((c) => supportedProtocols.includes(c.protocol));
      return filterCaptures(scoped, 'All', query);
    },
    createStudyCapture(draft: Omit<CaptureRecord, 'id' | 'timestamp'>): CaptureRecord {
      return {
        ...draft,
        folder: draft.folder || defaultFolder,
        id: `cap-${draft.protocol.toLowerCase()}-${Date.now()}`,
        timestamp: formatTimestamp(new Date()),
      };
    },
    exportCaptures(
      captures: CaptureRecord[],
      formats: ExportFormatSelection
    ): ExportBundleItem[] {
      return formatCaptureExport(captures, formats);
    },
  };
}
