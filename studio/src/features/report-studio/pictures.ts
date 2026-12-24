/** A file this size is kept as it is. The report validator has the same limit. */
const KEPT_BYTES = 2 * 1024 * 1024;
/** A picture that is drawn again gets smaller than that, so a report of 5 MiB has room for several. */
const DRAWN_BYTES = 1024 * 1024;
/** 300 dots per inch over the width of an A4 page. */
const DRAWN_PIXELS = 2480;
/** The PDF writer leaves out a picture with more pixels. */
const PRINTED_PIXELS = 10_000_000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface Picture { name: string; src: string; width: number; height: number; reduced: boolean }
export type PictureError = "imageTypeError" | "imageSizeError";

/** Phones store a photo sideways with a note to turn it. Browsers follow the note, PDF readers do not. */
function isTurned(view: DataView): boolean {
  for (let at = 2; at + 4 <= view.byteLength && view.getUint8(at) === 0xff && view.getUint8(at + 1) !== 0xda; at += 2 + view.getUint16(at + 2)) {
    if (view.getUint8(at + 1) !== 0xe1 || view.getUint32(at + 4) !== 0x45786966) continue;
    const tiff = at + 10, little = view.getUint16(tiff) === 0x4949, list = tiff + view.getUint32(tiff + 4, little);
    for (let entry = list + 2, left = view.getUint16(list, little); left > 0; entry += 12, left--) {
      if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little) > 1;
    }
  }
  return false;
}

/** Whether the PDF writer can use the file as it is: an upright JPEG, or a PNG with 8 bits per channel that is not interlaced. */
async function isPrintable(file: File): Promise<boolean> {
  const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  try {
    if (file.type === "image/png") return view.getUint8(24) === 8 && view.getUint8(28) === 0;
    return file.type === "image/jpeg" && !isTurned(view);
  } catch { return file.type === "image/jpeg"; }
}

async function draw(bitmap: ImageBitmap, jpeg: boolean): Promise<{ blob: Blob; width: number; height: number }> {
  let scale = Math.min(1, DRAWN_PIXELS / Math.max(bitmap.width, bitmap.height));
  for (;;) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encode = (type: string) => new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("encode")), type, 0.88));
    let blob = await encode(jpeg ? "image/jpeg" : "image/png");
    if (!jpeg && blob.size > DRAWN_BYTES) {
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let opaque = true;
      for (let at = 3; opaque && at < data.length; at += 4) opaque = data[at] === 255;
      if (opaque) blob = await encode("image/jpeg");
    }
    if (blob.size <= DRAWN_BYTES) return { blob, width: canvas.width, height: canvas.height };
    scale *= Math.min(0.9, Math.sqrt(DRAWN_BYTES / blob.size));
  }
}

const dataUri = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Reads a picture for a report. One that the report cannot hold or the PDF cannot print is drawn again. */
export async function readPicture(file: File): Promise<Picture | PictureError> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return "imageTypeError";
  if (file.size > MAX_FILE_BYTES) return "imageSizeError";
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    if (file.size <= KEPT_BYTES && width * height <= PRINTED_PIXELS && await isPrintable(file)) return { name: file.name, src: await dataUri(file), width, height, reduced: false };
    const drawn = await draw(bitmap, file.type === "image/jpeg");
    return { name: file.name, src: await dataUri(drawn.blob), width, height, reduced: drawn.width < width };
  } catch {
    return "imageTypeError";
  } finally { bitmap?.close(); }
}
