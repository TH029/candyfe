import React, { useEffect, useState } from 'react';
import {
  Battery,
  BookOpen,
  Copy,
  Eraser,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Highlighter,
  Layers,
  Maximize2,
  Package,
  Palette,
  Paperclip,
  PenTool,
  Pencil,
  Printer,
  Scissors,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { CategoriaProducto, ProductoInterno } from '../../types/pos';
import { IMG_CUADERNOS, IMG_ESCRITURA, IMG_PAPEL_OFICINA } from '../../data/candyfeSeed';

/**
 * Artículos de ejemplo que conservan su foto real propia.
 * Ningún otro artículo ni servicio hereda automáticamente estas 3 fotos genéricas.
 */
export const SAMPLE_PHOTO_OWNER_IDS = new Set([
  'prod-marcador',
  'prod-cuaderno-100',
  'prod-resma-carta',
]);

/**
 * Detecta si una ruta de imagen corresponde a alguna de las 3 fotos genéricas repetidas.
 */
export function isGenericSeedImagePath(raw?: string): boolean {
  if (!raw) return false;
  if (raw === IMG_CUADERNOS || raw === IMG_ESCRITURA || raw === IMG_PAPEL_OFICINA) return true;
  return (
    raw.includes('prod_cuaderno_universitario') ||
    raw.includes('prod_escritura_set') ||
    raw.includes('prod_papel_oficina')
  );
}

/**
 * Resuelve si un artículo tiene una foto propia válida para mostrar.
 * Prioridad: overrideSrc (vista previa en modal) -> imagenId en IndexedDB -> foto de muestra propia.
 */
export function resolveProductoPhotoSrc(
  producto: Pick<ProductoInterno, 'id' | 'imagen' | 'imagenId'>,
  fotosMap?: Record<string, string>,
  overrideSrc?: string | null
): string | null {
  if (overrideSrc !== undefined) {
    return overrideSrc || null;
  }

  if (producto.imagenId) {
    const stored = fotosMap?.[producto.imagenId];
    return stored || null;
  }

  const raw = producto.imagen || '';
  if (!raw) return null;

  if (raw.startsWith('data:')) return raw;

  if (isGenericSeedImagePath(raw)) {
    return SAMPLE_PHOTO_OWNER_IDS.has(producto.id) ? raw : null;
  }

  if (raw.startsWith('http') || raw.startsWith('/assets/') || raw.startsWith('./assets/')) {
    return raw;
  }

  return null;
}

interface PaletteEntry {
  bgClass: string;
  accentClass: string;
  textClass: string;
}

const COLOR_PALETTE: PaletteEntry[] = [
  { bgClass: 'from-blue-600 to-blue-800', accentClass: 'bg-blue-400/25', textClass: 'text-white' },
  { bgClass: 'from-emerald-600 to-teal-800', accentClass: 'bg-emerald-300/25', textClass: 'text-white' },
  { bgClass: 'from-violet-600 to-indigo-800', accentClass: 'bg-violet-300/25', textClass: 'text-white' },
  { bgClass: 'from-amber-500 to-orange-700', accentClass: 'bg-amber-200/30', textClass: 'text-white' },
  { bgClass: 'from-rose-500 to-pink-700', accentClass: 'bg-rose-200/30', textClass: 'text-white' },
  { bgClass: 'from-cyan-600 to-sky-800', accentClass: 'bg-cyan-300/25', textClass: 'text-white' },
  { bgClass: 'from-fuchsia-600 to-purple-800', accentClass: 'bg-fuchsia-200/25', textClass: 'text-white' },
  { bgClass: 'from-lime-600 to-green-800', accentClass: 'bg-lime-200/25', textClass: 'text-white' },
  { bgClass: 'from-sky-600 to-indigo-800', accentClass: 'bg-sky-200/25', textClass: 'text-white' },
  { bgClass: 'from-orange-500 to-red-700', accentClass: 'bg-orange-200/25', textClass: 'text-white' },
];

const BASE_SERVICE_STYLES: Record<
  string,
  {
    bgClass: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }
> = {
  'IMP-BN-C': {
    bgClass: 'from-slate-500 via-slate-600 to-slate-800',
    label: 'B/N CARTA',
    icon: Printer,
  },
  'IMP-BN-O': {
    bgClass: 'from-[#0F3460] via-[#164273] to-[#0A2540]',
    label: 'B/N OFICIO',
    icon: FileText,
  },
  'IMP-COLOR': {
    bgClass: 'from-rose-500 via-amber-400 to-sky-500',
    label: 'COLOR',
    icon: Palette,
  },
  'IMP-TAB': {
    bgClass: 'from-purple-700 via-fuchsia-600 to-amber-500',
    label: 'TABLOIDE',
    icon: Maximize2,
  },
};

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function pickCategoryIcon(
  nombre: string,
  categoria?: CategoriaProducto,
  esServicio?: boolean
): React.ComponentType<{ size?: number; className?: string }> {
  const text = nombre.toLowerCase();

  if (text.includes('fotocopia') || text.includes('copia')) return Copy;
  if (text.includes('impresi') || esServicio) return Printer;
  if (text.includes('cuaderno') || text.includes('libro') || text.includes('libreta')) return BookOpen;
  if (text.includes('marcador') || text.includes('resaltador')) return Highlighter;
  if (text.includes('esfero') || text.includes('lapicero') || text.includes('pluma')) return PenTool;
  if (text.includes('lápiz') || text.includes('lapiz') || text.includes('color')) return Pencil;
  if (text.includes('borrador') || text.includes('corrector')) return Eraser;
  if (text.includes('tijera') || text.includes('regla') || text.includes('bistur')) return Scissors;
  if (text.includes('carpeta') || text.includes('folder') || text.includes('archiv')) return FolderOpen;
  if (text.includes('cartulina') || text.includes('pliego')) return Layers;
  if (text.includes('resma')) return FileSpreadsheet;
  if (text.includes('hoja') || text.includes('papel') || text.includes('bond')) return FileText;
  if (text.includes('pila') || text.includes('bater')) return Battery;
  if (text.includes('cinta') || text.includes('pegante') || text.includes('colb')) return StickyNote;
  if (text.includes('clip') || text.includes('gancho') || text.includes('grap')) return Paperclip;

  switch (categoria) {
    case 'Cuadernos y Libros':
      return BookOpen;
    case 'Escritura y Marcadores':
      return PenTool;
    case 'Papel y Resmas':
      return FileText;
    case 'Arte y Escolar':
      return Palette;
    case 'Oficina y Archivo':
      return FolderOpen;
    case 'Impresión y Copias':
      return Printer;
    case 'Miscelánea':
      return Sparkles;
    default:
      return Package;
  }
}

function buildShortBadge(sku?: string, nombre?: string): string {
  const cleanSku = (sku || '').trim().toUpperCase();
  if (cleanSku) {
    const parts = cleanSku.split('-').filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0].slice(0, 3)}·${parts[1].slice(0, 3)}`;
    }
    return cleanSku.slice(0, 6);
  }
  const words = (nombre || '')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (nombre || 'ART').slice(0, 3).toUpperCase();
}

export interface ProductoAvatarProps {
  producto: Pick<
    ProductoInterno,
    'id' | 'sku' | 'nombre' | 'categoria' | 'imagen' | 'imagenId' | 'esServicio'
  >;
  fotosMap?: Record<string, string>;
  /** Permite mostrar una vista previa temporal o forzar null al pulsar "Quitar foto" en el formulario. */
  overrideSrc?: string | null;
  /** Variante de tamaño/layout para reutilizar en catálogo, carrito, tabla e inputs. */
  variant?: 'card' | 'thumb' | 'table' | 'preview';
  muted?: boolean;
  className?: string;
}

export function ProductoAvatar({
  producto,
  fotosMap,
  overrideSrc,
  variant = 'thumb',
  muted = false,
  className = '',
}: ProductoAvatarProps) {
  const src = resolveProductoPhotoSrc(producto, fotosMap, overrideSrc);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={producto.nombre || 'Foto del artículo'}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover ${muted ? 'grayscale opacity-60' : ''} ${className}`}
      />
    );
  }

  const skuUpper = (producto.sku || '').trim().toUpperCase();
  const baseServiceStyle = BASE_SERVICE_STYLES[skuUpper];
  const palette = COLOR_PALETTE[hashSeed(`${skuUpper}|${producto.nombre}`) % COLOR_PALETTE.length];
  const Icon = baseServiceStyle?.icon || pickCategoryIcon(producto.nombre, producto.categoria, producto.esServicio);
  const bgClass = baseServiceStyle?.bgClass || palette.bgClass;
  const label = baseServiceStyle?.label || buildShortBadge(producto.sku, producto.nombre);

  const iconSize =
    variant === 'card' ? 30 : variant === 'preview' ? 28 : variant === 'thumb' ? 18 : 16;

  return (
    <div
      aria-label={producto.nombre || 'Sin foto'}
      className={`relative w-full h-full flex flex-col items-center justify-center bg-gradient-to-br ${bgClass} text-white select-none overflow-hidden ${
        muted ? 'grayscale opacity-60' : ''
      } ${className}`}
    >
      {/* Sutil halo geométrico para diferenciar visualmente sin recargar */}
      <div className="absolute -top-4 -right-4 w-14 h-14 rounded-full bg-white/15 pointer-events-none" />
      <div className="absolute -bottom-5 -left-4 w-12 h-12 rounded-full bg-black/15 pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center justify-center gap-1 px-1 text-center">
        <div
          className={`flex items-center justify-center rounded-xl bg-white/20 backdrop-blur-[1px] ${
            variant === 'card' || variant === 'preview' ? 'p-2' : 'p-1'
          }`}
        >
          <Icon size={iconSize} className="text-white drop-shadow-xs" />
        </div>
        {(variant === 'card' || variant === 'preview') && (
          <span className="max-w-full truncate px-1.5 py-0.5 rounded bg-black/25 text-[10px] font-extrabold tracking-wider uppercase leading-none">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}
