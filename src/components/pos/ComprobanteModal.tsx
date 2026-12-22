import React, { useEffect, useRef, useState } from 'react';
import { Printer, ReceiptText, X } from 'lucide-react';
import { ConfiguracionNegocio, VentaInterna } from '../../types/pos';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import { formatTicketNumber } from '../../utils/posLogic';

interface ComprobanteModalProps {
  venta: VentaInterna;
  config: ConfiguracionNegocio;
  autoPrint?: boolean;
  onClose: () => void;
  onNewSale?: () => void;
}

const DYNAMIC_PAGE_STYLE_ID = 'candyfe-dynamic-page';
const TICKET_FONT_SCALE_KEY = 'candyfe_ticket_font_scale';
const MIN_TICKET_FONT_SCALE = 75;
const MAX_TICKET_FONT_SCALE = 125;
const STEP_TICKET_FONT_SCALE = 5;
const DEFAULT_TICKET_FONT_SCALE = 100;

function clampTicketFontScale(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_TICKET_FONT_SCALE;
  const snapped = Math.round(raw / STEP_TICKET_FONT_SCALE) * STEP_TICKET_FONT_SCALE;
  return Math.min(MAX_TICKET_FONT_SCALE, Math.max(MIN_TICKET_FONT_SCALE, snapped));
}

function loadTicketFontScale(): number {
  try {
    const saved = window.localStorage.getItem(TICKET_FONT_SCALE_KEY);
    if (saved !== null && saved.trim() !== '') {
      return clampTicketFontScale(Number(saved));
    }
  } catch {
    // Ignorar errores de acceso a localStorage
  }
  return DEFAULT_TICKET_FONT_SCALE;
}

function buildDynamicPageCss(formato: '80mm' | '58mm' | 'carta'): string {
  if (formato === '58mm') {
    return '@page { size: 58mm auto; margin: 0; }';
  }
  if (formato === '80mm') {
    return '@page { size: 80mm auto; margin: 0; }';
  }
  return '@page { size: letter portrait; margin: 12mm; }';
}

export function ComprobanteModal({
  venta,
  config,
  autoPrint = false,
  onClose,
  onNewSale,
}: ComprobanteModalProps) {
  const [formato, setFormato] = useState<'80mm' | '58mm' | 'carta'>(
    config.formatoReciboDefecto === '58mm' ||
      config.formatoReciboDefecto === '80mm' ||
      config.formatoReciboDefecto === 'carta'
      ? config.formatoReciboDefecto
      : '58mm'
  );
  const [fontScale, setFontScale] = useState<number>(loadTicketFontScale);
  const hasAutoPrintedRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(TICKET_FONT_SCALE_KEY, String(fontScale));
    } catch {
      // Ignorar errores de acceso a localStorage
    }
  }, [fontScale]);

  // Inyecta y reemplaza un único <style id="candyfe-dynamic-page"> para @page según formato
  useEffect(() => {
    let styleEl = document.getElementById(DYNAMIC_PAGE_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = DYNAMIC_PAGE_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildDynamicPageCss(formato);
  }, [formato]);

  // Limpia el <style> dinámico al desmontar el modal para no acumular reglas en Electron/Chromium
  useEffect(() => {
    return () => {
      const styleEl = document.getElementById(DYNAMIC_PAGE_STYLE_ID);
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
    };
  }, []);

  useEffect(() => {
    if (!autoPrint) return;
    if (hasAutoPrintedRef.current === venta.id) return;
    hasAutoPrintedRef.current = venta.id;

    const timer = window.setTimeout(() => {
      window.print();
    }, 250);

    return () => window.clearTimeout(timer);
  }, [autoPrint, venta.id]);

  const widthClass =
    formato === '58mm'
      ? 'max-w-[248px] print-format-58mm'
      : formato === '80mm'
        ? 'max-w-[360px] print-format-80mm'
        : 'max-w-[640px] print-format-carta';

  const ticketScaleStyle = {
    '--ticket-scale': String(fontScale / 100),
  } as React.CSSProperties;

  const printTipText =
    formato === '58mm'
      ? 'Impresora POS-58 · tamaño 58 x 297mm (o 58 x 210mm para recibos cortos) · márgenes: Ninguno · desmarca Encabezados y pies de página.'
      : formato === '80mm'
        ? 'Impresora térmica 80 mm · márgenes: Ninguno · desmarca Encabezados y pies de página.'
        : 'Elige una impresora de hojas o Guardar como PDF · tamaño: Carta / Letter · desmarca Encabezados y pies de página.';

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 bg-[#0A2540]/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="comprobante-modal-title"
    >
      <div className="print-modal-card bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Toolbar (hidden on print) */}
        <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ReceiptText size={18} className="text-[#1E5EFF] shrink-0" />
            <h2
              id="comprobante-modal-title"
              className="text-sm font-bold text-[#0A2540] truncate"
            >
              Comprobante interno · {formatTicketNumber(venta.numeroTicket)}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div
              role="group"
              aria-label="Formato de impresión"
              className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]"
            >
              {(
                [
                  { id: '58mm', label: 'Térmico 58 mm' },
                  { id: '80mm', label: 'Térmico 80 mm' },
                  { id: 'carta', label: 'Tamaño Carta' },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setFormato(fmt.id)}
                  className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap ${
                    formato === fmt.id
                      ? 'bg-white text-[#1E5EFF] shadow-xs'
                      : 'text-slate-600 hover:text-[#0A2540]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
            <div
              role="group"
              aria-label="Tamaño de letra del comprobante"
              className="inline-flex items-center rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]"
            >
              <button
                type="button"
                onClick={() =>
                  setFontScale((prev) => clampTicketFontScale(prev - STEP_TICKET_FONT_SCALE))
                }
                disabled={fontScale <= MIN_TICKET_FONT_SCALE}
                aria-label="Reducir tamaño de letra"
                title="Reducir tamaño de letra (5%)"
                className="px-1.5 py-1 rounded-md font-bold text-slate-700 hover:bg-white hover:text-[#1E5EFF] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                A-
              </button>
              <span
                data-testid="ticket-font-scale-value"
                aria-live="polite"
                className="px-1.5 min-w-[40px] text-center font-semibold text-[#0A2540] tabular-nums select-none"
              >
                {fontScale}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setFontScale((prev) => clampTicketFontScale(prev + STEP_TICKET_FONT_SCALE))
                }
                disabled={fontScale >= MAX_TICKET_FONT_SCALE}
                aria-label="Aumentar tamaño de letra"
                title="Aumentar tamaño de letra (5%)"
                className="px-1.5 py-1 rounded-md font-bold text-slate-700 hover:bg-white hover:text-[#1E5EFF] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                A+
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar comprobante"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Printable Ticket Content */}
        <div className="print-ticket-scroll flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 bg-slate-100 flex justify-center">
          <div
            data-testid="comprobante-imprimible"
            style={ticketScaleStyle}
            className={`print-ticket-container w-full ${widthClass} bg-white border border-slate-300 shadow-sm p-4 text-[#111827] font-mono leading-[1.28] h-fit`}
          >
            {/* Fixed Business Header */}
            <div className="text-center border-b border-dashed border-slate-400 pb-3 space-y-0.5">
              <p className="font-bold text-[1.18em] tracking-tight uppercase">
                {config.nombreComercial}
              </p>
              <p className="font-medium">{config.propietaria}</p>
              <p className="font-medium tabular-nums">NIT: {config.nit}</p>
              <p>{config.direccion}</p>
              <p className="font-bold pt-0.5">No responsable de IVA</p>
            </div>

            {/* Receipt Title & Consecutive Number */}
            <div className="text-center py-2.5 border-b border-dashed border-slate-400">
              <p className="font-extrabold text-[1.12em] tracking-wide">
                COMPROBANTE DE VENTA
              </p>
              <p className="font-bold tabular-nums mt-0.5 whitespace-nowrap">
                {formatTicketNumber(venta.numeroTicket)}
              </p>
              <p className="text-[0.95em] text-slate-600 mt-0.5">
                Fecha: {formatDateTimeCO(venta.fecha)}
              </p>
            </div>

            {/* Customer & Payment Metadata */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-0.5 text-[0.95em]">
              <p>
                <strong>Cliente:</strong> {venta.clienteNombre}
              </p>
              {venta.clienteDocumento && (
                <p>
                  <strong>Doc/NIT:</strong> {venta.clienteDocumento}
                </p>
              )}
              <p>
                <strong>Atiende:</strong> {venta.atendidoPor}
              </p>
              <p>
                <strong>Pago:</strong> {venta.metodoPago}
                {(venta.metodoPago === 'Transferencia' || venta.metodoPago === 'Mixto') &&
                venta.billeteraTransferencia
                  ? ` (${venta.billeteraTransferencia})`
                  : ''}
              </p>
              {(venta.metodoPago === 'Transferencia' || venta.metodoPago === 'Mixto') &&
                venta.referenciaTransferencia && (
                  <p className="break-words">
                    <strong>Ref.:</strong> {venta.referenciaTransferencia}
                  </p>
                )}
              {venta.metodoPago === 'Mixto' && (
                <p className="tabular-nums">
                  Efec.: <span className="whitespace-nowrap">{formatCOP(venta.montoEfectivo || 0)}</span> · Transf.:{' '}
                  <span className="whitespace-nowrap">{formatCOP(venta.montoTransferencia || 0)}</span>
                </p>
              )}
              {(venta.metodoPago === 'Transferencia' || venta.metodoPago === 'Mixto') &&
                venta.transferenciaVerificada && (
                  <p className="text-[0.88em] font-semibold">Transferencia verificada en app</p>
                )}
              {venta.estado === 'Anulada' && (
                <div className="text-[#B42318] font-bold pt-1 space-y-0.5 break-words">
                  <p>*** COMPROBANTE ANULADO ***</p>
                  {venta.motivoAnulacion && (
                    <p className="font-normal">Motivo: {venta.motivoAnulacion}</p>
                  )}
                  {venta.anuladaEn && (
                    <p className="font-normal">Fecha anulación: {formatDateTimeCO(venta.anuladaEn)}</p>
                  )}
                </div>
              )}
            </div>

            {/* Detail Table (NO IVA) */}
            <table className="w-full my-3 border-collapse text-[0.94em]">
              <thead>
                <tr className="border-b border-slate-400 text-left text-[0.92em]">
                  <th className="py-1 pr-1 font-bold whitespace-nowrap">Cant.</th>
                  <th className="py-1 pr-1 font-bold">Descripción</th>
                  <th className="py-1 pr-1 font-bold text-right whitespace-nowrap">V. Unit.</th>
                  <th className="py-1 font-bold text-right whitespace-nowrap">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dotted divide-slate-300">
                {venta.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`} className="align-top">
                    <td className="py-1.5 pr-1 tabular-nums">{item.cantidad}</td>
                    <td className="py-1.5 pr-1 break-words">{item.descripcion}</td>
                    <td className="py-1.5 pr-1 text-right tabular-nums whitespace-nowrap">
                      {formatCOP(item.valorUnitario)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums font-semibold whitespace-nowrap">
                      {formatCOP(item.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals (NO IVA) */}
            <div className="border-t border-b border-dashed border-slate-400 py-2.5 space-y-1">
              {typeof venta.subtotalBruto === 'number' &&
                ((venta.descuentoCop || 0) > 0 || (venta.redondeoCop || 0) !== 0) && (
                  <div className="flex items-center justify-between gap-2 text-[0.95em]">
                    <span>Subtotal</span>
                    <span className="tabular-nums whitespace-nowrap">{formatCOP(venta.subtotalBruto)}</span>
                  </div>
                )}
              {(venta.descuentoCop || 0) > 0 && (
                <div className="flex items-center justify-between gap-2 text-[0.95em]">
                  <span className="break-words">
                    Descuento{venta.descuentoMotivo ? ` (${venta.descuentoMotivo})` : ''}
                  </span>
                  <span className="tabular-nums whitespace-nowrap">
                    -{formatCOP(venta.descuentoCop || 0)}
                  </span>
                </div>
              )}
              {(venta.redondeoCop || 0) !== 0 && (
                <div className="flex items-center justify-between gap-2 text-[0.95em]">
                  <span>Ajuste redondeo</span>
                  <span className="tabular-nums whitespace-nowrap">{formatCOP(venta.redondeoCop || 0)}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-[1.16em] font-extrabold">
                <span>TOTAL A PAGAR</span>
                <span className="tabular-nums whitespace-nowrap">{formatCOP(venta.totalPagar)}</span>
              </div>
              {venta.metodoPago === 'Efectivo' && (
                <>
                  <div className="flex items-center justify-between gap-2 text-[0.95em]">
                    <span>Recibido en efectivo</span>
                    <span className="tabular-nums whitespace-nowrap">{formatCOP(venta.montoRecibido)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[0.95em] font-bold">
                    <span>Vueltas</span>
                    <span className="tabular-nums whitespace-nowrap">{formatCOP(venta.vueltas)}</span>
                  </div>
                </>
              )}
              {venta.metodoPago === 'Mixto' && (
                <div className="flex items-center justify-between gap-2 text-[0.95em]">
                  <span>Efectivo / Transf.</span>
                  <span className="tabular-nums whitespace-nowrap">
                    {formatCOP(venta.montoEfectivo || 0)} / {formatCOP(venta.montoTransferencia || 0)}
                  </span>
                </div>
              )}
              {venta.metodoPago === 'Fiado' && (
                <p className="text-[0.95em] font-semibold text-slate-700 pt-0.5">
                  Registrado como saldo fiado / crédito interno.
                </p>
              )}
              {venta.devoluciones && venta.devoluciones.length > 0 && (
                <div className="pt-1 border-t border-dotted border-slate-400 text-[0.88em] space-y-0.5">
                  <p className="font-bold">Devoluciones parciales registradas:</p>
                  {venta.devoluciones.map((d) => (
                    <p key={d.id} className="break-words tabular-nums">
                      -{formatCOP(d.totalDevuelto)} ({d.medioReembolso}) · {d.motivo}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {venta.observaciones && (
              <p className="mt-2.5 text-[0.95em] text-slate-700 break-words">
                <strong>Nota:</strong> {venta.observaciones}
              </p>
            )}

            {/* Espacio reservado para sello húmedo y firma física */}
            <div
              data-testid="recuadro-sello-firma"
              className="print-stamp-box mt-4 rounded-sm flex flex-col justify-end items-center px-2 py-1.5 text-center"
            >
              <span className="text-[0.82em] leading-tight font-sans font-bold text-slate-700">
                {config.propietaria || 'Candelaria Pérez García'}
              </span>
              <span className="text-[0.82em] leading-tight font-sans font-semibold text-slate-600">
                Sello / Firma — {config.nombreComercial}
              </span>
            </div>

            {/* Mandatory Legal Footer */}
            {(() => {
              const rawFooter = (config.leyendaPieTicket || '').trim();
              const includesGracias = /¡?\s*gracias por su compra\s*!?/i.test(rawFooter);
              return (
                <div className="print-ticket-footer mt-2.5 pt-2 border-t border-slate-300 text-center text-[0.88em] leading-[1.3] text-slate-700 space-y-1 break-words">
                  <p className="whitespace-pre-line break-words">{rawFooter}</p>
                  {!includesGracias && (
                    <p className="font-bold pt-0.5">¡Gracias por su compra!</p>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Actions Footer (hidden on print) */}
        <div className="px-3.5 py-2.5 border-t border-slate-200 bg-white space-y-2 no-print print:hidden shrink-0">
          <p className="text-[11px] leading-snug text-slate-600 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 py-1.5">
            <strong className="text-[#0A2540]">Ajuste en Windows:</strong> {printTipText}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Printer size={16} />
              <span>Imprimir tirilla</span>
            </button>

            <div className="flex items-center gap-2">
              {onNewSale && (
                <button
                  type="button"
                  onClick={onNewSale}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-sm font-bold whitespace-nowrap"
                >
                  Nueva venta
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 whitespace-nowrap"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
