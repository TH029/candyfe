import React, { useMemo, useState } from 'react';
import { Calculator, Download, Lock, Plus, Trash2, X } from 'lucide-react';
import {
  AbonoFiado,
  CierreCaja,
  CompraProveedor,
  ConfiguracionNegocio,
  GastoMenor,
  VentaInterna,
} from '../../types/pos';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import {
  buildAccountingCsv,
  calculateCashCloseSummary,
  getTodayLocalKey,
} from '../../utils/posLogic';
import {
  getRemainingLockoutSeconds,
  PinLockoutState,
  registerFailedPinAttempt,
  verifyPinAgainstHash,
} from '../../utils/pinSecurity';

interface CierreCajaViewProps {
  config: ConfiguracionNegocio;
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  compras: CompraProveedor[];
  abonos: AbonoFiado[];
  cierres: CierreCaja[];
  cerradoPor: string;
  allowedPinHashes: string[];
  onAddGasto: (gasto: GastoMenor) => void;
  onDeleteGasto: (gastoId: string) => void;
  onGuardarCierre: (cierre: CierreCaja) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function CierreCajaView({
  config,
  ventas,
  gastos,
  compras,
  abonos,
  cierres,
  cerradoPor,
  allowedPinHashes,
  onAddGasto,
  onDeleteGasto,
  onGuardarCierre,
  onNotify,
}: CierreCajaViewProps) {
  const fechaKey = getTodayLocalKey();
  const [baseInicialStr, setBaseInicialStr] = useState(String(config.baseInicialDefecto));
  const [efectivoContadoStr, setEfectivoContadoStr] = useState('');
  const [observaciones, setObservaciones] = useState('');

  // Gasto menor form
  const [gConcepto, setGConcepto] = useState('');
  const [gCategoria, setGCategoria] = useState('Insumos del local');
  const [gMonto, setGMonto] = useState('');

  // Modal seguro para eliminar gasto menor con PIN de Propietaria / Administrador
  const [gastoAEliminar, setGastoAEliminar] = useState<GastoMenor | null>(null);
  const [deletePin, setDeletePin] = useState('');
  const [deletePinError, setDeletePinError] = useState('');
  const [deleteLockout, setDeleteLockout] = useState<PinLockoutState>({
    failedAttempts: 0,
    lockedUntil: 0,
  });
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  const openDeleteGastoModal = (gasto: GastoMenor) => {
    setGastoAEliminar(gasto);
    setDeletePin('');
    setDeletePinError('');
  };

  const closeDeleteGastoModal = () => {
    setGastoAEliminar(null);
    setDeletePin('');
    setDeletePinError('');
  };

  const handleConfirmDeleteGasto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gastoAEliminar) return;

    const remaining = getRemainingLockoutSeconds(deleteLockout);
    if (remaining > 0) {
      setDeletePinError(`Demasiados intentos fallidos. Espera ${remaining} s e intenta de nuevo.`);
      return;
    }

    if (!/^\d{4}$/.test(deletePin)) {
      setDeletePinError('Ingresa un PIN numérico de 4 dígitos.');
      return;
    }

    if (allowedPinHashes.length === 0) {
      setDeletePinError('No hay un PIN de Propietaria / Administrador configurado.');
      return;
    }

    setIsVerifyingPin(true);
    try {
      let valid = false;
      for (const hash of allowedPinHashes) {
        if (await verifyPinAgainstHash(deletePin, hash)) {
          valid = true;
          break;
        }
      }

      if (!valid) {
        const nextLock = registerFailedPinAttempt(deleteLockout);
        setDeleteLockout(nextLock);
        const secs = getRemainingLockoutSeconds(nextLock);
        setDeletePin('');
        setDeletePinError(
          secs > 0
            ? `PIN incorrecto. Bloqueado por ${secs} segundos.`
            : 'PIN de Propietaria / Administrador incorrecto.'
        );
        return;
      }

      setDeleteLockout({ failedAttempts: 0, lockedUntil: 0 });
      onDeleteGasto(gastoAEliminar.id);
      closeDeleteGastoModal();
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
      }),
    [fechaKey, baseNum, contadoNum, ventas, gastos, abonos]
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
      totalGastosMenores: resumen.totalGastosMenores,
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

  const handleExportCsv = () => {
    const csvContent = buildAccountingCsv({
      nombreNegocio: config.nombreComercial,
      nit: config.nit,
      ventas,
      gastos,
      compras,
      abonos,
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

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">
            Cierre de caja diario ({fechaKey})
          </h2>
          <p className="text-sm text-slate-600">
            Cuadre automático por método de pago, gastos menores y exportación para el contador.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#11365c] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Download size={16} />
          <span>Exportar CSV / Excel</span>
        </button>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">Ventas en Efectivo</p>
          <p className="mt-0.5 text-lg font-extrabold text-[#0A2540] tabular-nums">
            {formatCOP(resumen.totalEfectivo)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">Transferencias</p>
          <p className="mt-0.5 text-lg font-extrabold text-[#1E5EFF] tabular-nums">
            {formatCOP(resumen.totalTransferencia)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">Fiado / Crédito interno</p>
          <p className="mt-0.5 text-lg font-extrabold text-[#B54708] tabular-nums">
            {formatCOP(resumen.totalFiado)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">Gastos menores hoy</p>
          <p className="mt-0.5 text-lg font-extrabold text-[#B42318] tabular-nums">
            -{formatCOP(resumen.totalGastosMenores)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
        {/* Cuadre del día */}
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

          <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-600">Base inicial</span>
              <span className="font-semibold">{formatCOP(baseNum)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">(+) Ventas en efectivo</span>
              <span className="font-semibold">{formatCOP(resumen.totalEfectivo)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">(+) Abonos fiados en efectivo</span>
              <span className="font-semibold">{formatCOP(resumen.totalAbonosEfectivo)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">(−) Gastos menores</span>
              <span className="font-semibold text-[#B42318]">
                -{formatCOP(resumen.totalGastosMenores)}
              </span>
            </div>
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

        {/* Gastos menores */}
        <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm sm:text-base font-bold text-[#0A2540]">Gastos menores del local</h3>

          <form onSubmit={handleRegistrarGasto} className="space-y-3 text-sm">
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
              <p className="text-xs text-slate-500 py-4 text-center">
                No se han registrado gastos menores.
              </p>
            ) : (
              gastos.map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-2.5 text-sm">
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
                      onClick={() => openDeleteGastoModal(g)}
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
        </section>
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

      {/* Modal: Confirmar eliminación de gasto menor con PIN */}
      {gastoAEliminar && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="eliminar-gasto-title"
        >
          <form
            onSubmit={handleConfirmDeleteGasto}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock size={16} className="text-[#B42318]" />
                <h3 id="eliminar-gasto-title" className="text-sm font-bold text-[#0A2540]">
                  Eliminar gasto menor
                </h3>
              </div>
              <button
                type="button"
                onClick={closeDeleteGastoModal}
                aria-label="Cancelar eliminación de gasto"
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-3 text-sm">
              <div className="rounded-lg bg-[#FEF3F2] border border-[#FECDCA] p-3 space-y-1">
                <p className="font-bold text-[#0A2540] break-words">{gastoAEliminar.concepto}</p>
                <p className="text-xs text-slate-600">
                  {gastoAEliminar.categoria} · {formatDateTimeCO(gastoAEliminar.fecha)}
                </p>
                <p className="text-base font-extrabold text-[#B42318] tabular-nums">
                  -{formatCOP(gastoAEliminar.monto)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="delete-gasto-pin"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  PIN de Propietaria / Administrador (4 dígitos)
                </label>
                <input
                  id="delete-gasto-pin"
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

              <p className="text-[11px] text-slate-500">
                Solo se eliminará este gasto y se recalculará el efectivo esperado en caja al instante.
              </p>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeDeleteGastoModal}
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
    </div>
  );
}
