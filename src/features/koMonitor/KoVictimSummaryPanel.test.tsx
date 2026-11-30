// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { KoVictimSummaryPanel } from "./KoVictimSummaryPanel";
import type { KoMonitorLoadState } from "./types";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { call } = vi.hoisted(() => ({ call: vi.fn() }));

vi.mock("../../lib/firebase", () => ({ loadFirebaseServices: async () => ({ status: "available", services: { functions: {} } }) }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_functions: unknown, name: string) => (input: unknown) => call(name, input) }));

it("keeps published totals and locks the reconnect button until success and five seconds", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const container = document.createElement("div");
  const root = createRoot(container);
  const scope = { guildId: "37" };
  const onReconnected = vi.fn();
  let status: "pending" | "succeeded" | "failed" | null = null;
  let requestSequence = 0;
  let connectionState: "connected" | "reconnecting" | "disconnected" = "connected";
  call.mockImplementation(async (name: string) => {
    if (name === "requestKoReconnect") { status = "pending"; requestSequence += 1; connectionState = "reconnecting"; }
    return { data: { canRequest: true, generation: 1, requestId: status ? `request-${requestSequence}` : null,
      battleSessionId: "battle-one", connectionState, status, remainingCooldownMs: 0, pendingMs: 90_000 } };
  });
  const render = async (state: KoMonitorLoadState) => {
    await act(async () => { root.render(<KoVictimSummaryPanel state={state} reconnectScope={scope} onReconnected={onReconnected} />); });
  };
  const summary = (count: number): KoMonitorLoadState => ({ status: "success", isObserverStarted: true, battleSessionId: "battle-one",
    rows: [{ guildId: "37", guildName: "Example", totalVictimKoCount: count, updatedAt: null }] });
  try {
    await render(summary(12));
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("KO監視を再接続");
    expect(button.nextElementSibling?.textContent).toBe("接続中");
    const displayedCount = () => container.querySelector(".ko-victim-summary__row .ko-victim-summary__count")?.textContent;
    expect(button.disabled).toBe(false);
    await act(async () => { button.click(); button.click(); });
    expect(button.disabled).toBe(true);
    expect(container.querySelector('[role="status"]')?.textContent).toBe("再接続中");
    expect(call.mock.calls.filter(([name]) => name === "requestKoReconnect")).toHaveLength(1);
    await render(summary(24));
    expect(displayedCount()).toBe("12");
    await render({ status: "success", isObserverStarted: true, battleSessionId: "battle-one", rows: [] });
    status = "succeeded";
    connectionState = "connected";
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
    expect(container.querySelector('[role="status"]')?.textContent).toBe("接続中");
    expect(onReconnected).toHaveBeenCalledTimes(1);
    expect(displayedCount()).toBe("12");
    expect(button.disabled).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(button.disabled).toBe(false);
    await render(summary(36));
    expect(displayedCount()).toBe("36");
    await act(async () => { button.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(6_000); });
    expect(button.disabled).toBe(true);
    status = "failed";
    connectionState = "disconnected";
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
    expect(container.querySelector('[role="status"]')?.textContent).toBe("切断");
    expect(container.textContent).toContain("再接続を確認できませんでした");
    expect(button.disabled).toBe(false);
    expect(displayedCount()).toBe("36");
    await render({ status: "success", isObserverStarted: true, battleSessionId: "battle-two", rows: [] });
    expect(displayedCount()).toBeUndefined();
  } finally {
    await act(async () => { root.unmount(); });
    vi.useRealTimers();
  }
});

it("keeps a timed-out submission locked until its request is visible and finishes", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const container = document.createElement("div");
  const root = createRoot(container);
  const state: KoMonitorLoadState = { status: "success", isObserverStarted: true, battleSessionId: "battle", rows: [] };
  let requestId: string | null = null;
  let blockStatus = false;
  let serverStatus: "pending" | "succeeded" | null = null;
  call.mockImplementation(async (name: string, input: { requestId?: string }) => {
    if (name === "requestKoReconnect") {
      requestId = input.requestId!;
      serverStatus = "pending";
      blockStatus = true;
      throw new Error("response timeout");
    }
    if (blockStatus) throw new Error("status unavailable");
    return { data: { canRequest: true, generation: 1, requestId, battleSessionId: "battle",
      connectionState: serverStatus === "pending" ? "reconnecting" : "connected",
      status: serverStatus, remainingCooldownMs: 0, pendingMs: 80_000 } };
  });
  try {
    await act(async () => { root.render(<KoVictimSummaryPanel state={state} reconnectScope={{ guildId: "37" }} />); });
    const button = container.querySelector("button")!;
    expect(button.disabled).toBe(false);
    await act(async () => { button.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(6_000); });
    expect(button.disabled).toBe(true);
    expect(container.querySelector('[role="status"]')?.textContent).toBe("再接続中");
    blockStatus = false;
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
    expect(button.disabled).toBe(true);
    serverStatus = "succeeded";
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
    expect(container.querySelector('[role="status"]')?.textContent).toBe("接続中");
    expect(button.disabled).toBe(false);
  } finally {
    await act(async () => { root.unmount(); });
    vi.useRealTimers();
  }
});

describe("KoVictimSummaryPanel styles", () => {
  it("aligns count cells to the same column start as the count header", () => {
    const styles = readFileSync("src/app/styles.css", "utf8");
    const tableRule = getStyleRule(styles, ".ko-victim-summary__table");
    const gridRule = getStyleRule(styles, ".ko-victim-summary__header, .ko-victim-summary__row");
    const countRule = getStyleRule(styles, ".ko-victim-summary__count");

    expect(tableRule).toContain("--ko-victim-summary-columns: minmax(0, 1fr) 110px;");
    expect(gridRule).toContain("grid-template-columns: var(--ko-victim-summary-columns);");
    expect(countRule).toContain("text-align: center;");
    expect(countRule).not.toContain("text-align: right;");
  });
});

function getStyleRule(styles: string, selector: string): string {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/, /g, ",\\s*");
  const match = styles.match(new RegExp(`${escapedSelector}\\s*\\{(?<body>[\\s\\S]*?)\\}`));

  return match?.groups?.body ?? "";
}
