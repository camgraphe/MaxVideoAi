export type FocusMetric = 'signups' | 'active' | 'topups' | 'charges';
export type ChartGranularity = 'daily' | 'weekly';

export type PageProps = {
  searchParams?: Promise<{
    range?: string;
    view?: string;
    days?: string | string[];
    grain?: string | string[];
    compare?: string | string[];
    excludeAdmin?: string | string[];
    focus?: string | string[];
    asOf?: string;
  }>;
};

export type ChartPoint = {
  date: string;
  label: string;
  value: number;
  bucketDays?: number;
  registrationWindow?: { from: string; to: string };
};

export type SmallStat = {
  label: string;
  value: string;
  helper?: string;
  tone?: 'default' | 'success' | 'warning';
};

export type PulseCard = {
  label: string;
  value: string;
  previousValue: string;
  delta: string;
  helper: string;
  tone?: 'default' | 'success' | 'warning';
};

export type PrioritySignal = {
  label: string;
  value: string;
  helper: string;
  href: string;
  tone?: 'default' | 'success' | 'warning';
};

export type RevenueBoardRow = {
  label: string;
  current: string;
  previous: string;
  delta: string;
  helper: string;
  tone?: 'default' | 'success' | 'warning';
};

export type DeltaSnapshot = {
  current: number;
  previous: number;
  absoluteChange: number;
  ratioChange: number | null;
};

export type ChartTheme = {
  bar: string;
  line: string;
};

export type FunnelStep = {
  label: string;
  value: number;
  helper: string;
  shareOfStart: number;
  conversionFromPrevious: number | null;
  accent: string;
};

export type LedgerRow = {
  date: string;
  signups: number | null;
  active: number | null;
  topupsUsd: number | null;
  grossChargesUsd: number | null;
  refundsUsd: number | null;
  netSpendUsd: number | null;
};

export type FocusMetricData = {
  key: FocusMetric;
  label: string;
  description: string;
  theme: ChartTheme;
  currentPoints: ChartPoint[];
  previousPoints: ChartPoint[];
  currentTotal: number | null;
  previousTotal: number | null;
  weeklyValues?: { current: number[]; previous: number[] };
  stats: SmallStat[];
  valueKind: 'count' | 'currency';
  unavailable?: string;
};
