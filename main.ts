// BTC race bot for make.fun bounty btc-race-24h-20261201-0200.
// Long only, single asset CBBTC, default hold cash.
// Deterministic: no system clock, no randomness, only bar data from each batch.
// Strategy (hello batch orders bar):
// - EMA 20 and EMA 90 over 1-minute closes, initialised from the first close,
//   updated with + - * / only.
// - Buy in full (max_weight_bps room) when bar >= 90 and EMA20 > EMA90 * 1.003
//   and the 30-bar cooldown since the last sell has passed.
// - Sell the whole position when EMA20 < EMA90, or the close falls below 94%
//   of the peak close since entry.
// - Max slippage: buy 120 bps, sell 400 bps. A rejected order is retried on
//   the next bar while its signal persists, because the signal is re-evaluated
//   from the account on every batch.
// - Minimum-trade guarantee: at bar 1380, if no buy has ever filled, buy 10%
//   of equity.
// - While state.warmingUp, indicators keep updating but no orders are sent.
import { runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const EMA_FAST = 20;
const EMA_SLOW = 90;
const ENTRY_BAR = 90;
const ENTRY_FACTOR = 1.003;
const COOLDOWN_BARS = 30;
const STOP_FACTOR = 0.94;
const BUY_SLIPPAGE_BPS = 120;
const SELL_SLIPPAGE_BPS = 400;
const FALLBACK_BAR = 1380;
const K_FAST = 2 / (EMA_FAST + 1);
const K_SLOW = 2 / (EMA_SLOW + 1);

let barCount = 0;
let emaFast = 0;
let emaSlow = 0;
let started = false;
let peakClose = 0;
let inPosition = false;
let everBought = false;
let lastSellBar = -1000000;

await runBars({
  onBatch(state, batch) {
    // Revision 2: only advance the bar counter and the EMAs when this batch
    // actually carries a fresh CBBTC bar. v1 counted every batch, so a
    // missing minute in the race window (the window is rejected only above
    // 28 missing bars) would have shifted every bar-based rule and fed a
    // stale close into both EMAs. The dev window has 0 gaps, so this is a
    // race-window robustness fix, not dev tuning.
    let hasBar = false;
    for (const b of batch.bars) {
      if (b.symbol === SYMBOL) hasBar = true;
    }
    if (!hasBar) {
      for (const fill of batch.fills) {
        if (fill.symbol === SYMBOL && fill.side === 'buy' && fill.status === 'filled') {
          everBought = true;
        }
        if (fill.symbol === SYMBOL && fill.side === 'sell' && fill.status === 'filled') {
          lastSellBar = barCount;
        }
      }
      return [];
    }
    const closeRaw = state.close(SYMBOL);
    if (closeRaw === null) return [];
    const close = Number(closeRaw);

    barCount = barCount + 1;

    // Track fills from the previous bar's orders: a filled buy marks the
    // minimum-trade guarantee as met, and the 30-bar cooldown runs from the
    // bar on which a sell actually filled (revision 1: v1 started the
    // cooldown when the sell order was sent, so a sell rejected on slippage
    // and filled a few bars later would have shortened the cooldown);
    // positions are read from the account.
    for (const fill of batch.fills) {
      if (fill.symbol === SYMBOL && fill.side === 'buy' && fill.status === 'filled') {
        everBought = true;
      }
      if (fill.symbol === SYMBOL && fill.side === 'sell' && fill.status === 'filled') {
        lastSellBar = barCount;
      }
    }

    // EMA update, initialised from the first close.
    if (!started) {
      emaFast = close;
      emaSlow = close;
      started = true;
    } else {
      emaFast = close * K_FAST + emaFast * (1 - K_FAST);
      emaSlow = close * K_SLOW + emaSlow * (1 - K_SLOW);
    }

    const pos = state.positions.get(SYMBOL);
    const qty = pos === undefined ? 0n : pos.qty;
    const holding = qty > 0n;

    // Entry / exit bookkeeping for the peak close since entry.
    if (holding && !inPosition) {
      inPosition = true;
      everBought = true;
      peakClose = close;
    }
    if (holding && close > peakClose) {
      peakClose = close;
    }
    if (!holding) {
      inPosition = false;
      peakClose = 0;
    }

    // Warm-up: read indicators only, send no orders.
    if (state.warmingUp) return [];

    // Sell the entire position on a slow-EMA cross down or a 6% drop from
    // the peak close since entry.
    if (holding) {
      const crossDown = emaFast < emaSlow;
      const stopHit = close < peakClose * STOP_FACTOR;
      if (crossDown || stopHit) {
        return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SELL_SLIPPAGE_BPS }];
      }
      return [];
    }

    // Flat: the fallback guarantees at least one trade.
    if (barCount >= FALLBACK_BAR && !everBought) {
      const tenPercent = state.equity / 10n;
      const room = state.weightRoom(SYMBOL);
      const cash = state.cash;
      let notional = tenPercent;
      if (room < notional) notional = room;
      if (cash < notional) notional = cash;
      if (notional >= 1000000n) {
        return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: BUY_SLIPPAGE_BPS }];
      }
      return [];
    }

    // Flat: normal entry.
    if (barCount >= ENTRY_BAR && emaFast > emaSlow * ENTRY_FACTOR) {
      if (barCount - lastSellBar < COOLDOWN_BARS) return [];
      const room = state.weightRoom(SYMBOL);
      const cash = state.cash;
      let notional = room;
      if (cash < notional) notional = cash;
      if (notional >= 1000000n) {
        return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: BUY_SLIPPAGE_BPS }];
      }
    }
    return [];
  },
});
