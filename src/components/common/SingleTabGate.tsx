import React from 'react';
import {
  TAB_HEARTBEAT_MS,
  TAB_LOCK_NAME,
  TAB_LOCK_POLL_MS,
  TAB_LOCK_STORAGE_KEY,
  canAcquireTabLock,
  hasLostTabLock,
  makeTabLockRecord,
  parseTabLockRecord,
} from '../../services/tabLock';

type GateState = 'checking' | 'owner' | 'blocked';

function readLock() {
  try {
    return parseTabLockRecord(window.localStorage.getItem(TAB_LOCK_STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeLock(tabId: string): boolean {
  try {
    window.localStorage.setItem(TAB_LOCK_STORAGE_KEY, makeTabLockRecord(tabId, Date.now()));
    return true;
  } catch {
    return false;
  }
}

function clearLockIfMine(tabId: string) {
  try {
    if (readLock()?.tabId === tabId) window.localStorage.removeItem(TAB_LOCK_STORAGE_KEY);
  } catch { /* 儲存不可用：心跳超時自然釋放 */ }
}

/**
 * 單分頁作答閘門：同瀏覽器第二個分頁擋在作答介面外（不掛載作答程式，
 * 不寫進度、不記事件、不交卷），顯示「請只開一個分頁」。
 * 作答分頁程式自動發心跳，思考不誤判；關閉分頁心跳停、超時釋放，
 * 被擋分頁自動接手。重新整理時舊分頁先釋放，新頁直接進入。
 */
export const SingleTabGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = React.useState<GateState>('checking');
  const tabIdRef = React.useRef(
    `tab-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`,
  );

  React.useEffect(() => {
    const tabId = tabIdRef.current;
    let generation = 0;
    let heartbeatTimer: number | undefined;
    let pollTimer: number | undefined;
    let releaseWebLock: (() => void) | null = null;
    let disposed = false;

    const stopTimers = () => {
      if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
      heartbeatTimer = undefined;
      pollTimer = undefined;
    };

    const becomeBlocked = (gen: number) => {
      if (disposed || gen !== generation) return;
      stopTimers();
      setState('blocked');
      // 被擋期間定期重試：作答分頁關閉（心跳超時／瀏覽器鎖釋放）就自動進入。
      pollTimer = window.setTimeout(
        () => void attempt(),
        TAB_LOCK_POLL_MS + Math.random() * 500,
      );
    };

    const startHeartbeat = (gen: number) => {
      stopTimers();
      writeLock(tabId);
      heartbeatTimer = window.setInterval(() => {
        if (disposed || gen !== generation) return;
        // 已被別的分頁接手就停下，不搶回（避免兩分頁同時作答）。
        if (hasLostTabLock(readLock(), tabId, Date.now())) {
          releaseWebLock?.();
          becomeBlocked(gen);
          return;
        }
        writeLock(tabId);
      }, TAB_HEARTBEAT_MS);
    };

    const claimAndVerify = async (gen: number): Promise<boolean> => {
      // 儲存不可用（隱私模式等）無法跨分頁協調：放行本分頁，不擋學生。
      if (!writeLock(tabId)) return true;
      // 寫入後稍等再讀回確認：兩分頁同時搶鎖時只有最後寫入者留下，
      // 輸的那邊讀到別人的 id 就退回被擋，不會雙雙進入。
      await new Promise((resolve) => window.setTimeout(resolve, 150));
      if (disposed || gen !== generation) return false;
      const current = readLock();
      return !current || current.tabId === tabId;
    };

    const attempt = async (): Promise<void> => {
      const gen = ++generation;
      const locks = (navigator as Navigator & {
        locks?: {
          request: (
            name: string,
            options: { ifAvailable: boolean },
            callback: (lock: unknown) => Promise<void>,
          ) => Promise<void>;
        };
      }).locks;

      if (locks) {
        try {
          await locks.request(TAB_LOCK_NAME, { ifAvailable: true }, async (lock) => {
            if (disposed || gen !== generation) return;
            if (!lock) {
              // 另一個分頁正持有瀏覽器鎖（還開著，含背景思考中）：擋住。
              becomeBlocked(gen);
              return;
            }
            if (!canAcquireTabLock(readLock(), tabId, Date.now())) {
              becomeBlocked(gen);
              return;
            }
            if (!(await claimAndVerify(gen))) {
              becomeBlocked(gen);
              return;
            }
            setState('owner');
            startHeartbeat(gen);
            // 持有瀏覽器鎖直到本分頁釋放（關閉分頁時瀏覽器自動釋放）。
            await new Promise<void>((resolve) => {
              releaseWebLock = resolve;
            });
            releaseWebLock = null;
          });
          return;
        } catch {
          // Web Locks 異常：退回純心跳判斷，不擋學生作答。
        }
      }

      // 無 Web Locks：純心跳。持有者心跳未超時就擋，超時接手。
      if (disposed || gen !== generation) return;
      if (!canAcquireTabLock(readLock(), tabId, Date.now())) {
        becomeBlocked(gen);
        return;
      }
      if (!(await claimAndVerify(gen))) {
        becomeBlocked(gen);
        return;
      }
      if (disposed || gen !== generation) return;
      setState('owner');
      startHeartbeat(gen);
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== TAB_LOCK_STORAGE_KEY) return;
      const record = parseTabLockRecord(event.newValue);
      if (hasLostTabLock(record, tabId, Date.now())) {
        generation += 1;
        releaseWebLock?.();
        becomeBlocked(generation);
      }
    };

    const release = () => {
      generation += 1;
      stopTimers();
      clearLockIfMine(tabId);
      releaseWebLock?.();
    };

    const onPageHide = () => release();
    const onPageShow = (event: PageTransitionEvent) => {
      // 從 bfcache 回來：重新搶鎖，搶不到就擋（期間可能已有別的分頁接手）。
      if (event.persisted) void attempt();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      // 回到前景立刻確認自己還是持有者；被擋者立刻重試，不等輪詢。
      if (hasLostTabLock(readLock(), tabId, Date.now())) {
        generation += 1;
        releaseWebLock?.();
        becomeBlocked(generation);
      } else if (readLock()?.tabId === tabId) {
        writeLock(tabId);
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisible);
    void attempt();

    return () => {
      disposed = true;
      release();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (state === 'owner') return <>{children}</>;

  return (
    <div
      role={state === 'blocked' ? 'alert' : 'status'}
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        textAlign: 'center',
      }}
    >
      <div style={{ maxWidth: 520 }}>
        <h1 style={{ fontSize: 24, marginBottom: 12 }}>
          {state === 'blocked' ? '請只開一個分頁作答' : '正在確認作答分頁…'}
        </h1>
        {state === 'blocked' && (
          <p style={{ fontSize: 16, lineHeight: 1.7 }}>
            這個瀏覽器已經有一個分頁在作答。請回到原來的分頁繼續，
            或先關閉原來的分頁；原分頁關閉後，這一頁會自動進入，不用重新整理。
          </p>
        )}
      </div>
    </div>
  );
};
