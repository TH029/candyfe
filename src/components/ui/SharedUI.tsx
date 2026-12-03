import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clipboard,
  FileText,
  Folder,
  Highlighter,
  Info,
  Layers,
  Package,
  Paperclip,
  PenTool,
  Pencil,
  Printer,
  Ruler,
  Scissors,
  Sparkles,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import { Product, StockStatus, ToastMessage } from '../../types';
import { getStockStatus, getStockStatusMeta } from '../../utils/businessLogic';

export function ProductThumb({
  product,
  size = 'md',
}: {
  product: Pick<Product, 'name' | 'image' | 'iconKey' | 'category'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'card';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims = {
    xs: 'w-8 h-8 rounded-lg',
    sm: 'w-10 h-10 rounded-lg',
    md: 'w-12 h-12 rounded-xl',
    lg: 'w-20 h-20 rounded-xl',
    card: 'w-full h-28 rounded-xl',
    xl: 'w-full h-44 rounded-xl',
  }[size];

  const iconSize = {
    xs: 15,
    sm: 18,
    md: 20,
    lg: 28,
    card: 36,
    xl: 44,
  }[size];

  const renderCategoryIcon = () => {
    const key = product.iconKey;
    if (key.includes('notebook') || key.includes('planner') || key.includes('sketchbook') || key.includes('binding')) {
      return <BookOpen size={iconSize} className="text-[#1E5EFF]" />;
    }
    if (key.includes('pen') || key.includes('marker')) {
      return <PenTool size={iconSize} className="text-[#1E5EFF]" />;
    }
    if (key.includes('pencil') || key.includes('colored')) {
      return <Pencil size={iconSize} className="text-[#F79009]" />;
    }
    if (key.includes('highlighter')) {
      return <Highlighter size={iconSize} className="text-[#F79009]" />;
    }
    if (key.includes('paper') || key.includes('poster')) {
      return <FileText size={iconSize} className="text-[#0A2540]" />;
    }
    if (key.includes('binder')) {
      return <Folder size={iconSize} className="text-[#1E5EFF]" />;
    }
    if (key.includes('paperclip')) {
      return <Paperclip size={iconSize} className="text-[#5B6770]" />;
    }
    if (key.includes('scissors')) {
      return <Scissors size={iconSize} className="text-[#0A2540]" />;
    }
    if (key.includes('ruler')) {
      return <Ruler size={iconSize} className="text-[#1E5EFF]" />;
    }
    if (key.includes('printer')) {
      return <Printer size={iconSize} className="text-[#0A2540]" />;
    }
    if (key.includes('stapler') || key.includes('puncher')) {
      return <Clipboard size={iconSize} className="text-[#0A2540]" />;
    }
    if (key.includes('glue') || key.includes('tape') || key.includes('eraser')) {
      return <Layers size={iconSize} className="text-[#12B76A]" />;
    }
    return <Package size={iconSize} className="text-[#1E5EFF]" />;
  };

  if (!product.image || imgFailed) {
    return (
      <div
        className={`${dims} shrink-0 bg-gradient-to-br from-[#EAF1FF] to-[#F7F9FC] border border-[#DCE6FA] flex flex-col items-center justify-center overflow-hidden`}
      >
        {renderCategoryIcon()}
      </div>
    );
  }

  return (
    <div
      className={`${dims} shrink-0 bg-[#F7F9FC] border border-slate-200 overflow-hidden relative flex items-center justify-center`}
    >
      <img
        src={product.image}
        alt={product.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function StockStatusBadge({
  stock,
  minStock,
  compact = false,
}: {
  stock: number;
  minStock: number;
  compact?: boolean;
}) {
  const status: StockStatus = getStockStatus(stock, minStock);
  const meta = getStockStatusMeta(status);

  const Icon =
    status === 'agotado'
      ? XCircle
      : status === 'por_acabarse'
        ? AlertCircle
        : status === 'bajo_stock'
          ? AlertTriangle
          : CheckCircle2;

  return (
    <span
      title={meta.tooltip}
      className={`inline-flex items-center gap-1.5 border font-medium whitespace-nowrap shrink-0 rounded-md ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      } ${meta.badgeClass}`}
    >
      <Icon size={compact ? 11 : 13} className="shrink-0" />
      <span>{meta.label}</span>
    </span>
  );
}

export function StockProgressBar({
  stock,
  minStock,
}: {
  stock: number;
  minStock: number;
}) {
  const status = getStockStatus(stock, minStock);
  const meta = getStockStatusMeta(status);
  const healthyMax = Math.max(minStock * 3, 10);
  const pct = Math.min(100, Math.max(0, Math.round((stock / healthyMax) * 100)));

  return (
    <div className="w-full" title={`Disponible: ${stock} · Mínimo: ${minStock}`}>
      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${meta.barColor}`}
          style={{ width: `${stock === 0 ? 0 : Math.max(6, pct)}%` }}
        />
      </div>
    </div>
  );
}

export function QrCodeVisual({ value, size = 72 }: { value: string; size?: number }) {
  // Deterministic visual QR matrix based on string seed
  const cells = 9;
  const bits: boolean[] = [];
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const isCorner =
        (r < 3 && c < 3) ||
        (r < 3 && c >= cells - 3) ||
        (r >= cells - 3 && c < 3);
      if (isCorner) {
        const inner =
          (r === 1 && c === 1) ||
          (r === 1 && c === cells - 2) ||
          (r === cells - 2 && c === 1);
        const outer =
          r === 0 ||
          c === 0 ||
          r === cells - 1 ||
          c === cells - 1 ||
          r === 2 ||
          c === 2 ||
          r === cells - 3 ||
          c === cells - 3;
        bits.push(inner || outer);
      } else {
        hash = (hash * 1664525 + 1013904223) >>> 0;
        bits.push((hash & 1) === 1);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${cells * 10} ${cells * 10}`}
      className="bg-white p-1 border border-slate-200 rounded"
      aria-label={`Código QR ${value}`}
    >
      {bits.map((on, idx) => {
        if (!on) return null;
        const r = Math.floor(idx / cells);
        const c = idx % cells;
        return (
          <rect
            key={idx}
            x={c * 10 + 1}
            y={r * 10 + 1}
            width={8}
            height={8}
            fill="#0A2540"
          />
        );
      })}
    </svg>
  );
}

export function BarcodeVisual({ code }: { code: string }) {
  const digits = code.padEnd(13, '0').slice(0, 13).split('');
  return (
    <div className="inline-flex flex-col items-center bg-white px-2.5 py-1.5 border border-slate-200 rounded">
      <div className="flex items-end h-7 gap-[1.5px]" aria-hidden="true">
        {digits.map((d, idx) => {
          const w = (Number(d) % 3) + 1;
          return (
            <React.Fragment key={idx}>
              <span
                className="bg-[#0A2540] inline-block h-full"
                style={{ width: `${w}px` }}
              />
              <span className="bg-transparent inline-block h-full w-[1px]" />
            </React.Fragment>
          );
        })}
      </div>
      <span className="font-mono text-[10px] tracking-widest text-[#1B1F24] mt-0.5 tabular-nums">
        {code}
      </span>
    </div>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 max-w-md w-full pointer-events-none px-4"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const styles = {
          success: 'bg-[#0A2540] text-white border-[#12B76A]',
          error: 'bg-[#FEF3F2] text-[#B42318] border-[#F04438]',
          warning: 'bg-[#FFFAEB] text-[#B54708] border-[#F79009]',
          info: 'bg-[#EAF1FF] text-[#0A2540] border-[#1E5EFF]',
        }[t.type];

        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
              ? XCircle
              : t.type === 'warning'
                ? AlertTriangle
                : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium transition-all ${styles}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon size={17} className="shrink-0" />
              <span className="truncate whitespace-normal leading-snug">{t.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {t.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    t.onUndo?.();
                    onDismiss(t.id);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 underline-offset-2 whitespace-nowrap"
                >
                  <Undo2 size={12} />
                  {t.undoLabel || 'Deshacer'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                aria-label="Cerrar notificación"
                className="p-1 rounded hover:bg-black/10"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 p-4" aria-label="Cargando datos">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 bg-slate-100 rounded-xl animate-pulse flex items-center justify-between px-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-slate-200 rounded-lg" />
            <div className="w-40 h-3.5 bg-slate-200 rounded" />
          </div>
          <div className="w-20 h-3.5 bg-slate-200 rounded" />
        </div>
      ))}
    </div>
  );
}

export function AccessDeniedScreen({
  role,
  onGoBack,
}: {
  role: string;
  onGoBack: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center justify-center mb-4">
        <XCircle size={32} className="text-[#F04438]" />
      </div>
      <h2 className="text-xl font-bold text-[#0A2540]">Acceso denegado</h2>
      <p className="text-sm text-[#5B6770] max-w-md mt-2">
        Tu rol actual (<strong className="text-[#1B1F24]">{role}</strong>) no cuenta con permisos para acceder a este módulo. Comunícate con el administrador si necesitas autorización.
      </p>
      <button
        type="button"
        onClick={onGoBack}
        className="mt-6 px-5 py-2.5 rounded-xl bg-[#1E5EFF] text-white text-sm font-semibold hover:bg-[#164BE0] transition-colors"
      >
        Volver a Nueva Factura
      </button>
    </div>
  );
}

export function OnboardingBanner({
  show,
  onClose,
}: {
  show: boolean;
  onClose: () => void;
}) {
  if (!show) return null;
  return (
    <div className="bg-[#EAF1FF] border border-[#C7D9FF] rounded-xl p-3.5 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 text-xs text-[#0A2540]">
        <Sparkles size={16} className="text-[#1E5EFF] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Guía rápida de CandyFe Papelería</p>
          <p className="text-[#5B6770] mt-0.5">
            Atajos disponibles: <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px]">F2</kbd> Nuevo producto ·{' '}
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px]">F3</kbd> Buscar ·{' '}
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px]">Enter</kbd> Agrega 1er resultado en POS ·{' '}
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px]">Ctrl+E</kbd> Editar seleccionado.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="text-xs font-semibold text-[#1E5EFF] hover:underline whitespace-nowrap self-end sm:self-center"
      >
        Entendido
      </button>
    </div>
  );
}
