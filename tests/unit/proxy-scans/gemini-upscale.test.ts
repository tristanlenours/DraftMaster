import { expect, it } from "vitest";
import { upscaleProxy } from "../../../src/proxy-scans/gemini-upscale.ts";

it("requests 4K with a server header and reads image parts after text", async () => {
  const image = await upscaleProxy("input", "test-only", (url, init) => {
    expect(typeof url === "string" ? url : "").not.toContain("test-only");
    expect(init?.headers).toMatchObject({ "x-goog-api-key": "test-only" });
    expect(JSON.parse(typeof init?.body === "string" ? init.body : "{}")).toMatchObject({
      generationConfig: { imageConfig: { imageSize: "4K" } },
    });
    return Promise.resolve(
      Response.json({
        candidates: [
          {
            content: {
              parts: [{ text: "ok" }, { inlineData: { mimeType: "image/png", data: "output" } }],
            },
          },
        ],
      }),
    );
  });
  expect(image).toBe("data:image/png;base64,output");
});
it("rejects errors and missing images", async () => {
  for (const status of [200, 429]) {
    await expect(
      upscaleProxy("input", "test-only", () => Promise.resolve(Response.json({}, { status }))),
    ).rejects.toThrow();
  }
});
