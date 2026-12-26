import { sizedImage } from "@/lib/image-loader";
import { readColours } from "@/lib/product-colour";

const side = 160;

async function read(source: string): Promise<string> {
  const image = new Image();
  image.src = source;
  await image.decode();
  const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return "";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return readColours(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height).colours.join(" ");
}

/** The photo goes through the site's own image address: a canvas may not read pixels from another host. */
export const coloursFromImage = (url: string) => read(sizedImage(url, 640));

export async function coloursFromFile(file: File) {
  const url = URL.createObjectURL(file);
  try { return await read(url); } finally { URL.revokeObjectURL(url); }
}
