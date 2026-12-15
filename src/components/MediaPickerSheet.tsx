import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Image as ImageIcon } from 'lucide-react';

export type MediaChoice = 'album' | 'camera';

type MediaPickerSheetProps = {
  open: boolean;
  onClose: () => void;
  onPick: (choice: MediaChoice) => void;
};

/** APK 内的图片来源底部弹层：只保留相册 / 相机，替代 WebView 原生选择器。 */
export function MediaPickerSheet({ open, onClose, onPick }: MediaPickerSheetProps) {
  const firstButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const frame = window.requestAnimationFrame(() => firstButtonRef.current?.focus());

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center" role="presentation">
      <button
        type="button"
        aria-label="关闭图片选择"
        onClick={onClose}
        className="media-sheet-backdrop absolute inset-0 cursor-default bg-black/45"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="选择图片来源"
        className="media-sheet-panel bg-canvas text-ink relative w-full max-w-[520px] rounded-t-[28px] px-4 pt-2.5 shadow-[0_-18px_50px_rgba(15,23,42,0.18)]"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="bg-line mx-auto h-1 w-10 rounded-full" />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            ref={firstButtonRef}
            type="button"
            onClick={() => onPick('album')}
            className="bg-surface-2 active:scale-[0.98] flex min-h-[132px] flex-col items-center justify-center gap-3 rounded-[26px] px-4 transition-transform duration-150"
          >
            <ImageIcon size={30} strokeWidth={1.7} aria-hidden />
            <span className="text-[16px] font-medium">相册</span>
          </button>
          <button
            type="button"
            onClick={() => onPick('camera')}
            className="bg-surface-2 active:scale-[0.98] flex min-h-[132px] flex-col items-center justify-center gap-3 rounded-[26px] px-4 transition-transform duration-150"
          >
            <Camera size={30} strokeWidth={1.7} aria-hidden />
            <span className="text-[16px] font-medium">相机</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
