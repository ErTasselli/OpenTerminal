import { afterEach, describe, expect, it, vi } from "vitest";
import { history, markets, orderBook, quote } from "./binance.js";

function mockFetchOnce(body: unknown) {
  const fetchMock = vi.fn().mockImplementation(async () => Response.json(body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("binance provider URL encoding", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("encodes query-string-breaking characters in orderBook's symbol", async () => {
    const fetchMock = mockFetchOnce({ bids: [], asks: [] });
    await orderBook("AAA&limit=5000");
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).not.toContain("&limit=5000USDT");
    expect(url).toContain("symbol=" + encodeURIComponent("AAA&limit=5000".toUpperCase() + "USDT"));
    // exactly one `&` (the intended separator before &limit=20) survives unescaped
    expect(url.split("&").length).toBe(2);
  });

  it("encodes the symbol in quote()", async () => {
    const fetchMock = mockFetchOnce({
      lastPrice: "1", priceChange: "0", priceChangePercent: "0", openPrice: "1",
      highPrice: "1", lowPrice: "1", prevClosePrice: "1", bidPrice: "1", askPrice: "1", volume: "1",
    });
    await quote("AAA#bogus");
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain(encodeURIComponent("AAA#bogus".toUpperCase() + "USDT"));
    expect(url).not.toContain("#bogus");
  });

  it("encodes the symbol in history()", async () => {
    const fetchMock = mockFetchOnce([]);
    await history("AAA&x=1", "6M");
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain(encodeURIComponent("AAA&x=1".toUpperCase() + "USDT"));
    expect(url.split("&").length).toBe(3); // symbol, interval, limit only
  });
});

describe("binance provider responses", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const ticker = {
    symbol: "BTCUSDT", lastPrice: "100", priceChange: "2", priceChangePercent: "2.04",
    openPrice: "98", highPrice: "101", lowPrice: "97", prevClosePrice: "98",
    bidPrice: "99", askPrice: "101", volume: "10", quoteVolume: "1000",
  };

  it("maps market, quote, order book and candle data", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json([ticker]))
      .mockResolvedValueOnce(Response.json(ticker))
      .mockResolvedValueOnce(Response.json({ lastUpdateId: 1, bids: [["99", "2"]], asks: [["101", "3"]] }))
      .mockResolvedValueOnce(Response.json([[1700000000000, "98", "101", "97", "100", "10"]]));
    vi.stubGlobal("fetch", fetchMock);

    expect(await markets()).toMatchObject([{ id: "BTCUSDT", symbol: "BTC", name: "Bitcoin", price: 100, volume24h: 1000 }]);
    expect(await quote("btc")).toMatchObject({ symbol: "BTC", price: 100, change: 2, previousClose: 98 });
    expect(await orderBook("btc", 5)).toEqual({ bids: [["99", "2"]], asks: [["101", "3"]] });
    expect(await history("btc", "1D")).toEqual([{ time: 1700000000, open: 98, high: 101, low: 97, close: 100, volume: 10 }]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("preserves HTTP error messages", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("unavailable", { status: 503 })));

    await expect(markets()).rejects.toThrow(/^binance 503$/);
    await expect(orderBook("btc")).rejects.toThrow(/^binance 503$/);
    await expect(quote("btc")).rejects.toThrow(/^binance ticker 503$/);
    await expect(history("btc", "1D")).rejects.toThrow(/^binance klines 503$/);
  });
});
