interface ImageResponse {
  candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[];
}

export async function upscaleProxy(
  image: string,
  key: string,
  request: typeof fetch,
): Promise<string> {
  const response = await request(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent",
    {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(150000),
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: "Restore and upscale this exact playing card scan. Return just the entire flat card, edge to edge, original proportions. Preserve every printed character verbatim, all symbols, borders, colors, artwork and credits. No translation, cropping, additions or redesign.",
              },
              { inlineData: { mimeType: "image/png", data: image } },
            ],
          },
        ],
        generationConfig: { responseModalities: ["IMAGE"], imageConfig: { imageSize: "4K" } },
      }),
    },
  );
  if (!response.ok) throw new Error("Gemini unavailable");
  const payload = (await response.json()) as ImageResponse;
  const output = payload.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (!output?.data || (output.mimeType !== "image/png" && output.mimeType !== "image/jpeg"))
    throw new Error("Missing image");
  return `data:${output.mimeType};base64,${output.data}`;
}
