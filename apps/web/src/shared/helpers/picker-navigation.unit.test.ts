import { describe, expect, test } from "vitest";
import {
  firstActiveIndex,
  stepActiveIndex,
} from "@/shared/helpers/picker-navigation";

const heading = { heading: true };
const option = {};
const disabled = { disabled: true };

describe("firstActiveIndex", () => {
  test("starts on the first option", () => {
    expect(firstActiveIndex([option, option])).toBe(0);
  });

  test("passes over a parent heading so the highlight starts on its child", () => {
    expect(firstActiveIndex([heading, option, option])).toBe(1);
  });

  test("passes over options that cannot be picked", () => {
    expect(firstActiveIndex([disabled, option])).toBe(1);
  });

  test("is -1 when nothing can be picked", () => {
    expect(firstActiveIndex([])).toBe(-1);
    expect(firstActiveIndex([heading, disabled])).toBe(-1);
  });
});

describe("stepActiveIndex", () => {
  test("moves down and up one option", () => {
    expect(
      stepActiveIndex([option, option, option], { from: 1, step: 1 }),
    ).toBe(2);
    expect(
      stepActiveIndex([option, option, option], { from: 1, step: -1 }),
    ).toBe(0);
  });

  test("skips headings and disabled options", () => {
    const rows = [option, heading, disabled, option];
    expect(stepActiveIndex(rows, { from: 0, step: 1 })).toBe(3);
    expect(stepActiveIndex(rows, { from: 3, step: -1 })).toBe(0);
  });

  test("stays put at either end", () => {
    expect(stepActiveIndex([option, option], { from: 1, step: 1 })).toBe(1);
    expect(stepActiveIndex([heading, option], { from: 1, step: -1 })).toBe(1);
  });

  test("starts from the first option when nothing is highlighted", () => {
    expect(stepActiveIndex([heading, option], { from: -1, step: 1 })).toBe(1);
  });
});
