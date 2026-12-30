import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { createSupabaseIdentity } from "../../../src/lumen/supabase-store.ts";

const id = "11111111-1111-4111-8111-111111111111";
const userWith = (sites: unknown, more: object = {}) => ({
  id,
  aud: "authenticated",
  email: "ami@example.test",
  app_metadata: sites === undefined ? {} : { sites_prives: sites },
  user_metadata: {},
  created_at: "2026-12-30T00:00:00Z",
  ...more,
});

interface Call {
  readonly route: string;
  readonly authorization: string;
  readonly body: Record<string, unknown>;
}

/** Real Supabase clients, talking to a recorded server. */
function setUp(answer: (route: string) => { status?: number; json: unknown }) {
  const calls: Call[] = [];
  const open = () =>
    createClient("https://project.example.test", "service-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const url = new URL(input instanceof Request ? input.url : input);
          const route = `${init?.method ?? "GET"} ${url.pathname}`;
          calls.push({
            route,
            authorization: new Headers(init?.headers).get("authorization") ?? "",
            body: (typeof init?.body === "string" ? JSON.parse(init.body) : {}) as Call["body"],
          });
          const { status = 200, json } = answer(route);
          return Promise.resolve(
            new Response(status === 204 ? null : JSON.stringify(json), {
              status,
              headers: { "Content-Type": "application/json" },
            }),
          );
        },
      },
    });
  const shared = open();
  return { calls, shared, identity: createSupabaseIdentity(shared, open) };
}

const signedIn = (user: object) => (route: string) =>
  route === "POST /auth/v1/token"
    ? {
        json: {
          access_token: "player-token",
          refresh_token: "r",
          token_type: "bearer",
          expires_in: 3600,
          user,
        },
      }
    : { json: route.startsWith("GET /rest") ? [] : user };
const refused = (status: number, code: string) => () => ({
  status,
  json: { error_code: code, code, msg: code, message: code },
});

describe("Supabase accounts", () => {
  it("opens the door to accounts that were given DraftMaster, and to them only", async () => {
    for (const [sites, allowed] of [
      [["voyages", "draftmaster"], true],
      [["voyages"], false],
      ["draftmaster", false],
      [undefined, false],
    ] as const) {
      const { identity } = setUp(signedIn(userWith(sites)));
      expect(await identity.checkPassword("ami@example.test", "secret")).toEqual({ id, allowed });
      expect(await identity.isAllowed(id)).toBe(allowed);
    }
  });

  it("closes it to a banned or deleted account", async () => {
    const banned = userWith(["draftmaster"], { banned_until: "2999-01-01T00:00:00Z" });
    expect(await setUp(signedIn(banned)).identity.isAllowed(id)).toBe(false);
    expect(await setUp(refused(404, "user_not_found")).identity.isAllowed(id)).toBe(false);
  });

  it("never signs the server's own client in as a player", async () => {
    const { calls, identity, shared } = setUp(signedIn(userWith(["draftmaster"])));
    await identity.checkPassword("ami@example.test", "secret");
    await shared.from("tournaments").select("id");
    expect(calls.at(-1)).toMatchObject({
      route: "GET /rest/v1/tournaments",
      authorization: "Bearer service-key",
    });
  });

  it("tells a wrong password from an outage", async () => {
    const wrong = setUp(refused(400, "invalid_credentials")).identity;
    expect(await wrong.checkPassword("ami@example.test", "faux")).toBeNull();
    const down = setUp(refused(500, "unexpected_failure")).identity;
    await expect(down.checkPassword("ami@example.test", "secret")).rejects.toThrow("Supabase");
    await expect(down.isAllowed(id)).rejects.toThrow("Supabase");
  });

  it("changes a password only with the current one", async () => {
    const good = setUp(signedIn(userWith(["draftmaster"])));
    expect(await good.identity.changePassword(id, "ancien", "nouveau-secret")).toBe(true);
    expect(good.calls.find(({ route }) => route.startsWith("PUT"))).toMatchObject({
      route: `PUT /auth/v1/admin/users/${id}`,
      body: { password: "nouveau-secret" },
    });

    const bad = setUp((route) =>
      route === "POST /auth/v1/token"
        ? refused(400, "invalid_credentials")()
        : { json: userWith(["draftmaster"]) },
    );
    expect(await bad.identity.changePassword(id, "faux", "nouveau-secret")).toBe(false);
    expect(bad.calls.some(({ route }) => route.startsWith("PUT"))).toBe(false);
  });

  it("sends a link to existing accounts only, without saying which ones exist", async () => {
    const { calls, identity } = setUp(() => ({ json: {} }));
    await identity.sendLink("ami@example.test", "https://draft.example.test/matchs");
    expect(calls[0]?.body).toMatchObject({ create_user: false });
    for (const code of ["otp_disabled", "email_address_not_authorized"])
      await setUp(refused(422, code)).identity.sendLink("x@example.test", "https://a.test");
    await expect(
      setUp(refused(500, "unexpected_failure")).identity.sendLink("x@a.test", "https://a.test"),
    ).rejects.toThrow("Supabase");
  });
});
