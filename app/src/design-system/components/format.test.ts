import { fmtBytes, fmtClock, fmtDur, fmtEta } from "./format";

describe("formatos do design system", () => {
  it("fmtClock", () => {
    expect(fmtClock(0)).toBe("0:00");
    expect(fmtClock(65.9)).toBe("1:05");
    expect(fmtClock(3725)).toBe("1:02:05");
    expect(fmtClock(-3)).toBe("0:00");
  });
  it("fmtDur", () => {
    expect(fmtDur(42)).toBe("42s");
    expect(fmtDur(600)).toBe("10min");
    expect(fmtDur(3900)).toBe("1h 05min");
  });
  it("fmtBytes em pt-BR", () => {
    expect(fmtBytes(undefined)).toBe("");
    expect(fmtBytes(900)).toBe("900 B");
    expect(fmtBytes(1536)).toBe("2 KB");
    expect(fmtBytes(5.5 * 1024 * 1024)).toBe("5,5 MB");
    expect(fmtBytes(3 * 1024 ** 3)).toBe("3,0 GB");
  });
  it("fmtEta", () => {
    expect(fmtEta(undefined)).toBe("");
    expect(fmtEta(30)).toBe("menos de 1 min restante");
    expect(fmtEta(300)).toBe("5 min restantes");
    expect(fmtEta(4000)).toBe("1h 06min restantes");
  });
});
