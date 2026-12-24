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
/** 被擋原因文案區分：一開始就是第二個分頁 vs 原本在作答被別的分頁接手。 */
type BlockedReason = 'other-tab' | 'taken-over';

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
 * pagehide 先降 checking 遮住作答再釋放；bfcache 回來（pageshow
 * persisted）先降 checking 再重新搶鎖，搶不到就擋，不讓學生在
 * 確認完成前看到或操作舊作答畫面。
 */
export const SingleTabGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = React.useState<GateState>('checking');
  const [blockedReason, setBlockedReason] = React.useState<BlockedReason>('other-tab');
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
    let attemptInFlight = false;
    // stateRef 同步鏡像 state：storage/visibility 事件當下就要分清
    // owner/blocked，不能等 React re-render（setState 是非同步的）。
    let stateRef: GateState = 'checking';
    let reasonRef: BlockedReason = 'other-tab';
    // pagehide 前是 owner：bfcache 回來搶不到代表期間被接手，文案區分。
    let wasOwnerBeforeHide = false;

    const setGateState = (next: GateState, reason?: BlockedReason) => {
      stateRef = next;
      if (reason !== undefined) {
        reasonRef = reason;
        setBlockedReason(reason);
      }
      setState(next);
    };

    const stopHeartbeat = () => {
      if (heartbeatTimer !== undefined) window.clearInterval(heartbeatTimer);
      heartbeatTimer = undefined;
    };

    const stopPoll = () => {
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
      pollTimer = undefined;
    };

    // 排被擋輪詢：已有輪詢在排就不重置（owner 心跳的 storage 事件
    // 不可把 blocked 的 poll 一直往後推，害接手被延遲）。
    const schedulePoll = () => {
      if (disposed || pollTimer !== undefined) return;
      pollTimer = window.setTimeout(() => {
        pollTimer = undefined;
        void attempt();
      }, TAB_LOCK_POLL_MS + Math.random() * 500);
    };

    const callReleaseWebLock = () => {
      const release = releaseWebLock;
      releaseWebLock = null;
      release?.();
    };

    const becomeBlocked = (gen: number, reason?: BlockedReason) => {
      if (disposed || gen !== generation) return;
      stopHeartbeat();
      // 已被擋且沒給新原因：保留原原因（被接手文案不被輪詢失敗洗回一般文案）。
      const nextReason = reason ??
        (stateRef === 'blocked' ? reasonRef : wasOwnerBeforeHide ? 'taken-over' : 'other-tab');
      wasOwnerBeforeHide = false;
      setGateState('blocked', nextReason);
      // 被擋期間定期重試：作答分頁關閉（心跳超時／瀏覽器鎖釋放）就自動進入。
      schedulePoll();
    };

    const startHeartbeat = (gen: number) => {
      stopHeartbeat();
      stopPoll();
      writeLock(tabId);
      heartbeatTimer = window.setInterval(() => {
        if (disposed || gen !== generation) return;
        // 已被別的分頁接手就停下，不搶回（避免兩分頁同時作答）。
        if (hasLostTabLock(readLock(), tabId, Date.now())) {
          generation += 1;
          callReleaseWebLock();
          becomeBlocked(generation, 'taken-over');
          return;
        }
        writeLock(tabId);
      }, TAB_HEARTBEAT_MS);
    };

    const becomeOwner = (gen: number) => {
      wasOwnerBeforeHide = false;
      setGateState('owner');
      startHeartbeat(gen);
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
      // in-flight guard：輪詢/storage/回前景同時觸發只跑一個 attempt，
      // 不平行搶鎖互相干擾 generation 與 release resolver。
      if (disposed || attemptInFlight) return;
      attemptInFlight = true;
      const gen = ++generation;
      try {
        const locks = (navigator as unknown as {
          locks?: {
            request: (
              name: string,
              options: { ifAvailable: boolean },
              callback: (lock: unknown) => Promise<void>,
            ) => Promise<void>;
          };
        }).locks;

        if (locks && typeof locks.request === 'function') {
          // attempt 只等「判定完成」（owner/blocked），不等持有鎖的
          // 整段期間：持有 promise 在 callback 內等待釋放，attempt
          // 先結束，pagehide/pageshow 才能再 attempt（in-flight guard
          // 不會被自己持有的鎖卡死）。
          let decided = false;
          let markDecided: () => void = () => {};
          const decidedPromise = new Promise<void>((resolve) => {
            markDecided = () => {
              if (!decided) {
                decided = true;
                resolve();
              }
            };
          });
          let requestPromise: Promise<void>;
          try {
            requestPromise = locks.request(TAB_LOCK_NAME, { ifAvailable: true }, async (lock) => {
              try {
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
                  if (!disposed && gen === generation) becomeBlocked(gen);
                  return;
                }
                becomeOwner(gen);
                markDecided();
                // 持有瀏覽器鎖直到本分頁釋放（關閉分頁時瀏覽器自動釋放）。
                let resolver: () => void = () => {};
                await new Promise<void>((resolve) => {
                  resolver = () => resolve();
                  releaseWebLock = resolver;
                });
                // identity check：只有自己安裝的 resolver 還在位才清，
                // 不可把後來新 attempt 安裝的 resolver 誤清成 null，
                // 害新鎖之後 pagehide 釋放不掉。
                if (releaseWebLock === resolver) releaseWebLock = null;
              } catch {
                if (!disposed && gen === generation && stateRef !== 'owner') {
                  becomeBlocked(gen);
                }
              } finally {
                markDecided();
              }
            });
          } catch {
            // request 同步 throw 與 reject 同路徑：blocked + poll。
            becomeBlocked(gen);
            return;
          }
          requestPromise.then(
            () => { markDecided(); },
            () => {
              // Web Locks request reject：不 fallback 純心跳 claim
              // （持有者背景心跳被節流看似超時，fallback 會雙雙進入）。
              // 改 blocked + poll 重試；navigator.locks 不存在才純心跳。
              if (disposed) { markDecided(); return; }
              if (!decided && gen === generation) {
                becomeBlocked(gen);
              } else if (gen === generation && stateRef === 'owner') {
                // 持有期間鎖異常中斷：停下作答變被擋，不繼續假裝持有。
                generation += 1;
                stopHeartbeat();
                becomeBlocked(generation, 'taken-over');
              }
              markDecided();
            },
          );
          await decidedPromise;
          return;
        }

        // 無 Web Locks（navigator.locks 不存在）：純心跳。
        // 持有者心跳未超時就擋，超時接手。
        if (disposed || gen !== generation) return;
        if (!canAcquireTabLock(readLock(), tabId, Date.now())) {
          becomeBlocked(gen);
          return;
        }
        if (!(await claimAndVerify(gen))) {
          if (!disposed && gen === generation) becomeBlocked(gen);
          return;
        }
        if (disposed || gen !== generation) return;
        becomeOwner(gen);
      } catch {
        if (!disposed && gen === generation && stateRef !== 'owner') {
          becomeBlocked(gen);
        }
      } finally {
        attemptInFlight = false;
        // 看門狗：attempt 結束時不是 owner（blocked/checking/被世代
        // 取代）就排 poll，任何路徑漏排都不會卡死在 checking 或
        // blocked 不再重試。已有 poll 不重置（schedulePoll 守護）。
        if (!disposed && stateRef !== 'owner') schedulePoll();
      }
    };

    const loseOwnership = () => {
      generation += 1;
      callReleaseWebLock();
      becomeBlocked(generation, 'taken-over');
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== TAB_LOCK_STORAGE_KEY && event.key !== null) return;
      const record = event.key === null
        ? readLock()
        : parseTabLockRecord(event.newValue);
      if (stateRef === 'owner') {
        if (hasLostTabLock(record, tabId, Date.now())) loseOwnership();
        return;
      }
      if (stateRef === 'blocked') {
        // 鎖紀錄被刪除（作答分頁正常關閉/釋放）：立刻 attempt，
        // 不等輪詢。owner 心跳寫入（record 是別人的新心跳）什麼
        // 都不做——尤其不可重置 blocked 的 poll。
        if (record === null) void attempt();
        return;
      }
      // checking：attempt 進行中或看門狗 poll 會處理，不平行搶。
    };

    const release = () => {
      generation += 1;
      stopHeartbeat();
      stopPoll();
      clearLockIfMine(tabId);
      callReleaseWebLock();
    };

    const onPageHide = () => {
      // 先降 checking 遮住作答，再釋放鎖：進 bfcache 的頁面回來前
      // 不可仍掛著可操作的作答畫面（期間可能已被別的分頁接手）。
      if (stateRef === 'owner') wasOwnerBeforeHide = true;
      setGateState('checking');
      release();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      // 從 bfcache 回來：先降 checking 遮住作答，再重新搶鎖，
      // 搶不到就擋（期間可能已有別的分頁接手）。
      if (!event.persisted) return;
      if (stateRef === 'owner') wasOwnerBeforeHide = true;
      setGateState('checking');
      void attempt();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (stateRef === 'blocked') {
        // 被擋者回前景立刻重試，不等輪詢（作答分頁可能已關閉）。
        void attempt();
        return;
      }
      if (stateRef !== 'owner') return;
      // owner 回前景立刻確認自己還是持有者：被接手就停下；
      // 鎖紀錄是 null（被刪/儲存被清）或自己的都立刻重寫心跳，
      // 不等下一個心跳 tick 被 blocked 分頁搶走。
      if (hasLostTabLock(readLock(), tabId, Date.now())) {
        loseOwnership();
      } else {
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

  const takenOver = state === 'blocked' && blockedReason === 'taken-over';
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
          {state === 'blocked'
            ? takenOver ? '作答已由另一個分頁接手' : '請只開一個分頁作答'
            : '正在確認作答分頁…'}
        </h1>
        {state === 'blocked' && (
          <p style={{ fontSize: 16, lineHeight: 1.7 }}>
            {takenOver
              ? '這個分頁原本在作答，但作答已由另一個分頁接手，這一頁已停下避免兩邊同時作答。請回到接手的分頁繼續，或先關閉那個分頁；它關閉後，這一頁會自動進入，不用重新整理。'
              : '這個瀏覽器已經有一個分頁在作答。請回到原來的分頁繼續，或先關閉原來的分頁；原分頁關閉後，這一頁會自動進入，不用重新整理。'}
          </p>
        )}
      </div>
    </div>
  );
};
