/** Backs printed behind single-faced cards on duplex sheets. */
import { loadBlobImage } from "./proxy-custom-editor.js";
import { loadCardBack } from "./proxy-custom-store.js";

const WIDTH = 1488; // 63 x 88 mm at 600 dpi
const HEIGHT = 2079;

/** Original DraftMaster design, deliberately distinct from the official Magic back. */
function drawDraftMasterBack(ctx) {
  ctx.fillStyle = "#0d1119";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 80, WIDTH / 2, HEIGHT / 2, 1150);
  glow.addColorStop(0, "#31446b");
  glow.addColorStop(1, "#141b2b");
  ctx.fillStyle = glow;
  ctx.fillRect(75, 75, WIDTH - 150, HEIGHT - 150);
  ctx.strokeStyle = "#d9a92e";
  ctx.lineWidth = 10;
  ctx.strokeRect(105, 105, WIDTH - 210, HEIGHT - 210);
  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.lineWidth = 6;
  for (let turn = 0; turn < 12; turn++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.ellipse(0, 270, 110, 270, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#0d1119";
  ctx.beginPath();
  ctx.arc(0, 0, 215, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f3d98a";
  ctx.font = "700 190px Cinzel, Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DM", 0, 12);
  ctx.restore();
}

/** Returns a blob URL (to revoke by the caller), or null when `kind` is "none". */
export async function createCardBackUrl(kind) {
  if (kind === "none") return null;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (kind === "custom") {
    const blob = await loadCardBack();
    if (!blob) throw new Error("choisissez l’image du dos ou un autre dos de carte.");
    const image = await loadBlobImage(blob);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const scale = Math.max(WIDTH / width, HEIGHT / height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      image,
      (WIDTH - width * scale) / 2,
      (HEIGHT - height * scale) / 2,
      width * scale,
      height * scale,
    );
  } else drawDraftMasterBack(ctx);
  const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("dos de carte illisible.");
  return URL.createObjectURL(png);
}
