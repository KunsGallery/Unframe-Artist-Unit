import { createHash } from "node:crypto";

type Cell = string | number | Date;
type Data = Record<string, Cell>;
export type CreditSnapshot = { data: Data; updateTime: string };
export type CreditChange = { path: string; before: CreditSnapshot | null; data: Data; merge?: boolean; timestamp?: string };
export interface CreditExecutionStore {
  read(path: string): Promise<CreditSnapshot | null>;
  commit(changes: CreditChange[]): Promise<boolean>;
}
export type CreditLimits = { account: number; total: number; alert: number };
export type CreditWork = { uid: string; requestId: string; tool: string; values: Record<string, string>; cost: number; reason: string };
type Failure = "failed" | "refusal" | "balance" | "expired";
type EndCode = Failure | "pending" | "busy" | "request_mismatch" | "result_expired" | "account_limit" | "global_limit";
export type CreditOutcome = { kind: "success"; text: string; balance: number; cost: number } |
  { kind: "error"; code: EndCode; balance?: number; cost?: number };
export type CreditGeneration = { text: string | null };
type Callback = (event: { day: string; count: number; cap: number; threshold: number }) => void;
type Options = { store: CreditExecutionStore; limits: CreditLimits; now?: () => number; onThreshold?: Callback;
  onFailure?: (stage: "reservation" | "generation" | "settlement") => void };
const leaseMs = 90_000;
const replayMs = 24 * 60 * 60 * 1000;
// Keep 24 hours of retry metadata/result; request collections require an expiresAt TTL policy in production.
const dated = (now: number, duration = replayMs) => new Date(now + duration);
const maxAttempts = 4;
const hash = (input: string) => createHash("sha256").update(input).digest("hex");
const err = (code: EndCode, extra = {}): CreditOutcome => ({ kind: "error", code, ...extra });
const signedCount = (value?: Cell) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
const validTimestamp = (value?: Cell) => value instanceof Date && Number.isFinite(value.getTime()) ? value.getTime() : 0;

export function validCreditRequestId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

export function creditLimits(env: NodeJS.ProcessEnv): CreditLimits | null {
  function number(input: string | undefined, fallback: number) {
    if (input === undefined) return fallback;
    const parsed = /^[1-9]\d{0,4}$/.test(input) ? Number(input) : 0;
    return Number.isSafeInteger(parsed) ? parsed : 0;
  }
  const total = number(env.CREDITS_DAILY_GLOBAL_ATTEMPTS, 80);
  const account = number(env.CREDITS_DAILY_ACCOUNT_ATTEMPTS, 10);
  const alert = number(env.CREDITS_DAILY_ALERT_ATTEMPTS, Math.max(1, Math.ceil(total * .8)));
  return account && total && alert && account <= total && alert <= total ? { account, total, alert } : null;
}

export function makeCreditExecutor({ store, limits, now = Date.now, onThreshold, onFailure }: Options) {
  return async function execute(input: CreditWork, generate: () => Promise<CreditGeneration>): Promise<CreditOutcome> {
    const accountId = hash(input.uid), entry = hash(input.uid + "\0" + input.requestId);
    const digest = hash(JSON.stringify([input.tool, Object.entries(input.values).sort(([a], [b]) => a.localeCompare(b))]));
    const requests = "credit_execution_requests/" + entry;
    const accounts = "credit_execution_accounts/" + accountId;
    const wallet = "credit_wallets/" + input.uid;
    const ledger = "credit_ledger/" + entry;
    const start = now();
    const day = new Date(start).toISOString().slice(0, 10);
    const global = "credit_execution_daily/" + day;
    const accountRecent = (document: CreditSnapshot | null, clock: number) => validTimestamp(document?.data.heldUntil) > clock;
    const readPast = (request: CreditSnapshot): CreditOutcome => {
      const { data } = request;
      if (data.digest !== digest) return err("request_mismatch");
      if (data.state === "success") {
        if (validTimestamp(data.expiresAt) <= now()) return err("result_expired");
        if (typeof data.text !== "string" || typeof data.balance !== "number" || typeof data.cost !== "number") return err("pending");
        return { kind: "success", text: data.text, balance: data.balance, cost: data.cost };
      }
      if (data.state === "failed") {
        const code = data.failure;
        return err(code === "refusal" || code === "balance" || code === "expired" ? code : "failed");
      }
      return err(validTimestamp(data.heldUntil) > now() ? "pending" : "expired");
    };

    let admitted = false;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const [existing, charged, currentAccount, currentGlobal, currentWallet] = await Promise.all([
          store.read(requests), store.read(ledger), store.read(accounts), store.read(global), store.read(wallet),
        ]);
        if (existing) return readPast(existing);
        // The permanent paid ledger also prevents a charge after TTL removes the replay record.
        if (charged) return err("result_expired");
        const balance = signedCount(currentWallet?.data.balance);
        if (balance < input.cost) return err("balance", { balance, cost: input.cost });
        const clock = now();
        if (accountRecent(currentAccount, clock) || (currentWallet?.data.lockedAt instanceof Date && validTimestamp(currentWallet.data.lockedAt) + leaseMs > clock)) return err("busy");
        const accountCount = currentAccount?.data.day === day ? signedCount(currentAccount.data.count) : 0;
        const globalCount = signedCount(currentGlobal?.data.count);
        if (accountCount >= limits.account) return err("account_limit");
        if (globalCount >= limits.total) return err("global_limit");
        const heldUntil = dated(clock, leaseMs);
        const changes: CreditChange[] = [
          { path: requests, before: null, data: { state: "pending", digest, heldUntil, expiresAt: dated(clock) } },
          { path: accounts, before: currentAccount, data: { day, count: accountCount + 1, entry, heldUntil, expiresAt: dated(clock, 2 * replayMs) } },
          { path: global, before: currentGlobal, data: { count: globalCount + 1, expiresAt: dated(clock, 2 * replayMs) } },
        ];
        if (!await store.commit(changes)) continue;
        admitted = true;
        if (globalCount + 1 === limits.alert) {
          try { onThreshold?.({ day, count: globalCount + 1, cap: limits.total, threshold: limits.alert }); } catch {}
        }
        break;
      } catch {
        onFailure?.("reservation");
        // An acknowledgement may have been lost. Never call the provider without a certain reservation.
        return err("pending");
      }
    }
    if (!admitted) return err("pending");

    let result: string | null = null, failure: Failure = "refusal";
    try { result = (await generate()).text?.trim().slice(0, 16_000) || null; }
    catch { failure = "failed"; onFailure?.("generation"); }

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const [request, account, money] = await Promise.all([store.read(requests), store.read(accounts), store.read(wallet)]);
        if (!request) return err("pending");
        if (request.data.state !== "pending") return readPast(request);
        const clock = now();
        // Never settle against a superseding lease or for a process that outlived its reservation.
        if (account?.data.entry !== entry || !accountRecent(account, clock) || validTimestamp(request.data.heldUntil) <= clock) return err("expired");
        const balance = signedCount(money?.data.balance);
        if (result && balance < input.cost) { result = null; failure = "balance"; }
        const changes: CreditChange[] = [
          { path: requests, before: request, data: result
            ? { state: "success", digest, text: result, balance: balance - input.cost, cost: input.cost, expiresAt: dated(clock) }
            : { state: "failed", digest, failure, expiresAt: dated(clock) } },
          { path: accounts, before: account, data: { day: account.data.day, count: account.data.count, expiresAt: dated(clock, 2 * replayMs) } },
        ];
        if (result) changes.push(
          { path: wallet, before: money, merge: true, data: { balance: balance - input.cost, lastEntry: entry }, timestamp: "updatedAt" },
          { path: ledger, before: null, data: { uid: input.uid, delta: -input.cost, reason: input.reason, chars: Object.values(input.values).reduce((total, item) => total + item.length, 0) }, timestamp: "createdAt" },
        );
        if (!await store.commit(changes)) continue;
        return result ? { kind: "success", text: result, balance: balance - input.cost, cost: input.cost } : err(failure, failure === "balance" ? { balance, cost: input.cost } : {});
      } catch {
        onFailure?.("settlement");
        // Reading again handles a successful debit whose response was interrupted; the CAS never re-debits.
      }
    }
    return err("pending");
  };
}
