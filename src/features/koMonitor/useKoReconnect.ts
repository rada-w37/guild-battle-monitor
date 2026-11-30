import { useCallback, useEffect, useRef, useState } from "react";
import { loadFirebaseServices } from "../../lib/firebase";

export type KoReconnectScope = { readonly guildId: string; readonly accessKey?: string };
export type KoReconnectBattleType = "guildBattle" | "grandBattle";
type ReconnectStatus = {
  readonly canRequest: boolean;
  readonly generation: number | null;
  readonly battleSessionId: string | null;
  readonly connectionState: "connected" | "reconnecting" | "disconnected" | null;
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
// The callable can run up to 15 seconds, after which an accepted request lives for at most 90 seconds.
const unconfirmedRequestMs = 105_000;

type UnconfirmedRequest = {
  id: string;
  previousRequestId: string | null;
  generation: number | null;
  battleSessionId: string | null;
  expiresAt: number;
};

function isPending(status: ReconnectStatus | undefined): boolean {
  return status?.status === "pending" || status?.status === "processing";
}

function wasRejected(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === "functions/invalid-argument" || code === "functions/permission-denied" || code === "functions/unauthenticated";
}

export function useKoReconnect(scope: KoReconnectScope | undefined, battleType: KoReconnectBattleType, onReconnected?: () => void) {
  const guildId = scope?.guildId;
  const accessKey = scope?.accessKey;
  const [status, setStatus] = useState<ReconnectStatus>();
  const [posting, setPosting] = useState(false);
  const [operationError, setOperationError] = useState(false);
  const [connectionKnown, setConnectionKnown] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<UnconfirmedRequest>();
  const [requestedSessionId, setRequestedSessionId] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState(0);
  const postingRef = useRef(false);
  const lockRef = useRef(0);
  const revisionRef = useRef(0);
  const lastStatus = useRef<ReconnectStatus | undefined>(undefined);
  const pending = isPending(status);
  const resolving = pending || unconfirmed !== undefined;

  const applyStatus = useCallback((next: ReconnectStatus) => {
    const previous = lastStatus.current;
    lastStatus.current = next;
    setStatus(next);
    setConnectionKnown(true);
    if (next.remainingCooldownMs > 0) {
      lockRef.current = Math.max(lockRef.current, performance.now() + next.remainingCooldownMs);
      setLockedUntil(lockRef.current);
    }
    const connectionRecovered = next.connectionState === "connected" && !isPending(next) &&
      (previous?.connectionState !== "connected" || isPending(previous));
    const completedNewRequest = next.connectionState === "connected" && next.status === "succeeded" &&
      next.requestId !== previous?.requestId;
    if (previous && (next.battleSessionId !== previous.battleSessionId || connectionRecovered || completedNewRequest)) {
      onReconnected?.();
    }
  }, [onReconnected]);

  useEffect(() => {
    if (!guildId || posting) return;
    let disposed = false;
    let timer: number | undefined;
    const poll = async () => {
      const revision = revisionRef.current;
      let delay = resolving ? 3_000 : 20_000;
      try {
        const next = await callReconnect("getKoReconnectStatus", { guildId, accessKey, battleType });
        if (!disposed && !postingRef.current && revision === revisionRef.current) {
          applyStatus(next);
          if (unconfirmed && (next.requestId === unconfirmed.id || next.requestId !== unconfirmed.previousRequestId ||
              next.battleSessionId !== unconfirmed.battleSessionId ||
              (next.generation !== null && next.generation !== unconfirmed.generation))) setUnconfirmed(undefined);
          delay = isPending(next) || unconfirmed ? 3_000 : 20_000;
        }
      } catch {
        if (!disposed && !postingRef.current && revision === revisionRef.current) {
          setConnectionKnown(false);
          delay = 3_000;
        }
      }
      if (!disposed) timer = window.setTimeout(() => { void poll(); }, delay);
    };
    void poll();
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [guildId, accessKey, battleType, resolving, posting, unconfirmed, applyStatus]);

  useEffect(() => {
    if (lockedUntil === 0) return;
    const timer = window.setTimeout(() => setLockedUntil(0), Math.max(0, lockedUntil - performance.now()));
    return () => window.clearTimeout(timer);
  }, [lockedUntil]);

  useEffect(() => {
    if (!pending || !status) return;
    const timer = window.setTimeout(() => {
      setStatus((previous) => previous?.requestId === status.requestId && isPending(previous)
        ? { ...status, status: "failed" } : previous);
    }, status.pendingMs);
    return () => window.clearTimeout(timer);
  }, [pending, status]);

  useEffect(() => {
    if (!unconfirmed) return;
    const timer = window.setTimeout(() => {
      setUnconfirmed(undefined);
      setOperationError(true);
    }, Math.max(0, unconfirmed.expiresAt - performance.now()));
    return () => window.clearTimeout(timer);
  }, [unconfirmed]);

  async function request() {
    if (!guildId || !status?.canRequest || !connectionKnown || resolving || postingRef.current || performance.now() < lockRef.current) return;
    const attempt: UnconfirmedRequest = { id: crypto.randomUUID(), previousRequestId: status.requestId,
      generation: status.generation, battleSessionId: status.battleSessionId, expiresAt: performance.now() + unconfirmedRequestMs };
    postingRef.current = true;
    revisionRef.current += 1;
    lockRef.current = performance.now() + cooldownMs;
    setLockedUntil(lockRef.current);
    setPosting(true);
    setOperationError(false);
    setRequestedSessionId(status.battleSessionId);
    try {
      const next = await callReconnect("requestKoReconnect", {
        guildId, accessKey, battleType, requestId: attempt.id,
        generation: status.generation, previousRequestId: status.requestId
      });
      applyStatus(next);
      if (next.requestId !== attempt.id && !isPending(next)) setOperationError(true);
    } catch (error) {
      if (wasRejected(error)) setOperationError(true);
      else setUnconfirmed(attempt);
    } finally {
      postingRef.current = false;
      revisionRef.current += 1;
      setPosting(false);
    }
  }

  const waiting = posting || resolving;
  const connection = connectionKnown ? status?.connectionState : null;
  const label = waiting || connection === "reconnecting" ? "再接続中" :
    connection === "connected" ? "接続中" : connection === "disconnected" ? "切断" : null;
  const available = connectionKnown && status?.canRequest === true;
  const retentionSessionId = status?.battleSessionId && (status.requestId !== null || requestedSessionId === status.battleSessionId)
    ? status.battleSessionId : null;
  return { waiting, label, disabled: !available || waiting || lockedUntil !== 0,
    retentionSessionId, operationError: operationError || status?.status === "failed", available, request };
}
