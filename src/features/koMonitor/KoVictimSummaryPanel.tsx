import { useEffect, useRef } from "react";
import { BattleMonitorConnectionControl } from "../battleMonitor/components";
import type { KoGuildKoTotal, KoMonitorLoadState } from "./types";
import { useKoReconnect, type KoReconnectBattleType, type KoReconnectScope } from "./useKoReconnect";

export function KoVictimSummaryPanel({ state, reconnectScope, battleType = "guildBattle", onReconnected }: {
  readonly state: KoMonitorLoadState;
  readonly reconnectScope?: KoReconnectScope;
  readonly battleType?: KoReconnectBattleType;
  readonly onReconnected?: () => void;
}) {
  const reconnect = useKoReconnect(reconnectScope, battleType, onReconnected);
  const retained = useRef<{ battleSessionId: string; rows: readonly KoGuildKoTotal[] } | null>(null);
  const battleSessionId = state.status === "success" || state.status === "error" ? state.battleSessionId : undefined;
  useEffect(() => {
    if (battleSessionId && retained.current?.battleSessionId !== battleSessionId) retained.current = null;
    if (!reconnect.waiting && state.status === "success" && battleSessionId && state.rows.length > 0) {
      retained.current = { battleSessionId, rows: state.rows };
    }
  }, [battleSessionId, reconnect.waiting, state]);

  if (state.status === "idle" && !reconnectScope) {
    return null;
  }

  const held = retained.current;
  const retaining = reconnectScope !== undefined && held !== null && held.battleSessionId === reconnect.retentionSessionId &&
    (battleSessionId === undefined || battleSessionId === held.battleSessionId) &&
    (reconnect.waiting || state.status !== "success" || state.rows.length === 0);
  const rows = retaining ? held.rows : state.status === "success" || state.status === "error" ? state.rows : [];
  const shouldMaskValues = state.status === "error" && !retaining;
  const tone = reconnect.label === "接続中" ? "connected" : reconnect.label === "再接続中" ? "reconnecting" :
    reconnect.label === "切断" ? "disconnected" : "disabled";

  return (
    <section className="ko-victim-summary" aria-labelledby="ko-victim-summary-title">
      <div className="ko-victim-summary__header-actions">
        <h2 className="ko-victim-summary__title" id="ko-victim-summary-title">被KO（推定）</h2>
        {reconnectScope ? (
          <BattleMonitorConnectionControl
            label={reconnect.label ?? "状態未確認"}
            tone={tone}
            actionLabel="KO監視を再接続"
            title={reconnect.available ? "KO監視を再接続" : "現在はKO監視を再接続できません"}
            disabled={reconnect.disabled}
            onReconnect={() => { void reconnect.request(); }}
          />
        ) : null}
      </div>
      {reconnect.operationError && !reconnect.waiting ? (
        <p className="status-message status-message--error ko-victim-summary__message" role="alert">
          KO監視の再接続を確認できませんでした。
        </p>
      ) : null}
      {state.status === "loading" ? (
        <p className="status-message ko-victim-summary__message" aria-live="polite">
          被KOデータを取得中です。
        </p>
      ) : null}
      {state.status === "error" ? (
        <p className="status-message status-message--error ko-victim-summary__message" role="alert">
          KO集計データを取得できませんでした。
        </p>
      ) : null}
      {state.status === "success" && !state.isObserverStarted ? (
        <p className="status-message ko-victim-summary__message">
          KO監視ツールは未起動です。前回集計データを表示しています。
        </p>
      ) : null}
      {state.status === "success" && state.isObserverStarted && rows.length === 0 ? (
        <p className="status-message ko-victim-summary__message">被KOデータがありません。</p>
      ) : null}
      {rows.length > 0 ? (
        <div className="ko-victim-summary__table" aria-label="被KO一覧">
          <div className="ko-victim-summary__header">
            <span>ギルド</span>
            <span>被KO（推定）</span>
          </div>
          {rows.map((row) => (
            <div className="ko-victim-summary__row" key={row.guildId}>
              <span className="ko-victim-summary__guild" data-label="ギルド">
                {row.guildName}
              </span>
              <span className="ko-victim-summary__count" data-label="被KO（推定）">
                {shouldMaskValues || row.totalVictimKoCount === null ? "-" : row.totalVictimKoCount}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
