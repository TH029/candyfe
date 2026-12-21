/**
 * Utilidades para interpretar texto extraído de fotos de pedidos/remisiones
 * y generar fechas/horas en zona horaria de Colombia (America/Bogota, UTC-5).
 */

import { OrigenFechaPedido } from '../types/pos';

export interface ParsedPedidoText {
  proveedor: string;
  productosNotas: string;
  valorTotal: number | null;
  fechaHoraInput: string; // YYYY-MM-DDTHH:mm (hora Colombia)
  origenFecha: OrigenFechaPedido;
}

/**
 * Devuelve la fecha/hora actual en Colombia (UTC-5) formateada para <input type="datetime-local">.
 */
export function getNowColombiaInput(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (year < 2020 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Detecta fecha en formatos DD/MM/YYYY, DD-MM-YYYY, DD/MM/YY o YYYY-MM-DD.
 */
export function detectDateInText(text: string): string | null {
  const isoMatch = /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/.exec(text);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYmd(y, m, d)) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  const latMatch = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/.exec(text);
  if (latMatch) {
    const d = Number(latMatch[1]);
    const m = Number(latMatch[2]);
    let y = Number(latMatch[3]);
    if (y < 100) y += 2000;
    if (isValidYmd(y, m, d)) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  return null;
}

/**
 * Detecta hora en formatos 12h ("10:30 am", "2:15 p.m.") o 24h ("14:00").
 */
export function detectTimeInText(text: string): string | null {
  const ampmMatch = /\b(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)/i.exec(text);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const min = Number(ampmMatch[2]);
    const isPm = ampmMatch[3].toLowerCase().startsWith('p');
    if (h >= 1 && h <= 12 && min >= 0 && min <= 59) {
      if (isPm && h !== 12) h += 12;
      if (!isPm && h === 12) h = 0;
      return `${pad2(h)}:${pad2(min)}`;
    }
  }

  const h24Match = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);
  if (h24Match) {
    return `${pad2(Number(h24Match[1]))}:${pad2(Number(h24Match[2]))}`;
  }

  return null;
}

/**
 * Intenta detectar el valor total monetario en COP desde el texto OCR.
 */
export function detectTotalAmountInText(text: string): number | null {
  const lines = text.split(/\r?\n/);
  const totalRegex = /(total|valor|pagar|neto|subtotal)\s*[:$]?\s*\$?\s*([\d.,\s]{3,14})/i;
  for (const line of lines) {
    const m = totalRegex.exec(line);
    if (m) {
      const digits = m[2].replace(/[^\d]/g, '');
      const val = Number(digits);
      if (Number.isFinite(val) && val >= 100 && val <= 100_000_000) {
        return Math.round(val);
      }
    }
  }
  return null;
}

/**
 * Parsea texto libre de una remisión/nota en campos sugeridos editables.
 */
export function parsePedidoOcrText(rawText: string, now: Date = new Date()): ParsedPedidoText {
  const cleaned = (rawText || '').trim();
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  const detectedDate = detectDateInText(cleaned);
  const detectedTime = detectTimeInText(cleaned);
  const fallbackNow = getNowColombiaInput(now);
  const [fallbackDate, fallbackTime] = fallbackNow.split('T');

  const hasDetected = Boolean(detectedDate || detectedTime);
  const fechaHoraInput = `${detectedDate || fallbackDate}T${detectedTime || fallbackTime}`;

  const proveedorLine =
    lines.find((l) => /(proveedor|distribuidora|remitente|papeler[ií]a|surtidora|de:)/i.test(l)) ||
    lines[0] ||
    '';

  const proveedor = proveedorLine
    .replace(/^(proveedor|remitente|de)\s*:\s*/i, '')
    .slice(0, 80);

  return {
    proveedor,
    productosNotas: lines.slice(0, 12).join('\n'),
    valorTotal: detectTotalAmountInText(cleaned),
    fechaHoraInput,
    origenFecha: hasDetected ? 'foto' : 'sistema',
  };
}
