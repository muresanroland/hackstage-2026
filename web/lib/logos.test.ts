import { expect, test } from "vitest";
import { logoFor } from "./logos";

test("a brand's logo is its SVG, else its PNG, else none", () => {
  expect(logoFor("coca-cola")).toBe("/logos/coca-cola.svg");
  expect(logoFor("ursus")).toBe("/logos/ursus.png");
  expect(logoFor("no-such-brand")).toBeNull();
});
