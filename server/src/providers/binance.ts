import {
  MainClient,
  type CustomFetch,
  type Kline,
  type KlineInterval,
  type OrderBookResponse,
  type Ticker24hrResponse,
} from "binance";
import type { CryptoRow } from "./coingecko.js";
import type { Quote, Candle } from "./yahoo.js";

const NAMES: Record<string, string> = {
  BTCUSDT: "Bitcoin", ETHUSDT: "Ethereum", SOLUSDT: "Solana", BNBUSDT: "BNB",
  XRPUSDT: "XRP", ADAUSDT: "Cardano", DOGEUSDT: "Dogecoin", AVAXUSDT: "Avalanche",
  DOTUSDT: "Polkadot", LINKUSDT: "Chainlink", LTCUSDT: "Litecoin", MATICUSDT: "Polygon",
};

/** Plain tickers (BTC, ETH, ...) this app treats as crypto for routing quotes/history. */
export const CRYPTO_SYMBOLS = new Set(Object.keys(NAMES).map((s) => s.replace("USDT", "")));

class BinanceHttpError extends Error {
  constructor(readonly status: number, url: string) {
    const parsed = new URL(url);
    const prefix = parsed.pathname.endsWith("/klines")
      ? "binance klines"
      : parsed.pathname.endsWith("/ticker/24hr") && parsed.searchParams.has("symbol")
        ? "binance ticker"
        : "binance";
    super(`${prefix} ${status}`);
  }
}

const binanceFetch: CustomFetch = async (url, init) => {
  const response = await globalThis.fetch(url, init);
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new BinanceHttpError(response.status, url);
  }
  return response;
};

// Preserve the previous native transport, which had no SDK timeout.
const client = new MainClient({ customFetchFn: binanceFetch }, { timeout: 0 });

function isFullTicker(ticker: Ticker24hrResponse): ticker is Extract<Ticker24hrResponse, { priceChange: string }> {
  return "priceChange" in ticker;
}

/** Fallback crypto board built from Binance public 24hr tickers (no key required). */
export async function markets(): Promise<CryptoRow[]> {
  const symbols = Object.keys(NAMES);
  const rows: Ticker24hrResponse[] = await client.get24hrChangeStatistics({ symbols });
  return rows
    .map((r) => ({
      id: r.symbol,
      symbol: r.symbol.replace("USDT", ""),
      name: NAMES[r.symbol] ?? r.symbol,
      price: +r.lastPrice,
      changePercent24h: isFullTicker(r) ? +r.priceChangePercent : null,
      marketCap: null,
      volume24h: +r.quoteVolume,
      rank: null,
      sparkline: [],
    }))
    .sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0));
}

export async function orderBook(symbol: string, limit = 20): Promise<{ bids: [string, string][]; asks: [string, string][] }> {
  const pair = symbol.toUpperCase() + "USDT";
  const d: OrderBookResponse = await client.getOrderBook({ symbol: pair, limit });
  return {
    bids: (d.bids ?? []).map(([price, amount]) => [String(price), String(amount)]),
    asks: (d.asks ?? []).map(([price, amount]) => [String(price), String(amount)]),
  };
}

/** Single-symbol quote so crypto tickers can flow through the same /api/quotes path as stocks. */
export async function quote(symbol: string): Promise<Quote> {
  const pair = symbol.toUpperCase() + "USDT";
  const d: Ticker24hrResponse = await client.get24hrChangeStatistics({ symbol: pair, type: "FULL" });
  if (!isFullTicker(d)) throw new Error("binance ticker returned incomplete statistics");
  return {
    symbol: symbol.toUpperCase(),
    name: NAMES[pair] ?? symbol.toUpperCase(),
    price: +d.lastPrice,
    change: +d.priceChange,
    changePercent: +d.priceChangePercent,
    open: +d.openPrice,
    high: +d.highPrice,
    low: +d.lowPrice,
    previousClose: +d.prevClosePrice,
    bid: +d.bidPrice || null,
    ask: +d.askPrice || null,
    volume: +d.volume,
    avgVolume: null,
    marketCap: null,
    pe: null,
    eps: null,
    dividendYield: null,
    week52High: null,
    week52Low: null,
    beta: null,
    sharesOutstanding: null,
    currency: "USD",
    exchange: "Binance",
    marketState: "Open",
    time: null,
    source: "binance",
  };
}

const RANGE_TO_KLINE: Record<string, { interval: KlineInterval; limit: number }> = {
  "1D": { interval: "5m", limit: 288 },
  "5D": { interval: "15m", limit: 480 },
  "1M": { interval: "1h", limit: 720 },
  "6M": { interval: "4h", limit: 1080 },
  YTD: { interval: "1d", limit: 400 },
  "1Y": { interval: "1d", limit: 365 },
  "5Y": { interval: "1w", limit: 260 },
  MAX: { interval: "1M", limit: 200 },
};

export async function history(symbol: string, rangeKey: string): Promise<Candle[]> {
  const { interval, limit } = RANGE_TO_KLINE[rangeKey] ?? RANGE_TO_KLINE["6M"];
  const pair = symbol.toUpperCase() + "USDT";
  const rows: Kline[] = await client.getKlines({ symbol: pair, interval, limit });
  return rows.map((r) => ({
    time: Math.round(r[0] / 1000),
    open: +r[1],
    high: +r[2],
    low: +r[3],
    close: +r[4],
    volume: +r[5],
  }));
}
