// The token radar's model: one frozen DefiLlama snapshot in, one ranked, explainable board out.
//
// What the board is. The snapshot's watchlist (40 protocols at or above the $50M TVL floor that record
// no token) is the floor: every watchlist slug is ranked. Below the floor the radar adds the 160
// strongest early candidates it can find among the remaining pre-token protocols, because a radar
// that only repeats the floor finds nothing early. Protocols whose token already trades are never
// ranked: they are carried separately, at the market's own market cap, so the board never mixes a
// model's claim with a market price.
//
// What "pre-token" means here. A protocol records no token when the snapshot carries no market cap,
// no CoinGecko id and no symbol for it. That is the snapshot's record, not proof about the world, and
// the dashboard says so. Two more shapes are kept off the board even when they record no token: CEX
// entries (an exchange is not a launch candidate) and versioned names ("Foo V2"), which are pools of
// a parent protocol rather than launches of their own.
//
// The valuation model (radar-2). Every figure comes from the snapshot's own fields; no protocol name
// is ever special-cased. implied FDV is a product of six stated factors:
//
//   anchor        = tvl x (tvl / 1e8)^-0.206
//                   A sub-linear TVL anchor: the FDV/TVL ratio glides from about 1.15x at $50M of TVL
//                   to about 0.23x at $100B, so the largest books cannot crush the board by size
//                   alone and small books are not handed a giant multiple either.
//   categoryMult  = a stated multiple per DefiLlama category (CATEGORY_MULTIPLES below): perp and
//                   derivatives venues monetise flow, so they carry more FDV per TVL dollar than a
//                   bridge or a locker; the table is printed in the dashboard, not hidden.
//   momentumMult  = 1 + 0.35 x tanh(clamp(change_7d, -80, 300) / 70)
//                   Seven-day TVL momentum, squashed by tanh so a +4,000% print (a relisting or a
//                   data glitch) earns no more than a strong honest week, and a bad week discounts
//                   but never zeroes a protocol. Unreported change counts as neutral.
//   maturityMult  = 0.85 + 0.30 x min(age_days, 1095) / 1095   (unknown age counts as 365 days)
//                   A protocol that has run for years with no token has a record; the model pays for
//                   that record, up to a cap, instead of treating age as staleness.
//   earlyMult     = 1 + 0.22 x exp(-age_days / 500)   (unknown age: 1.05)
//                   The radar's reason to exist: recently listed protocols are where an early farmer
//                   still has an edge, so newness earns a bounded bonus that decays over ~16 months.
//   scarcityMult  = 1 + 0.12 x (1 - categoryShare)
//                   Categories crowded with pre-token rivals split the same future attention; a
//                   category with few pre-token protocols left is scarcer and earns a small premium.
//
//   implied       = max(1, round(anchor x categoryMult x momentumMult x maturityMult x earlyMult
//                                 x scarcityMult))
//
// The 0..100 score is a separate, simpler blend for the dashboard's grades (S/A/B/C/D): size, momentum,
// category, maturity and scarcity, each normalised to 0..1 and weighted 0.38/0.24/0.16/0.12/0.10.
// Every row of board.json carries its six factors and a one-line breakdown, so any reader can
// recompute any row from the snapshot alone.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  mcap_usd: number | null;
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

/** The model's version label: the dashboard names it and every row's breakdown cites it. */
export const MODEL_VERSION = 'radar-2';

/** How many early (below-floor) pre-token protocols the radar adds to the watchlist's 40. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the dashboard's "already trading" strip carries, by market cap. */
export const LIVE_ROWS = 24;

/**
 * The category multiples, stated in the open. Perp/derivative flow and restaking carry the richest
 * fee and narrative premium per TVL dollar; bridges, lockers and wrappers the thinnest. A category
 * the table does not name gets 1.00.
 */
export const CATEGORY_MULTIPLES: Record<string, number> = {
  'Derivatives': 1.45,
  'Options': 1.40,
  'Interest Rate Derivatives': 1.40,
  'Liquid Restaking': 1.40,
  'Restaking': 1.40,
  'Dexs': 1.35,
  'AI Agents': 1.35,
  'Launchpad': 1.30,
  'Synthetics': 1.30,
  'Payments': 1.30,
  'Prediction Market': 1.30,
  'Decentralized AI': 1.30,
  'Lending': 1.25,
  'CDP': 1.25,
  'CDP Manager': 1.25,
  'Privacy': 1.25,
  'RWA': 1.20,
  'Uncollateralized Lending': 1.20,
  'Liquid Staking': 1.15,
  'Staking Pool': 1.15,
  'Risk Curators': 1.15,
  'Onchain Capital Allocator': 1.15,
  'Liquidity Manager': 1.15,
  'Crypto Card Issuer': 1.15,
  'Options Vault': 1.15,
  'Collateral Markets': 1.10,
  'Collateral Management': 1.10,
  'Yield': 1.10,
  'Yield Aggregator': 1.10,
  'Leveraged Farming': 1.10,
  'Insurance': 1.10,
  'NFT Marketplace': 1.10,
  'Bridge': 1.05,
  'Cross Chain Bridge': 1.05,
  'Farm': 1.05,
  'Basis Trading': 1.05,
  'Restaked BTC': 1.05,
  'Stablecoin Issuer': 1.05,
  'Canonical Bridge': 1.00,
  'Indexes': 1.00,
  'CeDeFi': 1.00,
  'Decentralized BTC': 1.00,
  'Algo-Stables': 1.00,
  'Dual-Token Stablecoin': 1.00,
  'Governance Incentives': 1.00,
  'OTC Marketplace': 1.00,
  'Token Locker': 0.95,
  'Stablecoin Wrapper': 0.95,
  'Anchor BTC': 0.95,
  'Chain': 0.90,
  'Reserve Currency': 0.90,
};

/** The six factors one protocol's implied value is built from. */
export interface Factors {
  anchor_usd: number;
  category_mult: number;
  momentum_mult: number;
  momentum_pct: number | null;
  maturity_mult: number;
  early_mult: number;
  scarcity_mult: number;
  age_days: number | null;
}

/** One row of board.json: the ranked board's row, with its whole working shown. */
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
  segment: 'watchlist' | 'early';
  age_days: number | null;
  implied_value_usd: number;
  score: number;
  grade: string;
  why: string;
  model: Factors & { version: string };
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so it is shown at the market's value, never ranked. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The dashboard's view of one board row: everything the page renders, farm plan included. */
export interface RadarRow extends BoardRow {
  farm_steps: string[];
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  universe_size: number;
  pretoken_size: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  implied_total_usd: number;
  grade_s_count: number;
  rows: RadarRow[];
  live: LiveRow[];
  categories: { name: string; rows: number; implied_usd: number }[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** A whole day count from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all in the snapshot. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/**
 * Whether a protocol may be ranked: it records no token, it is not an exchange, it is not a versioned
 * pool of a parent, and its name carries no whole word that marks it as a wrapped or staked product
 * of a token that already trades.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category === 'CEX') return false;
  if (VERSIONED.test(p.name)) return false;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
  return true;
}

/** The category multiple for a protocol, 1.00 when the table does not name its category. */
export function categoryMultiple(category: string | null): number {
  if (category === null) return 1;
  return CATEGORY_MULTIPLES[category] ?? 1;
}

/** How many rankable pre-token protocols share each category: the scarcity denominator. */
function categoryCounts(protocols: SnapshotProtocol[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of protocols) {
    if (!isRankable(p)) continue;
    const key = p.category ?? '(uncategorised)';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** The six factors for one protocol, given its category's share of the pre-token field. */
export function factorsFor(p: SnapshotProtocol, asOf: string, categoryShare: number): Factors {
  const age = ageDays(asOf, p.listed_at);
  const anchor = p.tvl_usd * Math.pow(p.tvl_usd / 1e8, -0.206);
  const categoryMult = categoryMultiple(p.category);
  const rawChange = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null;
  const squashed = rawChange === null ? 0 : clamp(rawChange, -80, 300);
  const momentumMult = 1 + 0.35 * Math.tanh(squashed / 70);
  const ageForMaturity = age ?? 365;
  const maturityMult = 0.85 + 0.3 * (Math.min(ageForMaturity, 1095) / 1095);
  const earlyMult = age === null ? 1.05 : 1 + 0.22 * Math.exp(-age / 500);
  const scarcityMult = 1 + 0.12 * (1 - clamp(categoryShare, 0, 1));
  return {
    anchor_usd: Math.round(anchor),
    category_mult: categoryMult,
    momentum_mult: round4(momentumMult),
    momentum_pct: rawChange,
    maturity_mult: round4(maturityMult),
    early_mult: round4(earlyMult),
    scarcity_mult: round4(scarcityMult),
    age_days: age,
  };
}

/** The implied FDV from a factor set: the product, rounded, never below a dollar. */
export function impliedFrom(f: Factors): number {
  const raw = f.anchor_usd * f.category_mult * f.momentum_mult * f.maturity_mult * f.early_mult * f.scarcity_mult;
  return Math.max(1, Math.round(raw));
}

/**
 * The 0..100 dashboard score and its letter grade, from the same figures the value uses. Size is
 * measured against the board's own largest TVL, so the grades spread across the board the reader is
 * looking at instead of against a universe the board never shows.
 */
export function scoreFor(p: SnapshotProtocol, f: Factors, categoryShare: number, boardMaxTvl: number): { score: number; grade: string } {
  const size = clamp((Math.log10(Math.max(p.tvl_usd, 1)) - Math.log10(5e6)) / Math.max(0.5, Math.log10(Math.max(boardMaxTvl, 5e6)) - Math.log10(5e6)), 0, 1);
  const momentum = f.momentum_pct === null ? 0.5 : (Math.tanh(clamp(f.momentum_pct, -80, 300) / 70) + 1) / 2;
  const category = clamp((f.category_mult - 0.9) / 0.55, 0, 1);
  const maturity = Math.min(f.age_days ?? 365, 1095) / 1095;
  const scarcity = 1 - clamp(categoryShare, 0, 1);
  const score = Math.round(100 * (0.38 * size + 0.24 * momentum + 0.16 * category + 0.12 * maturity + 0.1 * scarcity));
  const grade = score >= 65 ? 'S' : score >= 55 ? 'A' : score >= 42 ? 'B' : score >= 28 ? 'C' : 'D';
  return { score, grade };
}

/** A compact dollar figure for prose: $1.24B, $312M, $48.2K. */
export function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n)}`;
}

const pct = (n: number | null): string => (n === null ? 'unreported' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`);

/** The one-line breakdown every row carries: why this protocol is worth what the board claims. */
export function whyLine(p: SnapshotProtocol, f: Factors, implied: number): string {
  const cat = p.category ?? 'Uncategorised';
  const chain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const ageText = f.age_days === null ? 'listing age unrecorded' : `${f.age_days} days token-free`;
  return (
    `${cat} on ${chain}: ${money(p.tvl_usd)} TVL anchors ${money(f.anchor_usd)}; category x${f.category_mult.toFixed(2)}, ` +
    `7d momentum ${pct(f.momentum_pct)} gives x${f.momentum_mult.toFixed(2)}, ${ageText} gives maturity x${f.maturity_mult.toFixed(2)} ` +
    `and early x${f.early_mult.toFixed(2)}, category scarcity x${f.scarcity_mult.toFixed(2)} -> implied FDV ${money(implied)}.`
  );
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The chain a step should name first, and a phrase for the rest of the protocol's chains. */
function chainNames(p: SnapshotProtocol): { first: string; spread: string } {
  const first = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const spread = p.chains.length > 1 ? `${first} (the protocol also runs on ${p.chains.slice(1, 4).join(', ')})` : first;
  return { first, spread };
}

/** Which farm family a category belongs to: the template its two action steps come from. */
type Family = 'dex' | 'lending' | 'cdp' | 'perps' | 'restaking' | 'bridge' | 'yield' | 'staking' | 'rwa' | 'generic';

function familyFor(category: string | null): Family {
  const c = (category ?? '').toLowerCase();
  if (c.includes('dex')) return 'dex';
  if (c === 'cdp' || c.includes('cdp manager')) return 'cdp';
  if (c.includes('lend') || c.includes('collateral') || c.includes('uncollateralized')) return 'lending';
  if (c.includes('derivative') || c.includes('option') || c.includes('synthetic')) return 'perps';
  if (c.includes('restak')) return 'restaking';
  if (c.includes('bridge')) return 'bridge';
  if (c.includes('liquid staking') || c.includes('staking pool')) return 'staking';
  if (c.includes('yield') || c.includes('farm') || c.includes('basis') || c.includes('curator') || c.includes('allocator') || c.includes('liquidity manager')) return 'yield';
  if (c.includes('rwa')) return 'rwa';
  return 'generic';
}

/** The two action steps of a farm plan: what to actually do inside this protocol's own mechanics. */
function actionSteps(family: Family, p: SnapshotProtocol, capital: number, first: string): [string, string] {
  const name = p.name;
  switch (family) {
    case 'dex':
      return [
        `On ${first}, swap half of the $${capital} into the base asset of ${name}'s deepest pair, then add both sides as liquidity to the highest-TVL pool its official frontend lists. Cost: swap and pool gas, about $4-$10 on an L2, more on mainnet. Time: 15 minutes. The snapshot names no sub-pools, so pick the pool by live TVL on the official frontend.`,
        `Keep the LP position open and check its range weekly: if ${name} uses concentrated liquidity, rebalance when the price leaves your range; if it issues an LP receipt token, keep it in the same wallet unstaked unless the frontend's own rewards page says otherwise. Cost: one rebalance transaction when needed. Time: 5 minutes a week.`,
      ];
    case 'lending':
      return [
        `Supply $${capital} of USDC (or the main stablecoin of ${first}) into ${name}'s core lending market on ${first} and enable it as collateral; note the liquidation threshold and supply cap the frontend shows before you confirm. Cost: $${capital} of capital plus about $3-$8 of gas. Time: 10 minutes.`,
        `Borrow a conservative amount against the collateral, keeping the health factor above 2.0, and either hold the borrowed stablecoin or re-supply it once for a mild loop; unwind the loop first if the health factor drifts under 1.8. Cost: borrow interest as the live frontend quotes it. Time: 10 minutes to open, 5 minutes a week to watch.`,
      ];
    case 'cdp':
      return [
        `Deposit $${capital} of the collateral asset ${name} accepts on ${first} (the main collateral type its frontend lists first) into a vault and mint its stablecoin at no more than half the maximum the vault allows, so the collateral ratio stays comfortably above the liquidation line. Cost: $${capital} of collateral plus mint gas. Time: 15 minutes.`,
        `Hold the minted stablecoin or put it to work in the protocol's own stability pool if it runs one, and top up collateral whenever the ratio falls toward the warning level the frontend displays. Cost: interest or stability fees as quoted live. Time: 5 minutes a week.`,
      ];
    case 'perps':
      return [
        `Deposit $${capital} of USDC as margin into ${name} on ${first} and open two small opposing positions (long and short on the same or a correlated market) so the account generates real trading volume and fees while staying close to delta-neutral. Cost: $${capital} of margin plus trading fees as quoted. Time: 20 minutes.`,
        `Trade a modest amount each week rather than in one burst, watch the funding rate on each leg, and close any leg whose funding turns sharply against you; never let one side grow into a directional bet. Cost: funding as the market sets it. Time: 10 minutes a week.`,
      ];
    case 'restaking':
      return [
        `On ${first}, stake $${capital} of the chain's staking asset or its liquid staking token through ${name} and keep the restaking receipt in the farming wallet; if the frontend lists operators or AVSs, split across two rather than concentrating in one. Cost: $${capital} of capital plus staking gas. Time: 15 minutes.`,
        `Leave the position restaked and claim only the rewards the protocol's own rewards page shows; re-check monthly whether withdrawal queues or slashing terms changed, because restaking risk terms are set live by the frontend, not by this snapshot. Cost: nothing to hold. Time: 5 minutes a month.`,
      ];
    case 'bridge':
      return [
        `Bridge $${capital} of USDC from Ethereum or an L2 you already use into ${first} through ${name}, then make one real transaction with the bridged funds (a swap or a deposit) on the far side so the transfer is usage, not a round trip. Cost: bridge fee plus gas on both sides, about $3-$12 in total. Time: 20 minutes including the wait.`,
        `Repeat the crossing on a second route or chain pair the frontend offers, a week apart, and keep both sides' wallets active with a small balance; bridge points and fee tiers follow the routes the live frontend publishes, which the snapshot does not carry. Cost: a second bridge fee. Time: 15 minutes.`,
      ];
    case 'staking':
      return [
        `Stake $${capital} of ${first}'s native staking asset through ${name} and hold the liquid staking token it returns in the farming wallet; the receipt token is the position, so do not sell it on. Cost: $${capital} of capital plus staking gas. Time: 10 minutes.`,
        `Put the liquid staking token to one conservative second use the ecosystem supports (a lending market deposit or a liquidity pool on ${first}) so the same capital counts in two places, and keep enough unstaked to exit if the peg slips. Cost: one extra deposit's gas. Time: 10 minutes.`,
      ];
    case 'yield':
      return [
        `Deposit $${capital} of USDC or the chain's main stablecoin into ${name}'s flagship vault on ${first} (the vault its frontend sorts first by TVL) and keep the vault shares in the farming wallet. Cost: $${capital} of capital plus deposit gas. Time: 10 minutes. The snapshot names no vaults, so confirm the flagship on the official frontend.`,
        `Stay in the vault through at least two weekly reward epochs and let rewards compound or claim them as the vault's own rules allow; if the vault rotates strategies, re-check that your share still tracks the same underlying before adding more. Cost: nothing to hold. Time: 5 minutes a week.`,
      ];
    case 'rwa':
      return [
        `Complete whatever onboarding ${name} asks for on ${first} (some real-world-asset issuers require KYC before a wallet can subscribe) and subscribe $${capital} to its main tokenised asset. Cost: $${capital} of capital plus any subscription fee the frontend quotes. Time: 30 minutes including onboarding.`,
        `Hold the asset through at least one full yield or reporting period and keep the subscription documents with your farm log; redemption windows for tokenised real-world assets are set by the issuer's live terms, not by this snapshot. Cost: nothing to hold. Time: 5 minutes a month.`,
      ];
    default:
      return [
        `Deposit $${capital} of USDC into ${name}'s core product on ${first} (the module its frontend presents first) and complete one full use of it, end to end, rather than leaving an idle balance. Cost: $${capital} of capital plus about $3-$8 of gas. Time: 15 minutes.`,
        `Repeat the core action on a second chain or module the protocol runs (${p.chains.length > 1 ? p.chains.slice(1, 3).join(' and ') : first}) so the wallet shows real breadth of use, and keep position sizes similar across both. Cost: a second deposit plus gas. Time: 15 minutes.`,
      ];
  }
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time, built from the protocol's
 * own record (category, chains, TVL, age). Where the snapshot cannot know a live detail (sub-pools,
 * points rules, vault lists) the step says the official frontend's live rules govern, rather than
 * inventing a name.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const { first, spread } = chainNames(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const [action1, action2] = actionSteps(familyFor(p.category), p, capital, first);
  const steps = [
    `Set up one fresh wallet for this farm and fund it on ${spread}: enough of the chain's gas token for a dozen transactions plus about $${capital + 50} of stablecoins, kept separate from any wallet that holds savings. Cost: the gas token dust and any bridge spread. Time: 15 minutes.`,
    action1,
    action2,
    `Make one qualifying interaction every week (a deposit, a swap, a borrow repayment or a vote, whichever ${p.name} counts) on the same wallet, at varied times of day, so the history reads as real use over ${hold} days rather than a single burst. Cost: about $2-$5 of gas a week. Time: 10 minutes a week.`,
    `Hold the position for at least ${hold} days, then open ${p.name}'s own points or rewards page and check what the wallet has earned; points rules, seasons and sub-pool weights are published live on the official frontend, and this snapshot carries none of them, so the live page governs. Cost: nothing to check, and never pay anyone to claim. Time: 10 minutes.`,
    `Log every transaction hash, the dates and the running cost in a farm diary, and set an exit rule now: withdraw if the protocol's TVL falls by half, its frontend changes the reward terms against holders, or the position's cost passes 5% of its size. Cost: nothing but the log. Time: 5 minutes.`,
  ];
  return steps.map((s) => {
    const t = s.trim();
    if (t.length > 600) return `${t.slice(0, 596)}...`;
    if (t.length < 20) return `${t} Hold the position and re-check weekly.`;
    return t;
  });
}

/** The protocols the board ranks: the watchlist whole, then the strongest early candidates. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const counts = categoryCounts(snapshot.protocols);
  const maxCount = Math.max(1, ...counts.values());
  const shareOf = (p: SnapshotProtocol): number => (counts.get(p.category ?? '(uncategorised)') ?? 0) / maxCount;

  const chosen = new Map<string, SnapshotProtocol>();
  const segments = new Map<string, 'watchlist' | 'early'>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) {
      chosen.set(slug, p);
      segments.set(slug, 'watchlist');
    }
  }

  // The early radar: rankable pre-token protocols below the floor, ordered by a radar score that
  // pays for size, honest momentum, newness and category scarcity, so the early rows are the ones a
  // farmer would actually want to find first, not simply the largest leftovers.
  const earlyPool = snapshot.protocols.filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd);
  const radarScore = (p: SnapshotProtocol): number => {
    const f = factorsFor(p, snapshot.as_of, shareOf(p));
    const size = clamp((Math.log10(Math.max(p.tvl_usd, 1)) - Math.log10(5e6)) / (Math.log10(5e7) - Math.log10(5e6)), 0, 1);
    const momentum = f.momentum_pct === null ? 0.5 : (Math.tanh(clamp(f.momentum_pct, -80, 300) / 70) + 1) / 2;
    const recency = f.age_days === null ? 0.4 : clamp(1 - f.age_days / 730, 0, 1);
    const scarcity = 1 - shareOf(p);
    return 0.45 * size + 0.3 * momentum + 0.15 * recency + 0.1 * scarcity;
  };
  const early = earlyPool
    .map((p) => ({ p, s: radarScore(p) }))
    .sort((a, b) => b.s - a.s || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1))
    .slice(0, EARLY_ROWS);
  for (const { p } of early) {
    chosen.set(p.slug, p);
    segments.set(p.slug, 'early');
  }

  const boardMaxTvl = Math.max(...[...chosen.values()].map((p) => p.tvl_usd));
  const scored = [...chosen.values()].map((p) => {
    const f = factorsFor(p, snapshot.as_of, shareOf(p));
    const implied = impliedFrom(f);
    const { score, grade } = scoreFor(p, f, shareOf(p), boardMaxTvl);
    return { p, f, implied, score, grade };
  });
  scored.sort((a, b) => b.implied - a.implied || b.score - a.score || (a.p.slug < b.p.slug ? -1 : 1));
  return scored.map((s, i) => ({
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
    token_status: 'pre-token',
    segment: segments.get(s.p.slug) ?? 'early',
    age_days: s.f.age_days,
    implied_value_usd: s.implied,
    score: s.score,
    grade: s.grade,
    why: whyLine(s.p, s.f, s.implied),
    model: { ...s.f, version: MODEL_VERSION },
    farm_steps: farmSteps(s.p, s.f.age_days),
  }));
}

/** The live-token protocols, by market cap: already trading, shown apart at the market's own values. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const catMap = new Map<string, { name: string; rows: number; implied_usd: number }>();
  for (const r of board) {
    const key = r.category ?? 'Uncategorised';
    const cur = catMap.get(key) ?? { name: key, rows: 0, implied_usd: 0 };
    cur.rows += 1;
    cur.implied_usd += r.implied_value_usd;
    catMap.set(key, cur);
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    universe_size: snapshot.protocols.length,
    pretoken_size: snapshot.protocols.filter(isPreToken).length,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => r.segment === 'early').length,
    live_size: live.length,
    implied_total_usd: board.reduce((a, r) => a + r.implied_value_usd, 0),
    grade_s_count: board.filter((r) => r.grade === 'S').length,
    rows: board,
    live,
    categories: [...catMap.values()].sort((a, b) => b.implied_usd - a.implied_usd),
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
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, farm steps, values. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board repeats a slug';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `the board invents the slug ${r.slug}`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) {
    if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return `rank ${i + 1} outranks rank ${i} on implied value`;
  }
  if (board.length >= 2 && byRank[0]!.implied_value_usd === byRank[byRank.length - 1]!.implied_value_usd) {
    return 'every row shares one implied value: a board that ranks nothing by value is not a ranking';
  }
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const len = s.trim().length;
      if (len < 20 || len > 600) return `${r.slug} has a farm step of ${len} characters`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
