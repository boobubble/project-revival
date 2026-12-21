import { alertPixel } from "./notification-state";

/** Recolours the active favicon red in the browser; the stored favicon and the logo are untouched. */
export async function alertFaviconUrl(href: string, label: string): Promise<string> {
  const image = new Image();
  image.src = href;
  await image.decode();
  // 64px keeps the number sharp when the browser scales the icon down to tab size.
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  context.drawImage(image, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size);
  const data = pixels.data;
  for (let at = 0; at < data.length; at += 4) {
    const [r, g, b] = alertPixel(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0);
    data[at] = r;
    data[at + 1] = g;
    data[at + 2] = b;
  }
  context.putImageData(pixels, 0, 0);
  // The count sits on a white pill in the lower-right corner; the icon's outline stays visible.
  const height = 38;
  const width = Math.min(size, label.length === 1 ? 38 : label.length === 2 ? 52 : 64);
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.roundRect(size - width, size - height, width, height, 12);
  context.fill();
  context.fillStyle = "#b00020";
  context.font = `800 ${label.length > 2 ? 30 : 34}px Arial, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, size - width / 2, size - height / 2 + 2, width - 4);
  return canvas.toDataURL("image/png");
}
