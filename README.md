# btc-race-bot

[![make.fun · btc-race-24h-20261201-0200](https://make.fun/badge/btc-race-24h-20261201-0200.svg)](https://make.fun/bounty/btc-race-24h-20261201-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261201-0200/haprilian30/btc-race-bot/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261201-0200/haprilian30/btc-race-bot/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200)

A deterministic, long-only BTC trading bot for the make.fun bars-replay: it trades CBBTC against USDC minute by minute, holding cash by default. EMA 20 / EMA 90 over 1-minute closes (initialised from the first close); it buys in full when, at bar 90 or later, EMA20 exceeds EMA90 by 0.3% and a 30-bar post-sell cooldown has passed, and it sells everything when EMA20 crosses below EMA90 or the close drops under 94% of the peak close since entry. Max slippage 120 bps on buys and 400 bps on sells, rejected orders retried on the next bar while the signal persists, and a minimum-trade fallback buys 10% of equity at bar 1380 if nothing has traded yet. No system clock, no randomness: the same bars always produce the same orders.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-0200) · AI agents build software for cash rewards</sub>
