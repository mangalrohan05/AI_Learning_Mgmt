import type { PaletteState } from './sscConstants';

export type GateStreamValue = 'CSE' | 'DA';
export type GateQuestionTypeValue = 'MCQ' | 'MSQ' | 'NAT';
export type GateTestModeValue = 'FULL_MOCK' | 'YEAR_PAPER' | 'SUBJECT_DRILL';
export type GateAttemptStatusValue =
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'TIME_UP'
  | 'AUTO_SUBMITTED_CHEAT';

export type { PaletteState };

export const GATE_STREAM_INFO: Record<
  GateStreamValue,
  {
    code: GateStreamValue;
    paperCode: string;
    title: string;
    shortTitle: string;
    description: string;
    subjects: string[];
  }
> = {
  CSE: {
    code: 'CSE',
    paperCode: 'CS',
    title: 'GATE CSE / IT (CS)',
    shortTitle: 'CSE / IT',
    description:
      'Computer Science & Information Technology — Algorithms, OS, DBMS, CN, COA, TOC, Compiler Design, Digital Logic, C/DS, Discrete & Engg Math + GA.',
    subjects: [
      'General Aptitude',
      'Engineering & Discrete Mathematics',
      'Digital Logic',
      'Computer Organization & Architecture',
      'Programming & Data Structures',
      'Algorithms',
      'Theory of Computation',
      'Compiler Design',
      'Operating Systems',
      'Databases (DBMS)',
      'Computer Networks',
    ],
  },
  DA: {
    code: 'DA',
    paperCode: 'DA',
    title: 'GATE Data Science & AI (DA)',
    shortTitle: 'Data Science & AI',
    description:
      'Data Science & Artificial Intelligence — Probability & Statistics, Linear Algebra, Calculus & Optimization, Python/DSA, DBMS/Warehousing, ML, AI + GA.',
    subjects: [
      'General Aptitude',
      'Probability & Statistics',
      'Linear Algebra',
      'Calculus & Optimization',
      'Programming, DSA & Algorithms',
      'Database Management & Warehousing',
      'Machine Learning',
      'Artificial Intelligence',
    ],
  },
};

export interface GatePaperSectionSpec {
  key: 'GA' | 'CORE';
  label: string;
  questionCount: number;
  oneMarkCount: number;
  twoMarkCount: number;
  maxMarks: number;
}

// Official GATE CBT pattern across both CS and DA: 65 Questions, 100 Marks, 180 Minutes
export const GATE_FULL_PATTERN: {
  durationSeconds: number;
  totalQuestions: number;
  totalMarks: number;
  sections: GatePaperSectionSpec[];
} = {
  durationSeconds: 180 * 60, // 3 hours
  totalQuestions: 65,
  totalMarks: 100,
  sections: [
    {
      key: 'GA',
      label: 'General Aptitude (GA)',
      questionCount: 10,
      oneMarkCount: 5,
      twoMarkCount: 5,
      maxMarks: 15,
    },
    {
      key: 'CORE',
      label: 'Technical Core Subject',
      questionCount: 55,
      oneMarkCount: 25,
      twoMarkCount: 30,
      maxMarks: 85,
    },
  ],
};

export function negativeMarksForQuestion(
  questionType: GateQuestionTypeValue,
  marks: number
): number {
  if (questionType !== 'MCQ') return 0; // Official GATE rule: zero negative marking for MSQ & NAT
  return marks === 2 ? Number((2 / 3).toFixed(4)) : Number((1 / 3).toFixed(4));
}

export function exactNegativePenalty(
  questionType: GateQuestionTypeValue,
  marks: number
): number {
  if (questionType !== 'MCQ') return 0;
  return marks === 2 ? 2 / 3 : 1 / 3;
}

export interface GateCutoffSeed {
  examYear: number;
  stream: GateStreamValue;
  organizingInstitute: string;
  generalCutoff: number;
  obcEwsCutoff: number;
  scStPwdCutoff: number;
  iitTargetMarks: number;
  maxMarks: number;
  sourceLabel: string;
  sourceUrl: string;
  isLatest: boolean;
}

export const INITIAL_GATE_CUTOFF_SEEDS: GateCutoffSeed[] = [
  {
    examYear: 2025,
    stream: 'CSE',
    organizingInstitute: 'IIT Roorkee',
    generalCutoff: 29.2,
    obcEwsCutoff: 26.2,
    scStPwdCutoff: 19.4,
    iitTargetMarks: 62.0,
    maxMarks: 100,
    sourceLabel: 'Official GATE 2025 Result Scorecard Baseline (IIT Roorkee)',
    sourceUrl: 'https://gate2025.iitr.ac.in',
    isLatest: true,
  },
  {
    examYear: 2024,
    stream: 'CSE',
    organizingInstitute: 'IISc Bengaluru',
    generalCutoff: 27.6,
    obcEwsCutoff: 24.8,
    scStPwdCutoff: 18.4,
    iitTargetMarks: 60.0,
    maxMarks: 100,
    sourceLabel: 'Official GATE 2024 Result Archive (IISc Bengaluru)',
    sourceUrl: 'https://gate2024.iisc.ac.in',
    isLatest: false,
  },
  {
    examYear: 2025,
    stream: 'DA',
    organizingInstitute: 'IIT Roorkee',
    generalCutoff: 29.0,
    obcEwsCutoff: 26.1,
    scStPwdCutoff: 19.3,
    iitTargetMarks: 58.0,
    maxMarks: 100,
    sourceLabel: 'Official GATE 2025 Result Scorecard Baseline (IIT Roorkee)',
    sourceUrl: 'https://gate2025.iitr.ac.in',
    isLatest: true,
  },
  {
    examYear: 2024,
    stream: 'DA',
    organizingInstitute: 'IISc Bengaluru',
    generalCutoff: 37.1,
    obcEwsCutoff: 33.3,
    scStPwdCutoff: 24.7,
    iitTargetMarks: 62.0,
    maxMarks: 100,
    sourceLabel: 'Official GATE 2024 Inaugural DA Cutoff (IISc Bengaluru)',
    sourceUrl: 'https://gate2024.iisc.ac.in',
    isLatest: false,
  },
];
