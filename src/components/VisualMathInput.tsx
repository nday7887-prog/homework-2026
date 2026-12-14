import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { MathText, renderMathToHtml, tokenizeMath } from '../utils/mathText';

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

type VisualMathNode =
  | { id: string; kind: 'text'; value: string }
  | { id: string; kind: 'frac'; num: string; den: string }
  | { id: string; kind: 'sup'; value: string }
  | { id: string; kind: 'sub'; value: string }
  | { id: string; kind: 'sqrt'; value: string }
  | { id: string; kind: 'unit'; value: string }
  | { id: string; kind: 'raw'; latex: string };

const VISUAL_QUICK_SYMBOLS: Array<{ label: string; symbol: string; title: string }> = [
  { label: 'Δ', symbol: 'Δ', title: 'ឌីសគ្រីមីណង់' },
  { label: '⇒', symbol: ' ⇒ ', title: 'នាំឱ្យ' },
  { label: '⇔', symbol: ' ⇔ ', title: 'សមមូល' },
  { label: '×', symbol: ' × ', title: 'គុណ' },
  { label: '÷', symbol: ' ÷ ', title: 'ចែក' },
  { label: '·', symbol: ' · ', title: 'គុណ (ចំណុច)' },
  { label: '±', symbol: ' ± ', title: 'បូកឬដក' },
  { label: '≠', symbol: ' ≠ ', title: 'ខុសពី' },
  { label: '≤', symbol: ' ≤ ', title: 'តូចជាងឬស្មើ' },
  { label: '≥', symbol: ' ≥ ', title: 'ធំជាងឬស្មើ' },
  { label: '≈', symbol: ' ≈ ', title: 'ប្រហែល' },
  { label: '°', symbol: '°', title: 'ដឺក្រេ' },
  { label: 'π', symbol: 'π', title: 'ផាយ' },
  { label: 'ℝ', symbol: 'ℝ', title: 'សំណុំចំនួនពិត' },
];

const QUICK_UNITS = ['m', 'cm', 'km', 'kg', 'g', 'L', 's'];

const LATEX_CMD_TO_SYMBOL: Record<string, string> = {
  Delta: 'Δ',
  Gamma: 'Γ',
  Omega: 'Ω',
  Sigma: 'Σ',
  Pi: 'Π',
  Theta: 'Θ',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  sigma: 'σ',
  omega: 'ω',
  phi: 'φ',
  psi: 'ψ',
  varphi: 'φ',
  varepsilon: 'ε',
  Rightarrow: '⇒',
  Leftrightarrow: '⇔',
  Leftarrow: '⇐',
  rightarrow: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  times: '×',
  div: '÷',
  cdot: '·',
  pm: '±',
  mp: '∓',
  neq: '≠',
  ne: '≠',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  infty: '∞',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  emptyset: '∅',
  angle: '∠',
  triangle: '△',
  perp: '⊥',
  parallel: '∥',
  circ: '°',
  degree: '°',
  quad: '  ',
  qquad: '    ',
};

const BLACKBOARD_TO_SYMBOL: Record<string, string> = {
  R: 'ℝ',
  N: 'ℕ',
  Z: 'ℤ',
  Q: 'ℚ',
  C: 'ℂ',
};

const SYMBOL_TO_LATEX_ENTRIES: Array<[string, string]> = [
  ['Δ', '\\Delta '],
  ['Γ', '\\Gamma '],
  ['Ω', '\\Omega '],
  ['Σ', '\\Sigma '],
  ['Π', '\\Pi '],
  ['Θ', '\\Theta '],
  ['α', '\\alpha '],
  ['β', '\\beta '],
  ['γ', '\\gamma '],
  ['δ', '\\delta '],
  ['θ', '\\theta '],
  ['λ', '\\lambda '],
  ['μ', '\\mu '],
  ['π', '\\pi '],
  ['σ', '\\sigma '],
  ['ω', '\\omega '],
  ['φ', '\\varphi '],
  ['ψ', '\\psi '],
  ['ε', '\\varepsilon '],
  ['⇒', '\\Rightarrow '],
  ['⇔', '\\Leftrightarrow '],
  ['⇐', '\\Leftarrow '],
  ['→', '\\rightarrow '],
  ['←', '\\leftarrow '],
  ['↔', '\\leftrightarrow '],
  ['×', '\\times '],
  ['÷', '\\div '],
  ['·', '\\cdot '],
  ['±', '\\pm '],
  ['∓', '\\mp '],
  ['≠', '\\neq '],
  ['≤', '\\leq '],
  ['≥', '\\geq '],
  ['≈', '\\approx '],
  ['≡', '\\equiv '],
  ['∼', '\\sim '],
  ['∞', '\\infty '],
  ['∈', '\\in '],
  ['∉', '\\notin '],
  ['⊂', '\\subset '],
  ['⊆', '\\subseteq '],
  ['∪', '\\cup '],
  ['∩', '\\cap '],
  ['∅', '\\emptyset '],
  ['∠', '\\angle '],
  ['△', '\\triangle '],
  ['⊥', '\\perp '],
  ['∥', '\\parallel '],
  ['°', '^\\circ '],
  ['ℝ', '\\mathbb{R}'],
  ['ℕ', '\\mathbb{N}'],
  ['ℤ', '\\mathbb{Z}'],
  ['ℚ', '\\mathbb{Q}'],
  ['ℂ', '\\mathbb{C}'],
];

let segSeq = 0;
function nextId(prefix = 'id'): string {
  segSeq += 1;
  return `${prefix}-${segSeq}`;
}

export function hasMathSyntax(text: string): boolean {
  if (!text) return false;
  return tokenizeMath(text).some((seg) => seg.type === 'math');
}

function readBracedGroup(str: string, start: number): { content: string; nextIndex: number } | null {
  if (str[start] !== '{') return null;
  let depth = 0;
  for (let i = start; i < str.length; i++) {
    if (str[i] === '\\') {
      i += 1;
      continue;
    }
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return {
          content: str.slice(start + 1, i),
          nextIndex: i + 1,
        };
      }
    }
  }
  return null;
}

function readScriptArgument(str: string, start: number): { content: string; nextIndex: number } {
  let pos = start;
  while (pos < str.length && str[pos] === ' ') pos += 1;
  if (pos >= str.length) return { content: '', nextIndex: str.length };

  if (str[pos] === '{') {
    const grp = readBracedGroup(str, pos);
    if (grp) return grp;
  }
  if (str[pos] === '\\') {
    const m = /^\\[A-Za-z]+/.exec(str.slice(pos));
    if (m) return { content: m[0], nextIndex: pos + m[0].length };
  }
  return { content: str[pos], nextIndex: pos + 1 };
}

function latexToVisualInline(expr: string): string {
  if (!expr) return '';
  let out = expr
    .replace(/\\mathbb\{([A-Z])\}/g, (_m, ch: string) => BLACKBOARD_TO_SYMBOL[ch] || ch)
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\^\{\s*\\circ\s*\}|\^\\circ\b/g, '°')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}');

  out = out.replace(/\\([A-Za-z]+)\s*/g, (full, cmd: string) => {
    if (LATEX_CMD_TO_SYMBOL[cmd]) {
      return LATEX_CMD_TO_SYMBOL[cmd];
    }
    return full;
  });

  return out;
}

function visualInlineToLatex(text: string): string {
  if (!text) return '';
  let out = text;
  for (const [sym, latexCmd] of SYMBOL_TO_LATEX_ENTRIES) {
    if (out.includes(sym)) {
      out = out.split(sym).join(latexCmd);
    }
  }
  return out.replace(/\s{2,}/g, ' ').trimEnd();
}

function parseLatexToVisualNodes(latex: string): VisualMathNode[] {
  const nodes: VisualMathNode[] = [];

  const pushText = (txt: string) => {
    if (!txt) return;
    const prev = nodes[nodes.length - 1];
    if (prev && prev.kind === 'text') {
      prev.value += txt;
    } else {
      nodes.push({ id: nextId('mn'), kind: 'text', value: txt });
    }
  };

  let i = 0;
  while (i < latex.length) {
    const ch = latex[i];

    // Escaped spaces or braces
    if (ch === '\\') {
      const nextCh = latex[i + 1];
      if (nextCh === ',' || nextCh === ';' || nextCh === ':' || nextCh === '!') {
        pushText(' ');
        i += 2;
        continue;
      }
      if (nextCh === '{' || nextCh === '}' || nextCh === '%' || nextCh === '$') {
        pushText(nextCh);
        i += 2;
        continue;
      }

      const cmdMatch = /^\\([A-Za-z]+)/.exec(latex.slice(i));
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        let cursor = i + cmdMatch[0].length;

        // Fraction \frac{a}{b}, \dfrac{a}{b}, \tfrac{a}{b}
        if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
          while (cursor < latex.length && latex[cursor] === ' ') cursor += 1;
          const numGrp = readBracedGroup(latex, cursor);
          if (numGrp) {
            let dPos = numGrp.nextIndex;
            while (dPos < latex.length && latex[dPos] === ' ') dPos += 1;
            const denGrp = readBracedGroup(latex, dPos);
            if (denGrp) {
              nodes.push({
                id: nextId('mn'),
                kind: 'frac',
                num: latexToVisualInline(numGrp.content),
                den: latexToVisualInline(denGrp.content),
              });
              i = denGrp.nextIndex;
              continue;
            }
          }
        }

        // Square root \sqrt{x}
        if (cmd === 'sqrt') {
          while (cursor < latex.length && latex[cursor] === ' ') cursor += 1;
          if (latex[cursor] !== '[') {
            const innerGrp = readBracedGroup(latex, cursor);
            if (innerGrp) {
              nodes.push({
                id: nextId('mn'),
                kind: 'sqrt',
                value: latexToVisualInline(innerGrp.content),
              });
              i = innerGrp.nextIndex;
              continue;
            }
          }
        }

        // Unit / upright text \text{...}, \mathrm{...}
        if (cmd === 'text' || cmd === 'mathrm') {
          while (cursor < latex.length && latex[cursor] === ' ') cursor += 1;
          const txtGrp = readBracedGroup(latex, cursor);
          if (txtGrp) {
            nodes.push({
              id: nextId('mn'),
              kind: 'unit',
              value: txtGrp.content,
            });
            i = txtGrp.nextIndex;
            continue;
          }
        }

        // Blackboard bold \mathbb{R}
        if (cmd === 'mathbb') {
          while (cursor < latex.length && latex[cursor] === ' ') cursor += 1;
          const bbGrp = readBracedGroup(latex, cursor);
          if (bbGrp && BLACKBOARD_TO_SYMBOL[bbGrp.content.trim()]) {
            pushText(BLACKBOARD_TO_SYMBOL[bbGrp.content.trim()]);
            i = bbGrp.nextIndex;
            continue;
          }
        }

        // Known symbol commands -> clean Unicode symbol
        if (LATEX_CMD_TO_SYMBOL[cmd]) {
          // Consume single trailing separator space so spacing stays clean
          const sym = LATEX_CMD_TO_SYMBOL[cmd];
          const lastNode = nodes[nodes.length - 1];
          const prevText = lastNode && lastNode.kind === 'text' ? lastNode.value : '';
          const needLeadingSpace =
            sym.length === 1 &&
            /[⇒⇔⇐→←↔×÷·±≠≤≥≈≡∼∈∉⊂⊆∪∩]/.test(sym) &&
            prevText.length > 0 &&
            !/\s$/.test(prevText);
          pushText(needLeadingSpace ? ` ${sym}` : sym);
          if (latex[cursor] === ' ') {
            const afterChar = latex[cursor + 1] || '';
            if (/[A-Za-z0-9(]/.test(afterChar) && /[⇒⇔⇐→←↔×÷·±≠≤≥≈≡∼∈∉⊂⊆∪∩]/.test(sym)) {
              pushText(' ');
            }
            cursor += 1;
          }
          i = cursor;
          continue;
        }

        // Unknown LaTeX command with optional braced args -> rendered fallback chip (NO raw code!)
        let rawEnd = cursor;
        for (let g = 0; g < 2; g++) {
          let peek = rawEnd;
          while (peek < latex.length && latex[peek] === ' ') peek += 1;
          if (latex[peek] === '{') {
            const grp = readBracedGroup(latex, peek);
            if (grp) {
              rawEnd = grp.nextIndex;
              continue;
            }
          }
          break;
        }
        nodes.push({
          id: nextId('mn'),
          kind: 'raw',
          latex: latex.slice(i, rawEnd),
        });
        i = rawEnd;
        continue;
      }
    }

    // Superscript ^
    if (ch === '^') {
      const arg = readScriptArgument(latex, i + 1);
      if (arg.content.trim() === '\\circ') {
        pushText('°');
      } else {
        nodes.push({
          id: nextId('mn'),
          kind: 'sup',
          value: latexToVisualInline(arg.content),
        });
      }
      i = arg.nextIndex;
      continue;
    }

    // Subscript _
    if (ch === '_') {
      const arg = readScriptArgument(latex, i + 1);
      nodes.push({
        id: nextId('mn'),
        kind: 'sub',
        value: latexToVisualInline(arg.content),
      });
      i = arg.nextIndex;
      continue;
    }

    pushText(ch);
    i += 1;
  }

  if (nodes.length === 0) {
    nodes.push({ id: nextId('mn'), kind: 'text', value: '' });
  } else if (nodes[nodes.length - 1].kind !== 'text') {
    nodes.push({ id: nextId('mn'), kind: 'text', value: '' });
  }

  return nodes;
}

function serializeVisualNodesToLatex(nodes: VisualMathNode[]): string {
  return nodes
    .map((node) => {
      switch (node.kind) {
        case 'text':
          return visualInlineToLatex(node.value);
        case 'frac': {
          const n = visualInlineToLatex(node.num) || 'a';
          const d = visualInlineToLatex(node.den) || 'b';
          return `\\frac{${n}}{${d}}`;
        }
        case 'sup': {
          const v = visualInlineToLatex(node.value);
          return v ? `^{${v}}` : '';
        }
        case 'sub': {
          const v = visualInlineToLatex(node.value);
          return v ? `_{${v}}` : '';
        }
        case 'sqrt': {
          const v = visualInlineToLatex(node.value) || 'x';
          return `\\sqrt{${v}}`;
        }
        case 'unit':
          return node.value.trim() ? `\\text{${node.value.trim()}}` : '';
        case 'raw':
          return node.latex;
      }
    })
    .join('');
}

function parseLinesForEditing(raw: string): EditableSegment[][] {
  const segments = tokenizeMath(raw || '');
  const lines: EditableSegment[][] = [[]];

  for (const seg of segments) {
    if (seg.type === 'text') {
      const parts = seg.value.split('\n');
      parts.forEach((part, idx) => {
        if (idx > 0) {
          lines.push([]);
        }
        const currLine = lines[lines.length - 1];
        if (part.length > 0 || currLine.length === 0) {
          if (currLine.length > 0 && currLine[currLine.length - 1].type === 'text') {
            currLine[currLine.length - 1].value += part;
          } else {
            currLine.push({ id: nextId('seg'), type: 'text', value: part });
          }
        }
      });
    } else {
      const currLine = lines[lines.length - 1];
      if (currLine.length === 0 || currLine[currLine.length - 1].type === 'math') {
        currLine.push({ id: nextId('seg'), type: 'text', value: '' });
      }
      currLine.push({
        id: nextId('seg'),
        type: 'math',
        value: seg.value,
        displayMode: seg.displayMode,
      });
    }
  }

  return lines.map((line) => {
    if (line.length === 0) {
      return [{ id: nextId('seg'), type: 'text', value: '' }];
    }
    if (line[line.length - 1].type === 'math') {
      return [...line, { id: nextId('seg'), type: 'text', value: '' }];
    }
    return line;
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

interface VisualFormulaEditorProps {
  latexValue: string;
  onChangeLatex: (nextLatex: string) => void;
  onCloseFormula: () => void;
}

const VisualFormulaEditor: React.FC<VisualFormulaEditorProps> = ({
  latexValue,
  onChangeLatex,
  onCloseFormula,
}) => {
  const [nodes, setNodes] = useState<VisualMathNode[]>(() =>
    parseLatexToVisualNodes(latexValue)
  );
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const lastSerializedRef = useRef<string>(latexValue);
  const lastFocusedInputRef = useRef<{
    nodeId: string;
    field: 'text' | 'num' | 'den' | 'sup' | 'sub' | 'sqrt' | 'unit';
    el: HTMLInputElement | null;
  } | null>(null);

  useEffect(() => {
    if (latexValue !== lastSerializedRef.current) {
      lastSerializedRef.current = latexValue;
      setNodes(parseLatexToVisualNodes(latexValue));
    }
  }, [latexValue]);

  const commitNodes = (nextNodes: VisualMathNode[]) => {
    const normalized =
      nextNodes.length === 0
        ? [{ id: nextId('mn'), kind: 'text' as const, value: '' }]
        : nextNodes;
    const serialized = serializeVisualNodesToLatex(normalized);
    lastSerializedRef.current = serialized;
    setNodes(normalized);
    onChangeLatex(serialized);
  };

  const updateNode = (
    nodeId: string,
    updater: (node: VisualMathNode) => VisualMathNode
  ) => {
    commitNodes(nodes.map((n) => (n.id === nodeId ? updater(n) : n)));
  };

  const removeNode = (nodeId: string) => {
    const filtered = nodes.filter((n) => n.id !== nodeId);
    // Merge adjacent text nodes cleanly
    const merged: VisualMathNode[] = [];
    for (const node of filtered) {
      const prev = merged[merged.length - 1];
      if (node.kind === 'text' && prev && prev.kind === 'text') {
        prev.value += node.value;
      } else {
        merged.push(node);
      }
    }
    commitNodes(merged);
  };

  const insertSymbol = (symbol: string) => {
    const target = lastFocusedInputRef.current;
    if (target && target.el) {
      const targetNode = nodes.find((n) => n.id === target.nodeId);
      if (targetNode) {
        const inputEl = target.el;
        const start = inputEl.selectionStart ?? inputEl.value.length;
        const end = inputEl.selectionEnd ?? inputEl.value.length;
        const nextStr =
          inputEl.value.slice(0, start) + symbol + inputEl.value.slice(end);

        updateNode(targetNode.id, (n) => {
          if (n.kind === 'text' && target.field === 'text') {
            return { ...n, value: nextStr };
          }
          if (n.kind === 'frac') {
            return target.field === 'num'
              ? { ...n, num: nextStr }
              : { ...n, den: nextStr };
          }
          if (
            (n.kind === 'sup' && target.field === 'sup') ||
            (n.kind === 'sub' && target.field === 'sub') ||
            (n.kind === 'sqrt' && target.field === 'sqrt') ||
            (n.kind === 'unit' && target.field === 'unit')
          ) {
            return { ...n, value: nextStr };
          }
          return n;
        });

        requestAnimationFrame(() => {
          inputEl.focus();
          const cursor = start + symbol.length;
          inputEl.setSelectionRange(cursor, cursor);
        });
        return;
      }
    }

    // Fallback: append to last text node or create one
    const last = nodes[nodes.length - 1];
    if (last && last.kind === 'text') {
      updateNode(last.id, (n) =>
        n.kind === 'text' ? { ...n, value: n.value + symbol } : n
      );
    } else {
      commitNodes([...nodes, { id: nextId('mn'), kind: 'text', value: symbol }]);
    }
  };

  const insertVisualNode = (newNode: VisualMathNode) => {
    const target = lastFocusedInputRef.current;
    let insertAt = nodes.length;
    if (target) {
      const idx = nodes.findIndex((n) => n.id === target.nodeId);
      if (idx !== -1) {
        insertAt = idx + 1;
      }
    }
    const nextNodes = [...nodes];
    const trailingText: VisualMathNode = { id: nextId('mn'), kind: 'text', value: '' };
    nextNodes.splice(insertAt, 0, newNode, trailingText);
    commitNodes(nextNodes);
  };

  const renderAutoSizedInput = (
    nodeId: string,
    field: 'text' | 'num' | 'den' | 'sup' | 'sub' | 'sqrt' | 'unit',
    val: string,
    placeholderText: string,
    inputClass: string,
    onChangeVal: (next: string) => void
  ) => (
    <span className="inline-grid items-center min-w-[1.5rem] max-w-full">
      <span
        aria-hidden="true"
        className={`col-start-1 row-start-1 invisible whitespace-pre px-1 ${inputClass}`}
      >
        {(val || placeholderText) + '\u200b'}
      </span>
      <input
        type="text"
        value={val}
        placeholder={placeholderText}
        onFocus={(e) => {
          lastFocusedInputRef.current = { nodeId, field, el: e.currentTarget };
        }}
        onChange={(e) => onChangeVal(e.target.value)}
        className={`col-start-1 row-start-1 w-full bg-transparent focus:outline-none ${inputClass}`}
      />
    </span>
  );

  return (
    <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-2.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-indigo-900">
          កែសម្រួលរូបមន្តតាមទម្រង់ពិត (គ្មានកូដ)៖
        </span>
        <button
          type="button"
          onClick={onCloseFormula}
          className="text-[11px] text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded hover:bg-white cursor-pointer"
        >
          បិទផ្ទាំងរូបមន្ត
        </button>
      </div>

      {/* Live Visual Rendered Formula Box */}
      <div
        className="bg-white border border-indigo-200 rounded-lg px-3 py-2 text-center text-base text-slate-900 min-h-[42px] flex items-center justify-center overflow-x-auto"
        dangerouslySetInnerHTML={{
          __html: renderMathToHtml(latexValue, false),
        }}
      />

      {/* Interactive WYSIWYG Node Canvas (Zero raw LaTeX exposed!) */}
      <div className="bg-white border border-indigo-300 rounded-xl p-2.5 flex flex-wrap items-center gap-1.5 min-h-[54px]">
        {nodes.map((node) => {
          if (node.kind === 'text') {
            return (
              <span
                key={node.id}
                className="inline-flex items-center rounded-md border border-slate-200 focus-within:border-indigo-500 bg-slate-50/70 focus-within:bg-white px-1 py-0.5"
              >
                {renderAutoSizedInput(
                  node.id,
                  'text',
                  node.value,
                  '2x + 5 = 0',
                  'text-sm text-slate-900 font-medium',
                  (next) =>
                    updateNode(node.id, (n) =>
                      n.kind === 'text' ? { ...n, value: next } : n
                    )
                )}
              </span>
            );
          }

          if (node.kind === 'frac') {
            return (
              <span
                key={node.id}
                className="relative group inline-flex flex-col items-center bg-indigo-50/50 border border-indigo-200 rounded-lg px-2 py-1 mx-0.5"
              >
                {renderAutoSizedInput(
                  node.id,
                  'num',
                  node.num,
                  'a',
                  'text-xs text-center font-semibold text-slate-900',
                  (next) =>
                    updateNode(node.id, (n) =>
                      n.kind === 'frac' ? { ...n, num: next } : n
                    )
                )}
                <span className="w-full h-[1.5px] bg-slate-800 my-0.5" />
                {renderAutoSizedInput(
                  node.id,
                  'den',
                  node.den,
                  'b',
                  'text-xs text-center font-semibold text-slate-900',
                  (next) =>
                    updateNode(node.id, (n) =>
                      n.kind === 'frac' ? { ...n, den: next } : n
                    )
                )}
                <button
                  type="button"
                  onClick={() => removeNode(node.id)}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-white border border-slate-300 text-slate-400 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center shadow-2xs cursor-pointer"
                  title="លុបប្រភាគនេះ"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            );
          }

          if (node.kind === 'sup') {
            return (
              <span
                key={node.id}
                className="relative inline-flex items-center -mt-3 rounded border border-indigo-200 bg-indigo-50/70 px-1 py-0.5"
                title="ស្វ័យគុណ"
              >
                {renderAutoSizedInput(
                  node.id,
                  'sup',
                  node.value,
                  '2',
                  'text-[11px] text-center font-bold text-indigo-900',
                  (next) =>
                    updateNode(node.id, (n) =>
                      n.kind === 'sup' ? { ...n, value: next } : n
                    )
                )}
                <button
                  type="button"
                  onClick={() => removeNode(node.id)}
                  className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="លុបស្វ័យគុណ"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            );
          }

          if (node.kind === 'sub') {
            return (
              <span
                key={node.id}
                className="relative inline-flex items-center mt-2.5 rounded border border-teal-200 bg-teal-50/70 px-1 py-0.5"
                title="សន្ទស្សន៍"
              >
                {renderAutoSizedInput(
                  node.id,
                  'sub',
                  node.value,
                  '1',
                  'text-[11px] text-center font-bold text-teal-900',
                  (next) =>
                    updateNode(node.id, (n) =>
                      n.kind === 'sub' ? { ...n, value: next } : n
                    )
                )}
                <button
                  type="button"
                  onClick={() => removeNode(node.id)}
                  className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="លុបសន្ទស្សន៍"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            );
          }

          if (node.kind === 'sqrt') {
            return (
              <span
                key={node.id}
                className="inline-flex items-center gap-0.5 bg-indigo-50/40 border border-indigo-200 rounded-lg px-1.5 py-0.5"
                title="ឫសការេ"
              >
                <span className="font-bold text-slate-800 text-sm select-none">√</span>
                <span className="border-t-2 border-slate-800 pt-0.5">
                  {renderAutoSizedInput(
                    node.id,
                    'sqrt',
                    node.value,
                    'x',
                    'text-xs text-center font-semibold text-slate-900',
                    (next) =>
                      updateNode(node.id, (n) =>
                        n.kind === 'sqrt' ? { ...n, value: next } : n
                      )
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => removeNode(node.id)}
                  className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="លុបឫសការេ"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            );
          }

          if (node.kind === 'unit') {
            return (
              <span
                key={node.id}
                className="inline-flex items-center gap-0.5 rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5"
                title="ខ្នាត"
              >
                {renderAutoSizedInput(
                  node.id,
                  'unit',
                  node.value,
                  'm',
                  'text-xs font-semibold text-slate-800',
                  (next) =>
                    updateNode(node.id, (n) =>
                      n.kind === 'unit' ? { ...n, value: next } : n
                    )
                )}
                <button
                  type="button"
                  onClick={() => removeNode(node.id)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="លុបខ្នាត"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            );
          }

          // Fallback rendered KaTeX node (never shows raw code)
          return (
            <span
              key={node.id}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5"
            >
              <span
                className="text-sm text-slate-900"
                dangerouslySetInnerHTML={{ __html: renderMathToHtml(node.latex, false) }}
              />
              <button
                type="button"
                onClick={() => removeNode(node.id)}
                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                title="លុប"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          );
        })}
      </div>

      {/* Visual Structure Insert Buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() =>
            insertVisualNode({ id: nextId('mn'), kind: 'frac', num: '', den: '' })
          }
          className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100 cursor-pointer"
        >
          + ប្រភាគ (a/b)
        </button>
        <button
          type="button"
          onClick={() =>
            insertVisualNode({ id: nextId('mn'), kind: 'sup', value: '2' })
          }
          className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100 cursor-pointer"
        >
          + ស្វ័យគុណ (xⁿ)
        </button>
        <button
          type="button"
          onClick={() =>
            insertVisualNode({ id: nextId('mn'), kind: 'sub', value: '1' })
          }
          className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100 cursor-pointer"
        >
          + សន្ទស្សន៍ (x₁)
        </button>
        <button
          type="button"
          onClick={() =>
            insertVisualNode({ id: nextId('mn'), kind: 'sqrt', value: '' })
          }
          className="min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100 cursor-pointer"
        >
          + ឫសការេ (√)
        </button>
        <button
          type="button"
          onClick={() => setUnitPickerOpen((v) => !v)}
          className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
            unitPickerOpen
              ? 'bg-indigo-600 border-indigo-600 text-white'
              : 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100'
          }`}
        >
          + ខ្នាត (m, kg...)
        </button>
      </div>

      {unitPickerOpen && (
        <div className="bg-white border border-indigo-200 rounded-lg p-2 flex flex-wrap items-center gap-1.5">
          {QUICK_UNITS.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => {
                insertVisualNode({ id: nextId('mn'), kind: 'unit', value: u });
                setUnitPickerOpen(false);
              }}
              className="min-h-[28px] px-2.5 py-0.5 rounded-md bg-slate-100 hover:bg-indigo-100 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              {u}
            </button>
          ))}
        </div>
      )}

      {/* One-Tap Visual Math Symbols */}
      <div className="flex flex-wrap gap-1">
        {VISUAL_QUICK_SYMBOLS.map((sym) => (
          <button
            key={sym.label}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertSymbol(sym.symbol)}
            title={sym.title}
            className="min-w-[30px] min-h-[28px] px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            {sym.label}
          </button>
        ))}
      </div>
    </div>
  );
};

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

  const lastEmittedRef = useRef<string>(value);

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
    const targetLine = [
      ...(baseLines[lineIdx] || [{ id: nextId('seg'), type: 'text' as const, value: '' }]),
    ];
    const insertAt =
      afterSegIdx !== undefined
        ? Math.min(targetLine.length, afterSegIdx + 1)
        : targetLine.length;

    const newMathSeg: EditableSegment = {
      id: nextId('seg'),
      type: 'math',
      value: '',
      displayMode: false,
    };
    const trailingText: EditableSegment = {
      id: nextId('seg'),
      type: 'text',
      value: '',
    };

    targetLine.splice(insertAt, 0, newMathSeg, trailingText);
    const nextLines = baseLines.map((ln, idx) => (idx === lineIdx ? targetLine : ln));
    setIsEditing(true);
    commitLines(nextLines);
    setActiveMathPos({ lineIdx, segIdx: insertAt });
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
      merged.push({ id: nextId('seg'), type: 'text', value: '' });
    }

    const nextLines = lines.map((ln, l) => (l === lineIdx ? merged : ln));
    setActiveMathPos(null);
    commitLines(nextLines);
  };

  const addLine = () => {
    const nextLines = [...lines, [{ id: nextId('seg'), type: 'text' as const, value: '' }]];
    commitLines(nextLines);
  };

  const removeLine = (lineIdx: number) => {
    if (lines.length <= 1) return;
    const nextLines = lines.filter((_, idx) => idx !== lineIdx);
    setActiveMathPos(null);
    commitLines(nextLines);
  };

  const handleCloseEdit = () => {
    const cleaned = serializeEditedLines(lines);
    setLines(parseLinesForEditing(cleaned));
    setActiveMathPos(null);
    setIsEditing(false);
  };

  const activeMathSegment =
    activeMathPos && lines[activeMathPos.lineIdx]?.[activeMathPos.segIdx]?.type === 'math'
      ? lines[activeMathPos.lineIdx][activeMathPos.segIdx]
      : null;

  // MODE 1: Plain text without math (stays focused while typing; switches to rendered view if math is pasted & blurred)
  if (!isEditing && (!containsMath || plainFocused)) {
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

  // MODE 2B: Active Visual Segmented Editor (Plain text parts + Rendered KaTeX Chips + Visual Formula Node Editor)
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
              const renderedHtml = renderMathToHtml(seg.value, false);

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

      {/* Visual WYSIWYG Formula Node Editor (No raw LaTeX input box) */}
      {activeMathSegment && activeMathPos && (
        <VisualFormulaEditor
          latexValue={activeMathSegment.value}
          onChangeLatex={(nextLatex) =>
            updateSegmentValue(
              activeMathPos.lineIdx,
              activeMathPos.segIdx,
              nextLatex
            )
          }
          onCloseFormula={() => setActiveMathPos(null)}
        />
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
