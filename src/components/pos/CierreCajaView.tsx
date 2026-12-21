import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Calculator,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Download,
  Lock,
  Plus,
  Printer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AbonoFiado,
  CierreCaja,
  CompraProveedor,
  ConfiguracionNegocio,
  FormatoRecibo,
  GastoMenor,
  IngresoBase,
  ProductoInterno,
  RelevoTurno,
  RetiroEfectivo,
  VentaInterna,
} from '../../types/pos';
import { DENOMINACIONES_BILLETES_COP, DENOMINACIONES_MONEDAS_COP } from '../../data/candyfeSeed';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import {
  buildAccountingCsv,
  buildMonthlyCsv,
  calculateArqueoTotal,
  calculateCashCloseSummary,
  calculateMonthlySummary,
  copyTextWithFallback,
  DesgloseTransferenciaKey,
  getPreviousLocalDateKey,
  getTodayLocalKey,
  isSameLocalDate,
} from '../../utils/posLogic';
import {
  getRemainingLockoutSeconds,
  PinLockoutState,
  registerFailedPinAttempt,
  verifyPinAgainstHash,
} from '../../utils/pinSecurity';
import { PrintTicketPortal } from './PrintTicketPortal';

const DYNAMIC_PAGE_STYLE_ID = 'candyfe-dynamic-page';

interface CierreCajaViewProps {
  config: ConfiguracionNegocio;
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  compras: CompraProveedor[];
  abonos: AbonoFiado[];
  cierres: CierreCaja[];
  productos?: ProductoInterno[];
  retiros?: RetiroEfectivo[];
  ingresosBase?: IngresoBase[];
  relevos?: RelevoTurno[];
  canSeeCosts?: boolean;
  cerradoPor: string;
  allowedPinHashes: string[];
  onAddGasto: (gasto: GastoMenor) => void;
  onDeleteGasto: (gastoId: string) => void;
  onDeleteAbono: (abonoId: string) => void;
  onAddRetiro?: (retiro: RetiroEfectivo) => void;
  onDeleteRetiro?: (retiroId: string) => void;
  onAddIngresoBase?: (ingreso: IngresoBase) => void;
  onDeleteIngresoBase?: (ingresoId: string) => void;
  onAddRelevo?: (relevo: RelevoTurno) => void;
  onGuardarCierre: (cierre: CierreCaja) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

type PendingPinDelete =
  | { tipo: 'gasto'; id: string; titulo: string; subtitulo: string; monto: number; nota: string }
  | { tipo: 'abono'; id: string; titulo: string; subtitulo: string; monto: number; nota: string }
  | { tipo: 'retiro'; id: string; titulo: string; subtitulo: string; monto: number; nota: string }
  | { tipo: 'ingreso'; id: string; titulo: string; subtitulo: string; monto: number; nota: string };

export function CierreCajaView({
  config,
  ventas,
  gastos,
  compras,
  abonos,
  cierres,
  productos = [],
  retiros = [],
  ingresosBase = [],
  relevos = [],
  canSeeCosts = false,
  cerradoPor,
  allowedPinHashes,
  onAddGasto,
  onDeleteGasto,
  onDeleteAbono,
  onAddRetiro,
  onDeleteRetiro,
  onAddIngresoBase,
  onDeleteIngresoBase,
  onAddRelevo,
  onGuardarCierre,
  onNotify,
}: CierreCajaViewProps) {
  const fechaKey = getTodayLocalKey();
  const [tab, setTab] = useState<'diario' | 'mensual'>('diario');
  const [mesKey, setMesKey] = useState(fechaKey.slice(0, 7));

  const defaultBase = cierres[0]?.baseInicial ?? config.baseInicialDefecto;
  const [baseInicialStr, setBaseInicialStr] = useState(String(defaultBase));
  const [efectivoContadoStr, setEfectivoContadoStr] = useState('');
  const [observaciones, setObservaciones] = useState('');

  // Arqueo por denominación COP
  const [showArqueo, setShowArqueo] = useState(false);
  const [arqueoCounts, setArqueoCounts] = useState<Record<string, number>>({});
  const arqueoTotal = useMemo(() => calculateArqueoTotal(arqueoCounts), [arqueoCounts]);

  // Gasto menor form
  const [gConcepto, setGConcepto] = useState('');
  const [gCategoria, setGCategoria] = useState('Insumos del local');
  const [gMonto, setGMonto] = useState('');

  // Retiro / consignación form
  const [rConcepto, setRConcepto] = useState('');
  const [rDestino, setRDestino] = useState('Propietaria / Casa');
  const [rMonto, setRMonto] = useState('');

  // Ingreso / aporte base form
  const [iConcepto, setIConcepto] = useState('');
  const [iMonto, setIMonto] = useState('');

  // Relevo de turno
  const [relEntrante, setRelEntrante] = useState('');
  const [relObs, setRelObs] = useState('');
  const [relevoAImprimir, setRelevoAImprimir] = useState<RelevoTurno | null>(null);
  const [relevoFormato, setRelevoFormato] = useState<FormatoRecibo>('58mm');

  // Modal unificado seguro para eliminar gasto/abono/retiro/ingreso con PIN
  const [pendingDelete, setPendingDelete] = useState<PendingPinDelete | null>(null);
  const [deletePin, setDeletePin] = useState('');
  const [deletePinError, setDeletePinError] = useState('');
  const [deleteLockout, setDeleteLockout] = useState<PinLockoutState>({
    failedAttempts: 0,
    lockedUntil: 0,
  });
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  // Modal de tirilla corta de cierre de caja (58mm con 48mm útil / 80mm)
  const [showCloseTicket, setShowCloseTicket] = useState(false);
  const [closeTicketFormat, setCloseTicketFormat] = useState<'58mm' | '80mm'>('58mm');

  useEffect(() => {
    if (!showCloseTicket) return;
    document.body.classList.add('candyfe-printing-close');
    let styleEl = document.getElementById(DYNAMIC_PAGE_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = DYNAMIC_PAGE_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      closeTicketFormat === '58mm'
        ? '@page { size: 58mm auto; margin: 0; }'
        : '@page { size: 80mm auto; margin: 0; }';
    return () => {
      document.body.classList.remove('candyfe-printing-close');
      const existing = document.getElementById(DYNAMIC_PAGE_STYLE_ID);
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
    };
  }, [showCloseTicket, closeTicketFormat]);

  // Aviso no bloqueante si el día anterior tuvo ventas sin cierre guardado
  const ayerSinCierre = useMemo(() => {
    const prevKey = getPreviousLocalDateKey(fechaKey);
    const tuvoVentas = ventas.some(
      (v) => v.estado === 'Registrada' && isSameLocalDate(v.fecha, prevKey)
    );
    const tieneCierre = cierres.some((c) => c.fecha === prevKey);
    return tuvoVentas && !tieneCierre ? prevKey : null;
  }, [fechaKey, ventas, cierres]);

  const verifyOwnerPinInternal = async (pin: string): Promise<string | null> => {
    const remaining = getRemainingLockoutSeconds(deleteLockout);
    if (remaining > 0) {
      return `Demasiados intentos fallidos. Espera ${remaining} s e intenta de nuevo.`;
    }
    if (!/^\d{4}$/.test(pin)) {
      return 'Ingresa un PIN numérico de 4 dígitos.';
    }
    if (allowedPinHashes.length === 0) {
      return 'No hay un PIN de Propietaria / Administrador configurado.';
    }
    let valid = false;
    for (const hash of allowedPinHashes) {
      if (await verifyPinAgainstHash(pin, hash)) {
        valid = true;
        break;
      }
    }
    if (!valid) {
      const nextLock = registerFailedPinAttempt(deleteLockout);
      setDeleteLockout(nextLock);
      const secs = getRemainingLockoutSeconds(nextLock);
      return secs > 0
        ? `PIN incorrecto. Bloqueado por ${secs} segundos.`
        : 'PIN de Propietaria / Administrador incorrecto.';
    }
    setDeleteLockout({ failedAttempts: 0, lockedUntil: 0 });
    return null;
  };

  const handleConfirmPendingDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDelete) return;
    setIsVerifyingPin(true);
    try {
      const err = await verifyOwnerPinInternal(deletePin);
      if (err) {
        setDeletePin('');
        setDeletePinError(err);
        return;
      }
      if (pendingDelete.tipo === 'gasto') onDeleteGasto(pendingDelete.id);
      else if (pendingDelete.tipo === 'abono') onDeleteAbono(pendingDelete.id);
      else if (pendingDelete.tipo === 'retiro') onDeleteRetiro?.(pendingDelete.id);
      else if (pendingDelete.tipo === 'ingreso') onDeleteIngresoBase?.(pendingDelete.id);
      setPendingDelete(null);
      setDeletePin('');
      setDeletePinError('');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const baseNum = Math.max(0, Math.round(Number(baseInicialStr) || 0));
  const contadoNum =
    efectivoContadoStr.trim() === ''
      ? 0
      : Math.max(0, Math.round(Number(efectivoContadoStr) || 0));

  const resumen = useMemo(
    () =>
      calculateCashCloseSummary({
        fechaKey,
        baseInicial: baseNum,
        efectivoContado: contadoNum,
        ventas,
        gastos,
        abonos,
        retiros,
        ingresosBase,
        compras,
      }),
    [fechaKey, baseNum, contadoNum, ventas, gastos, abonos, retiros, ingresosBase, compras]
  );

  const resumenMensual = useMemo(
    () =>
      calculateMonthlySummary({
        mesKey,
        ventas,
        gastos,
        abonos,
        retiros,
        ingresosBase,
        compras,
        productos,
      }),
    [mesKey, ventas, gastos, abonos, retiros, ingresosBase, compras, productos]
  );

  const handleRegistrarGasto = (e: React.FormEvent) => {
    e.preventDefault();
    const monto = Math.round(Number(gMonto) || 0);
    if (gConcepto.trim().length < 3 || monto <= 0) {
      onNotify('error', 'Ingresa un concepto válido y un monto mayor a 0.');
      return;
    }
    onAddGasto({
      id: `gst-${Date.now()}`,
      fecha: new Date().toISOString(),
      concepto: gConcepto.trim(),
      categoria: gCategoria,
      monto,
    });
    setGConcepto('');
    setGMonto('');
  };

  const handleRegistrarRetiro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRetiro) return;
    const monto = Math.round(Number(rMonto) || 0);
    if (rConcepto.trim().length < 3 || monto <= 0) {
      onNotify('error', 'Ingresa concepto y monto > 0 para el retiro.');
      return;
    }
    onAddRetiro({
      id: `ret-${Date.now()}`,
      fecha: new Date().toISOString(),
      concepto: rConcepto.trim(),
      destino: rDestino,
      monto,
      registradoPor: cerradoPor,
    });
    setRConcepto('');
    setRMonto('');
  };

  const handleRegistrarIngresoBase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddIngresoBase) return;
    const monto = Math.round(Number(iMonto) || 0);
    if (iConcepto.trim().length < 3 || monto <= 0) {
      onNotify('error', 'Ingresa concepto y monto > 0 para el aporte de base.');
      return;
    }
    onAddIngresoBase({
      id: `ing-${Date.now()}`,
      fecha: new Date().toISOString(),
      concepto: iConcepto.trim(),
      monto,
      registradoPor: cerradoPor,
    });
    setIConcepto('');
    setIMonto('');
  };

  const handleRegistrarRelevo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRelevo) return;
    if (relEntrante.trim().length < 2) {
      onNotify('error', 'Escribe el nombre de quien recibe el turno.');
      return;
    }
    const contadoFinal =
      efectivoContadoStr.trim() === '' ? resumen.efectivoEsperado : contadoNum;
    const rel: RelevoTurno = {
      id: `rel-${Date.now()}`,
      fecha: new Date().toISOString(),
      turnoSaliente: cerradoPor,
      turnoEntrante: relEntrante.trim(),
      efectivoEsperado: resumen.efectivoEsperado,
      efectivoContado: contadoFinal,
      diferencia: contadoFinal - resumen.efectivoEsperado,
      observaciones: relObs.trim(),
    };
    onAddRelevo(rel);
    setRelEntrante('');
    setRelObs('');
    setRelevoAImprimir(rel);
  };

  const handleCerrarCaja = () => {
    const contadoFinal =
      efectivoContadoStr.trim() === '' ? resumen.efectivoEsperado : contadoNum;
    const cierre: CierreCaja = {
      id: `cie-${Date.now()}`,
      fecha: fechaKey,
      baseInicial: baseNum,
      totalEfectivo: resumen.totalEfectivo,
      totalTransferencia: resumen.totalTransferencia,
      totalFiado: resumen.totalFiado,
      totalAbonosEfectivo: resumen.totalAbonosEfectivo,
      totalIngresosBase: resumen.totalIngresosBase,
      totalGastosMenores: resumen.totalGastosMenores,
      totalRetiros: resumen.totalRetiros,
      totalDevolucionesEfectivo: resumen.totalDevolucionesEfectivo,
      totalComprasEfectivoCaja: resumen.totalComprasEfectivoCaja,
      efectivoEsperado: resumen.efectivoEsperado,
      efectivoContado: contadoFinal,
      diferencia: contadoFinal - resumen.efectivoEsperado,
      observaciones: observaciones.trim(),
      cerradoPor,
      cerradoEn: new Date().toISOString(),
    };
    onGuardarCierre(cierre);
    setObservaciones('');
  };

  const handleCopyResumenWhatsapp = async () => {
    const contadoFinal =
      efectivoContadoStr.trim() === '' ? resumen.efectivoEsperado : contadoNum;
    const diff = contadoFinal - resumen.efectivoEsperado;
    const lines = [
      `*CIERRE DE CAJA · ${config.nombreComercial}*`,
      `Fecha: ${fechaKey} · Responsable: ${cerradoPor}`,
      `Tickets: ${resumen.cantidadTickets}`,
      `• Base inicial: ${formatCOP(baseNum)}`,
      `• Ventas efectivo: ${formatCOP(resumen.totalEfectivo)}`,
      `• Transferencias: ${formatCOP(resumen.totalTransferencia)}`,
      `• Fiados del día: ${formatCOP(resumen.totalFiado)}`,
      `• Abonos efec.: ${formatCOP(resumen.totalAbonosEfectivo)}`,
      resumen.totalIngresosBase > 0 ? `• Aportes base: ${formatCOP(resumen.totalIngresosBase)}` : '',
      `• Gastos menores: -${formatCOP(resumen.totalGastosMenores)}`,
      resumen.totalRetiros > 0 ? `• Retiros: -${formatCOP(resumen.totalRetiros)}` : '',
      resumen.totalDevolucionesEfectivo > 0
        ? `• Devol. efectivo: -${formatCOP(resumen.totalDevolucionesEfectivo)}`
        : '',
      resumen.totalComprasEfectivoCaja > 0
        ? `• Compras de caja: -${formatCOP(resumen.totalComprasEfectivoCaja)}`
        : '',
      `*Efectivo esperado: ${formatCOP(resumen.efectivoEsperado)}*`,
      `Efectivo contado: ${formatCOP(contadoFinal)} (${diff === 0 ? 'Cuadre exacto' : formatCOP(diff)})`,
    ].filter(Boolean);
    const ok = await copyTextWithFallback(lines.join('\n'));
    if (ok) onNotify('success', 'Resumen copiado para WhatsApp.');
    else onNotify('warning', 'No se pudo copiar automáticamente.');
  };

  const handleExportCsv = () => {
    const csvContent = buildAccountingCsv({
      nombreNegocio: config.nombreComercial,
      nit: config.nit,
      ventas,
      gastos,
      compras,
      abonos,
      retiros,
      ingresosBase,
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `candyfe-resumen-contable-${fechaKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('success', 'Resumen exportado a CSV compatible con Excel.');
  };

  const handleExportMonthlyCsv = () => {
    const csvContent = buildMonthlyCsv({
      nombreNegocio: config.nombreComercial,
      nit: config.nit,
      resumen: resumenMensual,
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `candyfe-resumen-mensual-${mesKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('success', `Resumen mensual ${mesKey} exportado a CSV.`);
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">
            Cierre de caja ({fechaKey})
          </h2>
          <p className="text-sm text-slate-600">
            Cuadre unificado, retiros, aportes, relevo de turno, arqueo COP y resumen mensual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyResumenWhatsapp}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Copy size={14} />
            <span>Copiar WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCloseTicket(true)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] border border-[#DCE6FA] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer size={15} />
            <span>Imprimir tirilla</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#0A2540] hover:bg-[#11365c] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download size={15} />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('diario')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold ${
            tab === 'diario' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          <Calculator size={14} />
          <span>Cierre diario y movimientos</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('mensual')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold ${
            tab === 'mensual' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          <CalendarRange size={14} />
          <span>Resumen mensual</span>
        </button>
      </div>

      {ayerSinCierre && tab === 'diario' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-900">
          <AlertTriangle size={16} className="text-amber-600 shrink-0" />
          <span>
            Aviso: el día anterior (<strong>{ayerSinCierre}</strong>) registró ventas pero no tiene un cierre de caja guardado.
          </span>
        </div>
      )}

      {tab === 'diario' ? (
        <>
          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-medium text-slate-500">Ventas en Efectivo (incl. Mixto)</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#0A2540] tabular-nums">
                {formatCOP(resumen.totalEfectivo)}
              </p>
              {resumen.totalEfectivoMixto > 0 && (
                <p className="text-[10px] text-slate-500 tabular-nums">
                  Incluye {formatCOP(resumen.totalEfectivoMixto)} de Mixto
                </p>
              )}
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-medium text-slate-500">Transferencias (incl. Mixto)</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#1E5EFF] tabular-nums">
                {formatCOP(resumen.totalTransferencia)}
              </p>
              {(() => {
                const entries = (
                  Object.entries(resumen.desgloseTransferencias) as [DesgloseTransferenciaKey, number][]
                ).filter(([, val]) => val > 0);
                if (entries.length === 0) return null;
                return (
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 space-y-0.5">
                    {entries.map(([key, val]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums"
                      >
                        <span>{key}</span>
                        <span className="font-semibold text-[#0A2540]">{formatCOP(val)}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-medium text-slate-500">Fiado / Crédito interno</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#B54708] tabular-nums">
                {formatCOP(resumen.totalFiado)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-medium text-slate-500">Salidas de caja hoy</p>
              <p className="mt-0.5 text-lg font-extrabold text-[#B42318] tabular-nums">
                -
                {formatCOP(
                  resumen.totalGastosMenores +
                    resumen.totalRetiros +
                    resumen.totalDevolucionesEfectivo +
                    resumen.totalComprasEfectivoCaja
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
            {/* Cuadre del día + Arqueo + Relevo */}
            <div className="space-y-3.5">
              <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Calculator size={17} className="text-[#1E5EFF]" />
                  <h3 className="text-sm sm:text-base font-bold text-[#0A2540]">Cuadre de efectivo</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <label htmlFor="base-inicial" className="block text-xs font-semibold text-slate-700 mb-1">
                      Base inicial de caja (COP)
                    </label>
                    <input
                      id="base-inicial"
                      type="number"
                      min={0}
                      value={baseInicialStr}
                      onChange={(e) => setBaseInicialStr(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="efectivo-contado" className="block text-xs font-semibold text-slate-700 mb-1">
                      Efectivo contado físico (COP)
                    </label>
                    <input
                      id="efectivo-contado"
                      type="number"
                      min={0}
                      value={efectivoContadoStr}
                      onChange={(e) => setEfectivoContadoStr(e.target.value)}
                      placeholder={String(resumen.efectivoEsperado)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums"
                    />
                  </div>
                </div>

                {/* Arqueo por denominación COP (colapsable) */}
                <div className="rounded-lg border border-slate-200 bg-[#F7F9FC] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowArqueo((v) => !v)}
                    className="w-full px-3 py-2 flex items-center justify-between text-xs font-bold text-[#0A2540] hover:bg-slate-100"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Coins size={14} className="text-[#1E5EFF]" />
                      <span>Arqueo por denominación COP</span>
                    </span>
                    <span className="inline-flex items-center gap-2 tabular-nums">
                      <span className="text-[#1E5EFF]">{formatCOP(arqueoTotal)}</span>
                      {showArqueo ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </span>
                  </button>
                  {showArqueo && (
                    <div className="p-3 border-t border-slate-200 space-y-2.5 text-xs bg-white">
                      <div>
                        <p className="font-bold text-slate-500 uppercase text-[10px] mb-1">Billetes</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {DENOMINACIONES_BILLETES_COP.map((d) => {
                            const key = `B:${d}`;
                            return (
                              <label key={key} className="flex items-center justify-between gap-1 border border-slate-200 rounded-md px-2 py-1">
                                <span className="font-mono text-[11px]">{formatCOP(d)}</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={arqueoCounts[key] || ''}
                                  onChange={(e) =>
                                    setArqueoCounts((prev) => ({
                                      ...prev,
                                      [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                    }))
                                  }
                                  placeholder="0"
                                  className="w-12 text-right font-bold tabular-nums focus:outline-none"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <p className="font-bold text-slate-500 uppercase text-[10px] mb-1">Monedas</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {DENOMINACIONES_MONEDAS_COP.map((d) => {
                            const key = `M:${d}`;
                            return (
                              <label key={key} className="flex items-center justify-between gap-1 border border-slate-200 rounded-md px-2 py-1">
                                <span className="font-mono text-[11px]">{formatCOP(d)}</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={arqueoCounts[key] || ''}
                                  onChange={(e) =>
                                    setArqueoCounts((prev) => ({
                                      ...prev,
                                      [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                    }))
                                  }
                                  placeholder="0"
                                  className="w-12 text-right font-bold tabular-nums focus:outline-none"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setArqueoCounts({})}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-700"
                        >
                          Limpiar conteo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEfectivoContadoStr(String(arqueoTotal));
                            onNotify('info', `Arqueo aplicado: ${formatCOP(arqueoTotal)}`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold"
                        >
                          Aplicar al efectivo contado
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Fórmula única visual */}
                <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-1.5 text-sm tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Base inicial</span>
                    <span className="font-semibold">{formatCOP(baseNum)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(+) Ventas en efectivo (incl. Mixto)</span>
                    <span className="font-semibold">{formatCOP(resumen.totalEfectivo)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(+) Abonos en efectivo</span>
                    <span className="font-semibold">{formatCOP(resumen.totalAbonosEfectivo)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(+) Ingresos / aportes de base</span>
                    <span className="font-semibold text-[#027A48]">
                      +{formatCOP(resumen.totalIngresosBase)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(−) Gastos menores</span>
                    <span className="font-semibold text-[#B42318]">
                      -{formatCOP(resumen.totalGastosMenores)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(−) Retiros / consignaciones</span>
                    <span className="font-semibold text-[#B42318]">
                      -{formatCOP(resumen.totalRetiros)}
                    </span>
                  </div>
                  {resumen.totalDevolucionesEfectivo > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">(−) Devoluciones en efectivo</span>
                      <span className="font-semibold text-[#B42318]">
                        -{formatCOP(resumen.totalDevolucionesEfectivo)}
                      </span>
                    </div>
                  )}
                  {resumen.totalComprasEfectivoCaja > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">(−) Compras pagadas de caja</span>
                      <span className="font-semibold text-[#B42318]">
                        -{formatCOP(resumen.totalComprasEfectivoCaja)}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-300 flex justify-between text-base font-extrabold text-[#0A2540]">
                    <span>Efectivo esperado en caja</span>
                    <span data-testid="efectivo-esperado">{formatCOP(resumen.efectivoEsperado)}</span>
                  </div>
                  {efectivoContadoStr.trim() !== '' && (
                    <div className="flex justify-between text-sm font-bold pt-1">
                      <span>Diferencia final</span>
                      <span
                        className={
                          resumen.diferencia === 0
                            ? 'text-[#027A48]'
                            : resumen.diferencia > 0
                              ? 'text-[#1E5EFF]'
                              : 'text-[#B42318]'
                        }
                      >
                        {resumen.diferencia === 0
                          ? 'Cuadre exacto ($ 0)'
                          : `${formatCOP(resumen.diferencia)} (${resumen.diferencia > 0 ? 'Sobrante' : 'Faltante'})`}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="cierre-obs" className="block text-xs font-semibold text-slate-700 mb-1">
                    Observaciones del cierre
                  </label>
                  <input
                    id="cierre-obs"
                    type="text"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Ej: Sin novedades, se dejó base para mañana"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleCerrarCaja}
                  className="w-full min-h-[44px] rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold"
                >
                  Guardar cierre de caja del día
                </button>
              </section>

              {/* Relevo de turno */}
              {onAddRelevo && (
                <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Users size={16} className="text-[#1E5EFF]" />
                    <h3 className="text-sm font-bold text-[#0A2540]">Registrar relevo de turno</h3>
                  </div>
                  <form onSubmit={handleRegistrarRelevo} className="space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={relEntrante}
                        onChange={(e) => setRelEntrante(e.target.value)}
                        placeholder="Quién recibe el turno *"
                        className="h-9 px-3 rounded-lg border border-slate-300"
                      />
                      <input
                        type="text"
                        value={relObs}
                        onChange={(e) => setRelObs(e.target.value)}
                        placeholder="Novedad (opcional)"
                        className="h-9 px-3 rounded-lg border border-slate-300"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] font-bold"
                    >
                      <Printer size={13} />
                      <span>Registrar relevo e imprimir tirilla</span>
                    </button>
                  </form>
                  {relevos.length > 0 && (
                    <div className="border-t border-slate-200 pt-2 divide-y divide-slate-100 text-xs">
                      {relevos.slice(0, 5).map((rel) => (
                        <div key={rel.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0A2540] truncate">
                              {rel.turnoSaliente} → {rel.turnoEntrante}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateTimeCO(rel.fecha)} · Entregado: {formatCOP(rel.efectivoContado)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setRelevoFormato('58mm');
                              setRelevoAImprimir(rel);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 hover:text-[#1E5EFF]"
                            title="Imprimir relevo"
                          >
                            <Printer size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Gastos, Retiros, Ingresos Base y Abonos */}
            <div className="space-y-3.5">
              {/* Retiros / Consignaciones */}
              {onAddRetiro && (
                <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <ArrowUpCircle size={16} className="text-[#B42318]" />
                    <h3 className="text-sm font-bold text-[#0A2540]">Retiros / consignaciones</h3>
                  </div>
                  <form onSubmit={handleRegistrarRetiro} className="space-y-2 text-xs">
                    <input
                      type="text"
                      value={rConcepto}
                      onChange={(e) => setRConcepto(e.target.value)}
                      placeholder="Concepto (ej: Retiro a caja fuerte, consignación)"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={rDestino}
                        onChange={(e) => setRDestino(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="Propietaria / Casa">Propietaria / Casa</option>
                        <option value="Banco / Consignación">Banco / Consignación</option>
                        <option value="Caja fuerte">Caja fuerte</option>
                        <option value="Otro">Otro</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={rMonto}
                        onChange={(e) => setRMonto(e.target.value)}
                        placeholder="Valor COP"
                        className="h-9 px-3 rounded-lg border border-slate-300 text-right tabular-nums font-bold"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FEF3F2] hover:bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA] font-bold"
                    >
                      <Plus size={13} />
                      <span>Registrar retiro</span>
                    </button>
                  </form>
                  {retiros.length > 0 && (
                    <div className="border-t border-slate-200 pt-2 divide-y divide-slate-100 text-xs">
                      {retiros.map((r) => (
                        <div key={r.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0A2540] truncate">{r.concepto}</p>
                            <p className="text-[11px] text-slate-500">
                              {r.destino} · {formatDateTimeCO(r.fecha)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-[#B42318] tabular-nums">
                              -{formatCOP(r.monto)}
                            </span>
                            {onDeleteRetiro && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingDelete({
                                    tipo: 'retiro',
                                    id: r.id,
                                    titulo: r.concepto,
                                    subtitulo: `${r.destino} · ${formatDateTimeCO(r.fecha)}`,
                                    monto: r.monto,
                                    nota: 'Al eliminar este retiro se recalculará el efectivo esperado en caja.',
                                  });
                                  setDeletePin('');
                                  setDeletePinError('');
                                }}
                                aria-label="Eliminar retiro"
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#FEF3F2] text-slate-500 hover:text-[#B42318]"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Ingresos / Aportes de base */}
              {onAddIngresoBase && (
                <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <ArrowDownCircle size={16} className="text-[#027A48]" />
                    <h3 className="text-sm font-bold text-[#0A2540]">Ingresos / aportes de base</h3>
                  </div>
                  <form onSubmit={handleRegistrarIngresoBase} className="grid grid-cols-12 gap-2 text-xs">
                    <input
                      type="text"
                      value={iConcepto}
                      onChange={(e) => setIConcepto(e.target.value)}
                      placeholder="Ej: Suelto / cambio adicional"
                      className="col-span-7 h-9 px-3 rounded-lg border border-slate-300"
                    />
                    <input
                      type="number"
                      min={1}
                      value={iMonto}
                      onChange={(e) => setIMonto(e.target.value)}
                      placeholder="COP"
                      className="col-span-3 h-9 px-2.5 rounded-lg border border-slate-300 text-right tabular-nums font-bold"
                    />
                    <button
                      type="submit"
                      className="col-span-2 h-9 rounded-lg bg-[#ECFDF3] hover:bg-[#D1FADF] border border-[#ABEFC6] text-[#027A48] font-bold"
                    >
                      +
                    </button>
                  </form>
                  {ingresosBase.length > 0 && (
                    <div className="border-t border-slate-200 pt-2 divide-y divide-slate-100 text-xs">
                      {ingresosBase.map((ing) => (
                        <div key={ing.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0A2540] truncate">{ing.concepto}</p>
                            <p className="text-[11px] text-slate-500">
                              {ing.registradoPor} · {formatDateTimeCO(ing.fecha)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-[#027A48] tabular-nums">
                              +{formatCOP(ing.monto)}
                            </span>
                            {onDeleteIngresoBase && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingDelete({
                                    tipo: 'ingreso',
                                    id: ing.id,
                                    titulo: ing.concepto,
                                    subtitulo: `${ing.registradoPor} · ${formatDateTimeCO(ing.fecha)}`,
                                    monto: ing.monto,
                                    nota: 'Al eliminar este aporte se recalculará el efectivo esperado en caja.',
                                  });
                                  setDeletePin('');
                                  setDeletePinError('');
                                }}
                                aria-label="Eliminar ingreso de base"
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#FEF3F2] text-slate-500 hover:text-[#B42318]"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Gastos menores */}
              <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm sm:text-base font-bold text-[#0A2540]">Gastos menores del local</h3>

                <form onSubmit={handleRegistrarGasto} className="space-y-2.5 text-sm">
                  <input
                    type="text"
                    value={gConcepto}
                    onChange={(e) => setGConcepto(e.target.value)}
                    placeholder="Concepto (ej: Bolsas, rollo térmico, aseo)"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={gCategoria}
                      onChange={(e) => setGCategoria(e.target.value)}
                      className="h-10 px-3 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Insumos del local">Insumos del local</option>
                      <option value="Servicios">Servicios</option>
                      <option value="Aseo y cafetería">Aseo y cafetería</option>
                      <option value="Transporte / Mensajería">Transporte / Mensajería</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={gMonto}
                      onChange={(e) => setGMonto(e.target.value)}
                      placeholder="Valor COP"
                      className="h-10 px-3 rounded-lg border border-slate-300 text-right tabular-nums font-bold"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
                  >
                    <Plus size={14} />
                    <span>Registrar gasto menor</span>
                  </button>
                </form>

                <div className="border-t border-slate-200 pt-3 divide-y divide-slate-200">
                  {gastos.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 text-center">
                      No se han registrado gastos menores.
                    </p>
                  ) : (
                    gastos.map((g) => (
                      <div key={g.id} className="py-2 flex items-center justify-between gap-2.5 text-sm">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#0A2540] truncate">{g.concepto}</p>
                          <p className="text-xs text-slate-500">
                            {g.categoria} · {formatDateTimeCO(g.fecha)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-[#B42318] tabular-nums whitespace-nowrap">
                            -{formatCOP(g.monto)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setPendingDelete({
                                tipo: 'gasto',
                                id: g.id,
                                titulo: g.concepto,
                                subtitulo: `${g.categoria} · ${formatDateTimeCO(g.fecha)}`,
                                monto: g.monto,
                                nota: 'Solo se eliminará este gasto y se recalculará el efectivo esperado en caja.',
                              });
                              setDeletePin('');
                              setDeletePinError('');
                            }}
                            aria-label="Eliminar gasto"
                            title="Eliminar gasto"
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#FEF3F2] hover:border-[#FECDCA] text-slate-500 hover:text-[#B42318] transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Abonos fiados / encargos registrados */}
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Abonos registrados ({abonos.length})
                  </h4>
                  {abonos.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2 text-center">
                      Sin abonos registrados.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {abonos.map((a) => (
                        <div key={a.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#0A2540] truncate">
                              {a.clienteNombre}
                              {a.origenTipo === 'encargo' ? ' (Encargo)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {a.metodoPago} · {a.nota || 'Abono'} · {formatDateTimeCO(a.fecha)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-[#027A48] tabular-nums whitespace-nowrap">
                              +{formatCOP(a.monto)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDelete({
                                  tipo: 'abono',
                                  id: a.id,
                                  titulo: a.clienteNombre,
                                  subtitulo: `${a.nota || 'Abono'} · ${a.metodoPago} · ${formatDateTimeCO(a.fecha)}`,
                                  monto: a.monto,
                                  nota: 'Si el cliente sigue registrado, se restaurará su saldo fiado y se recalculará caja.',
                                });
                                setDeletePin('');
                                setDeletePinError('');
                              }}
                              aria-label="Eliminar abono"
                              title="Eliminar abono"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#FEF3F2] hover:border-[#FECDCA] text-slate-500 hover:text-[#B42318] transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>

          {/* Historial de cierres */}
          {cierres.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 font-bold text-sm text-[#0A2540]">
                Cierres guardados
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Fecha</th>
                      <th className="py-2 px-3">Cerrado por</th>
                      <th className="py-2 px-3 text-right">Esperado</th>
                      <th className="py-2 px-3 text-right">Contado</th>
                      <th className="py-2 px-3 text-right">Diferencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {cierres.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">{c.fecha}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{c.cerradoPor}</td>
                        <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">{formatCOP(c.efectivoEsperado)}</td>
                        <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">{formatCOP(c.efectivoContado)}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold whitespace-nowrap">
                          {formatCOP(c.diferencia)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3.5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label htmlFor="mes-resumen" className="text-xs font-bold text-[#0A2540]">
                Mes a consultar:
              </label>
              <input
                id="mes-resumen"
                type="month"
                value={mesKey}
                onChange={(e) => setMesKey(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-300 text-sm font-mono font-bold"
              />
            </div>
            <button
              type="button"
              onClick={handleExportMonthlyCsv}
              className="px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#11365c] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Download size={14} />
              <span>Exportar CSV mensual</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 tabular-nums">
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Ventas totales ({resumenMensual.cantidadTickets} tickets)</p>
              <p className="text-lg font-extrabold text-[#1E5EFF]">{formatCOP(resumenMensual.totalVentasBrutas)}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Efectivo / Transferencias</p>
              <p className="text-sm font-bold text-[#0A2540] mt-0.5">
                Ef: {formatCOP(resumenMensual.totalEfectivo)}
              </p>
              <p className="text-sm font-bold text-[#1E5EFF]">
                Tr: {formatCOP(resumenMensual.totalTransferencia)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Gastos / Retiros / Devol.</p>
              <p className="text-sm font-bold text-[#B42318] mt-0.5">
                G: -{formatCOP(resumenMensual.totalGastosMenores)}
              </p>
              <p className="text-xs text-slate-600">
                R: -{formatCOP(resumenMensual.totalRetiros)} · D: -{formatCOP(resumenMensual.totalDevolucionesEfectivo)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Compras proveedores</p>
              <p className="text-lg font-extrabold text-[#0A2540]">
                {formatCOP(resumenMensual.totalComprasProveedores)}
              </p>
              {canSeeCosts && resumenMensual.utilidadEstimada !== null && (
                <p className="text-xs font-bold text-[#027A48]">
                  Util. estimada: {formatCOP(resumenMensual.utilidadEstimada)}
                </p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Fecha</th>
                    <th className="py-2 px-3 text-right">Tickets</th>
                    <th className="py-2 px-3 text-right">Ventas</th>
                    <th className="py-2 px-3 text-right">Gastos</th>
                    <th className="py-2 px-3 text-right">Retiros</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {resumenMensual.diasConVentas.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        Sin movimientos en {mesKey}.
                      </td>
                    </tr>
                  ) : (
                    resumenMensual.diasConVentas.map((d) => (
                      <tr key={d.fecha}>
                        <td className="py-2 px-3 font-mono font-bold text-[#0A2540]">{d.fecha}</td>
                        <td className="py-2 px-3 text-right">{d.tickets}</td>
                        <td className="py-2 px-3 text-right font-bold text-[#1E5EFF]">{formatCOP(d.ventas)}</td>
                        <td className="py-2 px-3 text-right text-[#B42318]">-{formatCOP(d.gastos)}</td>
                        <td className="py-2 px-3 text-right text-slate-700">-{formatCOP(d.retiros)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal unificado: Confirmar eliminación con PIN */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmPendingDelete}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock size={16} className="text-[#B42318]" />
                <h3 className="text-sm font-bold text-[#0A2540]">
                  Eliminar {pendingDelete.tipo}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                aria-label="Cancelar eliminación"
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-3 text-sm">
              <div className="rounded-lg bg-[#FEF3F2] border border-[#FECDCA] p-3 space-y-1">
                <p className="font-bold text-[#0A2540] break-words">{pendingDelete.titulo}</p>
                <p className="text-xs text-slate-600">{pendingDelete.subtitulo}</p>
                <p className="text-base font-extrabold text-[#B42318] tabular-nums">
                  {formatCOP(pendingDelete.monto)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="delete-cierre-pin"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  PIN de Propietaria / Administrador (4 dígitos)
                </label>
                <input
                  id="delete-cierre-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={deletePin}
                  onChange={(e) => {
                    setDeletePin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (deletePinError) setDeletePinError('');
                  }}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-center text-lg font-bold tracking-[0.4em] tabular-nums focus:border-[#1E5EFF] focus:outline-none"
                />
                {deletePinError && (
                  <p className="mt-1.5 text-xs font-semibold text-[#B42318]">{deletePinError}</p>
                )}
              </div>

              <p className="text-[11px] text-slate-500">{pendingDelete.nota}</p>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isVerifyingPin}
                className="px-3.5 py-2 rounded-lg bg-[#B42318] hover:bg-[#912018] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Trash2 size={14} />
                <span>{isVerifyingPin ? 'Verificando...' : 'Confirmar y eliminar'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Tirilla de relevo de turno */}
      {relevoAImprimir && (
        <PrintTicketPortal
          title="Tirilla de relevo de turno"
          formato={relevoFormato}
          availableFormats={['58mm', '80mm']}
          onChangeFormato={setRelevoFormato}
          onClose={() => setRelevoAImprimir(null)}
        >
          <div className="text-center border-b border-dashed border-slate-400 pb-2 space-y-0.5">
            <p className="font-bold uppercase break-words">{config.nombreComercial}</p>
            <p className="font-bold">No responsable de IVA</p>
            <p className="font-extrabold pt-1">RELEVO DE TURNO</p>
            <p className="text-[9.5px]">{formatDateTimeCO(relevoAImprimir.fecha)}</p>
          </div>
          <div className="py-2 border-b border-dashed border-slate-400 space-y-1 tabular-nums">
            <p><strong>Entrega:</strong> {relevoAImprimir.turnoSaliente}</p>
            <p><strong>Recibe:</strong> {relevoAImprimir.turnoEntrante}</p>
            <div className="flex justify-between pt-1">
              <span>Esperado</span>
              <span>{formatCOP(relevoAImprimir.efectivoEsperado)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Entregado</span>
              <span>{formatCOP(relevoAImprimir.efectivoContado)}</span>
            </div>
            <div className="flex justify-between">
              <span>Diferencia</span>
              <span>{formatCOP(relevoAImprimir.diferencia)}</span>
            </div>
            {relevoAImprimir.observaciones && (
              <p className="pt-1 text-[9.5px] break-words">
                <strong>Obs.:</strong> {relevoAImprimir.observaciones}
              </p>
            )}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 text-center text-[9px]">
            <div className="border-t border-slate-500 pt-1">Firma entrega</div>
            <div className="border-t border-slate-500 pt-1">Firma recibe</div>
          </div>
        </PrintTicketPortal>
      )}

      {/* Modal: Tirilla corta de cierre de caja (58 mm con 48 mm útil / 80 mm con 72 mm útil) */}
      {showCloseTicket &&
        createPortal(
          <div
            className="print-close-modal-root fixed inset-0 z-50 bg-[#0A2540]/55 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tirilla-cierre-title"
          >
            <div className="print-close-modal-card bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Printer size={17} className="text-[#1E5EFF] shrink-0" />
                  <h3 id="tirilla-cierre-title" className="text-sm font-bold text-[#0A2540] truncate">
                    Tirilla de cierre de caja
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <div
                    role="group"
                    aria-label="Formato tirilla de cierre"
                    className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]"
                  >
                    {(['58mm', '80mm'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setCloseTicketFormat(fmt)}
                        className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap ${
                          closeTicketFormat === fmt
                            ? 'bg-white text-[#1E5EFF] shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {fmt === '58mm' ? 'Térmico 58 mm' : 'Térmico 80 mm'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCloseTicket(false)}
                    aria-label="Cerrar tirilla de cierre"
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              <div className="print-close-scroll flex-1 min-h-0 overflow-y-auto p-4 bg-slate-100 flex justify-center">
                <div
                  data-testid="tirilla-cierre-imprimible"
                  className={`print-close-ticket w-full ${
                    closeTicketFormat === '58mm'
                      ? 'max-w-[220px] text-[10px] print-close-58mm'
                      : 'max-w-[320px] text-xs print-close-80mm'
                  } bg-white border border-slate-300 shadow-sm p-3.5 text-[#111827] font-mono leading-snug h-fit`}
                >
                  <div className="text-center border-b border-dashed border-slate-400 pb-2 space-y-0.5">
                    <p className="font-bold uppercase break-words">{config.nombreComercial}</p>
                    <p className="font-bold">No responsable de IVA</p>
                    <p className="font-extrabold pt-1">CIERRE DE CAJA</p>
                    <p className="text-[10px]">{formatDateTimeCO(new Date().toISOString())}</p>
                    <p className="text-[10px]">Responsable: {cerradoPor}</p>
                  </div>

                  <div className="py-2 border-b border-dashed border-slate-400 space-y-1 tabular-nums">
                    <div className="flex justify-between gap-2">
                      <span>Base inicial</span>
                      <span className="whitespace-nowrap">{formatCOP(baseNum)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Ventas efectivo</span>
                      <span className="whitespace-nowrap">{formatCOP(resumen.totalEfectivo)}</span>
                    </div>
                    {resumen.totalEfectivoMixto > 0 && (
                      <div className="flex justify-between gap-2 pl-2 text-[9px] text-slate-700">
                        <span>(incl. Mixto ef.)</span>
                        <span className="whitespace-nowrap">{formatCOP(resumen.totalEfectivoMixto)}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span>Transferencias</span>
                      <span className="whitespace-nowrap">{formatCOP(resumen.totalTransferencia)}</span>
                    </div>
                    {(
                      Object.entries(resumen.desgloseTransferencias) as [
                        DesgloseTransferenciaKey,
                        number,
                      ][]
                    )
                      .filter(([, val]) => val > 0)
                      .map(([key, val]) => (
                        <div key={key} className="flex justify-between gap-2 pl-2 text-[9.5px] text-slate-700">
                          <span>- {key}</span>
                          <span className="whitespace-nowrap">{formatCOP(val)}</span>
                        </div>
                      ))}
                    <div className="flex justify-between gap-2">
                      <span>Fiados del día</span>
                      <span className="whitespace-nowrap">{formatCOP(resumen.totalFiado)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>(+) Abonos efec.</span>
                      <span className="whitespace-nowrap">{formatCOP(resumen.totalAbonosEfectivo)}</span>
                    </div>
                    {resumen.totalIngresosBase > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>(+) Aportes base</span>
                        <span className="whitespace-nowrap">{formatCOP(resumen.totalIngresosBase)}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span>(−) Gastos men.</span>
                      <span className="whitespace-nowrap">-{formatCOP(resumen.totalGastosMenores)}</span>
                    </div>
                    {resumen.totalRetiros > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>(−) Retiros</span>
                        <span className="whitespace-nowrap">-{formatCOP(resumen.totalRetiros)}</span>
                      </div>
                    )}
                    {resumen.totalDevolucionesEfectivo > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>(−) Devol. efec.</span>
                        <span className="whitespace-nowrap">-{formatCOP(resumen.totalDevolucionesEfectivo)}</span>
                      </div>
                    )}
                    {resumen.totalComprasEfectivoCaja > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>(−) Compras caja</span>
                        <span className="whitespace-nowrap">-{formatCOP(resumen.totalComprasEfectivoCaja)}</span>
                      </div>
                    )}
                  </div>

                  <div className="py-2 border-b border-dashed border-slate-400 space-y-1 tabular-nums font-bold">
                    <div className="flex justify-between gap-2">
                      <span>Efect. esperado</span>
                      <span className="whitespace-nowrap">{formatCOP(resumen.efectivoEsperado)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Efect. contado</span>
                      <span className="whitespace-nowrap">
                        {formatCOP(
                          efectivoContadoStr.trim() === '' ? resumen.efectivoEsperado : contadoNum
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Diferencia</span>
                      <span className="whitespace-nowrap">
                        {formatCOP(
                          (efectivoContadoStr.trim() === '' ? resumen.efectivoEsperado : contadoNum) -
                            resumen.efectivoEsperado
                        )}
                      </span>
                    </div>
                  </div>

                  {observaciones.trim() && (
                    <p className="pt-2 text-[10px] break-words">
                      <strong>Obs.:</strong> {observaciones.trim()}
                    </p>
                  )}

                  <div className="mt-6 pt-1 border-t border-slate-500 text-center text-[9.5px]">
                    Firma responsable
                  </div>
                </div>
              </div>

              <div className="px-3.5 py-2.5 border-t border-slate-200 bg-white space-y-2 no-print shrink-0">
                <p className="text-[11px] leading-snug text-slate-600 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 py-1.5">
                  {closeTicketFormat === '58mm'
                    ? 'POS-58: ancho útil 48 mm · márgenes: Ninguno · sin encabezados ni pies.'
                    : 'Térmico 80 mm: ancho útil 72 mm · márgenes: Ninguno · sin encabezados ni pies.'}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCloseTicket(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
                  >
                    Cerrar
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Printer size={14} />
                    <span>Imprimir</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
