// The engine is written, measured and signed in Veillée (moteurs/draft). The site only distributes it.
import { readFileSync } from "node:fs";
import { openPacket } from "./packet.mjs";

const { revision } = openPacket(readFileSync(new URL("./v1.json", import.meta.url), "utf8"));
console.log(`MTGCoachDraft ${revision}: signature and contract verified.`);
