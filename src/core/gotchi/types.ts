import {
  CaptureRecord,
  CompanionId,
  CompanionProfile,
  ExportFormatSelection,
  ProtocolCategory,
} from '../../data/seedData';
import { ExportBundleItem } from '../../utils/workbenchLogic';

export interface CaptureManagerInterface {
  readonly defaultFolder: string;
  readonly supportedProtocols: ProtocolCategory[];
  filterOwnedCaptures: (captures: CaptureRecord[], query?: string) => CaptureRecord[];
  createStudyCapture: (draft: Omit<CaptureRecord, 'id' | 'timestamp'>) => CaptureRecord;
  exportCaptures: (
    captures: CaptureRecord[],
    formats: ExportFormatSelection
  ) => ExportBundleItem[];
}

export interface DomainSpecialtySummary {
  domainName: string;
  primaryViewTab: 'captures' | 'ble-audio' | 'defense' | 'bounty';
  capabilities: string[];
}

export interface GotchiAgentModule<TSpecialty = Record<string, unknown>> {
  readonly id: CompanionId;
  readonly profile: CompanionProfile;
  readonly captures: CaptureManagerInterface;
  readonly specialtyMeta: DomainSpecialtySummary;
  readonly specialty: TSpecialty;
}
