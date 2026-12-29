export type AiMemoryCategory =
  | "calibration"
  | "troubleshooting"
  | "governance"
  | "incident"
  | "preference"
  | "hardware_baseline";

export type AiMemorySource =
  | "manual"
  | "ai_governance"
  | "ai_calibration"
  | "ai_troubleshooting"
  | "guidance_bot"
  | "mcp"
  | "system";

export interface AiMemoryEntry {
  id: string;
  category: AiMemoryCategory;
  title: string;
  content: string;
  tags: string[];
  nodeId: string | null;
  pinned: boolean;
  confidence: number | null;
  source: AiMemorySource;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiGovernanceSchedule {
  enabled: boolean;
  intervalMinutes: number;
  dryRunOnly: boolean;
  cooldownMinutes: number;
  autoBackupEnabled: boolean;
  maxBackups: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastStatus: "ok" | "skipped" | "error" | null;
  lastSummary: string | null;
  lastComplianceScore: number | null;
  updatedAt: string;
}

export interface RotatingBackupMeta {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface AiGovernancePolicy {
  maxThermalC: number;
  minBatteryPercent: number;
  enforceIdempotency: boolean;
  requireApprovalForMutating: boolean;
  allowAutonomousJobEnqueue: boolean;
  memoryAutoCapture: boolean;
  maxContextMemories: number;
  updatedAt: string;
}

export interface AiDiagnosticRecord {
  id: string;
  mode: "governance" | "calibration" | "troubleshooting";
  nodeId: string | null;
  title: string;
  summary: string;
  riskScore: number | null;
  modelUsed: string;
  memoryIdsUsed: string[];
  savedMemoryId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export const AI_MEMORY_CATEGORIES: Array<{
  id: AiMemoryCategory;
  label: string;
  description: string;
}> = [
  {
    id: "hardware_baseline",
    label: "Hardware Baseline",
    description: "Verified SoC, kernel, RAM, and firmware profiles per node.",
  },
  {
    id: "calibration",
    label: "Calibration",
    description: "Tuned CPU masks, SQLite MMAP sizes, thermal ceilings, and MTU values.",
  },
  {
    id: "troubleshooting",
    label: "Troubleshooting",
    description: "Root-cause analyses and working recovery commands.",
  },
  {
    id: "governance",
    label: "Governance",
    description: "Policy audits, risk findings, and compliance decisions.",
  },
  {
    id: "incident",
    label: "Incident",
    description: "Past outages, thermal spikes, or failed jobs with resolutions.",
  },
  {
    id: "preference",
    label: "Preference",
    description: "Operator conventions, naming rules, and environment constraints.",
  },
];
