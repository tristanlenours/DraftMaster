import { describe, expect, it } from "vitest";

import {
  coloursLabel,
  eventLabel,
  isVeillee,
  ownTurns,
  percent,
  readSignInFragment,
  streakLabel,
  tallyLabel,
} from "../../../src/web/match-text.js";

describe("match texts", () => {
  it("names Arena events in a player's words", () => {
    expect(eventLabel("CubeDraft_Powered_20261215")).toBe("Powered Cube, décembre 2026");
    expect(eventLabel("Historic_Ladder")).toBe("Historique classé");
    expect(eventLabel("QuickDraft_FRA_20270103")).toBe("QuickDraft FRA, janvier 2027");
    expect(eventLabel("")).toBe("Session Arena");
  });

  it("writes results", () => {
    expect(tallyLabel({ wins: 3, losses: 1, draws: 0 })).toBe("3 victoires, 1 défaite");
    expect(tallyLabel({ wins: 0, losses: 2, draws: 1 })).toBe("0 victoire, 2 défaites, 1 nulle");
    expect(percent(2 / 3)).toBe("67 %");
    expect(percent(null)).toBe("—");
    expect([streakLabel(2), streakLabel(-1), streakLabel(0)]).toEqual([
      "2 victoires",
      "1 défaite",
      "—",
    ]);
    expect(coloursLabel("UG")).toBe("bleu-vert");
    expect(ownTurns(13)).toBe(7);
  });

  it("reads what an e-mail link brings back", () => {
    expect(readSignInFragment("#access_token=abc&type=magiclink")).toEqual({ accessToken: "abc" });
    expect(readSignInFragment("#error=access_denied&error_code=otp_expired")).toEqual({
      failed: true,
    });
    expect(readSignInFragment("")).toBeNull();
    expect(readSignInFragment("#quiz")).toBeNull();
  });
});

describe("events of Veillée", () => {
  it("names the cube drafted, and stays apart from Arena", () => {
    expect(eventLabel("Veillee_titou_tribal")).toBe("Veillée, Titou Tribal");
    expect(eventLabel("Veillee_autre_cube")).toBe("Veillée, autre cube");
    expect(eventLabel("Veillee")).toBe("Veillée");
    expect(isVeillee("CubeDraft_Powered_20261215")).toBe(false);
  });
});
