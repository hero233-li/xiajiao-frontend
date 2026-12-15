import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

type KatexLib = typeof import('katex')['default'];

/**
 * KaTeX 体积较大（~270 kB），只在真正渲染公式时才异步加载，
 * 不进入主 bundle；加载完成前先按原文显示，加载失败也保持原文，绝不白屏。
 */
let katexLib: KatexLib | null = null;
let katexLoading: Promise<KatexLib | null> | null = null;

function loadKatex(): Promise<KatexLib | null> {
  if (katexLib) return Promise.resolve(katexLib);
  if (!katexLoading) {
    katexLoading = import('katex')
      .then((mod) => {
        katexLib = mod.default;
        return mod.default;
      })
      .catch(() => null);
  }
  return katexLoading;
}

function useKatex(): KatexLib | null {
  const [lib, setLib] = useState<KatexLib | null>(katexLib);
  useEffect(() => {
    if (lib) return;
    let alive = true;
    void loadKatex().then((mod) => {
      if (alive && mod) setLib(mod);
    });
    return () => {
      alive = false;
    };
  }, [lib]);
  return lib;
}

function texToHtml(lib: KatexLib, tex: string, displayMode: boolean): string | null {
  try {
    return lib.renderToString(tex, { displayMode, throwOnError: true, strict: false, output: 'html' });
  } catch {
    return null;
  }
}

const rawMathStyle = 'text-ink/60 font-mono text-[0.92em] break-words';

/** 行内公式 $...$：加载中或解析失败时退回原文。 */
function InlineMath({ tex }: { tex: string }) {
  const lib = useKatex();
  const html = lib ? texToHtml(lib, tex, false) : null;
  if (!html) {
    return (
      <span className={rawMathStyle}>
        {'$'}
        {tex}
        {'$'}
      </span>
    );
  }
  return <span className="math-inline" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** 块级公式 $$...$$：独立成行、可横向滚动。 */
function DisplayMath({ tex }: { tex: string }) {
  const lib = useKatex();
  const html = lib ? texToHtml(lib, tex, true) : null;
  if (!html) {
    return (
      <pre className="bg-surface-2/75 hairline text-ink/70 overflow-x-auto rounded-[14px] px-3 py-2 font-mono text-[12.5px]">
        <code>{`$$${tex}$$`}</code>
      </pre>
    );
  }
  return (
    <div
      className="math-block overflow-x-auto py-0.5 text-center text-[15px]"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface Segment {
  kind: 'text' | 'code' | 'math';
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

/** 把一段文本按 $$...$$ 拆成「普通文本」与「块级公式」。 */
function splitDisplayMath(input: string): Segment[] {
  const parts: Segment[] = [];
  const regex = /\$\$([\s\S]*?)\$\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const text = input.slice(lastIndex, match.index);
      if (text.trim()) parts.push({ kind: 'text', content: text });
    }
    const math = match[1].trim();
    if (math) parts.push({ kind: 'math', content: math });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    const rest = input.slice(lastIndex);
    if (rest.trim()) parts.push({ kind: 'text', content: rest });
  }

  return parts.length > 0 ? parts : [{ kind: 'text', content: input }];
}

/** 将行内 `code` 与 $...$ 公式渲染为等宽浅底文本 / KaTeX 公式。 */
export function renderInlineCode(text: string): ReactNode {
  const tokens = text.split(/(`[^`\n]+`|\$[^$\n]+\$)/g);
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
    if (token.startsWith('$') && token.endsWith('$') && token.length >= 3) {
      return <InlineMath key={idx} tex={token.slice(1, -1)} />;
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
      {segments.map((seg, i) => {
        if (seg.kind === 'code') return <CodeBlock key={i} code={seg.content} />;
        const pieces = splitDisplayMath(seg.content);
        return (
          <div key={i} className={`${className} whitespace-pre-line`}>
            {pieces.map((piece, j) =>
              piece.kind === 'math' ? (
                <DisplayMath key={j} tex={piece.content} />
              ) : (
                <span key={j}>{renderInlineCode(piece.content)}</span>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}
