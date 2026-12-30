import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import { openPacket } from "../../mtgcoachdraft/packet.mjs";
import { createRequestHandler } from "../../scripts/serve-web.mjs";

it("publishes only the signed MTGCoachDraft packet without a device token", async () => {
  const server = createServer(createRequestHandler());
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Missing address");
    const res = await fetch("http://127.0.0.1:" + String(addr.port) + "/api/mtgcoachdraft/v1");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(readFileSync("mtgcoachdraft/v1.json", "utf8"));
  } finally {
    server.close();
  }
});

it("refuses a packet that Veillée did not sign", () => {
  const packet = readFileSync("mtgcoachdraft/v1.json", "utf8");
  expect(openPacket(packet).revision).toBeGreaterThan(0);
  expect(() => openPacket(packet.replace("MTGCoachDraft", "MTGCoachOther"))).toThrow(
    "Bad signature",
  );
});
