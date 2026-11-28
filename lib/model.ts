// Launch Radar model (radar-2): one sealed DefiLlama snapshot in, one ranked board out.
//
// THE TOKENLESS RULE (who gets ranked at all)
// A protocol is ranked only when the snapshot itself says it is still pre-token and it is
// not a derivative of something that already trades:
//   - pre-token: mcap_usd, gecko_id and symbol are all null (the record carries no token);
//   - not a derivative: category is not Bridge, Canonical Bridge, Liquid Staking, Liquid
//     Restaking, Restaked BTC or CEX; the name carries no whole word wrapped, staked or
//     staking, does not end in a version marker (V2, v2, 2.0, ...) and does not begin
//     with an exchange name (Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex,
//     Gemini). A wrapped or staked product of a traded token is not a launch candidate:
//     its value already trades under the parent token.
// The snapshot's watchlist (TVL at or above the floor, kept by the house's own rule) is
// always covered in full. Below the floor the radar takes EVERY protocol that passes the
// same rule, not a top-N slice, so the board is the whole defensible pre-token universe
// the snapshot supports. Protocols whose token already trades are never ranked; the
// largest of them are listed separately with the market's own cap, not a model number.
//
// THE VALUE MODEL (what a launch would be worth if the record stayed as it is)
//   peerMultiple(category) = median mcap/TVL of the category's tokenized protocols in
//     this snapshot, each ratio winsorized to [0.01, 2.0], shrunk toward the global
//     median with weight 4 (multiple = (n * categoryMedian + 4 * globalMedian) /
//     (n + 4)), then clamped to [0.04, 1.20]. A category with no tokenized peer uses
//     the global median. Shrinkage keeps a one-peer category (one curator peer prints
//     2.98x raw) from pricing every protocol in it off a single observation.
//   growthMult   = 1 + clamp(change_7d, -60, 120) / 100 * 0.5
//   maturityMult = 0.6 + min(age_days, 1095) / 1095 * 0.4   (unknown age: 365 days)
//   implied      = max(1, round(tvl_usd * peerMultiple * growthMult * maturityMult))
// The snapshot carries no fees, revenue or FDV field, so the model prices off TVL and
// the market's own mcap/TVL pricing of comparable live protocols, and says so. No
// protocol name is ever special-cased: one function scores every row, and the page
// recomputes each row from the same inputs so board and dashboard cannot drift apart.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated in the dashboard so a reader can re-derive any row. */
export interface ModelConstants {
  shrink_weight: number;
  ratio_floor: number;
  ratio_cap: number;
  multiple_floor: number;
  multiple_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  shrink_weight: 4,
  ratio_floor: 0.01,
  ratio_cap: 2.0,
  multiple_floor: 0.04,
  multiple_cap: 1.2,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the dashboard's Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One category's peer evidence: how many tokenized peers priced it, and at what multiple. */
export interface PeerStat {
  category: string;
  peers: number;
  raw_median: number | null;
  multiple: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    peer_multiple: number;
    peer_count: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm: { effort: string; capital_usd: number; est_cost_usd: number; hold_days: number };
  farm_steps: string[];
}

/** The dashboard's view of one row: the board row's figures plus its farm plan verbatim. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  peer_multiple: number;
  peer_count: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  effort: string;
  capital_usd: number;
  est_cost_usd: number;
  hold_days: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so it is shown with the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  symbol: string | null;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  global_median: number;
  peer_table: PeerStat[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  excluded_derivatives: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether the snapshot's record carries no token for this protocol. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const DERIVATIVE_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol is a wrapped, staked, bridged or exchange product of a token that already trades. */
export function isDerivative(p: SnapshotProtocol): boolean {
  if (p.category !== null && DERIVATIVE_CATEGORIES.has(p.category)) return true;
  if (VERSIONED.test(p.name)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  return EXCHANGE_PREFIX.some((x) => p.name.startsWith(x));
}

/** Whether a protocol may be ranked: pre-token on the record, and not a derivative. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isDerivative(p);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * The peer-pricing table: for every category, the winsorized median mcap/TVL of its
 * tokenized protocols, shrunk toward the global median. Computed from the snapshot
 * alone, so a future snapshot re-prices every category with no code change.
 */
export function peerTable(snapshot: Snapshot, model: ModelConstants = MODEL): { table: Map<string, PeerStat>; globalMedian: number } {
  const winsor = (p: SnapshotProtocol): number => clamp(p.mcap_usd! / p.tvl_usd, model.ratio_floor, model.ratio_cap);
  const tokenized = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const globalMedian = tokenized.length > 0 ? median(tokenized.map(winsor)) : 0.2;
  const byCategory = new Map<string, number[]>();
  for (const p of tokenized) {
    const key = p.category ?? 'Other';
    const list = byCategory.get(key) ?? [];
    list.push(winsor(p));
    byCategory.set(key, list);
  }
  const table = new Map<string, PeerStat>();
  const categories = new Set<string>([...byCategory.keys(), ...snapshot.protocols.map((p) => p.category ?? 'Other')]);
  for (const category of categories) {
    const ratios = byCategory.get(category) ?? [];
    const raw = ratios.length > 0 ? median(ratios) : null;
    const shrunk = raw === null ? globalMedian : (ratios.length * raw + model.shrink_weight * globalMedian) / (ratios.length + model.shrink_weight);
    table.set(category, { category, peers: ratios.length, raw_median: raw === null ? null : round4(raw), multiple: round4(clamp(shrunk, model.multiple_floor, model.multiple_cap)) });
  }
  return { table, globalMedian: round4(globalMedian) };
}

/** The multipliers and implied value one protocol gets under `model` and its category's peer multiple. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  peer: PeerStat,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const growthPct = clamp(finite(protocol.change_7d, 0), model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (clamp(ageForModel, 0, model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * peer.multiple * growthMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age };
}

function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest implied value first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Below the floor: every protocol that passes the same tokenless rule. No top-N cut,
  // so nothing defensible is silently dropped and nothing derivative sneaks in.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && p.tvl_usd < snapshot.floor_usd && isRankable(p)) chosen.set(p.slug, p);
  }
  const { table } = peerTable(snapshot, model);
  const scored = [...chosen.values()].map((p) => {
    const peer = table.get(p.category ?? 'Other')!;
    const v = impliedValue(p, snapshot.as_of, model, peer);
    return { p, peer, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const plan = farmPlan(s.p, s.age);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      watchlist: watch.has(s.p.slug),
      age_days: s.age,
      implied_value_usd: s.implied,
      model: {
        peer_multiple: s.peer.multiple,
        peer_count: s.peer.peers,
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm: { effort: plan.effort, capital_usd: plan.capital, est_cost_usd: plan.estCost, hold_days: plan.hold },
      farm_steps: plan.steps.map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Capital for one farm position, from the protocol's own TVL: bigger protocols, bigger ticket. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  if (p.tvl_usd >= 20_000_000) return 50;
  return 25;
}

/** Hold window from age: younger protocols need a longer qualifying window to look organic. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's core action and its second qualifying action, in words a farmer can follow. */
function actionsFor(p: SnapshotProtocol, capital: number, chain: string): { core: string; second: string } {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return { core: `Supply $${capital} of USDC to ${n} on ${chain} and leave the deposit open so it accrues history.`, second: `Borrow a small amount (under 30% of the deposit) against the position once, hold it a week, then repay in full.` };
  if (c.includes('dex'))
    return { core: `Add $${capital} of liquidity to ${n}'s highest-volume pool on ${chain} and keep the LP position open.`, second: `Route two or three ordinary swaps through ${n} each week instead of another exchange, so the wallet shows real usage.` };
  if (c.includes('curator') || c.includes('allocator') || c.includes('yield'))
    return { core: `Deposit $${capital} into one ${n} vault on ${chain} and keep the vault shares in the wallet.`, second: `Split a second $${Math.max(25, Math.round(capital / 2))} into a different ${n} vault or strategy so activity is not a single deposit.` };
  if (c.includes('derivative') || c.includes('perpetual'))
    return { core: `Deposit $${capital} of USDC as margin on ${n} and open one small hedged position, then close it cleanly.`, second: `Repeat one small trade a week at low leverage; volume with a flat risk profile is what these programs usually count.` };
  if (c.includes('rwa'))
    return { core: `Mint or buy $${capital} of ${n}'s yield-bearing asset on ${chain} through its own app and hold it.`, second: `Complete the protocol's own onboarding or attestation steps if it offers them, since RWA launches usually gate on them.` };
  if (c.includes('basis') || c.includes('stable'))
    return { core: `Mint or deposit $${capital} of the protocol's stable or basis asset through ${n} on ${chain} and hold it.`, second: `Use the minted asset once inside ${n}'s own app (stake, lend or provide liquidity with it) rather than only holding it idle.` };
  if (c.includes('staking') || c.includes('restak'))
    return { core: `Stake $${capital} of the chain's staking asset through ${n} and keep the receipt token in the wallet.`, second: `Delegate or restake a second small tranche after two weeks so the wallet shows more than one staking epoch.` };
  if (c.includes('insurance'))
    return { core: `Buy $${capital} of cover from ${n} on ${chain} for a position you actually hold, and keep the policy to expiry.`, second: `Stake a small amount into ${n}'s capital pool as well if it offers one, since underwriters are usually counted separately.` };
  if (c.includes('chain') || c.includes('payment'))
    return { core: `Bridge $${capital} to ${chain} and make ${n}'s native app your route for two real transfers or payments.`, second: `Hold a small balance on ${chain} and transact in two different weeks so the wallet is not a one-visit address.` };
  return { core: `Deposit $${capital} of USDC into ${n} on ${chain} through its own app and keep the position open.`, second: `Make one more qualifying action inside ${n} (a second deposit, a claim or a vote) in a later week.` };
}

export interface FarmPlan {
  steps: FarmStep[];
  effort: string;
  capital: number;
  estCost: number;
  hold: number;
}

/**
 * A protocol's farm plan: six concrete steps derived from its own record (category,
 * primary chain, TVL, age). Effort and cost follow the same record: capital tier plus
 * gas for setup and the weekly cadence over the hold window.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null): FarmPlan {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const { core, second } = actionsFor(p, capital, chain);
  const weeklyGas = 2;
  const weeks = Math.max(1, Math.round(hold / 7));
  const setupGas = capital >= 150 ? 8 : 4;
  const estCost = capital + setupGas + weeklyGas * weeks;
  const effort = capital >= 150 || hold >= 60 ? 'High' : capital >= 100 || hold >= 45 ? 'Medium' : 'Low';
  const steps: FarmStep[] = [
    { text: `Set up a fresh wallet for ${p.name} alone, fund it with gas on ${chain}, and keep its seed phrase offline.`, cost: 'under $3 of gas to fund and test', time: '5 minutes' },
    { text: core, cost: `$${capital} of capital plus about $${setupGas} of gas`, time: '15 minutes to set up' },
    { text: second, cost: 'about $2 of gas', time: '10 minutes' },
    { text: `Repeat one small qualifying action each week for ${weeks} weeks so the wallet builds a history, not a single spike.`, cost: `about $${weeklyGas} of gas a week`, time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days, then check ${p.name}'s own points or rewards page and claim only from the link it publishes.`, cost: `the $${capital} stays in the position; never pay anyone to claim`, time: `${hold} days` },
    { text: `Log the wallet, dates and transaction hashes in a farm log so the position can be repeated, proven or unwound later.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
  return { steps, effort, capital, estCost, hold };
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d, symbol: p.symbol }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { table, globalMedian } = peerTable(snapshot, model);
  const watch = new Set(snapshot.watchlist);
  const excluded = snapshot.protocols.filter((p) => isPreToken(p) && isDerivative(p)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    global_median: globalMedian,
    peer_table: [...table.values()].sort((a, b) => (a.category < b.category ? -1 : 1)),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !watch.has(r.slug)).length,
    live_size: live.length,
    excluded_derivatives: excluded,
    rows: board.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      listed_at: r.listed_at,
      age_days: r.age_days,
      watchlist: r.watchlist,
      implied_value_usd: r.implied_value_usd,
      peer_multiple: r.model.peer_multiple,
      peer_count: r.model.peer_count,
      growth_multiplier: r.model.growth_multiplier,
      maturity_multiplier: r.model.maturity_multiplier,
      effort: r.farm.effort,
      capital_usd: r.farm.capital_usd,
      est_cost_usd: r.farm.est_cost_usd,
      hold_days: r.farm.hold_days,
      farm_steps: r.farm_steps,
    })),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, under the gate's 100`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'all rows share one implied value';
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
