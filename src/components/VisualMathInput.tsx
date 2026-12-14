import React, { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { MathText, tokenizeMath } from '../utils/mathText';

interface VisualMathInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  renderClassName?: string;
  inputClassName?: string;
  ariaLabel?: string;
}

interface EditableSegment {
  id: string;
  type: 'text' | 'math';
  value: string;
  displayMode?: boolean;
}

type BuilderTool = null | 'fraction' | 'power' | 'root' | 'unit';

const QUICK_MATH_SYMBOLS: Array<{ label: string; insert: string; title: string }> = [
  { label: 'Δ', insert: '\\Delta ', title: 'ឌីសគ្រីមីណង់' },
  { label: '⇒', insert: ' \\Rightarrow ', title: 'នាំឱ្យ' },
  { label: '⇔', insert: ' \\Leftrightarrow ', title: 'សមមូល' },
  { label: '×', insert: ' \\times ', title: 'គុណ' },
  { label: '÷', insert: ' \\div ', title: 'ចែក' },
  { label: '±', insert: ' \\pm ', title: 'បូកឬដក' },
  { label: '≠', insert: ' \\neq ', title: 'ខុសពី' },
  { label: '≤', insert: ' \\leq ', title: 'តូចជាងឬស្មើ' },
  { label: '≥', insert: ' \\geq ', title: 'ធំជាងឬស្មើ' },
  { label: '≈', insert: ' \\approx ', title: 'ប្រហែល' },
  { label: '°', insert: '^\\circ', title: 'ដឺក្រេ' },
  { label: 'π', insert: '\\pi', title: 'ផាយ' },
  { label: 'x₁', insert: 'x_1', title: 'x សន្ទស្សន៍ 1' },
  { label: 'x₂', insert: 'x_2', title: 'x សន្ទស្សន៍ 2' },
  { label: 'x²', insert: 'x^2', title: 'x ការេ' },
];

const QUICK_UNITS: Array<{ label: string; insert: string }> = [
  { label: 'm', insert: '\\text{m}' },
  { label: 'm²', insert: '\\text{m}^2' },
  { label: 'cm', insert: '\\text{cm}' },
  { label: 'km', insert: '\\text{km}' },
  { label: 'kg', insert: '\\text{kg}' },
  { label: 'g', insert: '\\text{g}' },
  { label: 'L', insert: '\\text{L}' },
  { label: 's', insert: '\\text{s}' },
];

let segSeq = 0;
function nextSegId(): string {
  segSeq += 1;
  return `seg-${segSeq}`;
}

export function hasMathSyntax(text: string): boolean {
  if (!text) return false;
  return tokenizeMath(text).some((seg) => seg.type === 'math');
}

function parseLinesForEditing(raw: string): EditableSegment[][] {
  const rawLines = (raw || '').split('\n');
  return rawLines.map((line) => {
    const tokens = tokenizeMath(line);
    if (tokens.length === 0) {
      return [{ id: nextSegId(), type: 'text', value: '' }];
    }

    const result: EditableSegment[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.type === 'text') {
        result.push({ id: nextSegId(), type: 'text', value: tok.value });
      } else {
        // Ensure a text slot before a leading math chip or between consecutive math chips
        if (result.length === 0 || result[result.length - 1].type === 'math') {
          result.push({ id: nextSegId(), type: 'text', value: '' });
        }
        result.push({
          id: nextSegId(),
          type: 'math',
          value: tok.value,
          displayMode: tok.displayMode,
        });
      }
    }

    if (result[result.length - 1].type === 'math') {
      result.push({ id: nextSegId(), type: 'text', value: '' });
    }
    return result;
  });
}

function serializeEditedLines(lines: EditableSegment[][]): string {
  return lines
    .map((line) =>
      line
        .map((seg) => {
          if (seg.type === 'text') return seg.value;
          const expr = seg.value.trim();
          if (!expr) return '';
          return seg.displayMode ? `$$${expr}$$` : `$${expr}$`;
        })
        .join('')
    )
    .join('\n');
}

function renderKatexHtml(expr: string): string {
  try {
    return katex.renderToString(expr || '\\square', {
      displayMode: false,
      throwOnError: false,
    });
  } catch {
    return expr;
  }
}

export const VisualMathInput: React.FC<VisualMathInputProps> = ({
  value,
  onChange,
  multiline = false,
  rows = 2,
  placeholder,
  renderClassName = '',
  inputClassName = '',
  ariaLabel,
}) => {
  const containsMath = useMemo(() => hasMathSyntax(value), [value]);
  const [isEditing, setIsEditing] = useState(false);
  const [plainFocused, setPlainFocused] = useState(false);
  const [lines, setLines] = useState<EditableSegment[][]>(() =>
    parseLinesForEditing(value)
  );
  const [activeMathPos, setActiveMathPos] = useState<{
    lineIdx: number;
    segIdx: number;
  } | null>(null);
  const [builderTool, setBuilderTool] = useState<BuilderTool>(null);
  const [fracNum, setFracNum] = useState('');
  const [fracDen, setFracDen] = useState('');
  const [powBase, setPowBase] = useState('');
  const [powExp, setPowExp] = useState('');
  const [rootInner, setRootInner] = useState('');

  const mathExprInputRef = useRef<HTMLInputElement | null>(null);
  const lastEmittedRef = useRef<string>(value);

  // Sync external updates (e.g., template fill, AI apply, reset) without clobbering active chips
  useEffect(() => {
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      setLines(parseLinesForEditing(value));
    }
  }, [value]);

  const commitLines = (nextLines: EditableSegment[][]) => {
    const serialized = serializeEditedLines(nextLines);
    lastEmittedRef.current = serialized;
    setLines(nextLines);
    onChange(serialized);
  };

  const handleOpenMathEditor = () => {
    const parsed = parseLinesForEditing(value);
    setLines(parsed);
    setIsEditing(true);
    setBuilderTool(null);

    // Find first math chip if any, or stay ready to add one
    for (let l = 0; l < parsed.length; l++) {
      const mIdx = parsed[l].findIndex((s) => s.type === 'math');
      if (mIdx !== -1) {
        setActiveMathPos({ lineIdx: l, segIdx: mIdx });
        return;
      }
    }
    setActiveMathPos(null);
  };

  const handleInsertNewMathAt = (lineIdx: number, afterSegIdx?: number) => {
    const baseLines = isEditing ? lines : parseLinesForEditing(value);
    const targetLine = [...(baseLines[lineIdx] || [{ id: nextSegId(), type: 'text', value: '' }])];
    const insertAt =
      afterSegIdx !== undefined ? Math.min(targetLine.length, afterSegIdx + 1) : targetLine.length;

    const newMathSeg: EditableSegment = {
      id: nextSegId(),
      type: 'math',
      value: '',
      displayMode: false,
    };
    const trailingText: EditableSegment = {
      id: nextSegId(),
      type: 'text',
      value: '',
    };

    targetLine.splice(insertAt, 0, newMathSeg, trailingText);
    const nextLines = baseLines.map((ln, idx) => (idx === lineIdx ? targetLine : ln));
    setIsEditing(true);
    setBuilderTool(null);
    commitLines(nextLines);
    setActiveMathPos({ lineIdx, segIdx: insertAt });
    setTimeout(() => mathExprInputRef.current?.focus(), 30);
  };

  const updateSegmentValue = (lineIdx: number, segIdx: number, nextVal: string) => {
    const nextLines = lines.map((ln, l) =>
      l === lineIdx
        ? ln.map((seg, s) => (s === segIdx ? { ...seg, value: nextVal } : seg))
        : ln
    );
    commitLines(nextLines);
  };

  const removeMathSegment = (lineIdx: number, segIdx: number) => {
    const targetLine = [...(lines[lineIdx] || [])];
    targetLine.splice(segIdx, 1);

    // Merge adjacent text segments so editing stays tidy
    const merged: EditableSegment[] = [];
    for (const seg of targetLine) {
      if (
        seg.type === 'text' &&
        merged.length > 0 &&
        merged[merged.length - 1].type === 'text'
      ) {
        merged[merged.length - 1] = {
          ...merged[merged.length - 1],
          value: merged[merged.length - 1].value + seg.value,
        };
      } else {
        merged.push(seg);
      }
    }
    if (merged.length === 0) {
      merged.push({ id: nextSegId(), type: 'text', value: '' });
    }

    const nextLines = lines.map((ln, l) => (l === lineIdx ? merged : ln));
    setActiveMathPos(null);
    setBuilderTool(null);
    commitLines(nextLines);
  };

  const addLine = () => {
    const nextLines = [...lines, [{ id: nextSegId(), type: 'text' as const, value: '' }]];
    commitLines(nextLines);
  };

  const removeLine = (lineIdx: number) => {
    if (lines.length <= 1) return;
    const nextLines = lines.filter((_, idx) => idx !== lineIdx);
    setActiveMathPos(null);
    commitLines(nextLines);
  };

  const insertSnippetIntoActiveMath = (snippet: string) => {
    if (!activeMathPos) return;
    const { lineIdx, segIdx } = activeMathPos;
    const currentSeg = lines[lineIdx]?.[segIdx];
    if (!currentSeg || currentSeg.type !== 'math') return;

    const inputEl = mathExprInputRef.current;
    if (inputEl) {
      const start = inputEl.selectionStart ?? currentSeg.value.length;
      const end = inputEl.selectionEnd ?? currentSeg.value.length;
      const updated =
        currentSeg.value.slice(0, start) + snippet + currentSeg.value.slice(end);
      updateSegmentValue(lineIdx, segIdx, updated);
      requestAnimationFrame(() => {
        inputEl.focus();
        const cursor = start + snippet.length;
        inputEl.setSelectionRange(cursor, cursor);
      });
    } else {
      updateSegmentValue(lineIdx, segIdx, currentSeg.value + snippet);
    }
  };

  const handleCloseEdit = () => {
    // Re-parse so any pasted $...$ becomes chips too
    const cleaned = serializeEditedLines(lines);
    setLines(parseLinesForEditing(cleaned));
    setActiveMathPos(null);
    setBuilderTool(null);
    setIsEditing(false);
  };

  const activeMathSegment =
    activeMathPos && lines[activeMathPos.lineIdx]?.[activeMathPos.segIdx]?.type === 'math'
      ? lines[activeMathPos.lineIdx][activeMathPos.segIdx]
      : null;

  // MODE 1: Plain text without math (native input/textarea + discreet formula bar on focus)
  if (!containsMath && !isEditing) {
    return (
      <div className="space-y-1">
        {multiline ? (
          <textarea
            rows={rows}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setPlainFocused(true)}
            onBlur={() => setPlainFocused(false)}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className={
              inputClassName ||
              'w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20'
            }
          />
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setPlainFocused(true)}
            onBlur={() => setPlainFocused(false)}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className={
              inputClassName ||
              'w-full min-h-[38px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:text-sm text-slate-800 focus:border-indigo-500 focus:outline-none'
            }
          />
        )}
        {plainFocused && (
          <div className="flex justify-end">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleInsertNewMathAt(0)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold cursor-pointer"
              title="បញ្ចូលរូបមន្តគណិតវិទ្យា (ប្រភាគ ស្វ័យគុណ ឫស...)"
            >
              <Plus className="w-3 h-3" />
              <span>បញ្ចូលរូបមន្តគណិត</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // MODE 2A: Idle Rendered Card (Actual Formatted Math & Text — NO Raw Code!)
  if (!isEditing) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleOpenMathEditor}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenMathEditor();
          }
        }}
        aria-label={ariaLabel || 'ចុចដើម្បីកែសម្រួល'}
        className={`group relative w-full text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
          renderClassName ||
          'border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/20'
        }`}
      >
        <div className="pr-16 text-xs sm:text-sm text-slate-800 leading-relaxed break-words">
          {value.trim() ? (
            <MathText text={value} multiline={multiline} />
          ) : (
            <span className="text-slate-400">{placeholder || 'ចុចដើម្បីបញ្ចូល...'}</span>
          )}
        </div>
        <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 group-hover:bg-indigo-100 text-slate-600 group-hover:text-indigo-700 text-[10px] font-semibold transition-colors">
          <Edit3 className="w-3 h-3" />
          <span>កែសម្រួល</span>
        </span>
      </div>
    );
  }

  // MODE 2B: Active Visual Segmented Editor (Plain text parts + Rendered KaTeX Chips)
  return (
    <div className="rounded-xl border-2 border-indigo-400 bg-white p-2.5 space-y-2.5 shadow-xs">
      {/* Live actual rendered preview strip */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
        <div className="text-[10px] font-semibold text-slate-500 mb-0.5">
          ទម្រង់ជាក់ស្ដែង៖
        </div>
        <div className="text-xs sm:text-sm text-slate-900 leading-relaxed break-words">
          {value.trim() ? (
            <MathText text={value} multiline={multiline} />
          ) : (
            <span className="text-slate-400 italic">ទទេ</span>
          )}
        </div>
      </div>

      {/* Editable lines of text segments + rendered math chips */}
      <div className="space-y-1.5">
        {lines.map((line, lIdx) => (
          <div
            key={lIdx}
            className="flex flex-wrap items-center gap-1 bg-slate-50/60 border border-slate-200 rounded-lg p-1.5"
          >
            {line.map((seg, sIdx) => {
              if (seg.type === 'text') {
                return (
                  <span
                    key={seg.id}
                    className="inline-grid items-center max-w-full min-w-[2.25rem]"
                  >
                    <span
                      aria-hidden="true"
                      className="col-start-1 row-start-1 invisible whitespace-pre-wrap break-words px-1.5 py-0.5 text-xs sm:text-sm leading-relaxed"
                    >
                      {(seg.value || (line.length === 1 ? placeholder || 'វាយអក្សរ...' : ' ')) +
                        '\u200b'}
                    </span>
                    <textarea
                      rows={1}
                      value={seg.value}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\n/g, ' ');
                        updateSegmentValue(lIdx, sIdx, val);
                      }}
                      placeholder={line.length === 1 ? placeholder : ''}
                      className="col-start-1 row-start-1 w-full h-full resize-none overflow-hidden bg-white/80 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-400 rounded-md px-1.5 py-0.5 text-xs sm:text-sm leading-relaxed text-slate-800 focus:outline-none"
                    />
                  </span>
                );
              }

              const isSelected =
                activeMathPos?.lineIdx === lIdx && activeMathPos?.segIdx === sIdx;
              const renderedHtml = renderKatexHtml(seg.value);

              return (
                <span
                  key={seg.id}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 transition-colors ${
                    isSelected
                      ? 'bg-indigo-100 border-indigo-500 ring-2 ring-indigo-300/60'
                      : 'bg-indigo-50/90 border-indigo-200 hover:border-indigo-400'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMathPos({ lineIdx: lIdx, segIdx: sIdx });
                      setBuilderTool(null);
                      setTimeout(() => mathExprInputRef.current?.focus(), 30);
                    }}
                    className="text-xs sm:text-sm text-slate-900 cursor-pointer leading-snug"
                    title="ចុចដើម្បីកែរូបមន្តនេះ"
                    dangerouslySetInnerHTML={{ __html: renderedHtml }}
                  />
                  <button
                    type="button"
                    onClick={() => removeMathSegment(lIdx, sIdx)}
                    className="w-4 h-4 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                    title="លុបរូបមន្តនេះ"
                    aria-label="លុបរូបមន្ត"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}

            <button
              type="button"
              onClick={() => handleInsertNewMathAt(lIdx)}
              className="min-h-[26px] inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-dashed border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 text-[10px] font-semibold cursor-pointer ml-auto"
              title="បន្ថែមរូបមន្តនៅលើបន្ទាត់នេះ"
            >
              <Plus className="w-3 h-3" />
              <span>រូបមន្ត</span>
            </button>

            {multiline && lines.length > 1 && (
              <button
                type="button"
                onClick={() => removeLine(lIdx)}
                className="w-6 h-6 flex items-center justify-center rounded-md text-rose-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                title="លុបបន្ទាត់នេះ"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Visual Math Builder for the selected math chip */}
      {activeMathSegment && activeMathPos && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-indigo-900">
              កែសម្រួលរូបមន្តគណិតវិទ្យា៖
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveMathPos(null);
                setBuilderTool(null);
              }}
              className="text-[11px] text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded hover:bg-white cursor-pointer"
            >
              បិទផ្ទាំងរូបមន្ត
            </button>
          </div>

          {/* Large Rendered Preview of the single math block */}
          <div
            className="bg-white border border-indigo-200 rounded-lg px-3 py-2 text-center text-base text-slate-900 min-h-[42px] flex items-center justify-center overflow-x-auto"
            dangerouslySetInnerHTML={{
              __html: renderKatexHtml(activeMathSegment.value),
            }}
          />

          {/* Visual Template Buttons (Fraction, Power, Root, Units) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setBuilderTool((t) => (t === 'fraction' ? null : 'fraction'))
              }
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                builderTool === 'fraction'
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              ប្រភាគ (a/b)
            </button>
            <button
              type="button"
              onClick={() => setBuilderTool((t) => (t === 'power' ? null : 'power'))}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                builderTool === 'power'
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              ស្វ័យគុណ (xⁿ)
            </button>
            <button
              type="button"
              onClick={() => setBuilderTool((t) => (t === 'root' ? null : 'root'))}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                builderTool === 'root'
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              ឫសការេ (√)
            </button>
            <button
              type="button"
              onClick={() => setBuilderTool((t) => (t === 'unit' ? null : 'unit'))}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                builderTool === 'unit'
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              ខ្នាត (m, kg...)
            </button>
          </div>

          {/* Visual Mini-Forms for Fraction / Power / Root / Unit */}
          {builderTool === 'fraction' && (
            <div className="bg-white border border-indigo-200 rounded-lg p-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={fracNum}
                onChange={(e) => setFracNum(e.target.value)}
                placeholder="ភាគយក (លើ)"
                className="w-24 min-h-[32px] rounded-md border border-slate-300 px-2 text-xs text-center focus:border-indigo-500 focus:outline-none"
              />
              <span className="font-bold text-slate-500">/</span>
              <input
                type="text"
                value={fracDen}
                onChange={(e) => setFracDen(e.target.value)}
                placeholder="ភាគបែង (ក្រោម)"
                className="w-24 min-h-[32px] rounded-md border border-slate-300 px-2 text-xs text-center focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  insertSnippetIntoActiveMath(
                    `\\frac{${fracNum || 'a'}}{${fracDen || 'b'}}`
                  );
                  setFracNum('');
                  setFracDen('');
                  setBuilderTool(null);
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                បញ្ចូល
              </button>
            </div>
          )}

          {builderTool === 'power' && (
            <div className="bg-white border border-indigo-200 rounded-lg p-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={powBase}
                onChange={(e) => setPowBase(e.target.value)}
                placeholder="គោល (ឧ. x)"
                className="w-24 min-h-[32px] rounded-md border border-slate-300 px-2 text-xs text-center focus:border-indigo-500 focus:outline-none"
              />
              <span className="font-bold text-slate-500">^</span>
              <input
                type="text"
                value={powExp}
                onChange={(e) => setPowExp(e.target.value)}
                placeholder="និទស្សន្ត (ឧ. 2)"
                className="w-24 min-h-[32px] rounded-md border border-slate-300 px-2 text-xs text-center focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const base = powBase.trim();
                  const exp = powExp.trim() || '2';
                  insertSnippetIntoActiveMath(
                    base ? `${base}^{${exp}}` : `^{${exp}}`
                  );
                  setPowBase('');
                  setPowExp('');
                  setBuilderTool(null);
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                បញ្ចូល
              </button>
            </div>
          )}

          {builderTool === 'root' && (
            <div className="bg-white border border-indigo-200 rounded-lg p-2 flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700 text-sm">√</span>
              <input
                type="text"
                value={rootInner}
                onChange={(e) => setRootInner(e.target.value)}
                placeholder="តម្លៃក្នុងឫស (ឧ. 25)"
                className="w-36 min-h-[32px] rounded-md border border-slate-300 px-2 text-xs text-center focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  insertSnippetIntoActiveMath(`\\sqrt{${rootInner || 'x'}}`);
                  setRootInner('');
                  setBuilderTool(null);
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                បញ្ចូល
              </button>
            </div>
          )}

          {builderTool === 'unit' && (
            <div className="bg-white border border-indigo-200 rounded-lg p-2 flex flex-wrap items-center gap-1.5">
              {QUICK_UNITS.map((u) => (
                <button
                  key={u.label}
                  type="button"
                  onClick={() => {
                    insertSnippetIntoActiveMath(u.insert);
                    setBuilderTool(null);
                  }}
                  className="min-h-[28px] px-2.5 py-0.5 rounded-md bg-slate-100 hover:bg-indigo-100 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  {u.label}
                </button>
              ))}
            </div>
          )}

          {/* One-Tap Math Symbol Chips */}
          <div className="flex flex-wrap gap-1">
            {QUICK_MATH_SYMBOLS.map((sym) => (
              <button
                key={sym.label}
                type="button"
                onClick={() => insertSnippetIntoActiveMath(sym.insert)}
                title={sym.title}
                className="min-w-[30px] min-h-[28px] px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                {sym.label}
              </button>
            ))}
          </div>

          {/* Direct expression input for tweaking numbers/variables */}
          <input
            ref={mathExprInputRef}
            type="text"
            value={activeMathSegment.value}
            onChange={(e) =>
              updateSegmentValue(
                activeMathPos.lineIdx,
                activeMathPos.segIdx,
                e.target.value
              )
            }
            placeholder="វាយលេខ ឬកែតួអក្សរក្នុងរូបមន្ត (ឧ. 2x + 5 = 0)"
            className="w-full min-h-[36px] rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          {multiline && (
            <button
              type="button"
              onClick={addLine}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>បន្ថែមបន្ទាត់</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleCloseEdit}
          className="min-h-[32px] px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer ml-auto"
        >
          <Check className="w-3.5 h-3.5" />
          <span>រួចរាល់</span>
        </button>
      </div>
    </div>
  );
};
