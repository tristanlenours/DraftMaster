// Write each distinct RGB image once, preserving the physical page geometry in points.
const pt = (mm) => ((mm * 72) / 25.4).toFixed(3);
async function rgb(image) {
  await image.decode();
  const canvas = document.createElement("canvas");
  const w = (canvas.width = image.naturalWidth),
    h = (canvas.height = image.naturalHeight);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  canvas.width = 0;
  const bytes = new Uint8Array(w * h * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) {
    bytes[j++] = data[i];
    bytes[j++] = data[i + 1];
    bytes[j++] = data[i + 2];
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return { w, h, bytes: await new Response(stream).blob() };
}
export async function sheetPdf(sheets, layout) {
  const encoder = new TextEncoder(),
    chunks = [],
    offsets = [0],
    kids = [],
    images = new Map();
  let length = 0,
    next = 3;
  function push(value) {
    const part = typeof value === "string" ? encoder.encode(value) : value;
    chunks.push(part);
    length += part.size ?? part.byteLength;
  }
  function obj(id, dict, bytes) {
    offsets[id] = length;
    push(id + " 0 obj\n<< " + dict);
    if (bytes) {
      push(" /Length " + bytes.size + " >>\nstream\n");
      push(bytes);
      push("\nendstream");
    } else push(" >>");
    push("\nendobj\n");
  }
  push("%PDF-1.7\n");
  const { widthMm: w, heightMm: h } = layout.page;
  for (const sheet of sheets) {
    let ops = "";
    const resources = new Set();
    for (const cell of sheet.querySelectorAll(".proxy-a4-cell")) {
      const img = cell.querySelector("img");
      let id = images.get(img.src);
      if (!id) {
        const result = await rgb(img);
        id = next++;
        images.set(img.src, id);
        obj(
          id,
          "/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Width " +
            result.w +
            " /Height " +
            result.h,
          result.bytes,
        );
      }
      resources.add("/I" + id + " " + id + " 0 R");
      const x = parseFloat(cell.style.left),
        y = parseFloat(cell.style.top);
      ops +=
        "q " +
        pt(layout.cellWidthMm) +
        " 0 0 " +
        pt(layout.cellHeightMm) +
        " " +
        pt(x) +
        " " +
        pt(h - y - layout.cellHeightMm) +
        " cm /I" +
        id +
        " Do Q\n";
    }
    ops += "0 G " + pt(0.2) + " w\n";
    for (const line of sheet.querySelectorAll("line")) {
      const [x, y, a, b] = ["x1", "y1", "x2", "y2"].map((k) => Number(line.getAttribute(k)));
      ops += pt(x) + " " + pt(h - y) + " m " + pt(a) + " " + pt(h - b) + " l S\n";
    }
    const content = next++,
      page = next++;
    obj(content, "", new Blob([ops]));
    kids.push(page + " 0 R");
    obj(
      page,
      "/Type /Page /Parent 2 0 R /MediaBox [0 0 " +
        pt(w) +
        " " +
        pt(h) +
        "] /Resources << /XObject << " +
        [...resources].join(" ") +
        " >> >> /Contents " +
        content +
        " 0 R",
    );
  }
  obj(1, "/Type /Catalog /Pages 2 0 R");
  obj(2, "/Type /Pages /Count " + kids.length + " /Kids [" + kids.join(" ") + "]");
  const start = length;
  push("xref\n0 " + next + "\n0000000000 65535 f \n");
  for (const offset of offsets.slice(1)) push(String(offset).padStart(10, "0") + " 00000 n \n");
  push("trailer\n<< /Size " + next + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
  return new Blob(chunks, { type: "application/pdf" });
}
