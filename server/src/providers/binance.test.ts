import { afterEach, describe, expect, it, vi } from "vitest";
import { CRYPTO_SYMBOLS, history, markets, orderBook, quote } from "./binance.js";

function mockFetchOnce(body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => body,
  });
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

describe("binance crypto list", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("routes Nano (XNO) to Binance like the other listed coins", () => {
    for (const symbol of ["BTC", "LTC", "XNO"]) expect(CRYPTO_SYMBOLS.has(symbol), symbol).toBe(true);
  });

  it("asks for XNOUSDT on the fallback board and names it Nano", async () => {
    const fetchMock = mockFetchOnce([
      { symbol: "XNOUSDT", lastPrice: "0.222", priceChangePercent: "3.2", quoteVolume: "100" },
    ]);
    const rows = await markets();
    const url = decodeURIComponent(fetchMock.mock.calls[0][0] as string);
    expect(url).toContain('"XNOUSDT"');
    expect(rows[0]).toMatchObject({ id: "XNOUSDT", symbol: "XNO", name: "Nano", price: 0.222 });
  });

  it("names Nano in a single quote", async () => {
    mockFetchOnce({
      lastPrice: "0.222", priceChange: "0.007", priceChangePercent: "3.2", openPrice: "0.215",
      highPrice: "0.23", lowPrice: "0.21", prevClosePrice: "0.215", bidPrice: "0.221", askPrice: "0.222", volume: "1",
    });
    const q = await quote("xno");
    expect(q).toMatchObject({ symbol: "XNO", name: "Nano", price: 0.222 });
  });
});
