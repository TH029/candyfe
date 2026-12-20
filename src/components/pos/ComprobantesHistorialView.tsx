import React, { useMemo, useState } from 'react';
import { Calculator, Printer, ReceiptText, RotateCcw, Search, UserCheck } from 'lucide-react';
import { CierreCaja, MetodoPagoInterno, VentaInterna } from '../../types/pos';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import { filterVentasAuditoria, formatTicketNumber } from '../../utils/posLogic';

interface ComprobantesHistorialViewProps {
  ventas: VentaInterna[];
  cierres: CierreCaja[];
  operadores?: string[];
  onVerComprobante: (venta: VentaInterna) => void;
  onAnularVenta: (ventaId: string) => void;
}

export function ComprobantesHistorialView({
  ventas,
  cierres,
  operadores = [],
  onVerComprobante,
  onAnularVenta,
}: ComprobantesHistorialViewProps) {
  const [tab, setTab] = useState<'ventas' | 'cierres'>('ventas');
  const [busqueda, setBusqueda] = useState('');
  const [filtroMetodo, setFiltroMetodo] = useState<'Todos' | MetodoPagoInterno>('Todos');
  const [filtroOperador, setFiltroOperador] = useState<string>('Todos');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [confirmAnularId, setConfirmAnularId] = useState<string | null>(null);

  const listaOperadores = useMemo(() => {
    const names = new Set<string>(operadores);
    ventas.forEach((v) => {
      if (v.atendidoPor) names.add(v.atendidoPor);
    });
    cierres.forEach((c) => {
      if (c.cerradoPor) names.add(c.cerradoPor);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'es'));
  }, [operadores, ventas, cierres]);

  const filteredVentas = useMemo(
    () =>
      filterVentasAuditoria(ventas, {
        busqueda,
        metodoPago: filtroMetodo,
        operador: filtroOperador,
        fechaDesde,
        fechaHasta,
      }),
    [ventas, busqueda, filtroMetodo, filtroOperador, fechaDesde, fechaHasta]
  );

  const filteredCierres = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return cierres.filter((c) => {
      if (filtroOperador !== 'Todos' && c.cerradoPor !== filtroOperador) return false;
      if (fechaDesde && c.fecha < fechaDesde) return false;
      if (fechaHasta && c.fecha > fechaHasta) return false;
      if (!q) return true;
      return (
        c.fecha.toLowerCase().includes(q) ||
        c.cerradoPor.toLowerCase().includes(q) ||
        (c.observaciones || '').toLowerCase().includes(q)
      );
    });
  }, [cierres, busqueda, filtroOperador, fechaDesde, fechaHasta]);

  const totalRegistrado = useMemo(
    () =>
      filteredVentas
        .filter((v) => v.estado === 'Registrada')
        .reduce((sum, v) => sum + v.totalPagar, 0),
    [filteredVentas]
  );

  const totalCierresVentas = useMemo(
    () =>
      filteredCierres.reduce(
        (sum, c) => sum + c.totalEfectivo + c.totalTransferencia + c.totalFiado,
        0
      ),
    [filteredCierres]
  );

  const hasFilters =
    busqueda.trim() !== '' ||
    filtroMetodo !== 'Todos' ||
    filtroOperador !== 'Todos' ||
    fechaDesde !== '' ||
    fechaHasta !== '';

  const clearFilters = () => {
    setBusqueda('');
    setFiltroMetodo('Todos');
    setFiltroOperador('Todos');
    setFechaDesde('');
    setFechaHasta('');
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Historial / Auditoría interna</h2>
          <p className="text-sm text-[#5B6770]">
            Consulta ventas y cierres por fecha, método de pago y persona que atendió la caja · Sin IVA
          </p>
        </div>
        <div className="text-right tabular-nums">
          <p className="text-xs text-[#5B6770]">
            {tab === 'ventas' ? 'Total mostrado (activos)' : 'Total vendido en cierres'}
          </p>
          <p className="text-lg font-extrabold text-[#1E5EFF]">
            {formatCOP(tab === 'ventas' ? totalRegistrado : totalCierresVentas)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('ventas')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'ventas' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770] hover:text-[#0A2540]'
          }`}
        >
          <ReceiptText size={14} />
          <span>Ventas / Comprobantes ({filteredVentas.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('cierres')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'cierres' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770] hover:text-[#0A2540]'
          }`}
        >
          <Calculator size={14} />
          <span>Cierres de caja ({filteredCierres.length})</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder={
                tab === 'ventas'
                  ? 'Buscar por # ticket, cliente u operador...'
                  : 'Buscar por fecha, operador u observación...'
              }
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-sm focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <div className="relative">
              <UserCheck size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                aria-label="Filtrar por operador"
                value={filtroOperador}
                onChange={(e) => setFiltroOperador(e.target.value)}
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-[#F7F9FC] text-xs font-semibold text-[#0A2540] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
              >
                <option value="Todos">Todos los operadores</option>
                {listaOperadores.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Fecha desde"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-xs font-medium text-[#0A2540] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Fecha hasta"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-xs font-medium text-[#0A2540] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
            />
          </div>

          <div className="md:col-span-1 flex items-center">
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="w-full h-10 rounded-xl border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-[#5B6770]"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        {tab === 'ventas' && (
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
            {(['Todos', 'Efectivo', 'Transferencia', 'Fiado'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFiltroMetodo(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  filtroMetodo === m
                    ? 'bg-white text-[#0A2540] shadow-xs'
                    : 'text-[#5B6770] hover:text-[#0A2540]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Table */}
      {tab === 'ventas' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#5B6770]">
                <tr>
                  <th className="py-2 px-3">Ticket</th>
                  <th className="py-2 px-3">Fecha</th>
                  <th className="py-2 px-3">Cliente</th>
                  <th className="py-2 px-3">Atendió</th>
                  <th className="py-2 px-3">Método</th>
                  <th className="py-2 px-3">Estado</th>
                  <th className="py-2 px-3 text-right">Total</th>
                  <th className="py-2 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredVentas.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#5B6770]">
                      No hay comprobantes registrados con esos filtros.
                    </td>
                  </tr>
                ) : (
                  filteredVentas.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono font-bold text-[#0A2540] tabular-nums whitespace-nowrap">
                        {formatTicketNumber(v.numeroTicket)}
                      </td>
                      <td className="py-2 px-3 text-[#5B6770] tabular-nums whitespace-nowrap">
                        {formatDateTimeCO(v.fecha)}
                      </td>
                      <td className="py-2 px-3 font-medium text-[#0A2540]">
                        {v.clienteNombre}
                      </td>
                      <td className="py-2 px-3 text-[#1B1F24] font-semibold whitespace-nowrap">
                        {v.atendidoPor}
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                        {v.metodoPago}
                      </td>
                      <td
                        className={`py-2 px-3 font-semibold whitespace-nowrap ${
                          v.estado === 'Registrada' ? 'text-[#027A48]' : 'text-[#B42318]'
                        }`}
                      >
                        {v.estado}
                      </td>
                      <td className="py-2 px-3 text-right font-bold tabular-nums text-[#0A2540] whitespace-nowrap">
                        {formatCOP(v.totalPagar)}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onVerComprobante(v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-semibold"
                          >
                            <Printer size={13} />
                            <span>Recibo</span>
                          </button>
                          {v.estado === 'Registrada' && (
                            <button
                              type="button"
                              onClick={() => setConfirmAnularId(v.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-[#F04438] hover:text-[#B42318] text-slate-600 text-xs font-semibold"
                            >
                              <RotateCcw size={13} />
                              <span>Anular</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#5B6770]">
                <tr>
                  <th className="py-2 px-3">Fecha</th>
                  <th className="py-2 px-3">Cerrado por</th>
                  <th className="py-2 px-3 text-right">Base inicial</th>
                  <th className="py-2 px-3 text-right">Total ventas</th>
                  <th className="py-2 px-3 text-right">Esperado</th>
                  <th className="py-2 px-3 text-right">Contado</th>
                  <th className="py-2 px-3 text-right">Diferencia</th>
                  <th className="py-2 px-3">Observación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCierres.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#5B6770]">
                      No hay cierres de caja registrados con esos filtros.
                    </td>
                  </tr>
                ) : (
                  filteredCierres.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-[#0A2540] tabular-nums whitespace-nowrap">
                        {c.fecha}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#1B1F24] whitespace-nowrap">
                        {c.cerradoPor}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#5B6770] whitespace-nowrap">
                        {formatCOP(c.baseInicial)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold text-[#1E5EFF] whitespace-nowrap">
                        {formatCOP(c.totalEfectivo + c.totalTransferencia + c.totalFiado)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#1B1F24] whitespace-nowrap">
                        {formatCOP(c.efectivoEsperado)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#0A2540] whitespace-nowrap">
                        {formatCOP(c.efectivoContado)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right tabular-nums font-bold whitespace-nowrap ${
                          c.diferencia === 0
                            ? 'text-[#027A48]'
                            : c.diferencia > 0
                              ? 'text-[#1E5EFF]'
                              : 'text-[#B42318]'
                        }`}
                      >
                        {formatCOP(c.diferencia)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5B6770] max-w-[220px] truncate">
                        {c.observaciones || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {confirmAnularId && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto p-4 space-y-3.5">
            <h3 className="text-base font-bold text-[#0A2540]">¿Anular comprobante?</h3>
            <p className="text-sm text-[#5B6770]">
              Se devolverán las unidades al inventario y, si fue fiado, se descontará del saldo del cliente.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAnularId(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onAnularVenta(confirmAnularId);
                  setConfirmAnularId(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-sm font-semibold"
              >
                Confirmar anulación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
