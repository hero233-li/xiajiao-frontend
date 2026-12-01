import type { ReactNode } from 'react';

interface Segment {
  kind: 'text' | 'code';
  content: string;
}

/** 将包含 ```lang ... ``` 代码围栏的文本拆分为普通段落与代码块。 */
function splitBlocks(input: string): Segment[] {
  const parts: Segment[] = [];
  const regex = /```[a-zA-Z0-9_+-]*\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const text = input.slice(lastIndex, match.index).trim();
      if (text) parts.push({ kind: 'text', content: text });
    }
    parts.push({ kind: 'code', content: match[1].replace(/\n$/, '') });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    const rest = input.slice(lastIndex).trim();
    if (rest) parts.push({ kind: 'text', content: rest });
  }

  return parts.length > 0 ? parts : [{ kind: 'text', content: input }];
}

/** 将行内 `code` 片段渲染为等宽浅底样式。 */
export function renderInlineCode(text: string): ReactNode {
  const tokens = text.split(/(`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={idx}
          className="bg-surface-2/90 text-ink mx-0.5 rounded-[6px] px-1.5 py-0.5 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

export function CodeBlock({ code, compact = false }: { code: string; compact?: boolean }) {
  return (
    <pre
      className={[
        'bg-surface-2/75 hairline text-ink overflow-x-auto rounded-[14px] font-mono leading-[1.6]',
        compact ? 'px-3 py-2 text-[12px]' : 'px-3.5 py-3 text-[13px]',
      ].join(' ')}
    >
      <code>{code}</code>
    </pre>
  );
}

export function ExerciseRichText({
  text,
  className = 'text-ink text-[14px] leading-[1.7]',
}: {
  text: string;
  className?: string;
}) {
  const segments = splitBlocks(text);
  return (
    <div className="flex flex-col gap-2">
      {segments.map((seg, i) =>
        seg.kind === 'code' ? (
          <CodeBlock key={i} code={seg.content} />
        ) : (
          <div key={i} className={`${className} whitespace-pre-line`}>
            {renderInlineCode(seg.content)}
          </div>
        ),
      )}
    </div>
  );
}
