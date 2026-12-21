import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  HandCoins,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  ClienteInterno,
  ConfiguracionNegocio,
  Cotizacion,
  CotizacionItem,
  EncargoCliente,
  FormatoRecibo,
  ProductoInterno,
} from '../../types/pos';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import { PrintTicketPortal } from './PrintTicketPortal';

interface CotizacionesEncargosViewProps {
  config: ConfiguracionNegocio;
  productos: ProductoInterno[];
  clientes: ClienteInterno[];
  cotizaciones: Cotizacion[];
  encargos: EncargoCliente[];
  atendidoPor: string;
  onSaveCotizacion: (cot: Cotizacion) => void;
  onDeleteCotizacion: (id: string) => void;
  onPassCotizacionToCaja: (cot: Cotizacion) => void;
  onSaveEncargo: (enc: EncargoCliente, metodoAbono: 'Efectivo' | 'Transferencia') => void;
  onAddAbonoEncargo: (
    encargoId: string,
    monto: number,
    metodo: 'Efectivo' | 'Transferencia'
  ) => void;
  onMarkEncargoListo: (encargoId: string) => void;
  onDeliverEncargo: (encargoId: string, metodoPagoSaldo: 'Efectivo' | 'Transferencia') => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function CotizacionesEncargosView({
  config,
  productos,
  clientes,
  cotizaciones,
  encargos,
  atendidoPor,
  onSaveCotizacion,
  onDeleteCotizacion,
  onPassCotizacionToCaja,
  onSaveEncargo,
  onAddAbonoEncargo,
  onMarkEncargoListo,
  onDeliverEncargo,
  onNotify,
}: CotizacionesEncargosViewProps) {
  const [tab, setTab] = useState<'cotizaciones' | 'encargos'>('cotizaciones');
  const [showBuilder, setShowBuilder] = useState<'cotizacion' | 'encargo' | null>(null);
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [notas, setNotas] = useState('');
  const [items, setItems] = useState<CotizacionItem[]>([]);
  const [selProdId, setSelProdId] = useState(productos.find((p) => p.activo)?.id || '');
  const [selQty, setSelQty] = useState('1');
  const [abonoInicialStr, setAbonoInicialStr] = useState('0');
  const [abonoMetodo, setAbonoMetodo] = useState<'Efectivo' | 'Transferencia'>('Efectivo');

  const [printCot, setPrintCot] = useState<Cotizacion | null>(null);
  const [printFormat, setPrintFormat] = useState<FormatoRecibo>('58mm');

  const [abonoModal, setAbonoModal] = useState<EncargoCliente | null>(null);
  const [abonoExtraStr, setAbonoExtraStr] = useState('');
  const [abonoExtraMetodo, setAbonoExtraMetodo] = useState<'Efectivo' | 'Transferencia'>('Efectivo');

  const [deliverModal, setDeliverModal] = useState<EncargoCliente | null>(null);
  const [deliverMetodo, setDeliverMetodo] = useState<'Efectivo' | 'Transferencia'>('Efectivo');

  const activeProducts = useMemo(() => productos.filter((p) => p.activo), [productos]);

  const draftTotal = useMemo(
    () => items.reduce((s, it) => s + Math.round(it.cantidad * it.valorUnitario), 0),
    [items]
  );

  const openBuilder = (mode: 'cotizacion' | 'encargo') => {
    setShowBuilder(mode);
    setClienteId('');
    setClienteNombre('');
    setClienteTelefono('');
    setNotas('');
    setItems([]);
    setSelProdId(activeProducts[0]?.id || '');
    setSelQty('1');
    setAbonoInicialStr('0');
    setAbonoMetodo('Efectivo');
  };

  const handleAddItem = () => {
    const prod = activeProducts.find((p) => p.id === selProdId);
    const qty = Math.max(1, Math.floor(Number(selQty) || 1));
    if (!prod) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id ? { ...i, cantidad: i.cantidad + qty } : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          nombre: prod.nombre,
          unidadVenta: prod.unidadVenta,
          cantidad: qty,
          valorUnitario: prod.precioVentaFinal,
          esServicio: prod.esServicio,
          esCombo: prod.esCombo,
          componentesCombo: prod.componentesCombo,
        },
      ];
    });
    setSelQty('1');
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      onNotify('error', 'Agrega al menos un artículo o servicio.');
      return;
    }
    const nombre = clienteNombre.trim() || 'Cliente mostrador';
    if (showBuilder === 'cotizacion') {
      const nextNum =
        cotizaciones.reduce((m, c) => Math.max(m, c.numero || 0), 0) + 1;
      onSaveCotizacion({
        id: `cot-${Date.now()}`,
        numero: nextNum,
        fecha: new Date().toISOString(),
        clienteId: clienteId || undefined,
        clienteNombre: nombre,
        clienteTelefono: clienteTelefono.trim() || undefined,
        items,
        total: draftTotal,
        notas: notas.trim() || undefined,
        creadoPor: atendidoPor,
      });
    } else if (showBuilder === 'encargo') {
      if (!clienteNombre.trim()) {
        onNotify('error', 'Ingresa el nombre del cliente para registrar el encargo.');
        return;
      }
      const abonoIni = Math.max(0, Math.min(draftTotal, Math.round(Number(abonoInicialStr) || 0)));
      const nextNum =
        encargos.reduce((m, c) => Math.max(m, c.numero || 0), 0) + 1;
      onSaveEncargo(
        {
          id: `enc-${Date.now()}`,
          numero: nextNum,
          fecha: new Date().toISOString(),
          clienteId: clienteId || undefined,
          clienteNombre: clienteNombre.trim(),
          clienteTelefono: clienteTelefono.trim() || undefined,
          items,
          total: draftTotal,
          abonoInicial: abonoIni,
          abonosExtra: [],
          saldoPendiente: Math.max(0, draftTotal - abonoIni),
          estado: 'Pendiente',
          notas: notas.trim() || undefined,
          creadoPor: atendidoPor,
        },
        abonoMetodo
      );
    }
    setShowBuilder(null);
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Cotizaciones y Encargos escolares</h2>
          <p className="text-sm text-slate-600">
            Cotiza listas escolares sin descontar inventario ni consecutivo, y gestiona encargos con abono.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openBuilder('cotizacion')}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={15} />
            <span>Nueva cotización</span>
          </button>
          <button
            type="button"
            onClick={() => openBuilder('encargo')}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={15} />
            <span>Nuevo encargo</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('cotizaciones')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold ${
            tab === 'cotizaciones' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          Cotizaciones ({cotizaciones.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('encargos')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold ${
            tab === 'encargos' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          Encargos con abono ({encargos.length})
        </button>
      </div>

      {tab === 'cotizaciones' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {cotizaciones.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 space-y-1">
              <ClipboardList size={28} className="mx-auto text-slate-400" />
              <p>Aún no hay cotizaciones registradas.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {cotizaciones.map((cot) => (
                <div key={cot.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0A2540]">
                      COT-{String(cot.numero).padStart(4, '0')} · {cot.clienteNombre}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateTimeCO(cot.fecha)} · {cot.items.length} ítem(s)
                      {cot.clienteTelefono ? ` · Tel: ${cot.clienteTelefono}` : ''}
                    </p>
                    {cot.notas && (
                      <p className="text-xs text-slate-600 mt-0.5 break-words">{cot.notas}</p>
                    )}
                  </div>
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="text-sm font-extrabold text-[#1E5EFF] tabular-nums mr-1">
                      {formatCOP(cot.total)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPrintCot(cot);
                        setPrintFormat('58mm');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Printer size={13} />
                      <span>Imprimir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPassCotizacionToCaja(cot)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold inline-flex items-center gap-1"
                    >
                      <span>Pasar a Caja</span>
                      <ArrowRight size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCotizacion(cot.id)}
                      aria-label="Eliminar cotización"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#FEF3F2] text-slate-500 hover:text-[#B42318]"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {encargos.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Aún no hay encargos con abono registrados.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {encargos.map((enc) => (
                <div key={enc.id} className="p-3.5 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <p className="text-sm font-bold text-[#0A2540]">
                        ENC-{String(enc.numero).padStart(4, '0')} · {enc.clienteNombre}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          enc.estado === 'Entregado'
                            ? 'bg-[#ECFDF3] text-[#027A48]'
                            : enc.estado === 'Listo'
                              ? 'bg-[#EAF1FF] text-[#1E5EFF]'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {enc.estado}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {formatDateTimeCO(enc.fecha)} · {enc.items.length} ítem(s)
                      {enc.clienteTelefono ? ` · Tel: ${enc.clienteTelefono}` : ''}
                    </p>
                    <p className="text-xs text-slate-700 tabular-nums">
                      Total: <strong>{formatCOP(enc.total)}</strong> · Abonado:{' '}
                      <strong className="text-[#027A48]">
                        {formatCOP(enc.total - enc.saldoPendiente)}
                      </strong>{' '}
                      · Saldo:{' '}
                      <strong className={enc.saldoPendiente > 0 ? 'text-[#B54708]' : 'text-[#027A48]'}>
                        {formatCOP(enc.saldoPendiente)}
                      </strong>
                    </p>
                  </div>

                  {enc.estado !== 'Entregado' && (
                    <div className="flex items-center flex-wrap gap-2">
                      {enc.saldoPendiente > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAbonoModal(enc);
                            setAbonoExtraStr(String(enc.saldoPendiente));
                            setAbonoExtraMetodo('Efectivo');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <HandCoins size={13} />
                          <span>Abonar</span>
                        </button>
                      )}
                      {enc.estado === 'Pendiente' && (
                        <button
                          type="button"
                          onClick={() => onMarkEncargoListo(enc.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] text-xs font-bold"
                        >
                          Marcar Listo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDeliverModal(enc);
                          setDeliverMetodo('Efectivo');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#027A48] hover:bg-[#02633a] text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 size={13} />
                        <span>Entregar</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Builder Modal */}
      {showBuilder && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveDraft}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-xl max-h-[90vh] flex flex-col overflow-hidden text-sm"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-[#0A2540]">
                {showBuilder === 'cotizacion' ? 'Nueva cotización' : 'Nuevo encargo con abono'}
              </h3>
              <button type="button" onClick={() => setShowBuilder(null)} className="p-1 text-slate-500">
                <X size={18} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto min-h-0 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cliente registrado (opcional)
                  </label>
                  <select
                    value={clienteId}
                    onChange={(e) => {
                      const c = clientes.find((x) => x.id === e.target.value);
                      setClienteId(e.target.value);
                      if (c) {
                        setClienteNombre(c.nombre);
                        setClienteTelefono(c.telefono || '');
                      }
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    <option value="">-- Libre / Mostrador --</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre cliente {showBuilder === 'encargo' ? '*' : ''}
                  </label>
                  <input
                    type="text"
                    required={showBuilder === 'encargo'}
                    value={clienteNombre}
                    onChange={(e) => setClienteNombre(e.target.value)}
                    placeholder="Nombre del cliente"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={clienteTelefono}
                  onChange={(e) => setClienteTelefono(e.target.value)}
                  placeholder="Teléfono / WhatsApp (opcional)"
                  className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="text"
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  placeholder="Notas / fecha sugerida (opcional)"
                  className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              {/* Add item */}
              <div className="p-2.5 rounded-xl bg-[#F7F9FC] border border-slate-200 flex flex-wrap items-center gap-2">
                <select
                  value={selProdId}
                  onChange={(e) => setSelProdId(e.target.value)}
                  className="flex-1 min-w-[180px] h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({formatCOP(p.precioVentaFinal)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={selQty}
                  onChange={(e) => setSelQty(e.target.value)}
                  className="w-16 h-9 px-2 rounded-lg border border-slate-300 text-center text-xs font-bold tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="h-9 px-3 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold"
                >
                  + Agregar
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-48 overflow-y-auto">
                {items.length === 0 ? (
                  <p className="p-3 text-xs text-slate-500 text-center">Sin ítems agregados.</p>
                ) : (
                  items.map((it) => (
                    <div key={it.productId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate">
                        <strong>{it.cantidad}×</strong> {it.nombre} ({formatCOP(it.valorUnitario)})
                      </span>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <strong>{formatCOP(it.cantidad * it.valorUnitario)}</strong>
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((x) => x.productId !== it.productId))}
                          className="text-[#B42318]"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex justify-between items-center font-extrabold text-sm tabular-nums pt-1">
                <span>Total estimado</span>
                <span className="text-[#1E5EFF] text-lg">{formatCOP(draftTotal)}</span>
              </div>

              {showBuilder === 'encargo' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div>
                    <label className="block text-xs font-semibold text-amber-900 mb-1">
                      Abono inicial recibido (COP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={draftTotal}
                      value={abonoInicialStr}
                      onChange={(e) => setAbonoInicialStr(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-amber-300 bg-white text-right font-bold text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-amber-900 mb-1">
                      Medio del abono
                    </label>
                    <select
                      value={abonoMetodo}
                      onChange={(e) => setAbonoMetodo(e.target.value as 'Efectivo' | 'Transferencia')}
                      className="w-full h-9 px-2.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                    >
                      <option value="Efectivo">Efectivo</option>
                      <option value="Transferencia">Transferencia</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowBuilder(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold"
              >
                {showBuilder === 'cotizacion' ? 'Guardar cotización' : 'Guardar encargo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Abono extra modal */}
      {abonoModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const monto = Math.round(Number(abonoExtraStr) || 0);
              if (monto <= 0 || monto > abonoModal.saldoPendiente) {
                onNotify('error', `Ingresa un valor entre $ 1 y ${formatCOP(abonoModal.saldoPendiente)}.`);
                return;
              }
              onAddAbonoEncargo(abonoModal.id, monto, abonoExtraMetodo);
              setAbonoModal(null);
            }}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm p-4 space-y-3 text-sm"
          >
            <h3 className="text-base font-bold text-[#0A2540]">Abonar a encargo</h3>
            <p className="text-xs text-slate-600">
              {abonoModal.clienteNombre} · Saldo:{' '}
              <strong className="tabular-nums">{formatCOP(abonoModal.saldoPendiente)}</strong>
            </p>
            <input
              type="number"
              min={1}
              max={abonoModal.saldoPendiente}
              required
              value={abonoExtraStr}
              onChange={(e) => setAbonoExtraStr(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums"
            />
            <select
              value={abonoExtraMetodo}
              onChange={(e) => setAbonoExtraMetodo(e.target.value as 'Efectivo' | 'Transferencia')}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white"
            >
              <option value="Efectivo">Efectivo</option>
              <option value="Transferencia">Transferencia</option>
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAbonoModal(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                Registrar abono
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Entregar encargo modal */}
      {deliverModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onDeliverEncargo(deliverModal.id, deliverMetodo);
              setDeliverModal(null);
            }}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm p-4 space-y-3 text-sm"
          >
            <h3 className="text-base font-bold text-[#0A2540]">Entregar encargo</h3>
            <p className="text-xs text-slate-600">
              Cliente: <strong>{deliverModal.clienteNombre}</strong>. Se descontará el stock físico una sola vez y solo se registrará el faltante:
            </p>
            <p className="text-xl font-extrabold text-[#1E5EFF] tabular-nums">
              Saldo a cobrar: {formatCOP(deliverModal.saldoPendiente)}
            </p>
            {deliverModal.saldoPendiente > 0 && (
              <select
                value={deliverMetodo}
                onChange={(e) => setDeliverMetodo(e.target.value as 'Efectivo' | 'Transferencia')}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white"
              >
                <option value="Efectivo">Efectivo</option>
                <option value="Transferencia">Transferencia</option>
              </select>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeliverModal(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#027A48] text-white text-xs font-bold">
                Confirmar entrega
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Cotización */}
      {printCot && (
        <PrintTicketPortal
          title={`Cotización COT-${String(printCot.numero).padStart(4, '0')}`}
          formato={printFormat}
          availableFormats={['58mm', '80mm', 'carta']}
          onChangeFormato={setPrintFormat}
          onClose={() => setPrintCot(null)}
        >
          <div className="text-center border-b border-dashed border-slate-400 pb-2 space-y-0.5">
            <p className="font-bold uppercase">{config.nombreComercial}</p>
            <p>
              {config.propietaria} · NIT: {config.nit}
            </p>
            <p className="font-bold">No responsable de IVA</p>
            <p className="font-extrabold pt-1">
              COTIZACIÓN #{String(printCot.numero).padStart(4, '0')}
            </p>
            <p className="text-[10px]">{formatDateTimeCO(printCot.fecha)}</p>
          </div>
          <div className="py-2 border-b border-dashed border-slate-400 text-[10px] space-y-0.5">
            <p>
              <strong>Cliente:</strong> {printCot.clienteNombre}
            </p>
            {printCot.clienteTelefono && (
              <p>
                <strong>Tel.:</strong> {printCot.clienteTelefono}
              </p>
            )}
          </div>
          <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[10px]">
            {printCot.items.map((it, i) => (
              <div key={`${it.productId}-${i}`} className="flex justify-between gap-2">
                <span className="break-words">
                  {it.cantidad}× {it.nombre}
                </span>
                <span className="tabular-nums whitespace-nowrap">
                  {formatCOP(it.cantidad * it.valorUnitario)}
                </span>
              </div>
            ))}
          </div>
          <div className="py-2 flex justify-between font-extrabold tabular-nums">
            <span>TOTAL ESTIMADO</span>
            <span>{formatCOP(printCot.total)}</span>
          </div>
          {printCot.notas && (
            <p className="text-[10px] break-words pb-2">
              <strong>Nota:</strong> {printCot.notas}
            </p>
          )}
          <p className="pt-2 border-t border-dashed border-slate-400 text-center text-[9.5px] font-semibold">
            Cotización — no constituye factura ni reserva inventario.
          </p>
        </PrintTicketPortal>
      )}
    </div>
  );
}
