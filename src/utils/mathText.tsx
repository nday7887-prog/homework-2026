import React from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  multiline?: boolean;
}

export type Segment =
  | { type: 'text'; value: string }
  | { type: 'math'; value: string; displayMode: boolean };

export function tokenizeMath(input: string): Segment[] {
  const regex = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\n])+?\$)/g;
  const segments: Segment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({ type: 'math', value: token.slice(2, -2), displayMode: true });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({ type: 'math', value: token.slice(2, -2), displayMode: true });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({ type: 'math', value: token.slice(2, -2), displayMode: false });
    } else {
      segments.push({ type: 'math', value: token.slice(1, -1), displayMode: false });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return segments;
}

export const MathText: React.FC<MathTextProps> = ({ text, multiline = false }) => {
  if (!text) return null;

  const lines = multiline ? text.split('\n') : [text];

  return (
    <>
      {lines.map((line, lineIdx) => {
        const segments = tokenizeMath(line);
        return (
          <React.Fragment key={lineIdx}>
            {segments.map((seg, segIdx) => {
              if (seg.type === 'text') {
                return <React.Fragment key={segIdx}>{seg.value}</React.Fragment>;
              }
              let html = '';
              try {
                html = katex.renderToString(seg.value, {
                  displayMode: seg.displayMode,
                  throwOnError: false,
                });
              } catch {
                return <React.Fragment key={segIdx}>{seg.value}</React.Fragment>;
              }
              return (
                <span
                  key={segIdx}
                  className={seg.displayMode ? 'block my-1.5 text-center' : 'inline-block align-baseline'}
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              );
            })}
            {multiline && lineIdx < lines.length - 1 && <br />}
          </React.Fragment>
        );
      })}
    </>
  );
};
