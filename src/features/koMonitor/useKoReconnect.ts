import { useEffect, useRef, useState } from "react";
import { loadFirebaseServices } from "../../lib/firebase";

export type KoReconnectScope = { readonly guildId: string; readonly accessKey?: string };
export type KoReconnectBattleType = "guildBattle" | "grandBattle";
type ReconnectStatus = {
  readonly canRequest: boolean;
  readonly generation: number | null;
  readonly requestId: string | null;
  readonly status: "pending" | "processing" | "succeeded" | "failed" | null;
  readonly remainingCooldownMs: number;
  readonly pendingMs: number;
};

async function callReconnect(name: "getKoReconnectStatus" | "requestKoReconnect", input: object): Promise<ReconnectStatus> {
  const firebase = await loadFirebaseServices();
  if (firebase.status !== "available") throw new Error("Firebase unavailable");
  const { httpsCallable } = await import("firebase/functions");
  const callable = httpsCallable<object, ReconnectStatus>(firebase.services.functions, name, { timeout: 8_000 });
  return (await callable(input)).data;
}

const cooldownMs = 5_000;

export function useKoReconnect(scope: KoReconnectScope | undefined, battleType: KoReconnectBattleType, onReconnected?: () => void) {
  const guildId = scope?.guildId;
  const accessKey = scope?.accessKey;
  const [status, setStatus] = useState<ReconnectStatus>();
  const [posting, setPosting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hasRequested, setHasRequested] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const postingRef = useRef(false);
  const lockRef = useRef(0);
  const revisionRef = useRef(0);
  const lastSuccess = useRef<string | null>(null);
  const hasLoadedStatus = useRef(false);
  const pending = status?.status === "pending" || status?.status === "processing";

  useEffect(() => {
    if (!guildId || posting) return;
    let disposed = false;
    let timer: number | undefined;
    const poll = async () => {
      const revision = revisionRef.current;
      let delay = pending ? 3_000 : 20_000;
      try {
        const next = await callReconnect("getKoReconnectStatus", { guildId, accessKey, battleType });
        if (!disposed && !postingRef.current && revision === revisionRef.current) {
          setStatus(next);
          if (next.requestId !== null) setFailed(false);
          if (next.remainingCooldownMs > 0) {
            lockRef.current = Math.max(lockRef.current, performance.now() + next.remainingCooldownMs);
            setLockedUntil(lockRef.current);
          }
          if (next.status === "succeeded" && next.requestId !== lastSuccess.current) {
            if (hasLoadedStatus.current) onReconnected?.();
            lastSuccess.current = next.requestId;
          }
          hasLoadedStatus.current = true;
          delay = next.status === "pending" || next.status === "processing" ? 3_000 : 20_000;
        }
      } catch {
        if (!disposed && !postingRef.current && revision === revisionRef.current) {
          setFailed(true);
          delay = 3_000;
        }
      }
      if (!disposed) timer = window.setTimeout(() => { void poll(); }, delay);
    };
    void poll();
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [guildId, accessKey, battleType, pending, posting, onReconnected]);

  useEffect(() => {
    if (lockedUntil === 0) return;
    const timer = window.setTimeout(() => setLockedUntil(0), Math.max(0, lockedUntil - performance.now()));
    return () => window.clearTimeout(timer);
  }, [lockedUntil]);

  useEffect(() => {
    if (!pending || !status) return;
    const timer = window.setTimeout(() => {
      setStatus((previous) => previous?.requestId === status.requestId ? { ...status, status: "failed" } : previous);
    }, status.pendingMs);
    return () => window.clearTimeout(timer);
  }, [pending, status]);

  async function request() {
    if (!guildId || !status?.canRequest || pending || postingRef.current || performance.now() < lockRef.current) return;
    postingRef.current = true;
    revisionRef.current += 1;
    lockRef.current = performance.now() + cooldownMs;
    setLockedUntil(lockRef.current);
    setPosting(true);
    setFailed(false);
    setHasRequested(true);
    try {
      const next = await callReconnect("requestKoReconnect", {
        guildId, accessKey, battleType, requestId: crypto.randomUUID(),
        generation: status.generation, previousRequestId: status.requestId
      });
      setStatus(next);
      if (next.status === "succeeded" && next.requestId !== lastSuccess.current) {
        lastSuccess.current = next.requestId;
        onReconnected?.();
      }
      if (!next.canRequest && !next.status) setFailed(true);
      if (next.remainingCooldownMs > 0) {
        lockRef.current = Math.max(lockRef.current, performance.now() + next.remainingCooldownMs);
        setLockedUntil(lockRef.current);
      }
    } catch {
      setFailed(true);
    } finally {
      postingRef.current = false;
      revisionRef.current += 1;
      setPosting(false);
    }
  }

  const waiting = posting || pending;
  const label = waiting ? "再接続中" : failed || status?.status === "failed" ? "失敗" :
    status?.status === "succeeded" ? "接続中" : null;
  return { waiting, label, disabled: !status?.canRequest || waiting || lockedUntil !== 0,
    retainTotals: waiting || status?.requestId != null || (failed && hasRequested),
    available: status?.canRequest === true, request };
}
