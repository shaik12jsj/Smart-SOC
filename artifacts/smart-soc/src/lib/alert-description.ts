import { format } from 'date-fns';

export interface ParsedAlertDescription {
  summary: string;
  tags: string[];
  riskLabel: string | null;
  reason: string | null;
  latestDetection: string | null;
}

const METADATA_PREFIXES = ['sid ', 'wazuh rule ', 'level ', 'agent:', 'mitre:', 'tactic:'];

function cleanSummarySegment(segment: string): string {
  const lower = segment.toLowerCase();
  if (lower.includes('et scan') && lower.includes('nmap')) {
    return 'Nmap network port and service reconnaissance probe detected';
  }
  return segment;
}

/**
 * Parses SmartSOC alert description blocks into clean summary text, metadata tags,
 * risk score details, and localized latest-detection timestamp.
 */
export function parseAlertDescription(raw?: string | null): ParsedAlertDescription {
  if (!raw) {
    return { summary: '', tags: [], riskLabel: null, reason: null, latestDetection: null };
  }

  let riskLabel: string | null = null;
  let reason: string | null = null;
  let latestDetection: string | null = null;
  const headerLines: string[] = [];

  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('SmartSOC Risk:')) {
      riskLabel = line.replace('SmartSOC Risk:', '').trim();
    } else if (line.startsWith('Reason:')) {
      reason = line.replace('Reason:', '').trim();
    } else if (line.startsWith('Latest detection:')) {
      const iso = line.replace('Latest detection:', '').trim();
      const dt = new Date(iso);
      latestDetection = !Number.isNaN(dt.getTime()) ? format(dt, 'MMM dd, yyyy h:mm:ss a') : iso;
    } else {
      headerLines.push(line);
    }
  }

  const headerText = headerLines.join(' ');
  const tags: string[] = [];
  const summaryParts: string[] = [];

  if (headerText.includes(' | ')) {
    const parts = headerText
      .split('|')
      .map((p) => p.trim())
      .filter(Boolean);

    const hasNmap = parts.some((p) => p.toLowerCase().includes('nmap'));
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (hasNmap && lower === 'web application attack') {
        continue;
      }
      if (METADATA_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
        tags.push(part);
      } else {
        const cleaned = cleanSummarySegment(part);
        if (cleaned && !summaryParts.includes(cleaned)) {
          summaryParts.push(cleaned);
        }
      }
    }
  } else if (headerText) {
    summaryParts.push(cleanSummarySegment(headerText));
  }

  return {
    summary: summaryParts.join(' — ') || headerText,
    tags,
    riskLabel,
    reason,
    latestDetection,
  };
}
