import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  FileText,
  PenLine,
  type LucideIcon,
} from 'lucide-react';
import { Cpp04737ChapterPlan } from '../../components/Cpp04737ChapterPlan';

interface QuickLink {
  to: string;
  title: string;
  note: string;
  icon: LucideIcon;
}

const QUICK_LINKS: QuickLink[] = [
  {
    to: '/zikao/courses',
    title: '课程进度',
    note: '080901 计算机科学与技术（专升本）· 学分与通过情况',
    icon: BookOpen,
  },
  {
    to: '/zikao/exercises?course=cpp04737',
    title: '04737 原题刷题',
    note: '教材第 1–9 章课后习题全覆盖，含教材原答案与参考解析',
    icon: PenLine,
  },
  {
    to: '/zikao/schedule',
    title: '考试安排',
    note: '报名、打印准考证与各科考试时间',
    icon: CalendarDays,
  },
  {
    to: '/zikao/plan',
    title: '备考计划',
    note: '按章推进节奏与每日任务安排',
    icon: ClipboardList,
  },
  {
    to: '/zikao/exams',
    title: '历年试卷',
    note: '试卷列表、成绩与工作台',
    icon: FileText,
  },
];

export function ZikaoZonePage() {
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="page-title">自考学习专区</h1>
        <p className="page-note">
          04737 C++程序设计考纲逐章学习方案 · 一键直达本章教材原题
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {QUICK_LINKS.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.to}
              to={link.to}
              className="glass group flex items-start gap-3 px-4 py-4 transition-colors hover:border-[var(--glass-hairline-strong)]"
            >
              <span className="bg-brand-soft text-brand-ink mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                <Icon size={16} strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-ink flex items-center gap-1.5 text-[14px] font-semibold">
                  {link.title}
                  <ArrowRight
                    size={13}
                    strokeWidth={2}
                    className="text-muted transition-transform group-hover:translate-x-0.5"
                  />
                </span>
                <span className="text-secondary mt-1 block text-[12.5px] leading-relaxed">
                  {link.note}
                </span>
              </span>
            </Link>
          );
        })}
      </section>

      <Cpp04737ChapterPlan />
    </div>
  );
}
