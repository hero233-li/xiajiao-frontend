import { Link } from 'react-router-dom';
import { Construction } from 'lucide-react';

const SUB_TABS = [
  { to: '/pets3/overview', key: 'overview', label: '备考概览' },
  { to: '/pets3/practice', key: 'practice', label: '专项练习' },
] as const;

export function Pets3PlaceholderPage({
  tab,
  title,
  note,
}: {
  tab: 'overview' | 'practice';
  title: string;
  note: string;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-note">{note}</p>
        </div>
        <div className="glass-panel inline-flex items-center gap-1 rounded-full p-1">
          {SUB_TABS.map((item) => {
            const active = item.key === tab;
            return (
              <Link
                key={item.key}
                to={item.to}
                className={`rounded-full px-3.5 py-1.5 text-[13px] transition-colors ${
                  active
                    ? 'bg-brand-soft text-brand-ink font-medium'
                    : 'text-secondary hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="glass flex items-center gap-2.5 px-4 py-6">
        <Construction size={18} strokeWidth={1.8} className="text-muted shrink-0" />
        <span className="text-secondary text-[13px]">
          PETS-3 专区占位页面，等待后续补充内容。
        </span>
      </div>
    </section>
  );
}
