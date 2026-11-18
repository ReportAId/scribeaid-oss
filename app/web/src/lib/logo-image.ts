const MAX_WIDTH = 600;
const MAX_HEIGHT = 200;
const MAX_SVG_BYTES = 300_000;

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * A logo small enough to store with the doctor's settings: raster images
 * are scaled down to fit 600×200 and saved as PNG; SVGs are kept as they are.
 */
export async function logoDataUrl(file: File): Promise<string> {
  if (file.type === "image/svg+xml") {
    if (file.size > MAX_SVG_BYTES) throw new Error("Logo too large");
    return readAsDataUrl(file);
  }
  if (!file.type.startsWith("image/")) throw new Error("Not an image");
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / image.width, MAX_HEIGHT / image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/png");
}
