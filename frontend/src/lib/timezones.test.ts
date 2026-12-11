import { describe, expect, it } from "vitest";
import { modernTimeZone, modernTimeZones } from "./timezones";

describe("modernTimeZones", () => {
  it("replaces legacy names and removes duplicates", () => {
    expect(modernTimeZones(["Asia/Calcutta", "Asia/Kolkata", "Europe/Kiev", "UTC"])).toEqual([
      "Asia/Kolkata",
      "Europe/Kyiv",
      "UTC",
    ]);
  });
  it("maps a saved legacy value to its modern name", () => {
    expect(modernTimeZone("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(modernTimeZone("Europe/Paris")).toBe("Europe/Paris");
  });
});
