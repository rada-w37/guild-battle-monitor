import { Timestamp } from "firebase-admin/firestore";
import type { CallableRequest } from "firebase-functions/v2/https";
import { beforeEach, expect, it, vi } from "vitest";
import { getKoReconnectStatus, requestKoReconnect } from "./koReconnect.js";

const { getFirestore } = vi.hoisted(() => ({ getFirestore: vi.fn() }));
vi.mock("firebase-admin/firestore", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase-admin/firestore")>(), getFirestore
}));

const now = 100_000;
const requestId = "8aa0771e-4bbb-4ec0-913c-42cf6298adff";
const nextRequestId = "98e23ce5-4bbb-4ec0-913c-42cf6298adff";
const scope = { guildId: "11037", battleType: "grandBattle" };
const update = vi.fn();
let runtime: Record<string, unknown>;

beforeEach(() => {
  update.mockClear();
  runtime = { ownerId: "observer", fenceToken: 2, activeSessionId: "battle", publishedSessionId: "battle",
    expiresAt: Timestamp.fromMillis(now + 40_000),
    reconnectSupport: { generation: 2, sessionId: "battle", guildId: scope.guildId, worldId: "1037",
      battleType: scope.battleType, endsAt: now + 80_000, connectionState: "connected" } };
  update.mockImplementation((_ref, fields) => Object.assign(runtime, fields));
  getFirestore.mockReturnValue({ doc: (path: string) => path, runTransaction: (run: (transaction: unknown) => unknown) => run({
    get: async (path: string) => ({ readTime: Timestamp.fromMillis(now), data: () => path.startsWith("guildShares/") ?
      { world: 37, guildOwnerUid: "owner", adminAccessKey: "admin" } : runtime }), update
  }) });
});

function input(fields: object, uid?: string): CallableRequest {
  return { data: { ...scope, ...fields }, auth: uid ? { uid } : undefined } as CallableRequest;
}

it("accepts owner and admin credentials but rejects a viewer", async () => {
  await expect(getKoReconnectStatus.run(input({}, "owner"))).resolves.toMatchObject({ canRequest: true });
  await expect(getKoReconnectStatus.run(input({ accessKey: "admin" }))).resolves.toMatchObject({ canRequest: true });
  await expect(getKoReconnectStatus.run(input({ accessKey: "viewer" }))).rejects.toMatchObject({ code: "permission-denied" });
});

it("deduplicates requests and refuses a different battle, stale generation or a five-second cooldown", async () => {
  const create = (newId = requestId, previousRequestId: string | null = null, generation = 2) =>
    input({ requestId: newId, previousRequestId, generation, accessKey: "admin" });

  await expect(requestKoReconnect.run(input({ ...create().data, battleType: "guildBattle" })))
    .resolves.toMatchObject({ canRequest: false });
  await expect(requestKoReconnect.run(create(requestId, null, 1))).resolves.toMatchObject({ status: null });
  expect(update).not.toHaveBeenCalled();
  await expect(requestKoReconnect.run(create())).resolves.toMatchObject({ requestId, status: "pending", pendingMs: 80_000 });
  await expect(requestKoReconnect.run(create(nextRequestId))).resolves.toMatchObject({ requestId, status: "pending" });
  Object.assign(runtime.reconnectRequest as object, { status: "succeeded" });
  await expect(requestKoReconnect.run(create(nextRequestId, requestId))).resolves.toMatchObject({ requestId, status: "succeeded" });
  expect(update).toHaveBeenCalledTimes(1);
});

it("reports current connection even after a successful request and hides requests from an older battle", async () => {
  runtime.reconnectRequest = { id: requestId, generation: 2, requestedAt: now - 10_000, status: "succeeded" };
  const status = () => getKoReconnectStatus.run(input({ accessKey: "admin" }));
  await expect(status()).resolves.toMatchObject({ requestId, connectionState: "connected", battleSessionId: "battle" });
  Object.assign(runtime.reconnectSupport as object, { connectionState: "disconnected" });
  await expect(status()).resolves.toMatchObject({ requestId, connectionState: "disconnected" });
  Object.assign(runtime.reconnectSupport as object, { connectionState: "reconnecting" });
  await expect(status()).resolves.toMatchObject({ requestId, connectionState: "reconnecting" });
  runtime.publishedSessionId = "next-battle";
  await expect(status()).resolves.toMatchObject({ requestId: null, battleSessionId: null, connectionState: null, canRequest: false });
});

it("keeps requests disabled while an older observer version is still running", async () => {
  delete (runtime.reconnectSupport as { connectionState?: string }).connectionState;
  await expect(getKoReconnectStatus.run(input({ accessKey: "admin" })))
    .resolves.toMatchObject({ canRequest: false, connectionState: null });
});
