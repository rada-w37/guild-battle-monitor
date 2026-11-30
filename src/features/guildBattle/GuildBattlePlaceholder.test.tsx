// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppModeProvider } from "../../app/appMode";
import type {
  loadGrandBattleParticipantGuilds,
  loadGrandBattleSnapshot
} from "../grandBattle/grandBattleParticipantService";
import type { GrandBattleParticipantGuildCandidate, GrandBattleSnapshot } from "../grandBattle/types";
import type { loadLocalGvgSnapshot } from "../gvg/localGvgService";
import { MockGvgRealtimeClient } from "../gvg/mockRealtimeClient";
import type { GvgRealtimeClient } from "../gvg/realtimeClientTypes";
import { buildGvgStreamId } from "../gvg/streamId";
import type { GvgCastleId, GvgGuildId, GvgSnapshot, GvgWorldId } from "../gvg/types";
import type { KoGuildKoTotal, KoGuildKoTotalsSubscriber, KoObserverRunMeta } from "../koMonitor/types";
import { GUILD_BATTLE_ALERT_THRESHOLDS_STORAGE_KEY } from "./alertThresholdStorage";
import {
  GuildBattlePlaceholder,
  type OwnedGuildProfilePersistence,
  type SharedGuildContext
} from "./GuildBattlePlaceholder";
import { GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY } from "./viewSettingsStorage";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ownGuildId = "438130839037" as GvgGuildId;
const attackGuildId = "123456789037" as GvgGuildId;
const otherGuildId = "999999999037" as GvgGuildId;
const grandBattleParticipants = [
  { guildId: "111111111050" as GvgGuildId, guildName: "ギルドA" },
  { guildId: "222222222050" as GvgGuildId, guildName: "ギルドB" },
  { guildId: "333333333050" as GvgGuildId, guildName: "ギルドC" },
  { guildId: "444444444050" as GvgGuildId, guildName: "ギルドD" }
] satisfies readonly GrandBattleParticipantGuildCandidate[];

const grandBattleSnapshot = {
  source: {
    serverId: "japan",
    worldInput: "50",
    worldNumber: 50,
    classId: 3,
    blockId: 0
  },
  worldGroupId: 12,
  capturedAt: "2026-05-27T11:15:36.000Z",
  guildNames: {
    [grandBattleParticipants[0].guildId]: "ギルドA",
    [grandBattleParticipants[1].guildId]: "ギルドB",
    [grandBattleParticipants[2].guildId]: "ギルドC",
    [grandBattleParticipants[3].guildId]: "ギルドD"
  },
  castles: [
    {
      castleId: "1" as GvgCastleId,
      state: "idle",
      ownerGuildId: grandBattleParticipants[0].guildId,
      attackerGuildId: grandBattleParticipants[1].guildId,
      defenseCount: 120,
      attackCount: 5,
      fallenAt: null,
      lastWinPartyKnockOutCount: 30,
      updatedAt: "2026-05-27T11:15:36.000Z"
    },
    {
      castleId: "2" as GvgCastleId,
      state: "idle",
      ownerGuildId: grandBattleParticipants[1].guildId,
      attackerGuildId: null,
      defenseCount: 80,
      attackCount: 0,
      fallenAt: null,
      lastWinPartyKnockOutCount: 0,
      updatedAt: "2026-05-27T11:15:36.000Z"
    }
  ]
} satisfies GrandBattleSnapshot;

const koGuildKoTotals = [
  {
    guildId: grandBattleParticipants[0].guildId,
    guildName: "ギルドA",
    totalVictimKoCount: 12,
    updatedAt: new Date("2026-05-27T11:46:00.000Z")
  },
  {
    guildId: grandBattleParticipants[1].guildId,
    guildName: "ギルドB",
    totalVictimKoCount: 0,
    updatedAt: new Date("2026-05-27T11:46:00.000Z")
  }
] satisfies readonly KoGuildKoTotal[];

interface KoMonitorTestProps {
  readonly loadKoObserverRunMeta?: () => Promise<KoObserverRunMeta | null>;
  readonly loadKoGuildKoTotals?: () => Promise<readonly KoGuildKoTotal[]>;
  readonly subscribeKoGuildKoTotals?: KoGuildKoTotalsSubscriber;
  readonly koMonitorNow?: () => Date;
}

const snapshot = {
  worldId: "1037" as GvgWorldId,
  capturedAt: "2026-05-27T11:15:36.000Z",
  guildNames: {
    [ownGuildId]: "Owner Guild",
    [attackGuildId]: "Attack Guild"
  },
  castles: [
    {
      castleId: "1" as GvgCastleId,
      worldId: "1037" as GvgWorldId,
      state: "inBattle",
      status: "underAttack",
      ownerGuildId: ownGuildId,
      attackerGuildId: attackGuildId,
      defenseCount: 120,
      attackCount: 39,
      fallenAt: null,
      lastWinPartyKnockOutCount: 50,
      updatedAt: "2026-05-27T11:15:36.000Z"
    },
    {
      castleId: "2" as GvgCastleId,
      worldId: "1037" as GvgWorldId,
      state: "idle",
      status: "normal",
      ownerGuildId: otherGuildId,
      attackerGuildId: null,
      defenseCount: 8,
      attackCount: 0,
      fallenAt: null,
      lastWinPartyKnockOutCount: 7,
      updatedAt: "2026-05-27T11:15:36.000Z"
    },
    {
      castleId: "3" as GvgCastleId,
      worldId: "1037" as GvgWorldId,
      state: "inBattle",
      status: "underAttack",
      ownerGuildId: otherGuildId,
      attackerGuildId: attackGuildId,
      defenseCount: 12,
      attackCount: 2,
      fallenAt: null,
      lastWinPartyKnockOutCount: 0,
      updatedAt: "2026-05-27T11:15:36.000Z"
    }
  ]
} satisfies GvgSnapshot;

const grandBattleDetectionSnapshot = {
  ...snapshot,
  castles: snapshot.castles.map((castle) => ({ ...castle, state: "idle" as const, status: "normal" as const }))
} satisfies GvgSnapshot;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  if (root) {
    act(() => root?.unmount());
  }
  container?.remove();
  window.localStorage.clear();
  vi.useRealTimers();
  root = null;
  container = null;
});

function unmountRenderedComponent() {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
}

describe("GuildBattlePlaceholder", () => {
  it("starts with empty world input and no placeholder", () => {
    renderComponent();

    expect(getWorldInput().value).toBe("");
    expect(getWorldInput().getAttribute("placeholder")).toBeNull();
    expect(document.body.textContent).toContain("Guild Battle Monitor");
  });

  it("starts in GuildBattle mode when the detection snapshot is in battle", () => {
    renderComponent();

    expect(getAppShell().dataset.mode).toBe("guild-battle");
    expect(getWorldInput()).not.toBeNull();
    expect(document.body.textContent).not.toContain("GrandBattleMonitor（準備中）");
    expect(getSettingsButton().disabled).toBe(false);
  });

  it("does not render a manual mode switch UI", () => {
    renderComponent();

    expect(document.querySelector(".mode-tabs")).toBeNull();
    expect(document.querySelector(".mode-tabs__button")).toBeNull();
    expect(Array.from(document.querySelectorAll("button")).map((button) => button.textContent)).not.toContain(
      "Grand Battle"
    );
  });

  it("uses worldId 1001 for Pages battle detection without writing it into the world input", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(snapshot));
    renderComponent(loadSnapshot);

    expect(document.body.textContent).toContain("戦場情報を確認中...");
    await flushPromises();

    expect(loadSnapshot).toHaveBeenCalledWith("1001");
    expect(getWorldInput().value).toBe("");
  });

  it("does not restart Pages battle detection after local UI rerenders", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(snapshot));
    renderComponentWithDefaultRealtimeClient(loadSnapshot);
    await flushPromises();
    loadSnapshot.mockClear();

    await clickSettingsButton();
    await flushPromises();

    expect(loadSnapshot).not.toHaveBeenCalled();
    expect(getSettingsDialog()).not.toBeNull();
  });

  it("shows the battle detection failure message for REST failure, empty castles, and unknown states", async () => {
    const loadSnapshot = vi.fn(() => Promise.reject(new Error("failed")));
    renderComponent(loadSnapshot);
    await flushPromises();

    expect(document.body.textContent).toContain(
      "戦場情報を取得できませんでした。時間をおいて再読み込みしてください。"
    );
    expect(getWorldInput()).not.toBeNull();

    unmountRenderedComponent();
    renderComponent(vi.fn(() => Promise.resolve({ ...snapshot, castles: [] })));
    await flushPromises();
    expect(document.body.textContent).toContain(
      "戦場情報を取得できませんでした。時間をおいて再読み込みしてください。"
    );
    expect(getWorldInput()).not.toBeNull();

    unmountRenderedComponent();
    const unknownStateSnapshot = {
      ...snapshot,
      castles: [{ ...snapshot.castles[0], state: "unknown" as const, status: "unknown" as const }]
    } satisfies GvgSnapshot;
    renderComponent(
      vi.fn(() => Promise.resolve(unknownStateSnapshot))
    );
    await flushPromises();
    expect(document.body.textContent).toContain(
      "戦場情報を取得できませんでした。時間をおいて再読み込みしてください。"
    );
    expect(getWorldInput()).not.toBeNull();
  });

  it("does not restart GuildBattle realtime when the same detected snapshot rerenders", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    const rendered = renderComponent(
      vi.fn(() => Promise.resolve(snapshot)),
      () => realtimeClient,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: ownGuildId, guildName: "Owner Guild" })
    );
    await flushPromises();

    expect(realtimeClient.subscriptions).toHaveLength(1);

    await rendered.rerender();

    expect(realtimeClient.subscriptions).toHaveLength(1);
    expect(realtimeClient.sentUnsubscriptions).toHaveLength(0);
  });

  it("shows the owner guild setup message when Firebase owner context is missing", async () => {
    renderComponent(undefined, undefined, undefined, undefined, undefined, "/", createOwnedGuildPersistence(null));
    await flushPromises();

    expect(document.body.textContent).toContain("所属ギルド設定を確認してください");
    expect(document.querySelector(".startup-panel")).toBeNull();
  });

  it("shows the GrandBattle setup UI and disables settings in GrandBattle mode", async () => {
    renderGrandBattleComponent();
    await flushPromises();

    expect(getAppShell().dataset.mode).toBe("grand-battle");
    expect(document.body.textContent).toContain("Grand Battle Monitor");
    expect(document.body.textContent).not.toContain("GrandBattleMonitor（準備中）");
    expect(document.body.textContent).toContain("監視条件");
    expect(document.body.textContent).toContain("参加ギルド");
    expect(getGrandBattleServerInput().value).toBe("Japan");
    expect(getGrandBattleWorldInput().value).toBe("");
    expect(getGrandBattleClassTab("グランドマスター").getAttribute("aria-selected")).toBe("true");
    expect(getGrandBattleBlockCard("A").getAttribute("aria-pressed")).toBe("true");
    expect(getGrandBattleUpdateButton().disabled).toBe(true);
    expect(document.querySelector(".startup-panel")).toBeNull();
    expect(getSettingsButton().disabled).toBe(false);

    await clickSettingsButton();
    expect(getSettingsDialog()).not.toBeNull();
    expect(document.querySelector(".auto-update-toggle")).not.toBeNull();
    expect(document.querySelector(".sort-toggle")).toBeNull();
    expect(document.querySelector(".test-mode-settings")).toBeNull();
  });

  it("loads GrandBattle participant guilds from restored world when opening GrandBattle mode", async () => {
    const loadGrandBattleParticipants = vi.fn(() => Promise.resolve(grandBattleParticipants));
    window.localStorage.setItem(
      GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        world: "50",
        selectedGuildId: "",
        sortByAlert: false,
        autoUpdate: true
      })
    );
    renderGrandBattleComponent(undefined, loadGrandBattleParticipants);
    await flushPromises();

    expect(getGrandBattleWorldInput().value).toBe("50");
    expect(loadGrandBattleParticipants).toHaveBeenCalledWith({
      serverId: "japan",
      worldInput: "50",
      worldNumber: 50,
      classId: 3,
      blockId: 0
    });
    expect(getGrandBattleParticipantNames()).toEqual(
      grandBattleParticipants.map((participant) => participant.guildName)
    );
    expect(getGrandBattleUpdateButton().disabled).toBe(false);
  });

  it("shows all GrandBattle class page tabs and block cards", async () => {
    renderGrandBattleComponent();
    await flushPromises();

    expect(Array.from(document.querySelectorAll<HTMLElement>(".grand-battle-pages__tab")).map((tab) => tab.textContent)).toEqual([
      "グランドマスター",
      "エキスパート",
      "エリート"
    ]);
    expect(Array.from(document.querySelectorAll<HTMLElement>(".grand-battle-block-card")).map((card) => card.textContent)).toHaveLength(4);
    expect(document.querySelector(".grand-battle-setup .field__label")?.textContent).toBe("サーバー");
    expect(document.body.textContent).not.toContain("クラス");
  });

  it("loads GrandBattle participant guilds when world is committed and applies the candidate source", async () => {
    const loadGrandBattleParticipants = vi.fn(() => Promise.resolve(grandBattleParticipants));
    renderGrandBattleComponent(undefined, loadGrandBattleParticipants);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await flushPromises();
    expect(loadGrandBattleParticipants).not.toHaveBeenCalled();

    await commitGrandBattleWorldWithKey("Enter");

    expect(loadGrandBattleParticipants).toHaveBeenCalledWith({
      serverId: "japan",
      worldInput: "50",
      worldNumber: 50,
      classId: 3,
      blockId: 0
    });
    expect(getGrandBattleParticipantNames()).toEqual(["ギルドA", "ギルドB", "ギルドC", "ギルドD"]);
    expect(getStoredViewSettings().world).toBe("50");
    expect(getGrandBattleUpdateButton().disabled).toBe(false);
    expect(document.querySelector(".grand-battle-setup__selection-summary")?.textContent).toBe(
      "Japan / W50 / グランドマスター / ブロック A"
    );

    await clickGrandBattleUpdateButton();

    expect(getGrandBattleUpdateButton().disabled).toBe(true);
  });

  it("loads GrandBattle participant guilds on select changes after world is committed", async () => {
    const loadGrandBattleParticipants = vi.fn(() => Promise.resolve(grandBattleParticipants));
    renderGrandBattleComponent(undefined, loadGrandBattleParticipants);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");

    await act(async () => {
      getGrandBattleClassTab("エキスパート").dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      getGrandBattleBlockCard("B").dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(loadGrandBattleParticipants).toHaveBeenCalledTimes(8);
    expect(loadGrandBattleParticipants).toHaveBeenNthCalledWith(5, expect.objectContaining({ classId: 2, blockId: 0 }));
    expect(loadGrandBattleParticipants).toHaveBeenNthCalledWith(6, expect.objectContaining({ classId: 2, blockId: 1 }));
    expect(loadGrandBattleParticipants).toHaveBeenNthCalledWith(7, expect.objectContaining({ classId: 2, blockId: 2 }));
    expect(loadGrandBattleParticipants).toHaveBeenNthCalledWith(8, expect.objectContaining({ classId: 2, blockId: 3 }));
    expect(getGrandBattleBlockCard("B").getAttribute("aria-pressed")).toBe("true");
  });

  it("shows loading placeholders while refreshing GrandBattle class candidates", async () => {
    const nextParticipants = grandBattleParticipants.map((participant, index) => ({
      ...participant,
      guildName: `次候補${index + 1}`
    }));
    const deferredParticipants = createDeferred<readonly GrandBattleParticipantGuildCandidate[]>();
    const loadGrandBattleParticipants = vi.fn<typeof loadGrandBattleParticipantGuilds>((source) =>
      source.classId === 3 ? Promise.resolve(grandBattleParticipants) : deferredParticipants.promise
    );
    renderGrandBattleComponent(undefined, loadGrandBattleParticipants);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    expect(getGrandBattleParticipantNames()).toEqual(["ギルドA", "ギルドB", "ギルドC", "ギルドD"]);

    await act(async () => {
      getGrandBattleClassTab("エキスパート").dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getGrandBattleParticipantNames()).toEqual([]);
    expect(Array.from(document.querySelectorAll<HTMLElement>(".grand-battle-block-card__message")).map((message) => message.textContent)).toEqual([
      "取得中です。",
      "取得中です。",
      "取得中です。",
      "取得中です。"
    ]);
    expect(getGrandBattleUpdateButton().disabled).toBe(true);

    await act(async () => {
      deferredParticipants.resolve(nextParticipants);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getGrandBattleParticipantNames()).toEqual(["次候補1", "次候補2", "次候補3", "次候補4"]);
    expect(getGrandBattleUpdateButton().disabled).toBe(false);
  });

  it("shows GrandBattle loading, error, and fewer than four participant guilds without starting monitoring", async () => {
    const loadGrandBattleParticipants = vi
      .fn<typeof loadGrandBattleParticipantGuilds>()
      .mockRejectedValueOnce(new Error("参加ギルド候補の取得に失敗しました。"))
      .mockResolvedValue(grandBattleParticipants.slice(0, 2));
    renderGrandBattleComponent(undefined, loadGrandBattleParticipants);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");

    expect(document.body.textContent).toContain("参加ギルド候補の取得に失敗しました。");
    expect(getGrandBattleUpdateButton().disabled).toBe(true);
    expect(document.querySelector(".castle-list")).toBeNull();

    await commitGrandBattleWorldWithKey("Enter");

    expect(getGrandBattleParticipantNames()).toEqual(["ギルドA", "ギルドB"]);
    expect(getGrandBattleUpdateButton().disabled).toBe(false);
    expect(document.querySelector(".castle-list")).toBeNull();
  });

  it("loads and renders the GrandBattle snapshot after applying the source", async () => {
    const loadGrandBattleParticipants = vi.fn(() => Promise.resolve(grandBattleParticipants));
    const loadGrandBattleLatestSnapshot = vi.fn(() => Promise.resolve(grandBattleSnapshot));
    renderGrandBattleComponent(undefined, loadGrandBattleParticipants, loadGrandBattleLatestSnapshot);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    await clickGrandBattleUpdateButton();

    expect(loadGrandBattleLatestSnapshot).toHaveBeenCalledWith({
      serverId: "japan",
      worldInput: "50",
      worldNumber: 50,
      classId: 3,
      blockId: 0
    });
    expect(document.body.textContent).toContain("拠点監視");
    expect(document.body.textContent).toContain("更新: 2026-05-27T11:15:36.000Z");
    expect(getGuildSelectOptions()).toEqual([
      "全拠点表示",
      "ギルドA (1)",
      "ギルドB (1)",
      "ギルドC (0)",
      "ギルドD (0)"
    ]);
    expect(document.querySelector(".castle-list--with-owner")).not.toBeNull();
    expect(getRenderedCastleLabels()).toEqual(["アイン", "イエソド"]);
    expect(getCastleRows()[0].querySelector("[data-label='防']")?.textContent).toBe("120");
    expect(getCastleRows()[0].querySelector("[data-label='攻']")?.textContent).toBe("5");
    expect(getCastleRows()[0].querySelector(".castle-list__ko")?.textContent).toBe("30");
    expect(document.body.textContent).toContain("ギルドA");
    expect(document.body.textContent).toContain("ギルドB");

    await act(async () => {
      updateSelect(getGuildSelect(), grandBattleParticipants[0].guildId);
    });

    expect(document.querySelector(".castle-list--with-owner")).toBeNull();
    expect(getRenderedCastleLabels()).toEqual(["アイン"]);
  });

  it("auto-resolves Firebase GrandBattle source by searching class and block for the configured guild", async () => {
    const unmatchedGrandBattleSnapshot = {
      ...grandBattleSnapshot,
      guildNames: {
        [otherGuildId]: "Other Guild"
      }
    } satisfies GrandBattleSnapshot;
    const loadGrandBattleLatestSnapshot = vi
      .fn<typeof loadGrandBattleSnapshot>()
      .mockResolvedValueOnce(unmatchedGrandBattleSnapshot)
      .mockResolvedValueOnce(grandBattleSnapshot);

    renderComponent(
      vi.fn(() => Promise.resolve(grandBattleDetectionSnapshot)),
      undefined,
      undefined,
      loadGrandBattleLatestSnapshot,
      undefined,
      "/",
      createOwnedGuildPersistence({
        world: 50,
        guildId: grandBattleParticipants[0].guildId,
        guildName: "ギルドA"
      })
    );
    await flushPromises();

    expect(getAppShell().dataset.mode).toBe("grand-battle");
    expect(loadGrandBattleLatestSnapshot).toHaveBeenNthCalledWith(1, {
      serverId: "japan",
      worldInput: "50",
      worldNumber: 50,
      classId: 3,
      blockId: 0
    });
    expect(loadGrandBattleLatestSnapshot).toHaveBeenNthCalledWith(2, {
      serverId: "japan",
      worldInput: "50",
      worldNumber: 50,
      classId: 3,
      blockId: 1
    });
    expect(document.body.textContent).not.toContain("監視条件");
    expect(document.querySelector(".grand-battle-setup__form")).toBeNull();
    expect(document.querySelector(".grand-battle-participants")).toBeNull();
    expect(document.querySelector(".grand-battle-setup__apply")).toBeNull();
    expect(document.querySelector(".castle-list")).not.toBeNull();
  });

  it("passes the resolved Grand Battle mode to the notification dialog renderer", async () => {
    const renderedModes: string[] = [];
    const loadGrandBattleLatestSnapshot = vi.fn<typeof loadGrandBattleSnapshot>(() =>
      Promise.resolve(grandBattleSnapshot)
    );

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <AppModeProvider pathname="/">
          <GuildBattlePlaceholder
            loadSnapshot={vi.fn(() => Promise.resolve(grandBattleDetectionSnapshot))}
            loadGrandBattleLatestSnapshot={loadGrandBattleLatestSnapshot}
            ownedGuildProfilePersistence={createOwnedGuildPersistence({
              world: 50,
              guildId: grandBattleParticipants[0].guildId,
              guildName: "ギルドA"
            })}
            notificationSettingsDialog={(activeMode) => {
              renderedModes.push(activeMode);
              return <div data-testid="notification-dialog-mode">{activeMode}</div>;
            }}
          />
        </AppModeProvider>
      );
    });
    await flushPromises();

    expect(renderedModes[renderedModes.length - 1]).toBe("grandBattle");
    expect(document.body.textContent).toContain("grandBattle");
  });

  it("does not rerun Firebase GrandBattle auto resolution when an admin route rerenders", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(grandBattleDetectionSnapshot));
    const loadGrandBattleLatestSnapshot = vi.fn<typeof loadGrandBattleSnapshot>(() =>
      Promise.resolve(grandBattleSnapshot)
    );
    const sharedGuild = {
      mode: "admin",
      guildId: grandBattleParticipants[0].guildId,
      world: 50,
      guildName: "ギルドA"
    } satisfies SharedGuildContext;
    const rendered = renderComponent(
      loadSnapshot,
      undefined,
      undefined,
      loadGrandBattleLatestSnapshot,
      <div />,
      "/saved-guild/a_admin",
      undefined,
      sharedGuild
    );
    await flushPromises();

    expect(loadSnapshot).toHaveBeenCalledTimes(1);
    expect(loadGrandBattleLatestSnapshot).toHaveBeenCalledTimes(1);

    await rendered.rerender();

    expect(loadSnapshot).toHaveBeenCalledTimes(1);
    expect(loadGrandBattleLatestSnapshot).toHaveBeenCalledTimes(1);
  });

  it("keeps the previous Firebase GrandBattle display when a later auto resolution fails", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(grandBattleDetectionSnapshot));
    const initialGrandBattleSnapshotLoader = vi.fn<typeof loadGrandBattleSnapshot>(() =>
      Promise.resolve(grandBattleSnapshot)
    );
    const failingGrandBattleSnapshotLoader = vi.fn<typeof loadGrandBattleSnapshot>(() =>
      Promise.reject(new Error("GrandBattle auto resolution failed"))
    );
    const sharedGuild = {
      mode: "admin",
      guildId: grandBattleParticipants[0].guildId,
      world: 50,
      guildName: "ギルドA"
    } satisfies SharedGuildContext;
    const rendered = renderComponent(
      loadSnapshot,
      undefined,
      undefined,
      initialGrandBattleSnapshotLoader,
      <div />,
      "/saved-guild/a_admin",
      undefined,
      sharedGuild
    );
    await flushPromises();

    const previousCastleLabels = getRenderedCastleLabels();
    expect(previousCastleLabels.length).toBeGreaterThan(0);

    await rendered.rerender({
      nextLoadGrandBattleLatestSnapshot: failingGrandBattleSnapshotLoader,
      nextSharedGuild: {
        ...sharedGuild,
        world: 51
      }
    });

    expect(failingGrandBattleSnapshotLoader).toHaveBeenCalled();
    expect(getRenderedCastleLabels()).toEqual(previousCastleLabels);
    expect(document.querySelector(".castle-list")).not.toBeNull();
  });

  it("shows the KO victim summary below the GrandBattle update button and above the monitor list", async () => {
    const loadGrandBattleParticipants = vi.fn(() => Promise.resolve(grandBattleParticipants));
    const loadGrandBattleLatestSnapshot = vi.fn(() => Promise.resolve(grandBattleSnapshot));
    renderGrandBattleComponent(
      undefined,
      loadGrandBattleParticipants,
      loadGrandBattleLatestSnapshot,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: grandBattleParticipants[0].guildId, guildName: "ギルドA" }),
      undefined,
      createKoMonitorProps()
    );
    await flushPromises();

    const summary = getKoVictimSummary();
    expect(summary.textContent).toContain("被KO（推定）");
    expect(getKoVictimRows().map((row) => row.querySelector(".ko-victim-summary__count")?.textContent)).toEqual(["12", "0"]);
    expect(document.querySelector(".grand-battle-setup__form")).toBeNull();
    expect(summary.compareDocumentPosition(document.querySelector(".castle-list") as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it("shows the KO victim summary in Firebase GuildBattle auto-resolved mode", async () => {
    const loadKoGuildKoTotals = vi.fn(() => Promise.resolve(koGuildKoTotals));
    renderComponent(
      vi.fn(() => Promise.resolve(snapshot)),
      undefined,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: ownGuildId, guildName: "Owner Guild" }),
      undefined,
      createKoMonitorProps({ loadKoGuildKoTotals })
    );

    await flushPromises();
    expect(loadKoGuildKoTotals).toHaveBeenCalledTimes(1);

    const summary = getKoVictimSummary();
    expect(document.querySelector(".startup-panel")).toBeNull();
    expect(document.body.textContent).not.toContain("監視条件");
    expect(summary.textContent).toContain("KO");
    expect(getKoVictimRows().map((row) => row.querySelector(".ko-victim-summary__count")?.textContent)).toEqual(["12", "0"]);
    expect(summary.compareDocumentPosition(document.querySelector(".snapshot-summary") as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it("hides the KO victim summary without Firebase KO monitor wiring or configured guild context", async () => {
    renderGrandBattleComponent();

    await flushPromises();
    expect(document.querySelector(".ko-victim-summary")).toBeNull();

    unmountRenderedComponent();
    renderComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence(null),
      undefined,
      createKoMonitorProps()
    );
    await flushPromises();

    expect(document.querySelector(".ko-victim-summary")).toBeNull();
  });

  it("shows the KO victim summary for shared admin mode", async () => {
    renderGrandBattleComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      `/${ownGuildId}/a_key`,
      undefined,
      {
        ...createSharedGuild("admin"),
        guildId: grandBattleParticipants[0].guildId,
        guildName: "ギルドA"
      },
      createKoMonitorProps()
    );

    await flushPromises();

    expect(getKoVictimSummary().textContent).toContain("ギルドA");
  });

  it("shows KO monitor loading, not-started, empty, and error states", async () => {
    const deferredMeta = createDeferred<KoObserverRunMeta | null>();
    renderGrandBattleComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: grandBattleParticipants[0].guildId, guildName: "ギルドA" }),
      undefined,
      createKoMonitorProps({
        loadKoObserverRunMeta: vi.fn(() => deferredMeta.promise)
      })
    );

    expect(getKoVictimSummary().textContent).toContain("被KOデータを取得中です。");
    await act(async () => {
      deferredMeta.resolve({ lastStartedAt: new Date(2026, 4, 27, 20, 0, 0) });
      await flushPromises();
    });
    expect(getKoVictimSummary().textContent).toContain(
      "KO監視ツールは未起動です。前回集計データを表示しています。"
    );
    expect(getKoVictimRows().map((row) => row.querySelector(".ko-victim-summary__count")?.textContent)).toEqual([
      "12",
      "0"
    ]);

    unmountRenderedComponent();
    renderGrandBattleComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: grandBattleParticipants[0].guildId, guildName: "ギルドA" }),
      undefined,
      createKoMonitorProps({
        loadKoGuildKoTotals: vi.fn(() => Promise.resolve([]))
      })
    );
    await flushPromises();
    expect(getKoVictimSummary().textContent).toContain("被KOデータがありません。");

    unmountRenderedComponent();
    renderGrandBattleComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: grandBattleParticipants[0].guildId, guildName: "ギルドA" }),
      undefined,
      createKoMonitorProps({
        loadKoGuildKoTotals: vi.fn(() => Promise.reject(new Error("read failed")))
      })
    );
    await flushPromises();
    expect(getKoVictimSummary().textContent).toContain("KO集計データを取得できませんでした。");
  });

  it("uses realtime subscription for KO monitor during the battle window", async () => {
    const loadKoGuildKoTotals = vi.fn(() => Promise.resolve(koGuildKoTotals));
    const subscribeKoGuildKoTotals = vi.fn((onRows: (rows: readonly KoGuildKoTotal[]) => void) => {
      onRows(koGuildKoTotals);
      return () => {};
    });
    renderGrandBattleComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: grandBattleParticipants[0].guildId, guildName: "ギルドA" }),
      undefined,
      createKoMonitorProps({
        loadKoGuildKoTotals,
        subscribeKoGuildKoTotals,
        koMonitorNow: () => new Date(2026, 4, 27, 20, 45, 0)
      })
    );

    await flushPromises();

    expect(subscribeKoGuildKoTotals).toHaveBeenCalled();
    expect(loadKoGuildKoTotals).not.toHaveBeenCalled();
  });

  it("keeps previous KO rows when the boundary refresh fails after realtime", async () => {
    vi.useFakeTimers();
    let currentTime = new Date(2026, 4, 27, 21, 29, 59);
    const unsubscribeKoGuildKoTotals = vi.fn();
    const loadKoGuildKoTotals = vi.fn(() => Promise.reject(new Error("read failed")));
    const subscribeKoGuildKoTotals = vi.fn((onRows: (rows: readonly KoGuildKoTotal[]) => void) => {
      onRows(koGuildKoTotals);
      return unsubscribeKoGuildKoTotals;
    });
    renderGrandBattleComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      "/",
      createOwnedGuildPersistence({ world: 37, guildId: grandBattleParticipants[0].guildId, guildName: "ギルドA" }),
      undefined,
      createKoMonitorProps({
        loadKoGuildKoTotals,
        subscribeKoGuildKoTotals,
        koMonitorNow: () => currentTime
      })
    );

    await flushPromises();
    const initialSubscriptionCount = subscribeKoGuildKoTotals.mock.calls.length;
    const initialUnsubscriptionCount = unsubscribeKoGuildKoTotals.mock.calls.length;
    expect(initialSubscriptionCount).toBeGreaterThan(0);
    expect(getKoVictimRows().map((row) => row.querySelector(".ko-victim-summary__count")?.textContent)).toEqual([
      "12",
      "0"
    ]);

    currentTime = new Date(2026, 4, 27, 21, 30, 0);
    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(unsubscribeKoGuildKoTotals).toHaveBeenCalledTimes(initialUnsubscriptionCount + 1);
    expect(subscribeKoGuildKoTotals).toHaveBeenCalledTimes(initialSubscriptionCount);
    expect(loadKoGuildKoTotals).toHaveBeenCalledTimes(1);
    expect(getKoVictimSummary().textContent).toContain("KO集計データを取得できませんでした。");
    expect(getKoVictimRows().map((row) => row.querySelector(".ko-victim-summary__guild")?.textContent)).toEqual([
      "ギルドA",
      "ギルドB"
    ]);
    expect(getKoVictimRows().map((row) => row.querySelector(".ko-victim-summary__count")?.textContent)).toEqual([
      "-",
      "-"
    ]);
  });

  it("updates the GrandBattle snapshot list from realtime payloads", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    const loadGrandBattleParticipants = vi.fn(() => Promise.resolve(grandBattleParticipants));
    const loadGrandBattleLatestSnapshot = vi.fn(() => Promise.resolve(grandBattleSnapshot));
    renderGrandBattleComponent(
      () => realtimeClient,
      loadGrandBattleParticipants,
      loadGrandBattleLatestSnapshot
    );

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    await clickGrandBattleUpdateButton();

    expect(realtimeClient.subscriptions).toHaveLength(1);

    await act(async () => {
      realtimeClient.emitPayload(
        createGrandBattleCastleStatusBytes({
          castleId: 1,
          guildId: 333333333,
          attackerGuildId: 222222222,
          defenseCount: 66,
          attackCount: 7,
          lastWinPartyKnockOutCount: 10
        })
      );
      await Promise.resolve();
    });

    expect(getCastleRows()[0].querySelector("[data-label='防']")?.textContent).toBe("66");
    expect(getCastleRows()[0].querySelector("[data-label='攻']")?.textContent).toBe("7");
    expect(getCastleRows()[0].querySelector(".castle-list__ko")?.textContent).toBe("10");
    expect(getCastleListText()).toContain("ギルドC");

    await act(async () => {
      realtimeClient.emitPayload(
        createGrandBattleCastleStatusBytes({
          castleId: 1,
          guildId: 333333333,
          attackerGuildId: 222222222,
          defenseCount: 9,
          attackCount: 7,
          lastWinPartyKnockOutCount: 10
        })
      );
      await Promise.resolve();
    });

    expect(getCastleRows()[0].classList.contains("castle-list__row--critical")).toBe(true);
  });

  it("does not restart GrandBattle realtime when the same source rerenders", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    const rendered = renderGrandBattleComponent(() => realtimeClient);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    await clickGrandBattleUpdateButton();

    expect(realtimeClient.subscriptions).toHaveLength(1);

    await rendered.rerender();

    expect(realtimeClient.subscriptions).toHaveLength(1);
    expect(realtimeClient.sentUnsubscriptions).toHaveLength(0);
  });

  it("reconnects GrandBattle realtime from the monitoring status icon", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    renderGrandBattleComponent(() => realtimeClient);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    await clickGrandBattleUpdateButton();

    expect(realtimeClient.subscriptions).toHaveLength(1);

    await act(async () => {
      getConnectionIndicator().dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(realtimeClient.sentUnsubscriptions).toHaveLength(1);
    expect(realtimeClient.subscriptions).toHaveLength(2);
    expect(querySettingsDialog()).toBeNull();
  });

  it("does not start GrandBattle realtime when auto update is off", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    window.localStorage.setItem(
      GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        world: "50",
        selectedGuildId: "",
        sortByAlert: false,
        autoUpdate: false
      })
    );
    renderGrandBattleComponent(() => realtimeClient);

    await flushPromises();
    await clickGrandBattleUpdateButton();

    expect(realtimeClient.subscriptions).toHaveLength(0);
    expect(getConnectionIndicator().disabled).toBe(true);
  });

  it("toggles GrandBattle auto update from the common settings dialog", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    window.localStorage.setItem(
      GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        world: "50",
        selectedGuildId: "",
        sortByAlert: false,
        autoUpdate: false
      })
    );
    renderGrandBattleComponent(() => realtimeClient);

    await flushPromises();
    await clickGrandBattleUpdateButton();
    expect(realtimeClient.subscriptions).toHaveLength(0);

    await clickSettingsButton();
    await clickButton("OFF");
    await clickSaveSettingsButton();

    expect(getStoredViewSettings().autoUpdate).toBe(true);
    expect(realtimeClient.subscriptions).toHaveLength(1);
  });

  it("stops GrandBattle realtime when auto update is turned off", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    renderGrandBattleComponent(() => realtimeClient);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    await clickGrandBattleUpdateButton();
    expect(realtimeClient.subscriptions).toHaveLength(1);

    await clickSettingsButton();
    await clickButton("ON");
    await clickSaveSettingsButton();

    expect(getStoredViewSettings().autoUpdate).toBe(false);
    expect(realtimeClient.sentUnsubscriptions).toHaveLength(1);
    expect(getConnectionIndicator().disabled).toBe(true);
  });

  it("shows GrandBattle snapshot errors without clearing participant candidates", async () => {
    const loadGrandBattleParticipants = vi.fn(() => Promise.resolve(grandBattleParticipants));
    const loadGrandBattleLatestSnapshot = vi
      .fn<typeof loadGrandBattleSnapshot>()
      .mockRejectedValue(new Error("GrandBattle snapshotの取得に失敗しました。"));
    renderGrandBattleComponent(undefined, loadGrandBattleParticipants, loadGrandBattleLatestSnapshot);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    await clickGrandBattleUpdateButton();

    expect(document.body.textContent).toContain("GrandBattle snapshotの取得に失敗しました。");
    expect(getGrandBattleParticipantNames()).toEqual(["ギルドA", "ギルドB", "ギルドC", "ギルドD"]);
    expect(document.querySelector(".castle-list")).toBeNull();
  });

  it("keeps the current GrandBattle list visible while refreshing a later snapshot", async () => {
    const nextSnapshot = {
      ...grandBattleSnapshot,
      source: {
        ...grandBattleSnapshot.source,
        blockId: 1 as const
      },
      capturedAt: "2026-05-27T11:20:36.000Z",
      castles: [
        {
          ...grandBattleSnapshot.castles[0],
          defenseCount: 55
        }
      ]
    } satisfies GrandBattleSnapshot;
    const deferredSnapshot = createDeferred<GrandBattleSnapshot>();
    const loadGrandBattleLatestSnapshot = vi
      .fn<typeof loadGrandBattleSnapshot>()
      .mockResolvedValueOnce(grandBattleSnapshot)
      .mockReturnValueOnce(deferredSnapshot.promise);
    renderGrandBattleComponent(undefined, undefined, loadGrandBattleLatestSnapshot);

    await flushPromises();
    act(() => {
      updateInput(getGrandBattleWorldInput(), "50");
    });
    await commitGrandBattleWorldWithKey("Enter");
    await clickGrandBattleUpdateButton();
    expect(getRenderedCastleLabels()).toEqual(["アイン", "イエソド"]);

    await act(async () => {
      getGrandBattleBlockCard("B").dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    await clickGrandBattleUpdateButton();

    expect(getRenderedCastleLabels()).toEqual(["アイン", "イエソド"]);
    expect(getCastleRows()[0].querySelector("[data-label='防']")?.textContent).toBe("120");

    await act(async () => {
      deferredSnapshot.resolve(nextSnapshot);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getRenderedCastleLabels()).toEqual(["アイン"]);
    expect(getCastleRows()[0].querySelector("[data-label='防']")?.textContent).toBe("55");
  });

  it("restores world, sort, auto update, and selected guild from localStorage", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    window.localStorage.setItem(
      GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        world: "37",
        selectedGuildId: ownGuildId,
        sortByAlert: true,
        autoUpdate: false
      })
    );
    renderComponent(vi.fn(() => Promise.resolve(snapshot)), () => realtimeClient);

    expect(getWorldInput().value).toBe("37");
    await clickButton("更新");

    expect(getGuildSelect().value).toBe(ownGuildId);
    expect(getRenderedCastleLabels()).toEqual(["ブラッセル"]);
    expect(realtimeClient.subscriptions).toHaveLength(0);

    await clickSettingsButton();
    expect(getDangerSortCheckbox().checked).toBe(true);
    expect(getAutoUpdateButton().textContent).toBe("OFF");
  });

  it("falls back to all castles when restored selected guild is not available", async () => {
    window.localStorage.setItem(
      GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        world: "37",
        selectedGuildId: "missing-guild",
        sortByAlert: false,
        autoUpdate: false
      })
    );
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await clickButton("更新");

    expect(getGuildSelect().value).toBe("");
    expect(document.querySelector(".castle-list--with-owner")).not.toBeNull();
  });

  it("opens settings from the icon button", async () => {
    renderComponent();

    await clickSettingsButton();

    const dialog = getSettingsDialog();
    expect(dialog.textContent).toContain("設定");
    expect(dialog.textContent).toContain("並び順");
    expect(dialog.textContent).toContain("自動更新");
    expect(dialog.textContent).toContain("防衛数が設定値未満になると色が変わります。");
    expect(dialog.textContent).not.toContain("注意30未満");
    expect(dialog.textContent).not.toContain("自動更新中");
  });

  it("renders optional notification settings collapsed between auto update and test mode", async () => {
    renderComponent(undefined, undefined, undefined, undefined, <div data-testid="notification-slot">Discord通知</div>);

    await clickSettingsButton();

    const notificationSettings = getSettingsDialog().querySelector<HTMLDetailsElement>(".notification-settings");
    expect(notificationSettings?.open).toBe(false);
    expect(notificationSettings?.querySelector("[data-testid='notification-slot']")).not.toBeNull();
    expect(notificationSettings?.previousElementSibling?.querySelector(".auto-update-toggle")).not.toBeNull();
    expect(notificationSettings?.nextElementSibling?.querySelector(".test-mode-settings")).not.toBeNull();
  });

  it("hides owned guild settings when owner profile persistence is unavailable", async () => {
    renderComponent();

    await clickSettingsButton();

    expect(getSettingsDialog().querySelector(".owned-guild-settings")).toBeNull();
  });

  it("renders owned guild settings for owner mode with persistence collapsed by default", async () => {
    renderComponent(undefined, undefined, undefined, undefined, undefined, "/", createOwnedGuildPersistence());

    await clickSettingsButton();

    expect(getOwnedGuildSettings().open).toBe(false);
  });

  it.each(["/123/a_abc", "/123/g_abc"])("hides owned guild settings for shared route %s", async (pathname) => {
    renderComponent(undefined, undefined, undefined, undefined, undefined, pathname);

    await clickSettingsButton();

    expect(getSettingsDialog().querySelector(".owned-guild-settings")).toBeNull();
  });

  it("holds owned guild selection and resets it when world changes", async () => {
    renderComponent(undefined, undefined, undefined, undefined, undefined, "/", createOwnedGuildPersistence());
    await clickSettingsButton();

    const ownedGuildSettings = getOwnedGuildSettings();
    const worldInput = ownedGuildSettings.querySelector<HTMLInputElement>("input");
    const guildSelect = ownedGuildSettings.querySelector<HTMLSelectElement>("select");

    if (!worldInput || !guildSelect) {
      throw new Error("owned guild settings fields were not found");
    }

    await act(async () => {
      updateInput(worldInput, "37");
      await flushPromises();
    });
    await blurOwnedGuildWorldInput();

    act(() => {
      updateSelect(guildSelect, ownGuildId);
    });
    expect(guildSelect.value).toBe(ownGuildId);

    await act(async () => {
      updateInput(worldInput, "38");
      await flushPromises();
    });
    expect(guildSelect.value).toBe("");
  });

  it("keeps admin controls editable with the shared guild world fixed", async () => {
    window.localStorage.setItem(
      GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        world: "38",
        selectedGuildId: otherGuildId,
        sortByAlert: false,
        autoUpdate: true
      })
    );
    renderComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      <div>notification</div>,
      `/${ownGuildId}/a_admin`,
      undefined,
      createSharedGuild("admin")
    );
    await flushPromises();
    await flushPromises();
    await clickSettingsButton();

    expect(document.querySelector(".startup-panel")).toBeNull();
    expect(document.querySelector(".mode-tabs__button")).toBeNull();
    expect(getDangerSortCheckbox().disabled).toBe(false);
    expect(getAutoUpdateButton().disabled).toBe(false);
    expect(getSettingsDialog().querySelector(".alert-settings")).not.toBeNull();
    expect(getSettingsDialog().querySelector(".notification-settings")).not.toBeNull();
    expect(getSettingsDialog().querySelector(".owned-guild-settings")).toBeNull();
    expect(getSettingsDialog().querySelector(".share-settings")).toBeNull();
    expect(getGuildSelect().value).toBe(ownGuildId);
    expect(getGuildSelect().disabled).toBe(false);

    await act(async () => {
      updateSelect(getGuildSelect(), ownGuildId);
    });
    expect(getGuildSelect().value).toBe(ownGuildId);
  });

  it("keeps guest battle state read-only while allowing personal settings", async () => {
    renderComponent(
      undefined,
      undefined,
      undefined,
      undefined,
      <div>notification</div>,
      `/${ownGuildId}/g_guest`,
      undefined,
      createSharedGuild("guest")
    );
    await flushPromises();
    await flushPromises();
    await clickSettingsButton();

    expect(document.querySelector(".startup-panel")).toBeNull();
    expect(document.querySelector(".mode-tabs__button")).toBeNull();
    expect(getGuildSelect().disabled).toBe(false);
    expect(getSettingsDialog().querySelector(".alert-settings")).not.toBeNull();
    expect(getThresholdInputs().every((input) => !input.disabled)).toBe(true);
    expect(getDangerSortCheckbox().disabled).toBe(false);
    expect(getAutoUpdateButton().disabled).toBe(false);
    expect(getSettingsDialog().querySelector(".notification-settings")).toBeNull();
    expect(getSettingsDialog().querySelector(".owned-guild-settings")).toBeNull();
    expect(getSettingsDialog().querySelector(".share-settings")).toBeNull();
    expect(getSettingsDialog().querySelector(".test-mode-settings")).toBeNull();

    await clickDangerSortCheckbox();
    expect(getDangerSortCheckbox().checked).toBe(true);
    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY)).toBeNull();

    const initialAutoUpdate = getAutoUpdateButton().textContent === "ON";
    await clickAutoUpdateButton();
    expect(getAutoUpdateButton().textContent === "ON").toBe(!initialAutoUpdate);
    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY)).toBeNull();

    act(() => {
      updateInput(getThresholdInputs()[0], "40");
    });
    await commitThresholdInputWithKey(0, "Enter");
    expect(getThresholdInputs()[0].value).toBe("40");
    expect(window.localStorage.getItem(GUILD_BATTLE_ALERT_THRESHOLDS_STORAGE_KEY)).toBeNull();

    await act(async () => {
      updateSelect(getGuildSelect(), ownGuildId);
    });
    expect(getGuildSelect().value).toBe(ownGuildId);
    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY)).toBeNull();
  });

  it("reports the selected owned guild id and name for persistence", async () => {
    const onChange = vi.fn();
    const persistence = {
      isLoading: false,
      isSignedIn: true,
      profile: null,
      onChange
    } satisfies OwnedGuildProfilePersistence;
    renderComponent(undefined, undefined, undefined, undefined, undefined, "/", persistence);
    await clickSettingsButton();

    const ownedGuildSettings = getOwnedGuildSettings();
    const worldInput = ownedGuildSettings.querySelector<HTMLInputElement>("input");
    const guildSelect = ownedGuildSettings.querySelector<HTMLSelectElement>("select");

    if (!worldInput || !guildSelect) {
      throw new Error("owned guild settings fields were not found");
    }

    await act(async () => {
      updateInput(worldInput, "37");
      await flushPromises();
    });
    await blurOwnedGuildWorldInput();
    onChange.mockClear();
    act(() => {
      updateSelect(guildSelect, ownGuildId);
    });

    expect(document.querySelector(".startup-panel")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    await clickSaveSettingsButton();
    expect(onChange).toHaveBeenCalledWith({
      world: 37,
      guildId: ownGuildId,
      guildName: "Owner Guild"
    });
  });

  it("loads guild candidates from the owned guild world setting and saves the selected guild", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(snapshot));
    const onChange = vi.fn();
    const persistence = {
      isLoading: false,
      isSignedIn: true,
      profile: null,
      onChange
    } satisfies OwnedGuildProfilePersistence;
    renderComponent(loadSnapshot, undefined, undefined, undefined, undefined, "/", persistence);
    await clickSettingsButton();

    const ownedGuildSettings = getOwnedGuildSettings();
    const worldInput = ownedGuildSettings.querySelector<HTMLInputElement>("input");
    const guildSelect = ownedGuildSettings.querySelector<HTMLSelectElement>("select");

    if (!worldInput || !guildSelect) {
      throw new Error("owned guild settings fields were not found");
    }

    expect(document.querySelector(".startup-panel")).toBeNull();

    await act(async () => {
      updateInput(worldInput, "37");
      await flushPromises();
    });

    expect(loadSnapshot).not.toHaveBeenCalled();
    await blurOwnedGuildWorldInput();
    expect(loadSnapshot).toHaveBeenCalledWith("1037");
    expect(document.querySelector(".startup-panel")).toBeNull();
    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY)).toBeNull();
    expect(Array.from(guildSelect.options).map((option) => option.textContent ?? "")).toContain("Owner Guild");
    expect(onChange).not.toHaveBeenCalled();

    onChange.mockClear();
    await act(async () => {
      updateSelect(guildSelect, ownGuildId);
      await flushPromises();
    });

    expect(onChange).not.toHaveBeenCalled();
    await clickSaveSettingsButton();
    expect(onChange).toHaveBeenCalledWith({
      world: 37,
      guildId: ownGuildId,
      guildName: "Owner Guild"
    });
  });

  it("keeps focus while typing owned guild world and loads candidates on blur", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(snapshot));
    const persistence = {
      isLoading: false,
      isSignedIn: true,
      profile: { world: 37, guildId: null, guildName: null },
      onChange: vi.fn()
    } satisfies OwnedGuildProfilePersistence;
    renderComponent(loadSnapshot, undefined, undefined, undefined, undefined, "/", persistence);
    await clickSettingsButton();
    loadSnapshot.mockClear();

    const worldInput = getOwnedGuildWorldInput();
    worldInput.focus();

    await act(async () => {
      updateInput(worldInput, "3");
      await flushPromises();
    });
    expect(document.activeElement).toBe(worldInput);
    expect(loadSnapshot).not.toHaveBeenCalled();

    await act(async () => {
      updateInput(worldInput, "37");
      await flushPromises();
    });
    expect(document.activeElement).toBe(worldInput);
    expect(loadSnapshot).not.toHaveBeenCalled();

    await blurOwnedGuildWorldInput();
    expect(loadSnapshot).toHaveBeenCalledWith("1037");
  });

  it("validates owned guild world only on blur", async () => {
    const persistence = {
      isLoading: false,
      isSignedIn: true,
      profile: { world: 37, guildId: null, guildName: null },
      onChange: vi.fn()
    } satisfies OwnedGuildProfilePersistence;
    renderComponent(undefined, undefined, undefined, undefined, undefined, "/", persistence);
    await clickSettingsButton();

    const worldInput = getOwnedGuildWorldInput();
    act(() => {
      updateInput(worldInput, "W37");
    });

    expect(getSettingsDialog().textContent ?? "").not.toContain("ワールドは数字で入力してください。");
    expect(getSettingsSaveButton().disabled).toBe(false);

    await blurOwnedGuildWorldInput();

    expect(getSettingsDialog().textContent ?? "").toContain("ワールドは数字で入力してください。");
    expect(getSettingsSaveButton().disabled).toBe(true);
  });

  it("blurs owned guild world input with Enter and then validates it", async () => {
    const persistence = {
      isLoading: false,
      isSignedIn: true,
      profile: { world: 37, guildId: null, guildName: null },
      onChange: vi.fn()
    } satisfies OwnedGuildProfilePersistence;
    renderComponent(undefined, undefined, undefined, undefined, undefined, "/", persistence);
    await clickSettingsButton();

    const worldInput = getOwnedGuildWorldInput();
    worldInput.focus();
    act(() => {
      updateInput(worldInput, "W37");
    });

    await act(async () => {
      worldInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await Promise.resolve();
    });

    expect(document.activeElement).not.toBe(worldInput);
    expect(getSettingsDialog().textContent ?? "").toContain("ワールドは数字で入力してください。");
  });

  it("removes the cancel button and keeps the save button disabled when clean", async () => {
    renderComponent();
    await clickSettingsButton();

    expect(getSettingsSaveButton().disabled).toBe(true);
    expect(getSettingsDialog().querySelector(".settings-dialog__actions .load-form__button--secondary")).toBeNull();
  });

  it("closes without confirmation when settings are clean", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);

    try {
      renderComponent();
      await clickSettingsButton();
      await clickSettingsCloseButton();

      expect(confirm).not.toHaveBeenCalled();
      expect(querySettingsDialog()).toBeNull();

      await clickSettingsButton();
      await clickSettingsBackdrop();

      expect(confirm).not.toHaveBeenCalled();
      expect(querySettingsDialog()).toBeNull();
    } finally {
      confirm.mockRestore();
    }
  });

  it("keeps the dialog open when dirty close confirmation is cancelled", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);

    try {
      renderComponent();
      await clickSettingsButton();
      await clickDangerSortCheckbox();
      await clickSettingsCloseButton();

      expect(confirm).toHaveBeenCalledWith("未保存の変更があります。変更を破棄して閉じますか？");
      expect(querySettingsDialog()).not.toBeNull();

      await clickSettingsBackdrop();

      expect(confirm).toHaveBeenCalledTimes(2);
      expect(querySettingsDialog()).not.toBeNull();
    } finally {
      confirm.mockRestore();
    }
  });

  it("discards draft and closes when dirty close confirmation is accepted", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);

    try {
      renderComponent();
      await clickSettingsButton();
      await clickDangerSortCheckbox();
      expect(getDangerSortCheckbox().checked).toBe(true);

      await clickSettingsCloseButton();
      expect(querySettingsDialog()).toBeNull();

      await clickSettingsButton();
      expect(getDangerSortCheckbox().checked).toBe(false);
    } finally {
      confirm.mockRestore();
    }
  });

  it("toggles auto update inside the settings dialog", async () => {
    renderComponent();

    await clickSettingsButton();
    expect(getAutoUpdateButton().textContent).toBe("ON");
    await clickButton("ON");
    expect(getAutoUpdateButton().textContent).toBe("OFF");
    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY)).toBeNull();
    await clickSaveSettingsButton();
    expect(getStoredViewSettings().autoUpdate).toBe(false);
    await clickSettingsButton();
    await clickButton("OFF");
    expect(getAutoUpdateButton().textContent).toBe("ON");
    expect(getStoredViewSettings().autoUpdate).toBe(false);
    await clickSaveSettingsButton();
    expect(getStoredViewSettings().autoUpdate).toBe(true);
  });

  it("saves sort and auto update drafts together without overwriting local settings", async () => {
    renderComponent();

    await clickSettingsButton();
    await clickDangerSortCheckbox();
    await clickAutoUpdateButton();

    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY)).toBeNull();

    await clickSaveSettingsButton();

    const storedSettings = getStoredViewSettings();
    expect(storedSettings.sortByAlert).toBe(true);
    expect(storedSettings.autoUpdate).toBe(false);
  });

  it("closes without confirmation or success message after saving", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);

    try {
      renderComponent(vi.fn(() => Promise.resolve(snapshot)));
      await clickSettingsButton();
      await clickDangerSortCheckbox();
      await clickSaveSettingsButton();

      expect(confirm).not.toHaveBeenCalled();
      expect(querySettingsDialog()).toBeNull();
      expect(getStoredViewSettings().sortByAlert).toBe(true);
      expect(document.body.textContent ?? "").not.toContain("設定を保存しました");

      await clickSettingsButton();
      expect(getSettingsSaveButton().disabled).toBe(true);
    } finally {
      confirm.mockRestore();
    }
  });

  it("does not load while typing world and loads with the update button", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(snapshot));
    renderComponent(loadSnapshot);
    await flushPromises();
    expect(loadSnapshot).toHaveBeenCalledWith("1001");
    loadSnapshot.mockClear();

    act(() => {
      updateInput(getWorldInput(), "37");
    });
    await flushPromises();
    expect(loadSnapshot).not.toHaveBeenCalled();
    expect(getStoredViewSettings().world).toBe("37");

    await clickButton("更新");
    expect(loadSnapshot).toHaveBeenCalledTimes(1);
    expect(loadSnapshot).toHaveBeenCalledWith("1037");
  });

  it("loads with Enter submit from the world input", async () => {
    const loadSnapshot = vi.fn(() => Promise.resolve(snapshot));
    renderComponent(loadSnapshot);

    act(() => {
      updateInput(getWorldInput(), "37");
    });
    await submitStartupForm();

    expect(loadSnapshot).toHaveBeenCalledWith("1037");
  });

  it("places the display guild select just before the monitor list", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await loadWorld37();

    expect(document.querySelector(".guild-select-field .field__label")?.textContent).toBe("表示対象ギルド");
    expect(getGuildSelectOptions()).toEqual(["全拠点表示", "Guild 999999999037 (2)", "Owner Guild (1)"]);

    const guildSelect = document.querySelector(".guild-select-field");
    const castleList = document.querySelector(".castle-list");
    expect(guildSelect?.compareDocumentPosition(castleList as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await act(async () => {
      updateSelect(getGuildSelect(), ownGuildId);
    });

    expect(getStoredViewSettings().selectedGuildId).toBe(ownGuildId);
    expect(document.querySelector(".castle-list--with-owner")).toBeNull();
  });

  it("saves danger sort changes", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await clickSettingsButton();
    await act(async () => {
      getDangerSortCheckbox().click();
    });

    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY)).toBeNull();
    await clickSaveSettingsButton();
    expect(getStoredViewSettings().sortByAlert).toBe(true);
  });

  it("removes monitor explanation messages", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await loadWorld37();

    expect(document.body.textContent).not.toContain("全拠点を表示しています。");
    expect(document.body.textContent).not.toContain("指定ギルドの防衛拠点のみ表示しています。");
  });

  it("keeps IDs, alert text, and battle state text out of the normal list", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await loadWorld37();

    document.querySelectorAll(".castle-list__dev-details").forEach((element) => element.remove());
    const listText = getCastleListText();
    expect(listText).toContain("Owner Guild");
    expect(listText).toContain("Attack Guild");
    expect(listText).not.toContain(ownGuildId);
    expect(listText).not.toContain(attackGuildId);
    expect(listText).not.toContain("安全");
    expect(listText).not.toContain("注意");
    expect(listText).not.toContain("危険");
    expect(listText).not.toContain("最優先");
    expect(listText).not.toContain("通常");
    expect(listText).not.toContain("侵攻中");
    expect(listText).not.toContain("占拠");
  });

  it("renders defense, attack, and KO columns without invasion wording", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await loadWorld37();

    const firstRow = getCastleRows()[0];
    expect(firstRow.querySelector("[data-label='防']")?.textContent).toBe("120");
    expect(firstRow.querySelector("[data-label='攻']")?.textContent).toBe("39");
    expect(firstRow.querySelector("[data-label='侵']")).toBeNull();
    expect(firstRow.querySelector(".castle-list__ko")?.textContent).toBe("50");
    expect(firstRow.querySelector(".castle-list__ko")?.getAttribute("data-label")).toBe("KO");
  });

  it("always shows KO and uses tone classes", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await loadWorld37();

    expect(getCastleRows()[0].querySelector(".castle-list__ko")?.textContent).toBe("50");
    expect(getCastleRows()[0].querySelector(".ko-value--defense")).not.toBeNull();
    expect(getCastleRows()[1].querySelector(".castle-list__ko")?.textContent).toBe("7");
    expect(getCastleRows()[2].querySelector(".castle-list__ko")?.textContent).toBe("0");
    expect(getCastleRows()[2].querySelector(".ko-value--none")).not.toBeNull();
  });

  it("reconnects GuildBattle realtime from the monitoring status icon", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    renderComponent(vi.fn(() => Promise.resolve(snapshot)), () => realtimeClient);

    await loadWorld37();

    const indicator = getConnectionIndicator();
    expect(indicator.getAttribute("aria-label")).toBe("拠点監視を再接続");
    const header = document.querySelector(".snapshot-summary__header");
    expect(header?.children[0]?.textContent).toBe("拠点監視");
    expect(header?.children[1]?.firstElementChild).toBe(indicator);
    expect(indicator.nextElementSibling?.textContent).toBe("接続中");
    expect(realtimeClient.subscriptions).toHaveLength(1);

    await act(async () => {
      indicator.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(realtimeClient.sentUnsubscriptions).toHaveLength(1);
    expect(realtimeClient.subscriptions).toHaveLength(2);
    expect(querySettingsDialog()).toBeNull();
  });

  it("treats undeclared low-defense castles as safe", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await loadWorld37();

    expect(getCastleRows()[1].className).toContain("castle-list__row--safe");
  });

  it("filters by current owner guild after ownership changes", async () => {
    const realtimeClient = new MockGvgRealtimeClient();
    renderComponent(vi.fn(() => Promise.resolve(snapshot)), () => realtimeClient);

    await loadWorld37();
    await act(async () => {
      updateSelect(getGuildSelect(), ownGuildId);
    });
    expect(getRenderedCastleLabels()).toEqual(["ブラッセル"]);

    await act(async () => {
      realtimeClient.emitPayload(createCastleStatusBytes({ castleId: 3, guildId: 438130839, defenseCount: 30 }));
    });

    expect(getRenderedCastleLabels()).toEqual(["ブラッセル", "モダーヴ"]);
  });

  it("keeps threshold settings and validation in the dialog", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await clickSettingsButton();
    expect(getThresholdInputs().map((input) => input.value)).toEqual(["30", "15", "10"]);

    act(() => {
      updateInput(getThresholdInputs()[1], "30");
    });

    expect(getSettingsDialog().textContent ?? "").not.toContain("注意 > 危険 > 最優先");
    expect(getThresholdInputs()[1].value).toBe("30");

    await blurThresholdInput(1);

    expect(getThresholdInputs()[1].value).toBe("15");
  });

  it("saves threshold changes", async () => {
    renderComponent(vi.fn(() => Promise.resolve(snapshot)));

    await clickSettingsButton();
    act(() => {
      updateInput(getThresholdInputs()[0], "40");
    });
    expect(window.localStorage.getItem(GUILD_BATTLE_ALERT_THRESHOLDS_STORAGE_KEY) ?? "").not.toContain(
      '"warningDefenseCount":40'
    );
    await commitThresholdInputWithKey(0, "Enter");

    expect(window.localStorage.getItem(GUILD_BATTLE_ALERT_THRESHOLDS_STORAGE_KEY)).toBeNull();
    await clickSaveSettingsButton();
    expect(window.localStorage.getItem(GUILD_BATTLE_ALERT_THRESHOLDS_STORAGE_KEY)).toContain(
      '"warningDefenseCount":40'
    );
    expect(window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY) ?? "").not.toContain(
      "warningDefenseCount"
    );
  });
});

function renderComponent(
  loadSnapshot: typeof loadLocalGvgSnapshot = vi.fn(() => Promise.resolve(snapshot)),
  createRealtimeClient: () => GvgRealtimeClient = () => new MockGvgRealtimeClient(),
  loadGrandBattleParticipants: typeof loadGrandBattleParticipantGuilds = vi.fn(() =>
    Promise.resolve(grandBattleParticipants)
  ),
  loadGrandBattleLatestSnapshot: typeof loadGrandBattleSnapshot = vi.fn(() =>
    Promise.resolve(grandBattleSnapshot)
  ),
  notificationSettings?: ReactNode,
  pathname: string = "/",
  ownedGuildProfilePersistence?: OwnedGuildProfilePersistence,
  sharedGuild?: SharedGuildContext | null,
  koMonitor?: KoMonitorTestProps
) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);

  const renderTree = ({
    nextLoadGrandBattleLatestSnapshot = loadGrandBattleLatestSnapshot,
    nextSharedGuild = sharedGuild
  }: {
    readonly nextLoadGrandBattleLatestSnapshot?: typeof loadGrandBattleSnapshot;
    readonly nextSharedGuild?: SharedGuildContext | null;
  } = {}) => (
    <AppModeProvider pathname={pathname}>
      <GuildBattlePlaceholder
        loadSnapshot={loadSnapshot}
        loadGrandBattleParticipants={loadGrandBattleParticipants}
        loadGrandBattleLatestSnapshot={nextLoadGrandBattleLatestSnapshot}
        loadKoObserverRunMeta={koMonitor?.loadKoObserverRunMeta}
        loadKoGuildKoTotals={koMonitor?.loadKoGuildKoTotals}
        subscribeKoGuildKoTotals={koMonitor?.subscribeKoGuildKoTotals}
        koMonitorNow={koMonitor?.koMonitorNow}
        createRealtimeClient={createRealtimeClient}
        notificationSettings={notificationSettings}
        ownedGuildProfilePersistence={ownedGuildProfilePersistence}
        sharedGuild={nextSharedGuild}
      />
    </AppModeProvider>
  );

  act(() => {
    root?.render(renderTree());
  });

  return {
    rerender: async (overrides: {
      readonly nextLoadGrandBattleLatestSnapshot?: typeof loadGrandBattleSnapshot;
      readonly nextSharedGuild?: SharedGuildContext | null;
    } = {}) => {
      await act(async () => {
        root?.render(renderTree(overrides));
        await flushPromises();
      });
    }
  };
}

function renderComponentWithDefaultRealtimeClient(loadSnapshot: typeof loadLocalGvgSnapshot) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);

  act(() => {
    root?.render(
      <AppModeProvider pathname="/">
        <GuildBattlePlaceholder loadSnapshot={loadSnapshot} />
      </AppModeProvider>
    );
  });
}

function renderGrandBattleComponent(
  createRealtimeClient: () => GvgRealtimeClient = () => new MockGvgRealtimeClient(),
  loadGrandBattleParticipants: typeof loadGrandBattleParticipantGuilds = vi.fn(() =>
    Promise.resolve(grandBattleParticipants)
  ),
  loadGrandBattleLatestSnapshot: typeof loadGrandBattleSnapshot = vi.fn(() =>
    Promise.resolve(grandBattleSnapshot)
  ),
  notificationSettings?: ReactNode,
  pathname: string = "/",
  ownedGuildProfilePersistence?: OwnedGuildProfilePersistence,
  sharedGuild?: SharedGuildContext | null,
  koMonitor?: KoMonitorTestProps
) {
  return renderComponent(
    vi.fn(() => Promise.resolve(grandBattleDetectionSnapshot)),
    createRealtimeClient,
    loadGrandBattleParticipants,
    loadGrandBattleLatestSnapshot,
    notificationSettings,
    pathname,
    ownedGuildProfilePersistence,
    sharedGuild,
    koMonitor
  );
}

function createSharedGuild(mode: "admin" | "guest"): SharedGuildContext {
  return {
    mode,
    guildId: ownGuildId,
    world: 37,
    guildName: "Owner Guild"
  };
}

function createOwnedGuildPersistence(
  profile: OwnedGuildProfilePersistence["profile"] = null
): OwnedGuildProfilePersistence {
  return {
    error: null,
    isLoading: false,
    isSignedIn: true,
    profile,
    onChange: vi.fn()
  };
}

function createKoMonitorProps(
  overrides: Partial<KoMonitorTestProps> = {}
): Required<KoMonitorTestProps> {
  return {
    loadKoObserverRunMeta: vi.fn(() =>
      Promise.resolve({ lastStartedAt: new Date(2026, 4, 27, 20, 40, 0) })
    ),
    loadKoGuildKoTotals: vi.fn(() => Promise.resolve(koGuildKoTotals)),
    subscribeKoGuildKoTotals: vi.fn((onRows) => {
      onRows(koGuildKoTotals);
      return () => {};
    }),
    koMonitorNow: () => new Date(2026, 4, 27, 20, 44, 0),
    ...overrides
  };
}

async function loadWorld37() {
  act(() => {
    updateInput(getWorldInput(), "37");
  });
  await clickButton("更新");
}

async function clickSettingsButton() {
  const button = document.querySelector<HTMLButtonElement>("[aria-label='設定を開く']");

  if (!button) {
    throw new Error("settings button was not found");
  }

  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function getSettingsButton() {
  const button = document.querySelector<HTMLButtonElement>(".settings-button");

  if (!button) {
    throw new Error("settings button was not found");
  }

  return button;
}

function getAppShell() {
  const appShell = document.querySelector<HTMLElement>(".app-shell");

  if (!appShell) {
    throw new Error("app shell was not found");
  }

  return appShell;
}

function getGrandBattleServerInput() {
  const field = Array.from(document.querySelectorAll<HTMLLabelElement>(".grand-battle-setup .field")).find(
    (candidate) => candidate.querySelector(".field__label")?.textContent === "サーバー"
  );
  const input = field?.querySelector<HTMLInputElement>("input");

  if (!input) {
    throw new Error("GrandBattle server input was not found");
  }

  return input;
}

function getGrandBattleClassTab(label: "グランドマスター" | "エキスパート" | "エリート") {
  const tab = Array.from(document.querySelectorAll<HTMLButtonElement>(".grand-battle-pages__tab")).find(
    (candidate) => candidate.textContent === label
  );

  if (!tab) {
    throw new Error(`GrandBattle class tab was not found: ${label}`);
  }

  return tab;
}

function getGrandBattleBlockCard(label: "A" | "B" | "C" | "D") {
  const card = Array.from(document.querySelectorAll<HTMLButtonElement>(".grand-battle-block-card")).find(
    (candidate) => candidate.querySelector(".grand-battle-block-card__title")?.textContent === `ブロック ${label}`
  );

  if (!card) {
    throw new Error(`GrandBattle block card was not found: ${label}`);
  }

  return card;
}

function getGrandBattleWorldInput() {
  const field = Array.from(document.querySelectorAll<HTMLLabelElement>(".grand-battle-setup .field")).find(
    (candidate) => candidate.querySelector(".field__label")?.textContent === "ワールド"
  );
  const input = field?.querySelector<HTMLInputElement>("input");

  if (!input) {
    throw new Error("GrandBattle world input was not found");
  }

  return input;
}

function getGrandBattleUpdateButton() {
  const button = document.querySelector<HTMLButtonElement>(".grand-battle-setup__apply");

  if (!button) {
    throw new Error("GrandBattle update button was not found");
  }

  return button;
}

function getGuildBattleUpdateButton() {
  const button = document.querySelector<HTMLButtonElement>(".startup-panel .load-form__button");

  if (!button) {
    throw new Error("GuildBattle update button was not found");
  }

  return button;
}

function getGrandBattleParticipantNames() {
  return Array.from(
    document.querySelectorAll<HTMLElement>(".grand-battle-block-card--selected .grand-battle-block-card__guild")
  ).map((candidate) => candidate.textContent ?? "");
}

function getKoVictimSummary() {
  const summary = document.querySelector<HTMLElement>(".ko-victim-summary");

  if (!summary) {
    throw new Error("KO victim summary was not found");
  }

  return summary;
}

function getKoVictimRows() {
  return Array.from(document.querySelectorAll<HTMLElement>(".ko-victim-summary__row"));
}

async function commitGrandBattleWorldWithKey(key: "Enter" | "Tab") {
  await act(async () => {
    getGrandBattleWorldInput().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function clickGrandBattleUpdateButton() {
  await act(async () => {
    getGrandBattleUpdateButton().dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function clickButton(label: string) {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
    (candidate) => candidate.textContent === label
  );

  if (!button) {
    throw new Error(`button was not found: ${label}`);
  }

  await act(async () => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function clickAutoUpdateButton() {
  await act(async () => {
    getAutoUpdateButton().click();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function clickDangerSortCheckbox() {
  await act(async () => {
    getDangerSortCheckbox().click();
    await Promise.resolve();
  });
}

async function clickSaveSettingsButton() {
  const button = getSettingsSaveButton();

  await act(async () => {
    button.click();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function getSettingsSaveButton() {
  const button = getSettingsDialog().querySelector<HTMLButtonElement>(".settings-dialog__actions button");

  if (!button) {
    throw new Error("settings save button was not found");
  }

  return button;
}

async function clickSettingsCloseButton() {
  const button = getSettingsDialog().querySelector<HTMLButtonElement>(".settings-dialog__close");

  if (!button) {
    throw new Error("settings close button was not found");
  }

  await act(async () => {
    button.click();
    await Promise.resolve();
  });
}

async function clickSettingsBackdrop() {
  const backdrop = document.querySelector<HTMLElement>(".settings-dialog-backdrop");

  if (!backdrop) {
    throw new Error("settings backdrop was not found");
  }

  await act(async () => {
    backdrop.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await Promise.resolve();
  });
}

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
  });
}

function getWorldInput() {
  const input = document.querySelector<HTMLInputElement>(".field__input--world");

  if (!input) {
    throw new Error("world input was not found");
  }

  return input;
}

async function submitStartupForm() {
  const form = document.querySelector<HTMLFormElement>(".startup-panel");

  if (!form) {
    throw new Error("startup form was not found");
  }

  await act(async () => {
    form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

function getConnectionIndicator() {
  const indicator = document.querySelector<HTMLButtonElement>(".snapshot-summary__header .connection-indicator__button");

  if (!indicator) {
    throw new Error("connection indicator was not found");
  }

  return indicator;
}

function getSettingsDialog() {
  const dialog = document.querySelector<HTMLElement>("[role='dialog']");

  if (!dialog) {
    throw new Error("settings dialog was not found");
  }

  return dialog;
}

function querySettingsDialog() {
  return document.querySelector<HTMLElement>("[role='dialog']");
}

function getOwnedGuildSettings() {
  const settings = getSettingsDialog().querySelector<HTMLDetailsElement>(".owned-guild-settings");

  if (!settings) {
    throw new Error("owned guild settings were not found");
  }

  return settings;
}

function getOwnedGuildWorldInput() {
  const input = getOwnedGuildSettings().querySelector<HTMLInputElement>("input");

  if (!input) {
    throw new Error("owned guild world input was not found");
  }

  return input;
}

async function blurOwnedGuildWorldInput() {
  await act(async () => {
    getOwnedGuildWorldInput().dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

function getGuildSelect() {
  const select = document.querySelector<HTMLSelectElement>(".guild-select-field select");

  if (!select) {
    throw new Error("guild select was not found");
  }

  return select;
}

function getGuildSelectOptions() {
  return Array.from(getGuildSelect().options).map((option) => option.textContent ?? "");
}

function getThresholdInputs() {
  const inputs = Array.from(getSettingsDialog().querySelectorAll<HTMLInputElement>("input[type='number']"));

  if (inputs.length !== 3) {
    throw new Error("expected three threshold inputs");
  }

  return inputs;
}

async function blurThresholdInput(index: number) {
  await act(async () => {
    getThresholdInputs()[index].dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await Promise.resolve();
  });
}

async function commitThresholdInputWithKey(index: number, key: "Enter" | "Tab") {
  await act(async () => {
    const input = getThresholdInputs()[index];
    input.focus();
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    await Promise.resolve();
  });
}

function getAutoUpdateButton() {
  const button = getSettingsDialog().querySelector<HTMLButtonElement>(".auto-update-toggle");

  if (!button) {
    throw new Error("auto update toggle button was not found");
  }

  return button;
}

function getDangerSortCheckbox() {
  const checkbox = getSettingsDialog().querySelector<HTMLInputElement>(".sort-toggle input[type='checkbox']");

  if (!checkbox) {
    throw new Error("danger sort checkbox was not found");
  }

  return checkbox;
}

function getRenderedCastleLabels() {
  return getCastleRows().map((row) => row.querySelector(".castle-list__castle strong")?.textContent?.trim() ?? "");
}

function getCastleRows() {
  return Array.from(document.querySelectorAll<HTMLDivElement>(".castle-list__row"));
}

function getCastleListText() {
  return document.querySelector(".castle-list")?.textContent ?? "";
}

function getStoredViewSettings() {
  const storedValue = window.localStorage.getItem(GUILD_BATTLE_VIEW_SETTINGS_STORAGE_KEY);

  if (storedValue === null) {
    throw new Error("view settings were not saved");
  }

  return JSON.parse(storedValue) as {
    readonly world: string;
    readonly selectedGuildId: string;
    readonly sortByAlert: boolean;
    readonly autoUpdate: boolean;
  };
}

function updateInput(input: HTMLInputElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  valueSetter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function updateSelect(select: HTMLSelectElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  valueSetter?.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function createDeferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, resolve, reject };
}

function createCastleStatusBytes({
  castleId,
  guildId,
  attackerGuildId = 0,
  defenseCount,
  attackCount = 0,
  rawState = 0,
  lastWinPartyKnockOutCount = 0
}: {
  readonly castleId: number;
  readonly guildId: number;
  readonly attackerGuildId?: number;
  readonly defenseCount: number;
  readonly attackCount?: number;
  readonly rawState?: number;
  readonly lastWinPartyKnockOutCount?: number;
}): number[] {
  return [
    ...writeUint32(
      buildGvgStreamId({
        castleId,
        block: 0,
        worldGroupId: 0,
        gvgClass: 0,
        worldId: 1037
      })
    ),
    ...writeUint32(guildId),
    ...writeUint32(attackerGuildId),
    ...writeUint32(0),
    ...writeUint16(defenseCount),
    ...writeUint16(attackCount),
    rawState,
    0,
    ...writeUint16(lastWinPartyKnockOutCount)
  ];
}

function createGrandBattleCastleStatusBytes({
  castleId,
  guildId,
  attackerGuildId = 0,
  defenseCount,
  attackCount = 0,
  rawState = 0,
  lastWinPartyKnockOutCount = 0
}: {
  readonly castleId: number;
  readonly guildId: number;
  readonly attackerGuildId?: number;
  readonly defenseCount: number;
  readonly attackCount?: number;
  readonly rawState?: number;
  readonly lastWinPartyKnockOutCount?: number;
}): number[] {
  return [
    ...writeUint32(
      buildGvgStreamId({
        castleId,
        block: 0,
        worldGroupId: 12,
        gvgClass: 3,
        worldId: 0
      })
    ),
    ...writeUint32(guildId),
    ...writeUint32(attackerGuildId),
    ...writeUint32(0),
    ...writeUint16(defenseCount),
    ...writeUint16(attackCount),
    rawState,
    0,
    ...writeUint16(lastWinPartyKnockOutCount)
  ];
}

function writeUint32(value: number): number[] {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);

  return [...bytes];
}

function writeUint16(value: number): number[] {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);

  return [...bytes];
}
