import { describe, expect, test } from "vitest";
import {
  formatMoney,
  formatMoneyInput,
  formatMoneyParts,
  formatMoneySpoken,
  parseMoneyInput,
} from "./money";

describe("parseMoneyInput", () => {
  test("parses whole baht into satang exactly", () => {
    expect(parseMoneyInput({ text: "12000", currency: "THB" })).toEqual({
      ok: true,
      value: 1_200_000n,
    });
  });

  test("parses two decimals without floating-point drift", () => {
    expect(parseMoneyInput({ text: "0.29", currency: "THB" })).toEqual({
      ok: true,
      value: 29n,
    });
    expect(parseMoneyInput({ text: "1.10", currency: "THB" })).toEqual({
      ok: true,
      value: 110n,
    });
    expect(parseMoneyInput({ text: "1.1", currency: "THB" })).toEqual({
      ok: true,
      value: 110n,
    });
  });

  test("accepts amounts beyond signed 32-bit satang", () => {
    expect(parseMoneyInput({ text: "99999999.99", currency: "THB" })).toEqual({
      ok: true,
      value: 9_999_999_999n,
    });
  });

  test("accepts zero and negative openings", () => {
    expect(parseMoneyInput({ text: "0", currency: "THB" })).toEqual({
      ok: true,
      value: 0n,
    });
    expect(parseMoneyInput({ text: "-120.50", currency: "THB" })).toEqual({
      ok: true,
      value: -12_050n,
    });
  });

  test("ignores surrounding whitespace and thousands separators", () => {
    expect(parseMoneyInput({ text: " 12,000.00 ", currency: "THB" })).toEqual({
      ok: true,
      value: 1_200_000n,
    });
  });

  test("groups thousands more than once", () => {
    expect(parseMoneyInput({ text: "1,234,567.89", currency: "THB" })).toEqual({
      ok: true,
      value: 123_456_789n,
    });
  });

  test("rejects more than two decimals instead of rounding", () => {
    expect(parseMoneyInput({ text: "1.005", currency: "THB" })).toEqual({
      ok: false,
      error: "too-many-decimals",
    });
  });

  test.each(["1,23", "1,2", "1.2,3", ",123", "123,", "12,34,567"])(
    "rejects malformed grouping: %s",
    (input) => {
      expect(parseMoneyInput({ text: input, currency: "THB" })).toEqual({
        ok: false,
        error: "invalid",
      });
    },
  );

  test("rejects empty and malformed input", () => {
    expect(parseMoneyInput({ text: "", currency: "THB" })).toEqual({
      ok: false,
      error: "empty",
    });
    expect(parseMoneyInput({ text: "abc", currency: "THB" })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(parseMoneyInput({ text: "1.", currency: "THB" })).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(parseMoneyInput({ text: ".5", currency: "THB" })).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  test("accepts the largest storable whole amount", () => {
    expect(
      parseMoneyInput({ text: "999999999999999", currency: "THB" }),
    ).toEqual({ ok: true, value: 99_999_999_999_999_900n });
  });

  test("rejects amounts too large to store", () => {
    expect(
      parseMoneyInput({ text: "1000000000000000", currency: "THB" }),
    ).toEqual({
      ok: false,
      error: "too-large",
    });
  });
});

describe("formatMoney", () => {
  test("shows currency, grouping, and two decimals", () => {
    expect(
      formatMoney({ amountInMinorUnits: 1_200_000n, currency: "THB" }),
    ).toBe("฿12,000.00");
    expect(formatMoney({ amountInMinorUnits: 29n, currency: "THB" })).toBe(
      "฿0.29",
    );
    expect(formatMoney({ amountInMinorUnits: 0n, currency: "THB" })).toBe(
      "฿0.00",
    );
  });

  test("formats negatives in accounting parentheses", () => {
    expect(formatMoney({ amountInMinorUnits: -12_050n, currency: "THB" })).toBe(
      "(฿120.50)",
    );
  });

  test("formats positives bare", () => {
    expect(formatMoney({ amountInMinorUnits: 12_050n, currency: "THB" })).toBe(
      "฿120.50",
    );
  });

  test("formats totals beyond signed 32-bit satang", () => {
    expect(
      formatMoney({ amountInMinorUnits: 9_999_999_999n, currency: "THB" }),
    ).toBe("฿99,999,999.99");
  });
});

describe("formatMoneySpoken", () => {
  test("keeps a true minus for negatives", () => {
    expect(
      formatMoneySpoken({ amountInMinorUnits: -12_050n, currency: "THB" }),
    ).toBe("−฿120.50");
  });

  test("leaves positives and zero unsigned", () => {
    expect(
      formatMoneySpoken({ amountInMinorUnits: 1_200_000n, currency: "THB" }),
    ).toBe("฿12,000.00");
    expect(formatMoneySpoken({ amountInMinorUnits: 0n, currency: "THB" })).toBe(
      "฿0.00",
    );
  });
});

describe("formatMoneyParts", () => {
  test("wraps negatives in opening and closing marks", () => {
    expect(
      formatMoneyParts({ amountInMinorUnits: -123_405n, currency: "THB" }),
    ).toEqual({
      open: "(",
      close: ")",
      symbol: "฿",
      whole: "1,234",
      fraction: "05",
    });
  });

  test("leaves positives and zero without marks", () => {
    expect(
      formatMoneyParts({ amountInMinorUnits: 12_050n, currency: "THB" }),
    ).toEqual({
      open: "",
      close: "",
      symbol: "฿",
      whole: "120",
      fraction: "50",
    });
    expect(
      formatMoneyParts({ amountInMinorUnits: 0n, currency: "THB" }),
    ).toEqual({ open: "", close: "", symbol: "฿", whole: "0", fraction: "00" });
  });
});

describe("formatMoneyInput", () => {
  test("renders plain input text that parses back to the same satang", () => {
    for (const amount of [1n, 110n, 1_200_000n, 9_999_999_999n]) {
      const text = formatMoneyInput({
        amountInMinorUnits: amount,
        currency: "THB",
      });
      expect(text).not.toMatch(/[฿,]/);
      expect(parseMoneyInput({ text, currency: "THB" })).toEqual({
        ok: true,
        value: amount,
      });
    }
    expect(
      formatMoneyInput({ amountInMinorUnits: 12_050n, currency: "THB" }),
    ).toBe("120.50");
  });

  test("marks negatives with a plain hyphen and leaves zero unsigned", () => {
    expect(
      formatMoneyInput({ amountInMinorUnits: -12_050n, currency: "THB" }),
    ).toBe("-120.50");
    expect(formatMoneyInput({ amountInMinorUnits: 0n, currency: "THB" })).toBe(
      "0.00",
    );
  });
});
