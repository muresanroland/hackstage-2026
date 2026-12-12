import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { LOGOS, logoFor } from "./logos";

test("a brand's logo is its SVG, else its PNG, else none", () => {
  expect(logoFor("coca-cola")).toBe("/logos/coca-cola.svg");
  expect(logoFor("ursus")).toBe("/logos/ursus.png");
  expect(logoFor("no-such-brand")).toBeNull();
});

test("the logo list matches the files in public/logos", () => {
  expect([...LOGOS].sort()).toEqual(readdirSync("public/logos").sort());
});
