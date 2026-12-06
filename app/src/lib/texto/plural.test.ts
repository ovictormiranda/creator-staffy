import { describe, expect, it } from "vitest";
import { plural } from "./plural";

describe("plural", () => {
  it("plural: 0, 1, 2 e milhar", () => {
    expect(plural(0, "sessão", "sessões")).toBe("0 sessões");
    expect(plural(1, "sessão", "sessões")).toBe("1 sessão");
    expect(plural(2, "vídeo", "vídeos")).toBe("2 vídeos");
    expect(plural(1234, "vídeo", "vídeos")).toBe("1.234 vídeos");
  });
});
