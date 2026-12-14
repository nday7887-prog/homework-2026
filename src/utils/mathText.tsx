import React from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  multiline?: boolean;
}

export type Segment =
  | { type: 'text'; value: string }
  | { type: 'math'; value: string; displayMode: boolean };

const KNOWN_LATEX_CMD_LIST = [
  'frac',
  'dfrac',
  'tfrac',
  'sqrt',
  'Delta',
  'Gamma',
  'Omega',
  'Sigma',
  'Pi',
  'Theta',
  'alpha',
  'beta',
  'gamma',
  'delta',
  'theta',
  'lambda',
  'mu',
  'pi',
  'sigma',
  'omega',
  'phi',
  'psi',
  'varphi',
  'varepsilon',
  'Rightarrow',
  'Leftrightarrow',
  'Leftarrow',
  'rightarrow',
  'leftarrow',
  'leftrightarrow',
  'times',
  'div',
  'cdot',
  'pm',
  'mp',
  'neq',
  'ne',
  'leq',
  'le',
  'geq',
  'ge',
  'approx',
  'equiv',
  'sim',
  'propto',
  'infty',
  'partial',
  'nabla',
  'forall',
  'exists',
  'in',
  'notin',
  'subset',
  'subseteq',
  'cup',
  'cap',
  'setminus',
  'emptyset',
  'mathbb',
  'mathbf',
  'mathrm',
  'text',
  'overline',
  'underline',
  'vec',
  'hat',
  'bar',
  'angle',
  'triangle',
  'perp',
  'parallel',
  'circ',
  'degree',
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'log',
  'ln',
  'lim',
  'sum',
  'prod',
  'int',
];

const KNOWN_CMD_SET = new Set(KNOWN_LATEX_CMD_LIST);

function skipBalanced(str: string, start: number, openChar: string, closeChar: string): number {
  if (str[start] !== openChar) return -1;
  let depth = 0;
  for (let i = start; i < str.length; i++) {
    if (str[i] === '\\') {
      i += 1;
      continue;
    }
    if (str[i] === openChar) depth += 1;
    else if (str[i] === closeChar) {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function consumeScriptArg(str: string, pos: number): number {
  if (pos >= str.length) return pos;
  if (str[pos] === '{') {
    const end = skipBalanced(str, pos, '{', '}');
    return end !== -1 ? end : pos + 1;
  }
  if (str[pos] === '\\') {
    const m = /^\\[A-Za-z]+/.exec(str.slice(pos));
    return m ? pos + m[0].length : pos + 1;
  }
  const alnum = /^[A-Za-z0-9]+/.exec(str.slice(pos));
  return alnum ? pos + alnum[0].length : pos + 1;
}

function matchBareMathTokenAt(str: string, pos: number): number {
  // 1) Bare LaTeX command: \frac{a}{b}, \sqrt[n]{x}, \Delta, \text{m}^2, etc.
  if (str[pos] === '\\') {
    const cmdMatch = /^\\([A-Za-z]+)/.exec(str.slice(pos));
    if (cmdMatch && KNOWN_CMD_SET.has(cmdMatch[1])) {
      let cursor = pos + cmdMatch[0].length;
      if (str[cursor] === '[') {
        const optEnd = skipBalanced(str, cursor, '[', ']');
        if (optEnd !== -1) cursor = optEnd;
      }
      for (let g = 0; g < 2; g++) {
        let peek = cursor;
        while (peek < str.length && str[peek] === ' ') peek += 1;
        if (str[peek] === '{') {
          const grpEnd = skipBalanced(str, peek, '{', '}');
          if (grpEnd !== -1) {
            cursor = grpEnd;
            continue;
          }
        }
        break;
      }
      while (cursor < str.length && (str[cursor] === '^' || str[cursor] === '_')) {
        cursor = consumeScriptArg(str, cursor + 1);
      }
      return cursor;
    }
    return -1;
  }

  // 2) Degree shorthand: ^\circ
  if (str.startsWith('^\\circ', pos)) {
    return pos + 6;
  }

  // 3) Algebraic base + ^ / _ (e.g., x^2, x^{2n}, x_1, 28m^2, (x+1)^2)
  const baseMatch = /^(?:[A-Za-z0-9]+|\([^()\n]{1,24}\))(?=[_^])/.exec(str.slice(pos));
  if (baseMatch) {
    let cursor = pos + baseMatch[0].length;
    const op = str[cursor];
    if (op === '_') {
      // Avoid accidental matching of long snake_case identifiers
      const nextSlice = str.slice(cursor + 1);
      if (!/^(?:\{[^}\n]+\}|[A-Za-z0-9]{1,3})(?![A-Za-z0-9_])/.test(nextSlice)) {
        return -1;
      }
    } else if (op === '^') {
      const nextSlice = str.slice(cursor + 1);
      if (!/^(?:\{[^}\n]+\}|\\[A-Za-z]+|[A-Za-z0-9]{1,4})/.test(nextSlice)) {
        return -1;
      }
    }
    while (cursor < str.length && (str[cursor] === '^' || str[cursor] === '_')) {
      cursor = consumeScriptArg(str, cursor + 1);
    }
    return cursor;
  }

  return -1;
}

function splitBareMathFromText(chunk: string): Segment[] {
  if (!chunk || (!chunk.includes('\\') && !chunk.includes('^') && !chunk.includes('_'))) {
    return chunk ? [{ type: 'text', value: chunk }] : [];
  }

  const out: Segment[] = [];
  let textStart = 0;
  let i = 0;

  while (i < chunk.length) {
    const tokenEnd = matchBareMathTokenAt(chunk, i);
    if (tokenEnd === -1) {
      i += 1;
      continue;
    }

    if (i > textStart) {
      out.push({ type: 'text', value: chunk.slice(textStart, i) });
    }

    // Extend contiguous pure-math run if followed by simple operators & another bare math token
    let runEnd = tokenEnd;
    while (runEnd < chunk.length) {
      const connector = /^(\s*(?:[+\-*/=<>≤≥≠±×÷,()]|\d+(?:\.\d+)?|\s)+\s*)/.exec(
        chunk.slice(runEnd)
      );
      if (!connector) break;
      const afterConn = runEnd + connector[0].length;
      const nextTokEnd = matchBareMathTokenAt(chunk, afterConn);
      if (nextTokEnd === -1) break;
      runEnd = nextTokEnd;
    }

    out.push({
      type: 'math',
      value: chunk.slice(i, runEnd).trim(),
      displayMode: false,
    });
    i = runEnd;
    textStart = runEnd;
  }

  if (textStart < chunk.length) {
    out.push({ type: 'text', value: chunk.slice(textStart) });
  }

  return out;
}

export function tokenizeMath(input: string): Segment[] {
  if (!input) return [];

  const regex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\n])+?\$)/g;
  const segments: Segment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push(...splitBareMathFromText(input.slice(lastIndex, match.index)));
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'math', value: token.slice(2, -2).trim(), displayMode: true });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({ type: 'math', value: token.slice(2, -2).trim(), displayMode: true });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({ type: 'math', value: token.slice(2, -2).trim(), displayMode: false });
    } else {
      segments.push({ type: 'math', value: token.slice(1, -1).trim(), displayMode: false });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push(...splitBareMathFromText(input.slice(lastIndex)));
  }

  return segments;
}

export function renderMathToHtml(expr: string, displayMode = false): string {
  try {
    return katex.renderToString(expr || '\\square', {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return expr;
  }
}

export const MathText: React.FC<MathTextProps> = ({ text, multiline = false }) => {
  if (!text) return null;

  const segments = tokenizeMath(text);

  return (
    <>
      {segments.map((seg, segIdx) => {
        if (seg.type === 'text') {
          if (!multiline) {
            return <React.Fragment key={segIdx}>{seg.value}</React.Fragment>;
          }
          const parts = seg.value.split('\n');
          return (
            <React.Fragment key={segIdx}>
              {parts.map((part, pIdx) => (
                <React.Fragment key={pIdx}>
                  {part}
                  {pIdx < parts.length - 1 && <br />}
                </React.Fragment>
              ))}
            </React.Fragment>
          );
        }

        const html = renderMathToHtml(seg.value, seg.displayMode);
        return (
          <span
            key={segIdx}
            className={
              seg.displayMode
                ? 'block my-1.5 text-center'
                : 'inline-block align-baseline'
            }
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </>
  );
};
