export type SscTierValue = 'TIER_1' | 'TIER_2';
export type SscSectionValue =
  | 'REASONING'
  | 'GENERAL_AWARENESS'
  | 'QUANT'
  | 'ENGLISH'
  | 'COMPUTER';
export type SscTestModeValue = 'RANDOM_FULL' | 'SECTIONAL' | 'DEST_TYPING';
export type SscAttemptStatusValue =
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'TIME_UP'
  | 'AUTO_SUBMITTED_CHEAT';

export type PaletteState =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked'
  | 'answered_marked';

export interface SscSectionBlueprint {
  key: string;
  label: string;
  section: SscSectionValue;
  moduleName: string;
  questionCount: number;
  marksPositive: number;
  marksNegative: number;
  sectionTimeSeconds: number | null; // null = shared composite timer (Tier 1)
  timerGroupKey?: string; // Tier 2 shares 60m across Sec I (Math+Reasoning) & Sec II (English+GA)
  qualifyingOnly?: boolean;
}

export const TIER_1_BLUEPRINT: SscSectionBlueprint[] = [
  {
    key: 'T1_REASONING',
    label: 'General Intelligence & Reasoning',
    section: 'REASONING',
    moduleName: 'Part A: Reasoning',
    questionCount: 25,
    marksPositive: 2,
    marksNegative: 0.5,
    sectionTimeSeconds: null,
  },
  {
    key: 'T1_GA',
    label: 'General Awareness',
    section: 'GENERAL_AWARENESS',
    moduleName: 'Part B: General Awareness',
    questionCount: 25,
    marksPositive: 2,
    marksNegative: 0.5,
    sectionTimeSeconds: null,
  },
  {
    key: 'T1_QUANT',
    label: 'Quantitative Aptitude',
    section: 'QUANT',
    moduleName: 'Part C: Quantitative Aptitude',
    questionCount: 25,
    marksPositive: 2,
    marksNegative: 0.5,
    sectionTimeSeconds: null,
  },
  {
    key: 'T1_ENGLISH',
    label: 'English Comprehension',
    section: 'ENGLISH',
    moduleName: 'Part D: English Comprehension',
    questionCount: 25,
    marksPositive: 2,
    marksNegative: 0.5,
    sectionTimeSeconds: null,
  },
];

export const TIER_2_BLUEPRINT: SscSectionBlueprint[] = [
  {
    key: 'T2_SEC1_MATH',
    label: 'Sec I · Mathematical Abilities',
    section: 'QUANT',
    moduleName: 'Section I - Module I: Mathematical Abilities',
    questionCount: 30,
    marksPositive: 3,
    marksNegative: 1,
    sectionTimeSeconds: 3600,
    timerGroupKey: 'T2_SEC_1',
  },
  {
    key: 'T2_SEC1_REASONING',
    label: 'Sec I · Reasoning & GI',
    section: 'REASONING',
    moduleName: 'Section I - Module II: Reasoning & General Intelligence',
    questionCount: 30,
    marksPositive: 3,
    marksNegative: 1,
    sectionTimeSeconds: 3600,
    timerGroupKey: 'T2_SEC_1',
  },
  {
    key: 'T2_SEC2_ENGLISH',
    label: 'Sec II · English Language',
    section: 'ENGLISH',
    moduleName: 'Section II - Module I: English Language & Comprehension',
    questionCount: 45,
    marksPositive: 3,
    marksNegative: 1,
    sectionTimeSeconds: 3600,
    timerGroupKey: 'T2_SEC_2',
  },
  {
    key: 'T2_SEC2_GA',
    label: 'Sec II · General Awareness',
    section: 'GENERAL_AWARENESS',
    moduleName: 'Section II - Module II: General Awareness',
    questionCount: 25,
    marksPositive: 3,
    marksNegative: 1,
    sectionTimeSeconds: 3600,
    timerGroupKey: 'T2_SEC_2',
  },
  {
    key: 'T2_SEC3_COMPUTER',
    label: 'Sec III · Computer Knowledge',
    section: 'COMPUTER',
    moduleName: 'Section III - Module I: Computer Knowledge (Qualifying)',
    questionCount: 20,
    marksPositive: 3,
    marksNegative: 1,
    sectionTimeSeconds: 900,
    timerGroupKey: 'T2_SEC_3',
    qualifyingOnly: true,
  },
];

export const SECTION_LABELS: Record<SscSectionValue, string> = {
  REASONING: 'General Intelligence & Reasoning',
  GENERAL_AWARENESS: 'General Awareness',
  QUANT: 'Quantitative Aptitude',
  ENGLISH: 'English Comprehension',
  COMPUTER: 'Computer Knowledge',
};

export interface VerifiedCutoffSeed {
  examCycle: string;
  tier: SscTierValue;
  category: string;
  postGroup: string;
  cutoffMarks: number;
  maxMarks: number;
  notes: string;
  sourceLabel: string;
  sourceUrl: string;
  isLatest: boolean;
}

export const INITIAL_UR_CUTOFF_SEEDS: VerifiedCutoffSeed[] = [
  {
    examCycle: 'SSC CGL 2025',
    tier: 'TIER_1',
    category: 'UR',
    postGroup: 'All Other Posts (General)',
    cutoffMarks: 136.4,
    maxMarks: 200,
    notes: 'Official SSC CGL 2025 Tier-1 normalized UR cutoff (revised via corrigendum).',
    sourceLabel: 'SSC Official Portal (ssc.gov.in)',
    sourceUrl: 'https://ssc.gov.in/portal/results',
    isLatest: true,
  },
  {
    examCycle: 'SSC CGL 2025',
    tier: 'TIER_1',
    category: 'UR',
    postGroup: 'Junior Statistical Officer (JSO)',
    cutoffMarks: 153.46,
    maxMarks: 200,
    notes: 'Official SSC CGL 2025 Tier-1 List-1 (JSO) UR cutoff.',
    sourceLabel: 'SSC Official Portal (ssc.gov.in)',
    sourceUrl: 'https://ssc.gov.in/portal/results',
    isLatest: false,
  },
  {
    examCycle: 'SSC CGL 2024',
    tier: 'TIER_1',
    category: 'UR',
    postGroup: 'All Other Posts (General)',
    cutoffMarks: 152.97,
    maxMarks: 200,
    notes: 'Reference prior cycle SSC CGL 2024 Tier-1 UR cutoff.',
    sourceLabel: 'SSC Official Portal Archive (ssc.gov.in)',
    sourceUrl: 'https://ssc.gov.in/portal/results',
    isLatest: false,
  },
  {
    examCycle: 'SSC CGL 2025',
    tier: 'TIER_2',
    category: 'UR',
    postGroup: 'Paper-I Merit Baseline (Excise / TA / ASO)',
    cutoffMarks: 319.0,
    maxMarks: 390,
    notes: 'Official UR final merit closing band (308–362 across Group B/C posts; Computer qualifying >= 30%).',
    sourceLabel: 'SSC Official Final Merit List (ssc.gov.in)',
    sourceUrl: 'https://ssc.gov.in/portal/results',
    isLatest: true,
  },
  {
    examCycle: 'SSC CGL 2025',
    tier: 'TIER_2',
    category: 'UR',
    postGroup: 'Assistant Section Officer (CSS) Target',
    cutoffMarks: 331.0,
    maxMarks: 390,
    notes: 'High-preference ASO in CSS UR closing score benchmark out of 390.',
    sourceLabel: 'SSC Official Final Merit List (ssc.gov.in)',
    sourceUrl: 'https://ssc.gov.in/portal/results',
    isLatest: false,
  },
];

export const SSC_DEST_PASSAGES: {
  id: string;
  title: string;
  targetKeyDepressions: number;
  durationSeconds: number;
  text: string;
}[] = [
  {
    id: 'dest-digital-public-infra',
    title: 'Digital Public Infrastructure and Administrative Efficiency',
    targetKeyDepressions: 2000,
    durationSeconds: 900,
    text: 'Over the past decade, India has built an interoperable layer of digital public infrastructure that connects identity verification, instant retail payments, and citizen document vaults across urban and rural regions. Public administrative reform relies increasingly on real-time audit trails, transparent procurement portals, and multilingual citizen dashboards that reduce processing delays while safeguarding record integrity. When ministries integrate departmental databases through open application programming interfaces, clerks and supervisory officers spend less time re-entering routine certificates and more time resolving complex public grievances. Equally important is disciplined data entry accuracy, because every numeric entry, pin code, beneficiary reference, and sanction date recorded in a central ledger affects downstream welfare disbursement and statutory audits. Training programs for newly recruited assistants emphasize calm posture, sustained typing rhythm, careful verification of punctuation, capitalization, and decimal alignment, and steady avoidance of impulsive backspacing under strict examination timers. Consistent practice on standardized prose passages prepares candidates to exceed two thousand key depressions cleanly within fifteen minutes while keeping omission and substitution errors well below qualifying tolerance limits set by national recruitment boards for every administrative cadre across the country today.',
  },
  {
    id: 'dest-fiscal-prudence-audit',
    title: 'Public Finance Management and Statutory Audit Controls',
    targetKeyDepressions: 2000,
    durationSeconds: 900,
    text: 'Effective management of public finance requires continuous coordination between budget formulation, treasury disbursement, and independent statutory audit. Departmental accounts officers review monthly expenditure statements against sanctioned grants so that capital projects proceed smoothly without unplanned cost overruns or idle balances near the close of the financial year. Clear documentation of vouchers, tender comparisons, utilization certificates, and tax reconciliations ensures accountability before parliamentary committees and citizens alike. Modern government accounting portals enforce standardized voucher numbering, automated bank reconciliation, and role-based approval workflows that prevent duplicate claims and expedite vendor settlements. Candidates appearing for competitive clerical and inspectorial evaluations must demonstrate precise keyboard control across ordinary sentences, commas, hyphens, capital letters, and numerical figures alike. Reading phrases two or three words ahead of active finger strokes preserves smooth cadence and minimizes fatigue across continuous fifteen-minute typing sessions. With deliberate daily drills focused first on zero-mistake accuracy and second on progressive speed, aspirants steadily build dependable muscle memory suited to official computer skill assessments and day-to-day secretariat correspondence.',
  },
];
