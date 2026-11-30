import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";

const runtimePath = "koObserverRuns/runtime";
const cooldownMs = 5_000;
const region = "asia-northeast1";

export const getKoReconnectStatus = onCall({ region }, (request) => handleKoReconnect(request, false));
export const requestKoReconnect = onCall({ region }, (request) => handleKoReconnect(request, true));

async function handleKoReconnect(request: CallableRequest, create: boolean) {
  const { guildId, accessKey, battleType, requestId, generation, previousRequestId } = request.data ?? {};
  if (typeof guildId !== "string" || !/^\d{1,32}$/.test(guildId) ||
      (battleType !== "guildBattle" && battleType !== "grandBattle") ||
      (create && (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/.test(requestId) ||
        !Number.isSafeInteger(generation) || (previousRequestId !== null && typeof previousRequestId !== "string")))) {
    throw new HttpsError("invalid-argument", "Invalid KO reconnect request.");
  }

  const firestore = getFirestore();
  const runtimeRef = firestore.doc(runtimePath);
  return firestore.runTransaction(async (transaction) => {
    const share = (await transaction.get(firestore.doc(`guildShares/${guildId}`))).data();
    const owner = request.auth !== undefined && share?.guildOwnerUid === request.auth.uid;
    const admin = typeof accessKey === "string" && accessKey.length > 0 && share?.adminAccessKey === accessKey;
    if (!share || (!owner && !admin)) throw new HttpsError("permission-denied", "Guild admin access required.");

    const snapshot = await transaction.get(runtimeRef);
    const runtime = snapshot.data();
    const now = snapshot.readTime.toMillis();
    const support = runtime?.reconnectSupport;
    const available = typeof runtime?.ownerId === "string" && runtime.expiresAt instanceof Timestamp &&
      runtime.expiresAt.toMillis() > now && typeof support?.generation === "number" && support.generation === runtime.fenceToken &&
      support.sessionId === runtime.activeSessionId && support.guildId === guildId &&
      Number.isInteger(share.world) && support.worldId === String(1000 + share.world) &&
      support.battleType === battleType && typeof support.endsAt === "number" && support.endsAt > now;

    const latest = support?.guildId === guildId && support.worldId === String(1000 + share.world) && support.battleType === battleType &&
      runtime?.reconnectRequest?.generation === support.generation ? runtime?.reconnectRequest : undefined;
    const pending = latest?.status === "pending" || latest?.status === "processing";
    const status = latest ? (pending && (!available || latest.deadlineAt <= now) ? "failed" :
      latest.status === "succeeded" && !available ? null : latest.status) : null;
    const remainingCooldownMs = latest ? Math.max(0, latest.requestedAt + cooldownMs - now) : 0;
    const canRequest = Boolean(available && support.endsAt - now >= 60_000);
    const current = {
      canRequest,
      generation: canRequest ? support.generation as number : null,
      requestId: (latest?.id as string | undefined) ?? null,
      status: status as string | null,
      remainingCooldownMs,
      pendingMs: status === "pending" || status === "processing" ? latest.deadlineAt - now : 0
    };
    if (!create || !canRequest || generation !== support.generation || requestId === latest?.id ||
        previousRequestId !== current.requestId || status === "pending" || status === "processing" || remainingCooldownMs > 0) {
      return current;
    }

    transaction.update(runtimeRef, { reconnectRequest: {
      id: requestId, generation, requestedAt: now, deadlineAt: Math.min(now + 90_000, support.endsAt), status: "pending"
    } });
    return { ...current, requestId, status: "pending", remainingCooldownMs: cooldownMs,
      pendingMs: Math.min(90_000, support.endsAt - now) };
  });
}
