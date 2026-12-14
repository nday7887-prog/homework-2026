import { SavedWorksheetRecord } from '../services/worksheetStorage';
import { QuestionType, WorksheetSection } from '../types/worksheet';

export interface QuestionLocationRef {
  id: string;
  sIdx: number;
  qIdx: number;
  sectionTitle: string;
  globalNumber: number;
  type: QuestionType;
  prompt: string;
  points: number;
}

export interface DuplicateMatchPair {
  key: string;
  matchKind: 'exact' | 'similar';
  similarity: number;
  first: QuestionLocationRef;
  second: QuestionLocationRef;
}

export interface McqOptionDuplicateIssue {
  id: string;
  sIdx: number;
  qIdx: number;
  globalNumber: number;
  sectionTitle: string;
  prompt: string;
  duplicatedOptions: Array<{ indices: number[]; text: string }>;
}

export interface LibraryDuplicateMatch {
  key: string;
  matchKind: 'exact' | 'similar';
  similarity: number;
  current: QuestionLocationRef;
  savedRecordId: string;
  savedRecordTitle: string;
  savedRecordSource: 'cloud' | 'local';
  savedPrompt: string;
}

const KHMER_TO_ARABIC: Record<string, string> = {
  '០': '0',
  '១': '1',
  '២': '2',
  '៣': '3',
  '៤': '4',
  '៥': '5',
  '៦': '6',
  '៧': '7',
  '៨': '8',
  '៩': '9',
};

export function normalizePromptForComparison(raw: string): string {
  const convertedDigits = String(raw || '').replace(/[០-៩]/g, (ch) => KHMER_TO_ARABIC[ch] ?? ch);
  return convertedDigits
    .replace(/^\s*(?:សំណួរទី\s*\d+\s*[:៖.]?|\d+\s*[.)។:]|[ក-អ]\s*[.)])\s*/u, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[។?!៖.,…]+$/gu, '')
    .trim();
}

function normalizeSimpleText(raw: string): string {
  return String(raw || '')
    .replace(/[០-៩]/g, (ch) => KHMER_TO_ARABIC[ch] ?? ch)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[។?!៖.,]+$/gu, '')
    .trim();
}

function getBigrams(text: string): Map<string, number> {
  const map = new Map<string, number>();
  const compact = text.replace(/\s+/g, ' ');
  if (compact.length < 2) {
    if (compact.length === 1) map.set(compact, 1);
    return map;
  }
  for (let i = 0; i < compact.length - 1; i++) {
    const bg = compact.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  return map;
}

export function computePromptSimilarity(rawA: string, rawB: string): number {
  const a = normalizePromptForComparison(rawA);
  const b = normalizePromptForComparison(rawB);
  if (!a || !b) return 0;
  if (a === b) return 100;
  if (a.length < 6 || b.length < 6) return 0;

  const bigramsA = getBigrams(a);
  const bigramsB = getBigrams(b);
  let totalA = 0;
  let totalB = 0;
  let intersection = 0;

  bigramsA.forEach((count, key) => {
    totalA += count;
    const other = bigramsB.get(key) || 0;
    if (other > 0) intersection += Math.min(count, other);
  });
  bigramsB.forEach((count) => {
    totalB += count;
  });

  if (totalA + totalB === 0) return 0;
  let score = Math.round((2 * intersection * 100) / (totalA + totalB));

  // If the text differs in numeric values (e.g. different equations), cap below 100
  const numsA = (a.match(/\d+(?:\.\d+)?/g) || []).join(',');
  const numsB = (b.match(/\d+(?:\.\d+)?/g) || []).join(',');
  if (numsA !== numsB && score >= 95) {
    score = 92;
  }

  return score;
}

export function flattenQuestionLocations(sections: WorksheetSection[]): QuestionLocationRef[] {
  const refs: QuestionLocationRef[] = [];
  let globalNumber = 1;
  sections.forEach((sec, sIdx) => {
    sec.questions.forEach((q, qIdx) => {
      refs.push({
        id: q.id,
        sIdx,
        qIdx,
        sectionTitle: sec.title || `ផ្នែកទី ${sIdx + 1}`,
        globalNumber: globalNumber++,
        type: q.type,
        prompt: q.prompt || '',
        points: Number(q.points) || 0,
      });
    });
  });
  return refs;
}

export function findInternalDuplicates(
  sections: WorksheetSection[],
  minSimilarity = 80
): {
  pairs: DuplicateMatchPair[];
  exactRedundantTargets: Array<{ sIdx: number; qIdx: number; id: string }>;
  optionIssues: McqOptionDuplicateIssue[];
} {
  const refs = flattenQuestionLocations(sections);
  const pairs: DuplicateMatchPair[] = [];
  const exactSeenKeys = new Set<string>();
  const exactRedundantTargets: Array<{ sIdx: number; qIdx: number; id: string }> = [];

  for (let i = 0; i < refs.length; i++) {
    const first = refs[i];
    const normA = normalizePromptForComparison(first.prompt);
    if (!normA) continue;

    if (exactSeenKeys.has(normA)) {
      exactRedundantTargets.push({ sIdx: first.sIdx, qIdx: first.qIdx, id: first.id });
    } else {
      exactSeenKeys.add(normA);
    }

    for (let j = i + 1; j < refs.length; j++) {
      const second = refs[j];
      const normB = normalizePromptForComparison(second.prompt);
      if (!normB) continue;

      if (normA === normB) {
        pairs.push({
          key: `${first.id}::${second.id}`,
          matchKind: 'exact',
          similarity: 100,
          first,
          second,
        });
      } else {
        const similarity = computePromptSimilarity(first.prompt, second.prompt);
        if (similarity >= minSimilarity) {
          pairs.push({
            key: `${first.id}::${second.id}`,
            matchKind: 'similar',
            similarity,
            first,
            second,
          });
        }
      }
    }
  }

  pairs.sort((a, b) => b.similarity - a.similarity);

  const optionIssues: McqOptionDuplicateIssue[] = [];
  let globalNum = 1;
  sections.forEach((sec, sIdx) => {
    sec.questions.forEach((q, qIdx) => {
      const currentNum = globalNum++;
      if (q.type !== 'mcq' || !Array.isArray(q.options)) return;
      const byNorm = new Map<string, { indices: number[]; text: string }>();
      q.options.forEach((opt, oIdx) => {
        const normOpt = normalizeSimpleText(opt);
        if (!normOpt) return;
        const entry = byNorm.get(normOpt);
        if (entry) {
          entry.indices.push(oIdx);
        } else {
          byNorm.set(normOpt, { indices: [oIdx], text: opt.trim() });
        }
      });
      const duplicatedOptions = Array.from(byNorm.values()).filter(
        (entry) => entry.indices.length > 1
      );
      if (duplicatedOptions.length > 0) {
        optionIssues.push({
          id: q.id,
          sIdx,
          qIdx,
          globalNumber: currentNum,
          sectionTitle: sec.title || `ផ្នែកទី ${sIdx + 1}`,
          prompt: q.prompt || '',
          duplicatedOptions,
        });
      }
    });
  });

  return { pairs, exactRedundantTargets, optionIssues };
}

export function findLibraryDuplicates(
  sections: WorksheetSection[],
  savedRecords: SavedWorksheetRecord[],
  activeDocId: string | null,
  minSimilarity = 85
): LibraryDuplicateMatch[] {
  const refs = flattenQuestionLocations(sections);
  const matches: LibraryDuplicateMatch[] = [];

  for (const record of savedRecords) {
    if (activeDocId && record.id === activeDocId) continue;
    const otherQuestions = record.data.sections.flatMap((s) => s.questions);
    for (const current of refs) {
      const normCur = normalizePromptForComparison(current.prompt);
      if (!normCur) continue;

      let bestMatch: { similarity: number; prompt: string } | null = null;
      for (const oq of otherQuestions) {
        const similarity = computePromptSimilarity(current.prompt, oq.prompt || '');
        if (similarity >= minSimilarity) {
          if (!bestMatch || similarity > bestMatch.similarity) {
            bestMatch = { similarity, prompt: oq.prompt || '' };
          }
          if (similarity === 100) break;
        }
      }

      if (bestMatch) {
        matches.push({
          key: `${current.id}::${record.id}`,
          matchKind: bestMatch.similarity === 100 ? 'exact' : 'similar',
          similarity: bestMatch.similarity,
          current,
          savedRecordId: record.id,
          savedRecordTitle: record.title,
          savedRecordSource: record.source,
          savedPrompt: bestMatch.prompt,
        });
      }
    }
  }

  return matches.sort((a, b) => b.similarity - a.similarity);
}
