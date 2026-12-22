import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calculator,
  Lock,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  Undo2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BilleteraTransferencia,
  CierreCaja,
  MetodoPagoInterno,
  ProductoInterno,
  VentaInterna,
} from '../../types/pos';
import { BILLETERAS_TRANSFERENCIA } from '../../data/candyfeSeed';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import {
  buildRotationSummary,
  filterVentasAuditoria,
  formatLocalDateDMY,
  formatTicketNumber,
  getQuickDateRangeBounds,
  getTodayLocalKey,
  groupVentasByLocalDay,
  QuickDateRangeKey,
  summarizeRotationTotals,
} from '../../utils/posLogic';
import {
  getRemainingLockoutSeconds,
  PinLockoutState,
  registerFailedPinAttempt,
  verifyPinAgainstHash,
} from '../../utils/pinSecurity';

export interface UpdateVentaPagoPayload {
  metodoPago: 'Efectivo' | 'Transferencia' | 'Mixto';
  montoEfectivo?: number;
  montoTransferencia?: number;
  billeteraTransferencia?: BilleteraTransferencia;
  referenciaTransferencia?: string;
}

export interface DevolucionParcialPayload {
  motivo: string;
  medioReembolso: 'Efectivo' | 'Descuento fiado';
  items: Array<{ index: number; cantidad: number }>;
}

interface ComprobantesHistorialViewProps {
  ventas: VentaInterna[];
  cierres: CierreCaja[];
  productos?: ProductoInterno[];
  canSeeCosts?: boolean;
  operadores?: string[];
  allowedPinHashes: string[];
  onVerComprobante: (venta: VentaInterna) => void;
  onAnularVenta: (ventaId: string, motivo: string) => void;
  onUpdateVentaPago: (ventaId: string, payload: UpdateVentaPagoPayload) => void;
  onDevolucionParcial?: (ventaId: string, payload: DevolucionParcialPayload) => void;
}

export function ComprobantesHistorialView({
  ventas,
  cierres,
  productos = [],
  canSeeCosts = false,
  operadores = [],
  allowedPinHashes,
  onVerComprobante,
  onAnularVenta,
  onUpdateVentaPago,
  onDevolucionParcial,
}: ComprobantesHistorialViewProps) {
  const [tab, setTab] = useState<'ventas' | 'cierres' | 'rotacion'>('ventas');
  const [rotPeriodo, setRotPeriodo] = useState<'hoy' | '7d' | '30d' | 'todo'>('30d');
  const [busqueda, setBusqueda] = useState('');
  const [filtroMetodo, setFiltroMetodo] = useState<'Todos' | MetodoPagoInterno>('Todos');
  const [filtroOperador, setFiltroOperador] = useState<string>('Todos');
  const QUICK_RANGE_KEY = 'candyfe_historial_quick_range';
  const loadInitialQuickRange = (): QuickDateRangeKey => {
    try {
      const saved = window.localStorage.getItem(QUICK_RANGE_KEY);
      if (
        saved === 'hoy' ||
        saved === 'ayer' ||
        saved === 'ultimos7' ||
        saved === 'mes' ||
        saved === 'todo'
      ) {
        return saved;
      }
    } catch {
      // Ignorar errores de almacenamiento local
    }
    return 'todo';
  };

  const [filtroRapido, setFiltroRapido] = useState<QuickDateRangeKey | null>(
    loadInitialQuickRange
  );
  const [fechaDesde, setFechaDesde] = useState<string>(() => {
    const init = loadInitialQuickRange();
    return getQuickDateRangeBounds(init).fechaDesde;
  });
  const [fechaHasta, setFechaHasta] = useState<string>(() => {
    const init = loadInitialQuickRange();
    return getQuickDateRangeBounds(init).fechaHasta;
  });

  const applyQuickRange = (preset: QuickDateRangeKey) => {
    const bounds = getQuickDateRangeBounds(preset);
    setFiltroRapido(preset);
    setFechaDesde(bounds.fechaDesde);
    setFechaHasta(bounds.fechaHasta);
    try {
      window.localStorage.setItem(QUICK_RANGE_KEY, preset);
    } catch {
      // Ignorar errores de almacenamiento local
    }
  };

  // Modal anulación
  const [ventaAAnular, setVentaAAnular] = useState<VentaInterna | null>(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');
  const [anularPin, setAnularPin] = useState('');
  const [anularError, setAnularError] = useState('');

  // Modal cambiar medio de pago (Efectivo / Transferencia / Mixto)
  const [ventaACambiarPago, setVentaACambiarPago] = useState<VentaInterna | null>(null);
  const [nuevoMetodo, setNuevoMetodo] = useState<'Efectivo' | 'Transferencia' | 'Mixto'>('Efectivo');
  const [mixtoEfStr, setMixtoEfStr] = useState('');
  const [mixtoTrStr, setMixtoTrStr] = useState('');
  const [nuevaBilletera, setNuevaBilletera] = useState<BilleteraTransferencia | ''>('');
  const [nuevaRef, setNuevaRef] = useState('');
  const [pagoPin, setPagoPin] = useState('');
  const [pagoError, setPagoError] = useState('');

  // Modal devolución parcial / cambio
  const [ventaADevolver, setVentaADevolver] = useState<VentaInterna | null>(null);
  const [devQtys, setDevQtys] = useState<Record<number, string>>({});
  const [devMotivo, setDevMotivo] = useState('');
  const [devMedio, setDevMedio] = useState<'Efectivo' | 'Descuento fiado'>('Efectivo');
  const [devPin, setDevPin] = useState('');
  const [devError, setDevError] = useState('');

  const [pinLockout, setPinLockout] = useState<PinLockoutState>({
    failedAttempts: 0,
    lockedUntil: 0,
  });
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  const verifyOwnerPin = async (pin: string): Promise<string | null> => {
    const remaining = getRemainingLockoutSeconds(pinLockout);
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
      const nextLock = registerFailedPinAttempt(pinLockout);
      setPinLockout(nextLock);
      const secs = getRemainingLockoutSeconds(nextLock);
      return secs > 0
        ? `PIN incorrecto. Bloqueado por ${secs} segundos.`
        : 'PIN de Propietaria / Administrador incorrecto.';
    }
    setPinLockout({ failedAttempts: 0, lockedUntil: 0 });
    return null;
  };

  const openAnularModal = (v: VentaInterna) => {
    setVentaAAnular(v);
    setMotivoAnulacion('');
    setAnularPin('');
    setAnularError('');
  };

  const openCambiarPagoModal = (v: VentaInterna) => {
    if (v.metodoPago === 'Fiado') return;
    setVentaACambiarPago(v);
    const sugerido: 'Efectivo' | 'Transferencia' | 'Mixto' =
      v.metodoPago === 'Efectivo' ? 'Transferencia' : 'Efectivo';
    setNuevoMetodo(sugerido);
    const mitad = Math.round(v.totalPagar / 2);
    setMixtoEfStr(String(v.montoEfectivo || mitad));
    setMixtoTrStr(String(v.montoTransferencia || Math.max(0, v.totalPagar - mitad)));
    setNuevaBilletera(v.billeteraTransferencia || '');
    setNuevaRef(v.referenciaTransferencia || '');
    setPagoPin('');
    setPagoError('');
  };

  const handleMixtoEfChange = (raw: string) => {
    if (!ventaACambiarPago) return;
    const digits = raw.replace(/[^\d]/g, '');
    setMixtoEfStr(digits);
    const val = Math.max(0, Math.min(ventaACambiarPago.totalPagar, Number(digits) || 0));
    setMixtoTrStr(digits === '' ? '' : String(Math.max(0, ventaACambiarPago.totalPagar - val)));
    if (pagoError) setPagoError('');
  };

  const handleMixtoTrChange = (raw: string) => {
    if (!ventaACambiarPago) return;
    const digits = raw.replace(/[^\d]/g, '');
    setMixtoTrStr(digits);
    const val = Math.max(0, Math.min(ventaACambiarPago.totalPagar, Number(digits) || 0));
    setMixtoEfStr(digits === '' ? '' : String(Math.max(0, ventaACambiarPago.totalPagar - val)));
    if (pagoError) setPagoError('');
  };

  const openDevolucionModal = (v: VentaInterna) => {
    setVentaADevolver(v);
    const initial: Record<number, string> = {};
    v.items.forEach((_, idx) => {
      initial[idx] = '0';
    });
    setDevQtys(initial);
    setDevMotivo('');
    setDevMedio(v.metodoPago === 'Fiado' ? 'Descuento fiado' : 'Efectivo');
    setDevPin('');
    setDevError('');
  };

  const handleConfirmAnular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ventaAAnular) return;
    if (motivoAnulacion.trim().length < 3) {
      setAnularError('Escribe brevemente el motivo de anulación (mín. 3 caracteres).');
      return;
    }
    setIsVerifyingPin(true);
    try {
      const err = await verifyOwnerPin(anularPin);
      if (err) {
        setAnularPin('');
        setAnularError(err);
        return;
      }
      onAnularVenta(ventaAAnular.id, motivoAnulacion.trim());
      setVentaAAnular(null);
      setMotivoAnulacion('');
      setAnularPin('');
      setAnularError('');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const handleConfirmCambiarPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ventaACambiarPago) return;

    let montoEfectivo: number | undefined;
    let montoTransferencia: number | undefined;

    if (nuevoMetodo === 'Mixto') {
      const ef = Math.max(0, Math.round(Number(mixtoEfStr) || 0));
      const tr = Math.max(0, Math.round(Number(mixtoTrStr) || 0));
      if (ef <= 0 || tr <= 0) {
        setPagoError('En pago Mixto ambos montos (Efectivo y Transferencia) deben ser mayores a $ 0.');
        return;
      }
      if (ef + tr !== ventaACambiarPago.totalPagar) {
        setPagoError(
          `La suma (${formatCOP(ef + tr)}) debe ser exactamente igual al total (${formatCOP(
            ventaACambiarPago.totalPagar
          )}).`
        );
        return;
      }
      montoEfectivo = ef;
      montoTransferencia = tr;
    }

    setIsVerifyingPin(true);
    try {
      const err = await verifyOwnerPin(pagoPin);
      if (err) {
        setPagoPin('');
        setPagoError(err);
        return;
      }
      const needsTransfer = nuevoMetodo === 'Transferencia' || nuevoMetodo === 'Mixto';
      onUpdateVentaPago(ventaACambiarPago.id, {
        metodoPago: nuevoMetodo,
        montoEfectivo,
        montoTransferencia,
        billeteraTransferencia: needsTransfer && nuevaBilletera ? nuevaBilletera : undefined,
        referenciaTransferencia: needsTransfer && nuevaRef.trim() ? nuevaRef.trim() : undefined,
      });
      setVentaACambiarPago(null);
      setPagoPin('');
      setPagoError('');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const handleConfirmDevolucion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ventaADevolver || !onDevolucionParcial) return;

    const selectedItems: Array<{ index: number; cantidad: number }> = [];
    for (let i = 0; i < ventaADevolver.items.length; i++) {
      const item = ventaADevolver.items[i];
      const maxDisp = Math.max(0, item.cantidad - (item.cantidadDevuelta || 0));
      const qty = Math.max(0, Math.floor(Number(devQtys[i]) || 0));
      if (qty > maxDisp) {
        setDevError(`Cantidad inválida en "${item.descripcion}". Máximo disponible: ${maxDisp}.`);
        return;
      }
      if (qty > 0) {
        selectedItems.push({ index: i, cantidad: qty });
      }
    }

    if (selectedItems.length === 0) {
      setDevError('Selecciona al menos 1 unidad para devolver.');
      return;
    }
    if (devMotivo.trim().length < 3) {
      setDevError('Indica el motivo de la devolución (mín. 3 caracteres).');
      return;
    }

    setIsVerifyingPin(true);
    try {
      const err = await verifyOwnerPin(devPin);
      if (err) {
        setDevPin('');
        setDevError(err);
        return;
      }
      onDevolucionParcial(ventaADevolver.id, {
        motivo: devMotivo.trim(),
        medioReembolso:
          ventaADevolver.metodoPago === 'Fiado' ? devMedio : 'Efectivo',
        items: selectedItems,
      });
      setVentaADevolver(null);
      setDevPin('');
      setDevError('');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const devTotalPreview = useMemo(() => {
    if (!ventaADevolver) return 0;
    return ventaADevolver.items.reduce((sum, item, idx) => {
      const qty = Math.max(0, Math.floor(Number(devQtys[idx]) || 0));
      return sum + qty * item.valorUnitario;
    }, 0);
  }, [ventaADevolver, devQtys]);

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

  const groupedVentas = useMemo(
    () => groupVentasByLocalDay(filteredVentas),
    [filteredVentas]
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

  const rotationEntries = useMemo(
    () => buildRotationSummary({ ventas, productos, periodo: rotPeriodo }),
    [ventas, productos, rotPeriodo]
  );

  const maxRotUnidades = useMemo(
    () => Math.max(1, ...rotationEntries.map((r) => r.unidades)),
    [rotationEntries]
  );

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

  const rotationTotals = useMemo(
    () => summarizeRotationTotals(rotationEntries),
    [rotationEntries]
  );

  const totalRotIngresos = rotationTotals.totalIngresos;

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
    applyQuickRange('todo');
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Historial / Auditoría interna</h2>
          <p className="text-sm text-[#5B6770]">
            Consulta ventas, cierres y rotación por fecha, método de pago, producto o monto · Sin IVA
          </p>
        </div>
        <div className="text-right tabular-nums">
          <p className="text-xs text-[#5B6770]">
            {tab === 'ventas'
              ? 'Total mostrado (activos)'
              : tab === 'cierres'
                ? 'Total vendido en cierres'
                : 'Ingresos del periodo'}
          </p>
          <p className="text-lg font-extrabold text-[#1E5EFF]">
            {formatCOP(
              tab === 'ventas'
                ? totalRegistrado
                : tab === 'cierres'
                  ? totalCierresVentas
                  : totalRotIngresos
            )}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('ventas')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'ventas' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770] hover:text-[#0A2540]'
          }`}
        >
          <ReceiptText size={14} />
          <span>Ventas / Comprobantes ({filteredVentas.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('cierres')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'cierres' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770] hover:text-[#0A2540]'
          }`}
        >
          <Calculator size={14} />
          <span>Cierres de caja ({filteredCierres.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('rotacion')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'rotacion' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770] hover:text-[#0A2540]'
          }`}
        >
          <BarChart3 size={14} />
          <span>Rotación ({rotationEntries.length})</span>
        </button>
      </div>

      {/* Filters (Ventas & Cierres) */}
      {tab !== 'rotacion' && (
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
                    ? 'Buscar por # ticket, cliente, operador, producto o monto...'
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
                onChange={(e) => {
                  setFiltroRapido(null);
                  setFechaDesde(e.target.value);
                }}
                className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-[#F7F9FC] text-xs font-medium text-[#0A2540] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <input
                type="date"
                aria-label="Fecha hasta"
                value={fechaHasta}
                onChange={(e) => {
                  setFiltroRapido(null);
                  setFechaHasta(e.target.value);
                }}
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
              {(['Todos', 'Efectivo', 'Transferencia', 'Mixto', 'Fiado'] as const).map((m) => (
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
      )}

      {/* Content */}
      {tab === 'ventas' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          {/* Filtros rápidos de fecha */}
          <div className="px-3 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filtros rápidos de fecha"
              className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg"
            >
              {(
                [
                  { id: 'hoy', label: 'Hoy' },
                  { id: 'ayer', label: 'Ayer' },
                  { id: 'ultimos7', label: 'Últimos 7 días' },
                  { id: 'mes', label: 'Este mes' },
                  { id: 'todo', label: 'Todo' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyQuickRange(preset.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                    filtroRapido === preset.id
                      ? 'bg-[#1E5EFF] text-white shadow-xs'
                      : 'text-[#5B6770] hover:text-[#0A2540] hover:bg-white/70'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="text-xs font-semibold text-[#5B6770] tabular-nums whitespace-nowrap">
              {filteredVentas.length} {filteredVentas.length === 1 ? 'ticket' : 'tickets'} ·{' '}
              <span className="font-bold text-[#0A2540]">{formatCOP(totalRegistrado)}</span>
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-[#5B6770]">
                <tr>
                  <th className="py-2 px-2">Ticket</th>
                  <th className="py-2 px-2">Fecha</th>
                  <th className="py-2 px-2">Cliente</th>
                  <th className="py-2 px-2">Atendió</th>
                  <th className="py-2 px-2">Método</th>
                  <th className="py-2 px-2">Estado</th>
                  <th className="py-2 px-2 text-right">Total</th>
                  <th className="py-2 px-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {groupedVentas.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#5B6770]">
                      No hay comprobantes registrados con esos filtros.
                    </td>
                  </tr>
                ) : (
                  groupedVentas.map((group) => (
                    <React.Fragment key={group.dateKey}>
                      <tr
                        data-testid={`day-header-${group.dateKey}`}
                        className="bg-slate-100 border-y border-slate-300"
                      >
                        <td colSpan={8} className="py-2 px-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#0A2540]">{group.label}</span>
                            <span className="font-bold text-[#1E5EFF] tabular-nums whitespace-nowrap">
                              {group.cantidadTickets}{' '}
                              {group.cantidadTickets === 1 ? 'ticket' : 'tickets'} ·{' '}
                              {formatCOP(group.totalVendido)}
                            </span>
                          </div>
                        </td>
                      </tr>
                      {group.ventas.map((v) => {
                        const totalDev = (v.devoluciones || []).reduce(
                          (s, d) => s + (d.totalDevuelto || 0),
                          0
                        );
                        const hasReturnable = v.items.some(
                          (item) => item.cantidad - (item.cantidadDevuelta || 0) > 0
                        );
                        return (
                          <tr key={v.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-2 font-mono font-bold text-[#0A2540] tabular-nums whitespace-nowrap">
                              {formatTicketNumber(v.numeroTicket)}
                            </td>
                            <td className="py-2 px-2 text-[#5B6770] text-[11px] leading-tight tabular-nums max-w-[92px]">
                              {formatDateTimeCO(v.fecha)}
                            </td>
                            <td className="py-2 px-2 font-medium text-[#0A2540] leading-tight max-w-[140px]">
                              <span className="block break-words">{v.clienteNombre}</span>
                              {v.observaciones && (
                                <span
                                  className="block text-[10px] text-[#5B6770] truncate max-w-[130px]"
                                  title={v.observaciones}
                                >
                                  {v.observaciones}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-[#1B1F24] font-semibold leading-tight max-w-[125px] break-words">
                              {v.atendidoPor}
                            </td>
                            <td className="py-2 px-2 text-slate-700 leading-tight whitespace-nowrap">
                              <span className="block font-semibold">{v.metodoPago}</span>
                              {v.metodoPago === 'Mixto' && (
                                <span className="block text-[10px] text-[#5B6770] tabular-nums">
                                  Ef: {formatCOP(v.montoEfectivo || 0)} · Tr:{' '}
                                  {formatCOP(v.montoTransferencia || 0)}
                                </span>
                              )}
                              {(v.metodoPago === 'Transferencia' || v.metodoPago === 'Mixto') &&
                                (v.billeteraTransferencia || v.referenciaTransferencia) && (
                                  <span className="block text-[10px] text-[#5B6770] truncate max-w-[130px]">
                                    {[v.billeteraTransferencia, v.referenciaTransferencia]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                )}
                            </td>
                            <td
                              className={`py-2 px-2 font-semibold leading-tight whitespace-nowrap ${
                                v.estado === 'Registrada' ? 'text-[#027A48]' : 'text-[#B42318]'
                              }`}
                            >
                              <span className="block">{v.estado}</span>
                              {totalDev > 0 && (
                                <span className="block text-[10px] font-semibold text-[#B54708] tabular-nums">
                                  Dev. parcial: -{formatCOP(totalDev)}
                                </span>
                              )}
                              {v.estado === 'Anulada' && v.motivoAnulacion && (
                                <span
                                  title={`${v.motivoAnulacion}${v.anuladaEn ? ` (${formatDateTimeCO(v.anuladaEn)})` : ''}`}
                                  className="block text-[10px] font-normal text-[#B42318]/80 truncate max-w-[115px]"
                                >
                                  {v.motivoAnulacion}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-right font-bold tabular-nums text-[#0A2540] whitespace-nowrap">
                              <span className="block">{formatCOP(v.totalPagar)}</span>
                              {(v.descuentoCop || 0) > 0 && (
                                <span className="block text-[10px] font-normal text-[#B54708]">
                                  Desc: -{formatCOP(v.descuentoCop || 0)}
                                </span>
                              )}
                              {(v.redondeoCop || 0) !== 0 && (
                                <span className="block text-[10px] font-normal text-slate-500">
                                  Red: {(v.redondeoCop || 0) > 0 ? '+' : ''}
                                  {formatCOP(v.redondeoCop || 0)}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onVerComprobante(v)}
                                  className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-[11px] font-semibold"
                                >
                                  <Printer size={12} />
                                  <span>Recibo</span>
                                </button>
                                {v.estado === 'Registrada' && v.metodoPago !== 'Fiado' && (
                                  <button
                                    type="button"
                                    onClick={() => openCambiarPagoModal(v)}
                                    title="Corregir medio de pago (Efectivo / Transferencia / Mixto)"
                                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-slate-200 hover:border-[#1E5EFF] hover:text-[#1E5EFF] text-slate-600 text-[11px] font-semibold"
                                  >
                                    <ArrowLeftRight size={12} />
                                    <span>Pago</span>
                                  </button>
                                )}
                                {v.estado === 'Registrada' && onDevolucionParcial && hasReturnable && (
                                  <button
                                    type="button"
                                    onClick={() => openDevolucionModal(v)}
                                    title="Devolución parcial / cambio"
                                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-slate-200 hover:border-[#F79009] hover:text-[#B54708] text-slate-600 text-[11px] font-semibold"
                                  >
                                    <Undo2 size={12} />
                                    <span>Devol.</span>
                                  </button>
                                )}
                                {v.estado === 'Registrada' && (
                                  <button
                                    type="button"
                                    onClick={() => openAnularModal(v)}
                                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-slate-200 hover:border-[#F04438] hover:text-[#B42318] text-slate-600 text-[11px] font-semibold"
                                  >
                                    <RotateCcw size={12} />
                                    <span>Anular</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'cierres' && (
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

      {tab === 'rotacion' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0A2540]">Ranking de artículos y servicios más vendidos</h3>
              <p className="text-xs text-[#5B6770]">
                Excluye ventas anuladas y descuenta unidades con devolución parcial
                {rotPeriodo === 'hoy' ? ` · Hoy (${formatLocalDateDMY(getTodayLocalKey())})` : ''}.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100 text-xs">
              {(
                [
                  { id: 'hoy', label: 'Hoy' },
                  { id: '7d', label: 'Últimos 7 días' },
                  { id: '30d', label: 'Últimos 30 días' },
                  { id: 'todo', label: 'Todo' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setRotPeriodo(p.id)}
                  className={`px-3 py-1 rounded-md font-semibold whitespace-nowrap ${
                    rotPeriodo === p.id ? 'bg-white text-[#1E5EFF] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 space-y-2.5">
            {rotationEntries.length === 0 ? (
              <p className="text-sm text-[#5B6770] py-8 text-center">
                {rotPeriodo === 'hoy'
                  ? 'Aún no hay ventas registradas hoy'
                  : 'No hay ventas registradas en este periodo.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {rotationEntries.map((r, idx) => {
                  const pct = Math.max(4, Math.round((r.unidades / maxRotUnidades) * 100));
                  return (
                    <div key={r.productId} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="w-5 text-right font-mono font-bold text-slate-400">
                            {idx + 1}.
                          </span>
                          <span className="font-bold text-[#0A2540] truncate">{r.nombre}</span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums shrink-0">
                          <span className="font-semibold text-[#1B1F24]">{r.unidades} und</span>
                          <span className="font-bold text-[#1E5EFF]">{formatCOP(r.ingresos)}</span>
                          {canSeeCosts && r.gananciaEstimada !== null && (
                            <span className="text-[#027A48] font-bold">
                              Util: {formatCOP(r.gananciaEstimada)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1E5EFF] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div
            data-testid="ranking-summary-footer"
            className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums"
          >
            <span className="font-semibold text-[#5B6770]">
              Resumen del periodo
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-[#5B6770]">
                Unidades vendidas:{' '}
                <strong className="text-[#0A2540]">{rotationTotals.totalUnidades} und</strong>
              </span>
              <span className="text-[#5B6770]">
                Total facturado:{' '}
                <strong className="text-[#1E5EFF]">
                  {formatCOP(rotationTotals.totalIngresos)}
                </strong>
              </span>
              {canSeeCosts && rotationTotals.utilidadTotal !== null && (
                <span className="text-[#5B6770]">
                  Utilidad total:{' '}
                  <strong className="text-[#027A48]">
                    {formatCOP(rotationTotals.utilidadTotal)}
                  </strong>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal seguro: Anular venta con motivo y PIN */}
      {ventaAAnular && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="anular-venta-title"
        >
          <form
            onSubmit={handleConfirmAnular}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock size={16} className="text-[#B42318]" />
                <h3 id="anular-venta-title" className="text-sm font-bold text-[#0A2540]">
                  Anular {formatTicketNumber(ventaAAnular.numeroTicket)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVentaAAnular(null)}
                aria-label="Cerrar anulación"
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-3 text-sm">
              <div className="rounded-lg bg-[#FEF3F2] border border-[#FECDCA] p-3 space-y-0.5 text-xs">
                <p className="font-bold text-[#0A2540]">{ventaAAnular.clienteNombre}</p>
                <p className="text-slate-600">
                  {ventaAAnular.metodoPago} · {formatDateTimeCO(ventaAAnular.fecha)}
                </p>
                <p className="text-base font-extrabold text-[#B42318] tabular-nums pt-0.5">
                  {formatCOP(ventaAAnular.totalPagar)}
                </p>
              </div>

              <p className="text-xs text-[#5B6770]">
                El consecutivo se conserva (no se borra ni se reutiliza). Se devuelve el stock solo de artículos físicos y se excluye del cierre activo.
              </p>

              <div>
                <label
                  htmlFor="motivo-anulacion"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Motivo de anulación *
                </label>
                <input
                  id="motivo-anulacion"
                  type="text"
                  required
                  maxLength={100}
                  value={motivoAnulacion}
                  onChange={(e) => {
                    setMotivoAnulacion(e.target.value);
                    if (anularError) setAnularError('');
                  }}
                  placeholder="Ej: Error en cantidad, devolución del cliente"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs focus:border-[#1E5EFF] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="anular-venta-pin"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  PIN de Propietaria / Administrador (4 dígitos) *
                </label>
                <input
                  id="anular-venta-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={anularPin}
                  onChange={(e) => {
                    setAnularPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (anularError) setAnularError('');
                  }}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-center text-lg font-bold tracking-[0.4em] tabular-nums focus:border-[#1E5EFF] focus:outline-none"
                />
                {anularError && (
                  <p className="mt-1.5 text-xs font-semibold text-[#B42318]">{anularError}</p>
                )}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVentaAAnular(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isVerifyingPin}
                className="px-3.5 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] disabled:opacity-60 text-white text-xs font-bold"
              >
                {isVerifyingPin ? 'Verificando...' : 'Confirmar anulación'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal seguro: Cambiar medio de pago (Efectivo / Transferencia / Mixto) con PIN */}
      {ventaACambiarPago && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cambiar-pago-title"
        >
          <form
            onSubmit={handleConfirmCambiarPago}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowLeftRight size={16} className="text-[#1E5EFF]" />
                <h3 id="cambiar-pago-title" className="text-sm font-bold text-[#0A2540]">
                  Corregir pago · {formatTicketNumber(ventaACambiarPago.numeroTicket)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVentaACambiarPago(null)}
                aria-label="Cerrar cambio de pago"
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-3 text-sm">
              <div className="rounded-lg bg-[#F7F9FC] border border-slate-200 p-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-[#0A2540]">{ventaACambiarPago.clienteNombre}</p>
                  <p className="text-slate-500">Actual: {ventaACambiarPago.metodoPago}</p>
                </div>
                <strong className="text-base text-[#1E5EFF] tabular-nums">
                  {formatCOP(ventaACambiarPago.totalPagar)}
                </strong>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['Efectivo', 'Transferencia', 'Mixto'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setNuevoMetodo(m);
                      setPagoError('');
                    }}
                    className={`h-9 rounded-lg border text-xs font-bold transition-colors ${
                      nuevoMetodo === m
                        ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {nuevoMetodo === 'Mixto' && (
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F7F9FC] border border-slate-200 p-2.5 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Efectivo (COP)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={mixtoEfStr}
                      onChange={(e) => handleMixtoEfChange(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-right font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Transferencia (COP)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={mixtoTrStr}
                      onChange={(e) => handleMixtoTrChange(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-right font-bold tabular-nums"
                    />
                  </div>
                </div>
              )}

              {(nuevoMetodo === 'Transferencia' || nuevoMetodo === 'Mixto') && (
                <div className="space-y-2 rounded-lg bg-[#F7F9FC] border border-slate-200 p-2.5">
                  <div className="flex flex-wrap gap-1">
                    {BILLETERAS_TRANSFERENCIA.map((b) => {
                      const active = nuevaBilletera === b;
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setNuevaBilletera(active ? '' : b)}
                          className={`px-2 py-1 rounded-md border text-[11px] font-bold ${
                            active
                              ? 'bg-[#1E5EFF] border-[#1E5EFF] text-white'
                              : 'bg-white border-slate-200 text-[#0A2540]'
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    maxLength={60}
                    value={nuevaRef}
                    onChange={(e) => setNuevaRef(e.target.value)}
                    placeholder="Referencia / nombre (opcional)"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:border-[#1E5EFF] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="cambiar-pago-pin"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  PIN de Propietaria / Administrador (4 dígitos) *
                </label>
                <input
                  id="cambiar-pago-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pagoPin}
                  onChange={(e) => {
                    setPagoPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (pagoError) setPagoError('');
                  }}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-center text-lg font-bold tracking-[0.4em] tabular-nums focus:border-[#1E5EFF] focus:outline-none"
                />
                {pagoError && (
                  <p className="mt-1.5 text-xs font-semibold text-[#B42318]">{pagoError}</p>
                )}
              </div>

              <p className="text-[11px] text-slate-500">
                El cierre de caja se recalcula automáticamente. El cambio está limitado a ventas no fiadas para mantener intactos los saldos fiados.
              </p>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVentaACambiarPago(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isVerifyingPin}
                className="px-3.5 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] disabled:opacity-60 text-white text-xs font-bold"
              >
                {isVerifyingPin ? 'Verificando...' : 'Guardar cambio'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal seguro: Devolución parcial / cambio con PIN */}
      {ventaADevolver && onDevolucionParcial && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dev-parcial-title"
        >
          <form
            onSubmit={handleConfirmDevolucion}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Undo2 size={16} className="text-[#B54708]" />
                <h3 id="dev-parcial-title" className="text-sm font-bold text-[#0A2540]">
                  Devolución parcial · {formatTicketNumber(ventaADevolver.numeroTicket)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVentaADevolver(null)}
                aria-label="Cerrar devolución"
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <div className="space-y-2">
                {ventaADevolver.items.map((item, idx) => {
                  const maxDisp = Math.max(0, item.cantidad - (item.cantidadDevuelta || 0));
                  return (
                    <div
                      key={`${item.productId}-${idx}`}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-[#F7F9FC]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-[#0A2540] truncate">{item.descripcion}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {formatCOP(item.valorUnitario)} c/u · Disp. para devolver: {maxDisp}
                        </p>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={maxDisp}
                        disabled={maxDisp === 0}
                        value={devQtys[idx] ?? '0'}
                        onChange={(e) => {
                          setDevQtys((prev) => ({ ...prev, [idx]: e.target.value }));
                          if (devError) setDevError('');
                        }}
                        className="w-16 h-9 px-2 rounded-lg border border-slate-300 bg-white text-right font-bold tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="rounded-lg bg-[#FFFAEB] border border-[#FEDF89] px-3 py-2 flex items-center justify-between font-bold text-[#B54708] tabular-nums">
                <span>Total a devolver:</span>
                <span className="text-sm">{formatCOP(devTotalPreview)}</span>
              </div>

              {ventaADevolver.metodoPago === 'Fiado' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Medio de reembolso
                  </label>
                  <select
                    value={devMedio}
                    onChange={(e) =>
                      setDevMedio(e.target.value as 'Efectivo' | 'Descuento fiado')
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="Descuento fiado">Descuento al saldo fiado</option>
                    <option value="Efectivo">Devolver en efectivo</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Motivo de la devolución *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={devMotivo}
                  onChange={(e) => {
                    setDevMotivo(e.target.value);
                    if (devError) setDevError('');
                  }}
                  placeholder="Ej: Cambio de referencia, unidad defectuosa"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  PIN de Propietaria / Administrador (4 dígitos) *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={devPin}
                  onChange={(e) => {
                    setDevPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (devError) setDevError('');
                  }}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-center text-lg font-bold tracking-[0.4em] tabular-nums"
                />
                {devError && (
                  <p className="mt-1.5 font-semibold text-[#B42318]">{devError}</p>
                )}
              </div>

              <p className="text-[11px] text-slate-500">
                El stock físico se reingresa automáticamente y si se reembolsa en efectivo se descuenta del efectivo esperado en caja del día.
              </p>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setVentaADevolver(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isVerifyingPin}
                className="px-3.5 py-2 rounded-lg bg-[#B54708] hover:bg-[#93370D] disabled:opacity-60 text-white text-xs font-bold"
              >
                {isVerifyingPin ? 'Verificando...' : 'Confirmar devolución'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
