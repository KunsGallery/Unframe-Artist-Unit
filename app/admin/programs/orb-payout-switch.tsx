"use client";

import type { User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";
import type { PayoutState } from "../../orb-payout/model";

type T = (ko: string, en: string) => string;

/** Super admins switch automatic Orbs on or off here. No password or key is shown or asked for. */
export function OrbPayoutSwitch({ user, t }: { user: User; t: T }) {
  const [state, setState] = useState<PayoutState | "checking" | "failed">("checking");
  const [busy, setBusy] = useState(false);
  const ask = useCallback(async (action: "status" | "start" | "stop") => {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/orb-payout", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ action }) });
      if (!response.ok) throw new Error(String(response.status));
      setState((await response.json() as { state: PayoutState }).state);
    } catch { setState("failed"); }
    setBusy(false);
  }, [user]);
  useEffect(() => { void ask("status"); }, [ask]);

  const words: Record<typeof state, string> = {
    checking: t("자동 지급을 확인하는 중…", "Checking automatic payment…"),
    failed: t("자동 지급 상태를 확인하지 못했어요.", "Automatic payment could not be checked."),
    unavailable: t("자동 지급에 쓰는 서버 값이 없어서 켤 수 없어요. 아래 명단에서 직접 지급해 주세요.", "A server value is missing, so automatic payment can't be switched on. Use the list below."),
    off: t("자동 지급이 꺼져 있어요.", "Automatic payment is off."),
    old: t("전에 켠 지급 계정이 남아 있어 지금은 지급되지 않아요. 다시 켜거나 꺼 주세요.", "An earlier payout account is still registered and can't pay. Switch it on again or off."),
    rules: t("켰지만, 새 보안 규칙이 아직 배포되지 않아 지급되지 않아요.", "Switched on, but it can't pay until the new security rules are deployed."),
    on: t("자동 지급이 켜져 있어요.", "Automatic payment is on."),
  };
  return <p className="start-note" role="status">{words[state]}{" "}
    {(state === "off" || state === "old") && <button type="button" className="button button-blue" disabled={busy} onClick={() => void ask("start")}>{busy ? t("켜는 중…", "Switching on…") : t("자동 지급 켜기", "Switch on")}</button>}
    {(state === "failed" || state === "rules") && <button type="button" className="text-button" disabled={busy} onClick={() => void ask("status")}>{t("다시 확인하기", "Check again")}</button>}{" "}
    {(state === "on" || state === "rules" || state === "old" || state === "unavailable") && <button type="button" className="text-button" disabled={busy} onClick={() => void ask("stop")}>{t("끄기", "Switch off")}</button>}
  </p>;
}
