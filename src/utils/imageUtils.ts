/**
 * Utilidades de optimización de imágenes en el navegador usando <canvas>.
 * Valida PNG, JPG y WEBP, nunca usa URL.createObjectURL para persistencia.
 */

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (ALLOWED_TYPES.includes(mime)) return true;
  return /\.(png|jpe?g|webp)$/i.test(file.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo de imagen.'));
      }
    };
    reader.onerror = () => reject(new Error('Error leyendo la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('La imagen no es válida o está dañada.'));
    img.src = src;
  });
}

function encodeCanvasCompact(canvas: HTMLCanvasElement, quality: number): {
  dataUrl: string;
  mimeType: string;
} {
  // Preferir WebP si el navegador lo codifica correctamente; fallback a JPEG
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return { dataUrl: webp, mimeType: 'image/webp' };
  }
  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    mimeType: 'image/jpeg',
  };
}

/**
 * Redimensiona y comprime una foto de pedido o remisión (máx ~1200 px de ancho, ~70% calidad).
 */
export async function compressPedidoImage(
  file: File,
  maxWidth = 1200,
  quality = 0.7
): Promise<{ dataUrl: string; mimeType: string; approxKb: number; width: number; height: number }> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Formato no compatible. Usa una imagen PNG, JPG o WEBP.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el procesador de imágenes.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Usar JPEG al 70% para compatibilidad universal con Tesseract y Gemini Vision
  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  const approxKb = Math.max(1, Math.round((jpegUrl.length * 0.75) / 1024));

  return {
    dataUrl: jpegUrl,
    mimeType: 'image/jpeg',
    approxKb,
    width: targetW,
    height: targetH,
  };
}

/**
 * Recorta al centro en formato cuadrado y redimensiona a máx 256×256 px (~80% calidad)
 * para avatares de operadores/perfil.
 */
export async function compressAvatarSquare(
  file: File,
  size = 256,
  quality = 0.8
): Promise<{ dataUrl: string; mimeType: string; approxKb: number }> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Formato no compatible. Usa una imagen PNG, JPG o WEBP.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const side = Math.min(srcW, srcH);
  const sx = Math.max(0, Math.round((srcW - side) / 2));
  const sy = Math.max(0, Math.round((srcH - side) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo procesar la foto de perfil.');
  }
  ctx.fillStyle = '#EAF1FF';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  const { dataUrl, mimeType } = encodeCanvasCompact(canvas, quality);
  const approxKb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));

  return { dataUrl, mimeType, approxKb };
}

/**
 * Recorta/ajusta al centro en formato cuadrado y redimensiona a máx 480×480 px (~75% calidad)
 * para fotos de artículos y servicios. Rellena fondo blanco para evitar fondos negros si un PNG
 * transparente se codifica como JPEG.
 */
export async function compressProductImage(
  file: File,
  size = 480,
  quality = 0.75
): Promise<{ dataUrl: string; mimeType: string; approxKb: number; width: number; height: number }> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Formato no compatible. Usa una imagen PNG, JPG o WEBP.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const side = Math.min(srcW, srcH);
  const targetSize = Math.max(1, Math.min(size, side));
  const sx = Math.max(0, Math.round((srcW - side) / 2));
  const sy = Math.max(0, Math.round((srcH - side) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo procesar la foto del artículo.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

  const { dataUrl, mimeType } = encodeCanvasCompact(canvas, quality);
  const approxKb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));

  return {
    dataUrl,
    mimeType,
    approxKb,
    width: targetSize,
    height: targetSize,
  };
}

/**
 * Extrae el contenido base64 sin el prefijo "data:image/...;base64,".
 */
export function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}
