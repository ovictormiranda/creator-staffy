import { cn } from "@/lib/cn";

it("junta classes e resolve conflito do Tailwind", () => {
  expect(cn("px-2", false && "hidden", "px-4")).toBe("px-4");
});
