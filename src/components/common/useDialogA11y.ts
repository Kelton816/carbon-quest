import React from 'react';

/**
 * 對話框無障礙共用邏輯：開啟時焦點移入框內、Tab 在框內循環（焦點陷阱）、
 * Esc 關閉、關閉後焦點還原到開啟前的元素。鍵盤與螢幕閱讀器使用者
 * 不會被困在背景或遺失位置。
 */
// 對話框堆疊：巢狀對話框（調查抽屜內開資料依據 modal）只有最上層
// 回應 Esc/Tab 焦點陷阱，不可一次 Esc 把抽屜和 modal 全關。
const dialogStack: object[] = [];

/**
 * 焦點陷阱目標計算（純函式，可單獨驗證）：
 * - Shift+Tab 在第一個元素、對話框容器本身（開啟時焦點落在容器，
 *   不在可聚焦清單內）、或焦點已在框外時，回到最後一個元素——
 *   不可逃逸到背景頁面。
 * - Tab 在最後一個元素或框外時，回到第一個元素。
 * 回傳要聚焦的索引；null 表示不攔截（框內正常移動）。
 */
export function trapTabTargetIndex(options: {
  shiftKey: boolean;
  itemCount: number;
  activeIndex: number;
  activeIsContainer: boolean;
  activeInsideContainer: boolean;
}): number | null {
  const { shiftKey, itemCount, activeIndex, activeIsContainer, activeInsideContainer } = options;
  if (itemCount === 0) return null;
  if (shiftKey) {
    if (activeIsContainer || !activeInsideContainer || activeIndex <= 0) return itemCount - 1;
    return null;
  }
  if (!activeInsideContainer || activeIndex === itemCount - 1) return 0;
  return null;
}

export function useDialogA11y(
  open: boolean,
  onClose: () => void,
  containerRef: React.RefObject<HTMLElement | null>,
) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    const token = {};
    dialogStack.push(token);
    const isTop = () => dialogStack[dialogStack.length - 1] === token;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const container = containerRef.current;
    const focusables = () =>
      container
        ? Array.from(
            container.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((el) => el.offsetParent !== null || el === document.activeElement)
        : [];
    // 開啟先聚焦對話框本身（tabIndex=-1），不落在關閉鈕上——
    // 誤按 Enter/Space 不會一開就關掉；按 Tab 才進第一個可操作元素。
    if (container) container.focus();
    else focusables()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop()) return; // 巢狀對話框只有最上層處理 Esc/Tab
      if (event.key === 'Escape') {
        // 下拉選單展開時 Esc 先關下拉，不連帶關整個對話框。
        if ((event.target as HTMLElement)?.tagName === 'SELECT') return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const active = document.activeElement as HTMLElement | null;
      const targetIndex = trapTabTargetIndex({
        shiftKey: event.shiftKey,
        itemCount: items.length,
        activeIndex: active ? items.indexOf(active) : -1,
        activeIsContainer: !!container && active === container,
        activeInsideContainer: !!container && !!active && container.contains(active),
      });
      if (targetIndex !== null) {
        event.preventDefault();
        items[targetIndex].focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      const idx = dialogStack.indexOf(token);
      if (idx >= 0) dialogStack.splice(idx, 1);
      document.removeEventListener('keydown', onKeyDown, true);
      // 關閉後還原焦點到開啟前的按鈕，鍵盤操作不中斷。
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [open, containerRef]);
}
