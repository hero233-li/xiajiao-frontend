import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  FolderOpen,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  BOOK_CATEGORY_META,
  BOOK_STATUS_META,
  type BookCategory,
  type BookItem,
  type BookStatus,
} from '../data/bookshelf';
import {
  fetchServerPdfs,
  serverPdfUrl,
  useBookshelf,
  type ServerPdfFile,
} from '../lib/bookshelfStore';

const CATEGORIES = Object.keys(BOOK_CATEGORY_META) as BookCategory[];
const STATUSES = Object.keys(BOOK_STATUS_META) as BookStatus[];

type FilterMode = 'all' | 'paper' | 'pdf' | 'reading' | 'planned';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusPillStyle(status: BookStatus): string {
  const tone = BOOK_STATUS_META[status].tone;
  if (tone === 'iris') return 'bg-[var(--iris-3)] text-[var(--iris-11)] border-[var(--iris-6)]';
  if (tone === 'green') return 'bg-[var(--green-3)] text-[var(--green-11)] border-[var(--green-6)]';
  if (tone === 'amber') return 'bg-[var(--amber-3)] text-[var(--amber-11)] border-[var(--amber-6)]';
  return 'bg-[var(--slate-3)] text-[var(--slate-11)] border-[var(--slate-6)]';
}

export function BooksPage() {
  const { books, syncState, blocked, patchBook, addCustomBook, removeBook } = useBookshelf();
  const [cat, setCat] = useState<'all' | BookCategory>('all');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [serverFiles, setServerFiles] = useState<ServerPdfFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [showServerPanel, setShowServerPanel] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // 新增书籍表单状态
  const [newCat, setNewCat] = useState<BookCategory>('kaoyan-math');
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newStage, setNewStage] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newPaper, setNewPaper] = useState(false);
  const [newPdf, setNewPdf] = useState(false);
  const [newStatus, setNewStatus] = useState<BookStatus>('planned');
  const [newServerPdf, setNewServerPdf] = useState('');

  const refreshServerFiles = useCallback(async () => {
    setLoadingFiles(true);
    const list = await fetchServerPdfs();
    setServerFiles(list);
    setLoadingFiles(false);
  }, []);

  useEffect(() => {
    void refreshServerFiles();
  }, [refreshServerFiles]);

  const counts = useMemo(() => {
    const paper = books.filter((b) => b.ownedPaper).length;
    const pdf = books.filter((b) => b.ownedPdf || Boolean(b.serverPdf)).length;
    const reading = books.filter((b) => b.status === 'reading').length;
    const planned = books.filter((b) => b.status === 'planned').length;
    return { total: books.length, paper, pdf, reading, planned };
  }, [books]);

  const visibleBooks = useMemo(() => {
    return books.filter((b) => {
      if (cat !== 'all' && b.category !== cat) return false;
      if (filter === 'paper' && !b.ownedPaper) return false;
      if (filter === 'pdf' && !b.ownedPdf && !b.serverPdf) return false;
      if (filter === 'reading' && b.status !== 'reading') return false;
      if (filter === 'planned' && b.status !== 'planned') return false;
      return true;
    });
  }, [books, cat, filter]);

  const grouped = useMemo(() => {
    const map = new Map<BookCategory, BookItem[]>();
    for (const c of CATEGORIES) map.set(c, []);
    for (const b of visibleBooks) {
      map.get(b.category)?.push(b);
    }
    return CATEGORIES.map((c) => ({ category: c, items: map.get(c) ?? [] })).filter(
      (g) => g.items.length > 0,
    );
  }, [visibleBooks]);

  const syncLabel =
    syncState === 'loading'
      ? '同步中…'
      : syncState === 'saving'
        ? '保存中…'
        : syncState === 'offline'
          ? '离线只读'
          : '已云同步';

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addCustomBook({
      category: newCat,
      title: newTitle,
      author: newAuthor,
      stage: newStage,
      note: newNote,
      ownedPaper: newPaper,
      ownedPdf: newPdf,
      status: newStatus,
      serverPdf: newServerPdf || undefined,
    });
    setNewTitle('');
    setNewAuthor('');
    setNewStage('');
    setNewNote('');
    setNewPaper(false);
    setNewPdf(false);
    setNewServerPdf('');
    setShowAdd(false);
  }

  return (
    <div className="space-y-4">
      {/* 顶栏汇总 */}
      <section className="glass p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[20px] font-semibold tracking-tight text-[var(--slate-12)]">
                书单与资料目录
              </h1>
              <span className="pill text-[11px]">{syncLabel}</span>
            </div>
            <p className="mt-1 text-[13px] text-[var(--slate-11)]">
              统一记录考研、自考、英语、Agent 所需教材与真题（实体 / PDF / 进度），支持绑定服务器 PDF 在线直读。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowServerPanel((v) => !v)}
              className="pill cursor-pointer text-[12px]"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              服务器 PDF（{serverFiles.length}）
            </button>
            <button
              type="button"
              disabled={blocked || syncState === 'loading'}
              onClick={() => setShowAdd((v) => !v)}
              className="pill pill--solid cursor-pointer text-[12px] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              新增书目
            </button>
          </div>
        </div>

        {/* 统计与快筛 */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(
            [
              ['all', `全部 ${counts.total}`],
              ['reading', `在读 ${counts.reading}`],
              ['paper', `实体书 ${counts.paper}`],
              ['pdf', `有 PDF ${counts.pdf}`],
              ['planned', `待买/待开 ${counts.planned}`],
            ] as [FilterMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`pill cursor-pointer text-[12px] ${filter === key ? 'pill--solid' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 科目分类条 */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 hairline-t pt-3">
          <button
            type="button"
            onClick={() => setCat('all')}
            className={`rounded-full px-2.5 py-1 text-[12px] transition cursor-pointer ${
              cat === 'all'
                ? 'bg-[var(--iris-3)] text-[var(--iris-11)] font-medium'
                : 'text-[var(--slate-11)] hover:bg-[var(--slate-3)]'
            }`}
          >
            全部科目
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`rounded-full px-2.5 py-1 text-[12px] transition cursor-pointer ${
                cat === c
                  ? 'bg-[var(--iris-3)] text-[var(--iris-11)] font-medium'
                  : 'text-[var(--slate-11)] hover:bg-[var(--slate-3)]'
              }`}
            >
              {BOOK_CATEGORY_META[c].short}
            </button>
          ))}
        </div>
      </section>

      {/* 服务器 PDF 托管目录面板 */}
      {showServerPanel && (
        <section className="glass p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--slate-12)]">
                服务器 PDF 托管目录（支持断点直读，不进 Git 仓库）
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--slate-11)]">
                把 PDF 传到服务器目录后点击刷新，即可直接在线打开或绑定到下方任意书目。
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshServerFiles()}
              className="pill cursor-pointer text-[12px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
              刷新目录
            </button>
          </div>

          <div className="glass-tile px-3 py-2 font-mono text-[12px] text-[var(--slate-12)] overflow-x-auto">
            scp &quot;本地书.pdf&quot; learning:/opt/projects/xiajao/library-pdfs/
          </div>

          {serverFiles.length === 0 ? (
            <p className="text-[12px] text-[var(--slate-10)]">
              当前 `/opt/projects/xiajao/library-pdfs/` 里还没有 PDF 文件。上传后刷新即自动出现。
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {serverFiles.map((f) => (
                <a
                  key={f.name}
                  href={serverPdfUrl(f.name)}
                  target="_blank"
                  rel="noreferrer"
                  className="glass-tile flex items-center justify-between gap-2 px-3 py-2 text-[12.5px] hover:border-[var(--iris-7)]"
                >
                  <span className="flex min-w-0 items-center gap-2 text-[var(--slate-12)]">
                    <FileText className="h-4 w-4 shrink-0 text-[var(--iris-10)]" />
                    <span className="truncate">{f.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--slate-10)]">
                    {formatBytes(f.size)}
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 新增书目表单 */}
      {showAdd && (
        <form onSubmit={handleAddSubmit} className="glass p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--slate-12)]">新增书目 / 资料</h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="p-1 text-[var(--slate-10)] hover:text-[var(--slate-12)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as BookCategory)}
              className="field text-[13px]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {BOOK_CATEGORY_META[c].label}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="书名 / 资料名（必填）"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="field text-[13px] sm:col-span-2"
            />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              placeholder="作者 / 机构（可选）"
              value={newAuthor}
              onChange={(e) => setNewAuthor(e.target.value)}
              className="field text-[13px]"
            />
            <input
              type="text"
              placeholder="适用阶段（如：强化 3-5月）"
              value={newStage}
              onChange={(e) => setNewStage(e.target.value)}
              className="field text-[13px]"
            />
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as BookStatus)}
              className="field text-[13px]"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {BOOK_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              placeholder="一句话备注（用法 / 避坑 / 本地路径）"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              className="field text-[13px]"
            />
            <select
              value={newServerPdf}
              onChange={(e) => setNewServerPdf(e.target.value)}
              className="field text-[13px]"
            >
              <option value="">不绑定服务器 PDF</option>
              {serverFiles.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.name} ({formatBytes(f.size)})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-4 text-[13px] text-[var(--slate-11)]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPaper}
                  onChange={(e) => setNewPaper(e.target.checked)}
                />
                已有实体书
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPdf}
                  onChange={(e) => setNewPdf(e.target.checked)}
                />
                已有电子 PDF
              </label>
            </div>
            <button type="submit" className="pill pill--solid cursor-pointer text-[12px]">
              保存到云端书单
            </button>
          </div>
        </form>
      )}

      {/* 分组书单 */}
      {grouped.length === 0 ? (
        <div className="glass p-8 text-center text-[13px] text-[var(--slate-10)]">
          当前筛选条件下没有书目。
        </div>
      ) : (
        grouped.map((group) => (
          <section key={group.category} className="glass p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--slate-12)]">
                <BookOpen className="h-4 w-4 text-[var(--iris-10)]" />
                {BOOK_CATEGORY_META[group.category].label}
              </h2>
              <span className="text-[12px] text-[var(--slate-10)]">{group.items.length} 本</span>
            </div>

            <div className="space-y-2">
              {group.items.map((book) => {
                const isEditingNote = editingNoteId === book.id;
                const serverHit = book.serverPdf
                  ? serverFiles.find((f) => f.name === book.serverPdf)
                  : undefined;

                return (
                  <div key={book.id} className="glass-tile p-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-medium text-[var(--slate-12)]">
                            {book.title}
                          </span>
                          {book.author && (
                            <span className="text-[12px] text-[var(--slate-10)]">
                              {book.author}
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--slate-10)]">· {book.stage}</span>
                        </div>

                        {!isEditingNote ? (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--slate-11)]">
                            <span>{book.note || '无备注'}</span>
                            <button
                              type="button"
                              disabled={blocked || syncState === 'loading'}
                              onClick={() => {
                                setEditingNoteId(book.id);
                                setNoteDraft(book.note ?? '');
                              }}
                              className="text-[11px] text-[var(--iris-11)] hover:underline cursor-pointer disabled:opacity-40"
                            >
                              改备注
                            </button>
                          </div>
                        ) : (
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              className="field flex-1 py-1 text-[12.5px]"
                              placeholder="写一句用法、进度或本地路径"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                patchBook(book.id, { note: noteDraft.trim() });
                                setEditingNoteId(null);
                              }}
                              className="pill pill--solid cursor-pointer text-[11px]"
                            >
                              保存
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="pill cursor-pointer text-[11px]"
                            >
                              取消
                            </button>
                          </div>
                        )}
                      </div>

                      {/* 右侧操作控件：实体 / PDF / 状态 / 删除 */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={blocked || syncState === 'loading'}
                          onClick={() => patchBook(book.id, { ownedPaper: !book.ownedPaper })}
                          className={`rounded-full border px-2.5 py-0.5 text-[11.5px] transition cursor-pointer disabled:opacity-50 ${
                            book.ownedPaper
                              ? 'bg-[var(--green-3)] text-[var(--green-11)] border-[var(--green-6)] font-medium'
                              : 'bg-transparent text-[var(--slate-10)] border-[var(--slate-6)] hover:border-[var(--slate-8)]'
                          }`}
                        >
                          {book.ownedPaper ? '✓ 实体' : '+ 实体'}
                        </button>

                        <button
                          type="button"
                          disabled={blocked || syncState === 'loading'}
                          onClick={() => patchBook(book.id, { ownedPdf: !book.ownedPdf })}
                          className={`rounded-full border px-2.5 py-0.5 text-[11.5px] transition cursor-pointer disabled:opacity-50 ${
                            book.ownedPdf || book.serverPdf
                              ? 'bg-[var(--iris-3)] text-[var(--iris-11)] border-[var(--iris-6)] font-medium'
                              : 'bg-transparent text-[var(--slate-10)] border-[var(--slate-6)] hover:border-[var(--slate-8)]'
                          }`}
                        >
                          {book.ownedPdf || book.serverPdf ? '✓ PDF' : '+ PDF'}
                        </button>

                        <select
                          aria-label="阅读状态"
                          disabled={blocked || syncState === 'loading'}
                          value={book.status}
                          onChange={(e) =>
                            patchBook(book.id, { status: e.target.value as BookStatus })
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11.5px] outline-none cursor-pointer disabled:opacity-50 ${statusPillStyle(book.status)}`}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {BOOK_STATUS_META[s].label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          title="移出书单"
                          disabled={blocked || syncState === 'loading'}
                          onClick={() => removeBook(book.id)}
                          className="p-1 text-[var(--slate-9)] hover:text-[var(--red-11)] cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* PDF 绑定与打开栏（服务器有文件或已绑定/有本地提示时显示） */}
                    {(serverFiles.length > 0 || book.serverPdf || book.localHint) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 hairline-t text-[12px]">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {book.serverPdf ? (
                            <a
                              href={serverPdfUrl(book.serverPdf)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--iris-3)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--iris-11)] hover:underline"
                            >
                              <FileText className="h-3 w-3" />
                              在线打开：{book.serverPdf}
                              {serverHit ? ` (${formatBytes(serverHit.size)})` : ''}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : book.localHint ? (
                            <span className="truncate text-[11.5px] text-[var(--slate-10)]">
                              本地：{book.localHint}
                            </span>
                          ) : (
                            <span className="text-[11.5px] text-[var(--slate-10)]">未绑定服务器 PDF</span>
                          )}
                        </div>

                        {serverFiles.length > 0 && (
                          <select
                            aria-label="绑定服务器 PDF"
                            disabled={blocked || syncState === 'loading'}
                            value={book.serverPdf ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              patchBook(book.id, {
                                serverPdf: val || undefined,
                                ownedPdf: val ? true : book.ownedPdf,
                              });
                            }}
                            className="rounded-md border border-[var(--slate-6)] bg-transparent px-2 py-0.5 text-[11.5px] text-[var(--slate-11)] outline-none cursor-pointer"
                          >
                            <option value="">绑定服务器 PDF…</option>
                            {serverFiles.map((f) => (
                              <option key={f.name} value={f.name}>
                                {f.name} ({formatBytes(f.size)})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
