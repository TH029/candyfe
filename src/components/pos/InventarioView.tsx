import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Package,
  PackageMinus,
  Plus,
  Printer,
  Search,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CategoriaProducto,
  ComboComponente,
  CompraProveedor,
  FormatoRecibo,
  MermaInventario,
  OrigenPagoCompra,
  ProductoInterno,
  Proveedor,
  VentaInterna,
} from '../../types/pos';
import { CATEGORIAS_PRODUCTO } from '../../data/candyfeSeed';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import { compressProductImage } from '../../utils/imageUtils';
import {
  buildInventoryCsvTemplate,
  calculateBoxUnitCost,
  calculateInventoryValuation,
  calculateProductProfitability,
  calculatePurchaseConversion,
  calculateUnitMargin,
  calculateWeightedAverageCost,
  copyTextWithFallback,
  generateUniqueSku,
  getComboAvailableStock,
  getDormantProducts,
  getExpirationStatus,
  getInventoryAlerts,
  getProductoUbicacion,
  getSuggestedRestockOrder,
  InventoryCsvDiffRow,
  isSkuTaken,
  isStockLow,
  parseAndDiffInventoryCsv,
  parseSafeNumber,
} from '../../utils/posLogic';
import { verifyPinAgainstHash } from '../../utils/pinSecurity';
import { PrintTicketPortal } from './PrintTicketPortal';
import { ProductoAvatar, resolveProductoPhotoSrc } from './ProductoAvatar';

export type ProductoFotoAction =
  | { type: 'keep' }
  | { type: 'set'; dataUrl: string }
  | { type: 'remove' };

interface InventarioViewProps {
  productos: ProductoInterno[];
  productoFotos: Record<string, string>;
  proveedores: Proveedor[];
  compras: CompraProveedor[];
  ventas?: VentaInterna[];
  mermas?: MermaInventario[];
  canSeeCosts?: boolean;
  diasStockDormido?: 60 | 90;
  allowedPinHashes?: string[];
  atendidoPor?: string;
  onSaveProducto: (
    prod: ProductoInterno,
    fotoAction: ProductoFotoAction,
    previousImagenId?: string
  ) => void;
  onDeleteProducto?: (productId: string) => void;
  onRegistrarCompra: (compra: CompraProveedor, nuevoCostoPromedio: number) => void;
  onAddMerma?: (merma: MermaInventario) => void;
  onBatchImportCsv?: (rows: InventoryCsvDiffRow[]) => void;
  onAdjustStockConteo?: (
    adjustments: Array<{ productId: string; nuevoStock: number; motivo: string }>
  ) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

interface InventarioRowProps {
  producto: ProductoInterno;
  productoFotos: Record<string, string>;
  canSeeCosts: boolean;
  comboStock: number | null;
  dormantDays: number | null | undefined;
  isDuplicate: boolean;
  highlighted: boolean;
  onOpenCompra: (prod: ProductoInterno) => void;
  onEdit: (prod: ProductoInterno) => void;
  onRequestDelete?: (prod: ProductoInterno) => void;
}

const InventarioRow = React.memo(function InventarioRow({
  producto: p,
  productoFotos,
  canSeeCosts,
  comboStock,
  dormantDays,
  isDuplicate,
  highlighted,
  onOpenCompra,
  onEdit,
  onRequestDelete,
}: InventarioRowProps) {
  const stockNum = parseSafeNumber(p.stockActual);
  const minNum = parseSafeNumber(p.stockMinimo);
  const agotado = !p.esServicio && !p.esCombo && stockNum <= 0;
  const low = !p.esServicio && !p.esCombo && stockNum > 0 && minNum > 0 && stockNum <= minNum;
  const margin = calculateUnitMargin(p.precioVentaFinal, p.costoUnitarioConIva);
  const exp = getExpirationStatus(p.fechaVencimiento);
  const ubicacion = getProductoUbicacion(p);

  return (
    <tr
      id={`inv-row-${p.id}`}
      className={`transition-colors ${
        highlighted
          ? 'bg-[#EAF1FF] ring-2 ring-inset ring-[#1E5EFF]'
          : agotado
            ? 'bg-[#FEF3F2]/40 hover:bg-[#FEF3F2]/70'
            : 'hover:bg-slate-50/80'
      }`}
    >
      <td className="py-2.5 px-3 min-w-[260px]">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-[#F7F9FC] mt-0.5">
            <ProductoAvatar
              producto={p}
              fotosMap={productoFotos}
              variant="table"
              muted={agotado}
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center flex-wrap gap-1.5">
              {p.favorito && (
                <Star size={14} className="text-amber-500 fill-amber-400 shrink-0" />
              )}
              <p className="text-[15px] font-bold text-[#0A2540] leading-snug line-clamp-2">
                {p.nombre}
              </p>
              {isDuplicate && (
                <span className="px-2 py-0.5 rounded bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-[12px] font-bold">
                  Repetido
                </span>
              )}
              {agotado && (
                <span className="px-2 py-0.5 rounded bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-[12px] font-bold">
                  Agotado
                </span>
              )}
              {low && (
                <span className="px-2 py-0.5 rounded bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708] text-[12px] font-bold">
                  Stock bajo
                </span>
              )}
              {p.esServicio && (
                <span className="px-2 py-0.5 rounded bg-[#EAF1FF] text-[#1E5EFF] text-[12px] font-bold">
                  Servicio
                </span>
              )}
              {p.esCombo && (
                <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 text-[12px] font-bold inline-flex items-center gap-1">
                  <Layers size={12} /> Combo
                </span>
              )}
              {p.precioVariable && (
                <span className="px-2 py-0.5 rounded bg-[#FFFAEB] text-[#B54708] text-[12px] font-bold">
                  Precio var.
                </span>
              )}
              {p.cantidadMinMayorista && p.precioMayorista && (
                <span className="px-2 py-0.5 rounded bg-[#ECFDF3] text-[#027A48] text-[12px] font-bold">
                  x{p.cantidadMinMayorista}+ {formatCOP(p.precioMayorista)}
                </span>
              )}
              {exp.status !== 'none' && exp.status !== 'ok' && (
                <span
                  className={`px-2 py-0.5 rounded text-[12px] font-bold ${
                    exp.status === 'vencido'
                      ? 'bg-[#FEF3F2] text-[#B42318]'
                      : 'bg-[#FFFAEB] text-[#B54708]'
                  }`}
                >
                  {exp.status === 'vencido' ? 'Vencido' : `Vence en ${exp.dias}d`}
                </span>
              )}
              {dormantDays !== undefined && dormantDays !== null && (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[12px] font-semibold">
                  {`${dormantDays}d sin venta`}
                </span>
              )}
              {dormantDays === null && (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[12px] font-semibold">
                  Sin ventas
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
              <span className="text-slate-600 font-mono">
                {p.sku || '—'}
                {p.codigoBarras ? ` · ${p.codigoBarras}` : ''}
              </span>
              {!p.esServicio && !p.esCombo && (
                ubicacion ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                    <MapPin size={13} className="text-[#1E5EFF] shrink-0" />
                    <span>{ubicacion}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708] font-semibold">
                    <MapPin size={13} className="shrink-0" />
                    <span>Sin ubicación asignada</span>
                  </span>
                )
              )}
            </div>
          </div>
        </div>
      </td>
      <td className="py-2.5 px-2 text-[13px] text-slate-700 whitespace-nowrap">
        {p.esServicio ? (
          <span className="text-slate-500 italic">No descuenta stock</span>
        ) : p.esCombo ? (
          <span className="text-purple-700 font-semibold">
            {p.componentesCombo?.length || 0} componente(s)
          </span>
        ) : (
          <>
            1 {p.unidadCompra} ={' '}
            <strong className="tabular-nums">{p.factorConversion}</strong>{' '}
            {p.unidadVenta}(s)
          </>
        )}
      </td>
      {canSeeCosts && (
        <td className="py-2.5 px-2 text-right text-[14px] tabular-nums text-slate-800 whitespace-nowrap">
          {p.esServicio ? '—' : formatCOP(p.costoUnitarioConIva)}
        </td>
      )}
      <td className="py-2.5 px-2 text-right text-[14px] tabular-nums font-extrabold text-[#1E5EFF] whitespace-nowrap">
        {formatCOP(p.precioVentaFinal)}
        {p.precioVariable ? '*' : ''}
      </td>
      {canSeeCosts && (
        <td
          className={`py-2.5 px-2 text-right tabular-nums text-[13px] font-bold whitespace-nowrap ${
            margin.gananciaPesos < 0
              ? 'text-[#B42318]'
              : margin.margenPorcentaje < 15 && !p.esServicio
                ? 'text-[#B54708]'
                : 'text-[#027A48]'
          }`}
        >
          {p.esServicio
            ? '—'
            : `${formatCOP(margin.gananciaPesos)} (${margin.margenPorcentaje}%)`}
        </td>
      )}
      <td className="py-2.5 px-2 text-right text-[14px] tabular-nums whitespace-nowrap">
        {p.esServicio ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#ECFDF3] text-[#027A48] text-[13px] font-bold">
            Servicio
          </span>
        ) : p.esCombo ? (
          <span className="font-bold text-purple-700">{comboStock} kits</span>
        ) : (
          <>
            <span
              className={`font-extrabold ${
                agotado || low ? 'text-[#B42318]' : 'text-[#0A2540]'
              }`}
            >
              {p.stockActual}
            </span>
            <span className="text-[12px] text-slate-500"> / mín {p.stockMinimo}</span>
          </>
        )}
      </td>
      <td className="py-2.5 px-2 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1">
          {!p.esServicio && !p.esCombo && (
            <button
              type="button"
              onClick={() => onOpenCompra(p)}
              className="min-h-[34px] px-2 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-[13px] font-bold"
            >
              + Ingresar
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(p)}
            aria-label={`Editar ${p.nombre}`}
            title="Editar artículo"
            className="min-h-[34px] min-w-[34px] p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center"
          >
            <Edit3 size={15} />
          </button>
          {onRequestDelete && (
            <button
              type="button"
              onClick={() => onRequestDelete(p)}
              aria-label={`Eliminar ${p.nombre}`}
              title="Eliminar artículo"
              className="min-h-[34px] min-w-[34px] p-1.5 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] hover:bg-[#FEE4E2] text-[#B42318] inline-flex items-center justify-center"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
});

export function InventarioView({
  productos,
  productoFotos,
  proveedores,
  compras,
  ventas = [],
  mermas = [],
  canSeeCosts = false,
  diasStockDormido = 60,
  allowedPinHashes = [],
  atendidoPor = 'Propietaria',
  onSaveProducto,
  onDeleteProducto,
  onRegistrarCompra,
  onAddMerma,
  onBatchImportCsv,
  onAdjustStockConteo,
  onNotify,
}: InventarioViewProps) {
  const [tab, setTab] = useState<'existencias' | 'compras' | 'mermas'>('existencias');
  const [busqueda, setBusqueda] = useState('');
  const [soloBajoStock, setSoloBajoStock] = useState(false);
  const [soloDormidos, setSoloDormidos] = useState(false);
  const [filtroAlerta, setFiltroAlerta] = useState<'todos' | 'duplicados' | 'agotados' | 'bajo' | 'sin_ubicacion'>('todos');
  const [alertasExpandidas, setAlertasExpandidas] = useState(false);
  const [productoAEliminar, setProductoAEliminar] = useState<ProductoInterno | null>(null);
  const [highlightedProdId, setHighlightedProdId] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  // Modal Compra por caja/paquete
  const [compraOpen, setCompraOpen] = useState(false);
  const [compraProdId, setCompraProdId] = useState(productos[0]?.id || '');
  const [compraProvId, setCompraProvId] = useState(proveedores[0]?.id || '');
  const [compraRef, setCompraRef] = useState('');
  const [compraEmpaques, setCompraEmpaques] = useState('1');
  const [compraFactor, setCompraFactor] = useState('12');
  const [compraTotalConIva, setCompraTotalConIva] = useState('28560');
  const [compraOrigenPago, setCompraOrigenPago] = useState<OrigenPagoCompra>('Transferencia / Externo');
  const [compraObs, setCompraObs] = useState('');

  // Modal Nuevo / Editar producto
  const [editingProd, setEditingProd] = useState<ProductoInterno | null>(null);
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [pNombre, setPNombre] = useState('');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [pCat, setPCat] = useState<CategoriaProducto>('Escritura y Marcadores');
  const [pProv, setPProv] = useState(proveedores[0]?.id || '');
  const [pUnidadCompra, setPUnidadCompra] = useState('Caja');
  const [pUnidadVenta, setPUnidadVenta] = useState('Unidad');
  const [pFactor, setPFactor] = useState('12');
  const [pCostoTotalCaja, setPCostoTotalCaja] = useState('');
  const [pCostoUnit, setPCostoUnit] = useState('0');
  const [pPrecioVenta, setPPrecioVenta] = useState('0');
  const [pStock, setPStock] = useState('0');
  const [pMinStock, setPMinStock] = useState('6');
  const [pEsServicio, setPEsServicio] = useState(false);
  const [pPrecioVariable, setPPrecioVariable] = useState(false);
  const [pFavorito, setPFavorito] = useState(false);
  const [pCantMinMay, setPCantMinMay] = useState('');
  const [pPrecioMay, setPPrecioMay] = useState('');
  const [pFechaVenc, setPFechaVenc] = useState('');
  const [pUbicacion, setPUbicacion] = useState('');
  const [pEsCombo, setPEsCombo] = useState(false);
  const [pComponentes, setPComponentes] = useState<ComboComponente[]>([]);
  const [comboAddId, setComboAddId] = useState('');
  const [comboAddQty, setComboAddQty] = useState('1');
  const [pendingFoto, setPendingFoto] = useState<
    { type: 'keep' } | { type: 'set'; dataUrl: string; approxKb: number } | { type: 'remove' }
  >({ type: 'keep' });
  const [isProcessingFoto, setIsProcessingFoto] = useState(false);
  const fotoInputRef = useRef<HTMLInputElement | null>(null);

  // Modal Imprimir etiquetas
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [labelFormat, setLabelFormat] = useState<FormatoRecibo>('carta');
  const [selectedLabelIds, setSelectedLabelIds] = useState<Record<string, boolean>>({});
  const [labelsPreviewOpen, setLabelsPreviewOpen] = useState(false);

  // Modal Pedido sugerido (15 días)
  const [sugeridoOpen, setSugeridoOpen] = useState(false);

  // Modal Merma / daño / consumo interno
  const [mermaOpen, setMermaOpen] = useState(false);
  const [mermaProdId, setMermaProdId] = useState('');
  const [mermaCantidad, setMermaCantidad] = useState('1');
  const [mermaMotivo, setMermaMotivo] = useState<'Daño' | 'Vencimiento' | 'Consumo interno' | 'Pérdida' | 'Ajuste conteo'>('Daño');
  const [mermaNota, setMermaNota] = useState('');

  // Modal Importación CSV masiva
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvDiff, setCsvDiff] = useState<InventoryCsvDiffRow[] | null>(null);
  const [csvWarnings, setCsvWarnings] = useState<string[]>([]);
  const [csvPin, setCsvPin] = useState('');
  const [csvError, setCsvError] = useState('');
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Modal Conteo físico
  const [conteoOpen, setConteoOpen] = useState(false);
  const [conteoValues, setConteoValues] = useState<Record<string, string>>({});
  const [conteoMotivo, setConteoMotivo] = useState('Conteo físico periódico');

  const productosFisicos = useMemo(
    () => productos.filter((p) => !p.esServicio && !p.esCombo),
    [productos]
  );

  const lowProducts = useMemo(
    () =>
      productos.filter(
        (p) => p.activo && !p.esCombo && isStockLow(p.stockActual, p.stockMinimo, p.esServicio)
      ),
    [productos]
  );

  const dormantProducts = useMemo(
    () => getDormantProducts({ productos, ventas, dias: diasStockDormido }),
    [productos, ventas, diasStockDormido]
  );
  const dormantMap = useMemo(
    () => new Map(dormantProducts.map((d) => [d.id, d.diasSinVenta])),
    [dormantProducts]
  );

  const suggestedOrder = useMemo(
    () => getSuggestedRestockOrder({ productos, ventas, diasObjetivo: 15 }),
    [productos, ventas]
  );

  const valuation = useMemo(() => calculateInventoryValuation(productos), [productos]);

  const alerts = useMemo(() => getInventoryAlerts(productos), [productos]);
  const duplicateIdSet = useMemo(() => new Set(alerts.duplicadosIds), [alerts.duplicadosIds]);
  const agotadoIdSet = useMemo(() => new Set(alerts.agotados.map((p) => p.id)), [alerts.agotados]);
  const bajoIdSet = useMemo(() => new Set(alerts.bajoStock.map((p) => p.id)), [alerts.bajoStock]);
  const sinUbicacionIdSet = useMemo(
    () => new Set(alerts.sinUbicacion.map((p) => p.id)),
    [alerts.sinUbicacion]
  );

  const comboStockMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of productos) {
      if (p.esCombo) {
        map.set(p.id, getComboAvailableStock(p, productos));
      }
    }
    return map;
  }, [productos]);

  const filtered = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => {
      if (filtroAlerta === 'duplicados' && !duplicateIdSet.has(p.id)) return false;
      if (filtroAlerta === 'agotados' && !agotadoIdSet.has(p.id)) return false;
      if (filtroAlerta === 'bajo' && !bajoIdSet.has(p.id)) return false;
      if (filtroAlerta === 'sin_ubicacion' && !sinUbicacionIdSet.has(p.id)) return false;

      if (soloBajoStock && (p.esCombo || !isStockLow(p.stockActual, p.stockMinimo, p.esServicio))) {
        return false;
      }
      if (soloDormidos && !dormantMap.has(p.id)) return false;
      if (!q) return true;
      const ubi = getProductoUbicacion(p).toLowerCase();
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.codigoBarras.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        ubi.includes(q)
      );
    });
  }, [
    productos,
    busqueda,
    filtroAlerta,
    duplicateIdSet,
    agotadoIdSet,
    bajoIdSet,
    sinUbicacionIdSet,
    soloBajoStock,
    soloDormidos,
    dormantMap,
  ]);

  const handleJumpToProduct = useCallback((prod: ProductoInterno) => {
    setTab('existencias');
    setFiltroAlerta('todos');
    setSoloBajoStock(false);
    setSoloDormidos(false);
    setBusqueda('');
    setHighlightedProdId(prod.id);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightedProdId(null), 2600);
    window.setTimeout(() => {
      const el = document.getElementById(`inv-row-${prod.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }, []);

  const handleRequestDelete = useCallback((prod: ProductoInterno) => {
    setProductoAEliminar(prod);
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!productoAEliminar || !onDeleteProducto) return;
    onDeleteProducto(productoAEliminar.id);
    if (highlightedProdId === productoAEliminar.id) setHighlightedProdId(null);
    setProductoAEliminar(null);
  }, [productoAEliminar, onDeleteProducto, highlightedProdId]);

  const selectedCompraProd = productos.find((p) => p.id === compraProdId) || null;
  const conversionPreview = calculatePurchaseConversion(
    Number(compraEmpaques),
    Number(compraFactor),
    Number(compraTotalConIva)
  );
  const weightedPreview = selectedCompraProd
    ? calculateWeightedAverageCost(
        selectedCompraProd.stockActual,
        selectedCompraProd.costoUnitarioConIva,
        conversionPreview.unidadesIngresadas,
        conversionPreview.costoUnitarioConIva
      )
    : conversionPreview.costoUnitarioConIva;

  const boxCostCalc = calculateBoxUnitCost(
    parseSafeNumber(pCostoTotalCaja),
    parseSafeNumber(pFactor)
  );
  const liveProfit = calculateProductProfitability({
    precioVentaFinal: parseSafeNumber(pPrecioVenta),
    costoUnitarioConIva: parseSafeNumber(pCostoUnit),
    factorConversion: parseSafeNumber(pFactor),
  });
  const handleCostoTotalCajaChange = (raw: string) => {
    setPCostoTotalCaja(raw);
    const total = parseSafeNumber(raw);
    const factor = Math.floor(parseSafeNumber(pFactor));
    if (total > 0 && factor > 0) {
      const calc = calculateBoxUnitCost(total, factor);
      setPCostoUnit(String(calc.costoUnitarioRedondeado));
    }
  };
  const handleFactorChange = (raw: string) => {
    setPFactor(raw);
    const total = parseSafeNumber(pCostoTotalCaja);
    const factor = Math.floor(parseSafeNumber(raw));
    if (total > 0 && factor > 0) {
      const calc = calculateBoxUnitCost(total, factor);
      setPCostoUnit(String(calc.costoUnitarioRedondeado));
    }
  };

  const openCompraForProduct = useCallback(
    (prod?: ProductoInterno) => {
      const target = prod && !prod.esServicio && !prod.esCombo ? prod : productosFisicos[0];
      if (!target) {
        onNotify('warning', 'Crea primero un producto físico para registrar compras.');
        return;
      }
      setCompraProdId(target.id);
      setCompraProvId(target.proveedorId || proveedores[0]?.id || '');
      setCompraRef('');
      setCompraEmpaques('1');
      setCompraFactor(String(target.factorConversion));
      setCompraTotalConIva(String(Math.round(target.costoUnitarioConIva * target.factorConversion)));
      setCompraOrigenPago('Transferencia / Externo');
      setCompraObs('');
      setCompraOpen(true);
    },
    [productosFisicos, proveedores, onNotify]
  );

  const handleGuardarCompra = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = productos.find((p) => p.id === compraProdId);
    const prov = proveedores.find((p) => p.id === compraProvId);
    const empaques = Number(compraEmpaques);
    const factor = Math.floor(Number(compraFactor));
    const totalConIva = Math.round(Number(compraTotalConIva));

    if (!prod) {
      onNotify('error', 'Selecciona un producto.');
      return;
    }
    if (!prov) {
      onNotify('error', 'Selecciona un proveedor.');
      return;
    }
    if (empaques <= 0 || factor < 1 || totalConIva <= 0) {
      onNotify('error', 'Cantidad de empaques, factor de conversión y valor total deben ser mayores a 0.');
      return;
    }

    const conv = calculatePurchaseConversion(empaques, factor, totalConIva);
    const nuevoCostoPromedio = calculateWeightedAverageCost(
      prod.stockActual,
      prod.costoUnitarioConIva,
      conv.unidadesIngresadas,
      conv.costoUnitarioConIva
    );

    const nuevaCompra: CompraProveedor = {
      id: `cmp-${Date.now()}`,
      fecha: new Date().toISOString(),
      proveedorId: prov.id,
      proveedorNombre: prov.nombre,
      referencia: compraRef.trim() || `REM-${Math.floor(1000 + Math.random() * 9000)}`,
      productoId: prod.id,
      productoNombre: prod.nombre,
      unidadCompra: prod.unidadCompra,
      cantidadEmpaques: empaques,
      factorConversion: factor,
      unidadesIngresadas: conv.unidadesIngresadas,
      costoTotalConIva: totalConIva,
      costoUnitarioReal: conv.costoUnitarioConIva,
      origenPago: compraOrigenPago,
      observaciones: compraObs.trim() || undefined,
    };

    onRegistrarCompra(nuevaCompra, nuevoCostoPromedio);
    setCompraOpen(false);
  };

  const openProdModal = useCallback(
    (prod?: ProductoInterno) => {
      if (prod) {
        setEditingProd(prod);
        setPNombre(prod.nombre);
        setPSku(prod.sku);
        setPBarcode(prod.codigoBarras);
        setPCat(prod.categoria);
        setPProv(prod.proveedorId);
        setPUnidadCompra(prod.unidadCompra);
        setPUnidadVenta(prod.unidadVenta);
        setPFactor(String(prod.factorConversion));
        setPCostoTotalCaja('');
        setPCostoUnit(String(parseSafeNumber(prod.costoUnitarioConIva)));
        setPPrecioVenta(String(parseSafeNumber(prod.precioVentaFinal)));
        setPStock(String(parseSafeNumber(prod.stockActual)));
        setPMinStock(String(prod.stockMinimo));
        setPEsServicio(Boolean(prod.esServicio));
        setPPrecioVariable(Boolean(prod.precioVariable));
        setPFavorito(Boolean(prod.favorito));
        setPCantMinMay(prod.cantidadMinMayorista ? String(prod.cantidadMinMayorista) : '');
        setPPrecioMay(prod.precioMayorista ? String(prod.precioMayorista) : '');
        setPFechaVenc(prod.fechaVencimiento || '');
        setPUbicacion(getProductoUbicacion(prod));
        setPEsCombo(Boolean(prod.esCombo));
        setPComponentes(prod.componentesCombo ? [...prod.componentesCombo] : []);
      } else {
        setEditingProd(null);
        setPNombre('');
        setPSku('');
        setPBarcode('');
        setPCat('Escritura y Marcadores');
        setPProv(proveedores[0]?.id || '');
        setPUnidadCompra('Caja');
        setPUnidadVenta('Unidad');
        setPFactor('12');
        setPCostoTotalCaja('');
        setPCostoUnit('0');
        setPPrecioVenta('0');
        setPStock('0');
        setPMinStock('6');
        setPEsServicio(false);
        setPPrecioVariable(false);
        setPFavorito(false);
        setPCantMinMay('');
        setPPrecioMay('');
        setPFechaVenc('');
        setPUbicacion('');
        setPEsCombo(false);
        setPComponentes([]);
      }
      setComboAddId(productosFisicos[0]?.id || '');
      setComboAddQty('1');
      setPendingFoto({ type: 'keep' });
      setIsProcessingFoto(false);
      if (fotoInputRef.current) fotoInputRef.current.value = '';
      setProdModalOpen(true);
    },
    [productosFisicos, proveedores]
  );

  const handleSelectFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingFoto(true);
    try {
      const compressed = await compressProductImage(file, 480, 0.75);
      setPendingFoto({
        type: 'set',
        dataUrl: compressed.dataUrl,
        approxKb: compressed.approxKb,
      });
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'No se pudo procesar la foto seleccionada.'
      );
    } finally {
      setIsProcessingFoto(false);
    }
  };

  const handleRemoveFoto = () => {
    setPendingFoto({ type: 'remove' });
    if (fotoInputRef.current) fotoInputRef.current.value = '';
  };

  const handleAddComboComp = () => {
    if (!comboAddId) return;
    const qty = Math.max(1, Math.floor(Number(comboAddQty) || 1));
    setPComponentes((prev) => {
      const idx = prev.findIndex((c) => c.productId === comboAddId);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, cantidad: c.cantidad + qty } : c));
      }
      return [...prev, { productId: comboAddId, cantidad: qty }];
    });
  };

  const handleSaveProdForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (pNombre.trim().length < 3) {
      onNotify('error', 'El nombre del artículo debe tener al menos 3 caracteres.');
      return;
    }
    const skuInput = pSku.trim().toUpperCase();
    if (skuInput && isSkuTaken(productos, skuInput, editingProd?.id)) {
      onNotify(
        'error',
        `Ya existe otro artículo con el SKU "${skuInput}". Escribe un código único o déjalo vacío para generarlo automático.`
      );
      return;
    }
    const precio = Math.round(parseSafeNumber(pPrecioVenta));
    if (precio <= 0) {
      onNotify('error', 'El precio de venta final debe ser mayor a 0.');
      return;
    }
    if (pEsCombo && pComponentes.length === 0) {
      onNotify('error', 'Agrega al menos un componente físico al combo/kit.');
      return;
    }

    const finalSku = skuInput || generateUniqueSku(productos, pEsServicio);
    const prodId = editingProd?.id || `${pEsServicio ? 'srv' : 'prod'}-${Date.now()}`;
    const prevImagenId = editingProd?.imagenId;

    const fotoAction: ProductoFotoAction =
      pendingFoto.type === 'set'
        ? { type: 'set', dataUrl: pendingFoto.dataUrl }
        : pendingFoto.type === 'remove'
          ? { type: 'remove' }
          : { type: 'keep' };

    const nextImagenId =
      fotoAction.type === 'set'
        ? `prodimg-${prodId}-${Date.now()}`
        : fotoAction.type === 'remove'
          ? undefined
          : editingProd?.imagenId;

    const nextImagen =
      fotoAction.type === 'set' || fotoAction.type === 'remove'
        ? undefined
        : editingProd?.imagen;

    const minMay = Math.floor(parseSafeNumber(pCantMinMay));
    const precioMay = Math.round(parseSafeNumber(pPrecioMay));

    const prod: ProductoInterno = {
      id: prodId,
      nombre: pNombre.trim(),
      sku: finalSku,
      codigoBarras: pBarcode.trim(),
      categoria: pCat,
      proveedorId: pProv,
      unidadCompra: pEsServicio ? 'Servicio' : pEsCombo ? 'Combo' : pUnidadCompra.trim() || 'Caja',
      unidadVenta: pUnidadVenta.trim() || (pEsServicio ? 'Servicio' : pEsCombo ? 'Kit' : 'Unidad'),
      factorConversion: pEsServicio || pEsCombo ? 1 : Math.max(1, Math.floor(parseSafeNumber(pFactor) || 1)),
      costoUnitarioConIva: Math.max(0, Math.round(parseSafeNumber(pCostoUnit))),
      precioVentaFinal: precio,
      stockActual: pEsServicio || pEsCombo ? 0 : Math.max(0, parseSafeNumber(pStock)),
      stockMinimo: pEsServicio || pEsCombo ? 0 : Math.max(0, parseSafeNumber(pMinStock)),
      esServicio: pEsServicio,
      precioVariable: pPrecioVariable,
      favorito: pFavorito,
      cantidadMinMayorista: minMay >= 2 && precioMay > 0 ? minMay : undefined,
      precioMayorista: minMay >= 2 && precioMay > 0 ? precioMay : undefined,
      fechaVencimiento: !pEsServicio && pFechaVenc ? pFechaVenc : undefined,
      ubicacion: !pEsServicio && !pEsCombo && pUbicacion.trim() ? pUbicacion.trim() : undefined,
      esCombo: !pEsServicio && pEsCombo,
      componentesCombo: !pEsServicio && pEsCombo ? pComponentes : undefined,
      imagen: nextImagen,
      imagenId: nextImagenId,
      activo: true,
      updatedAt: new Date().toISOString(),
    };
    onSaveProducto(prod, fotoAction, prevImagenId);
    setProdModalOpen(false);
  };

  const handleCopyStockBajo = async () => {
    if (lowProducts.length === 0) {
      onNotify('info', 'No hay artículos con stock bajo.');
      return;
    }
    const lines = [
      '*LISTA STOCK BAJO · CANDYFE*',
      ...lowProducts.map(
        (p) => `• ${p.nombre} (${p.sku}): ${p.stockActual} und (mín ${p.stockMinimo})`
      ),
    ];
    const ok = await copyTextWithFallback(lines.join('\n'));
    if (ok) onNotify('success', 'Lista de stock bajo copiada para WhatsApp.');
    else onNotify('warning', 'No se pudo copiar automáticamente.');
  };

  const handleCopySugerido = async () => {
    if (suggestedOrder.length === 0) return;
    const lines = [
      '*PEDIDO SUGERIDO (15 DÍAS) · CANDYFE*',
      ...suggestedOrder.map(
        (row) => `• ${row.producto.nombre}: pedir ${row.sugeridoUnidades} und (${row.motivo})`
      ),
    ];
    const ok = await copyTextWithFallback(lines.join('\n'));
    if (ok) onNotify('success', 'Pedido sugerido copiado para WhatsApp.');
    else onNotify('warning', 'No se pudo copiar automáticamente.');
  };

  const handleDownloadCsvTemplate = () => {
    const csv = buildInventoryCsvTemplate(productos);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'candyfe-plantilla-inventario.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('success', 'Plantilla CSV descargada.');
  };

  const handleSelectCsvFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseAndDiffInventoryCsv(text, productos);
      if (parsed.ok === false) {
        setCsvDiff(null);
        setCsvError(parsed.error);
        return;
      }
      setCsvDiff(parsed.rows);
      setCsvWarnings(parsed.warnings);
      setCsvError('');
      setCsvPin('');
    } catch {
      setCsvError('No se pudo leer el archivo CSV.');
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  };

  const handleConfirmCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvDiff || !onBatchImportCsv) return;
    if (allowedPinHashes.length > 0) {
      let ok = false;
      for (const h of allowedPinHashes) {
        if (await verifyPinAgainstHash(csvPin, h)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        setCsvError('PIN de Propietaria / Administrador incorrecto.');
        setCsvPin('');
        return;
      }
    }
    onBatchImportCsv(csvDiff);
    setCsvOpen(false);
    setCsvDiff(null);
    setCsvPin('');
    setCsvError('');
  };

  const handleSubmitMerma = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddMerma) return;
    const prod = productos.find((p) => p.id === mermaProdId);
    const qty = Math.max(0, Math.floor(Number(mermaCantidad) || 0));
    if (!prod || prod.esServicio || prod.esCombo || qty <= 0) {
      onNotify('error', 'Selecciona un artículo físico y una cantidad válida.');
      return;
    }
    onAddMerma({
      id: `mrm-${Date.now()}`,
      fecha: new Date().toISOString(),
      productoId: prod.id,
      productoNombre: prod.nombre,
      cantidad: qty,
      motivo: mermaMotivo,
      nota: mermaNota.trim() || undefined,
      costoEstimado: Math.round(qty * Math.max(0, prod.costoUnitarioConIva || 0)),
      registradoPor: atendidoPor,
    });
    setMermaOpen(false);
    setMermaCantidad('1');
    setMermaNota('');
  };

  const handleOpenConteo = () => {
    const init: Record<string, string> = {};
    productosFisicos.forEach((p) => {
      init[p.id] = String(p.stockActual);
    });
    setConteoValues(init);
    setConteoMotivo('Conteo físico periódico');
    setConteoOpen(true);
  };

  const handleSaveConteo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAdjustStockConteo) return;
    const adjustments: Array<{ productId: string; nuevoStock: number; motivo: string }> = [];
    for (const p of productosFisicos) {
      const next = Math.max(0, Math.floor(Number(conteoValues[p.id]) || 0));
      if (next !== p.stockActual) {
        adjustments.push({ productId: p.id, nuevoStock: next, motivo: conteoMotivo.trim() || 'Conteo físico' });
      }
    }
    if (adjustments.length === 0) {
      onNotify('info', 'No hay diferencias respecto al stock registrado.');
      setConteoOpen(false);
      return;
    }
    onAdjustStockConteo(adjustments);
    setConteoOpen(false);
  };

  const labelProducts = useMemo(
    () => productos.filter((p) => selectedLabelIds[p.id]),
    [productos, selectedLabelIds]
  );

  const previewProd = {
    id: editingProd?.id || 'nuevo-preview',
    sku: pSku.trim() || editingProd?.sku || '',
    nombre: pNombre.trim() || editingProd?.nombre || 'Nuevo artículo',
    categoria: pCat,
    imagen: editingProd?.imagen,
    imagenId: editingProd?.imagenId,
    esServicio: pEsServicio,
  };
  const previewOverride =
    pendingFoto.type === 'set'
      ? pendingFoto.dataUrl
      : pendingFoto.type === 'remove'
        ? null
        : undefined;
  const hasVisibleFoto = Boolean(
    resolveProductoPhotoSrc(previewProd, productoFotos, previewOverride)
  );

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#0A2540]">
            Inventario con factor de conversión
          </h2>
          <p className="text-[15px] text-slate-600">
            Compras c/IVA incluido, combos/kits, precios mayoristas, mermas, etiquetas y conteo físico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCompraForProduct()}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ArrowDownToLine size={16} />
            <span>Registrar compra</span>
          </button>
          <button
            type="button"
            onClick={() => openProdModal()}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus size={16} />
            <span>Nuevo artículo</span>
          </button>
        </div>
      </div>

      {canSeeCosts && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <div
              data-testid="kpi-capital-inmovilizado"
              className="px-4 py-3 rounded-xl bg-[#EAF1FF] border border-[#DCE6FA] tabular-nums"
            >
              <p className="text-[13px] font-semibold text-slate-700">
                Capital inmovilizado
                {valuation.sinCostoConStock > 0 && (
                  <span className="ml-1.5 font-bold text-[#B54708]">
                    · {valuation.sinCostoConStock} sin costo
                  </span>
                )}
              </p>
              <p className="text-[22px] font-extrabold text-[#1E5EFF] leading-tight mt-0.5">
                {formatCOP(valuation.capitalInmovilizado)}
              </p>
              <p className="text-[13px] text-slate-600 mt-1 leading-snug">
                Costo real en stock (ítems con costo &gt; $ 0)
              </p>
            </div>

            <div
              data-testid="kpi-valor-venta"
              className="px-4 py-3 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] tabular-nums"
            >
              <p className="text-[13px] font-semibold text-slate-700">Valor en venta</p>
              <p className="text-[22px] font-extrabold text-[#027A48] leading-tight mt-0.5">
                {formatCOP(valuation.valorVentaEstimado)}
              </p>
              <p className="text-[13px] text-slate-600 mt-1 leading-snug">
                Ingreso bruto estimado si vendes todo (incluye ítems con costo $ 0)
              </p>
            </div>

            {valuation.capitalInmovilizado > 0 && valuation.valorVentaEstimado > 0 && (
              <div
                data-testid="kpi-margen-bruto-potencial"
                className="px-4 py-3 rounded-xl bg-white border border-slate-200 flex flex-col justify-center tabular-nums md:col-span-2 lg:col-span-1"
              >
                <p
                  className={`text-base font-extrabold leading-snug ${
                    valuation.margenBrutoPotencial < 0 ? 'text-[#B42318]' : 'text-[#0A2540]'
                  }`}
                >
                  Margen bruto potencial: {formatCOP(valuation.margenBrutoPotencial)}
                </p>
                <p className="text-[13px] text-slate-600 mt-1 leading-snug">
                  Valor en venta − Capital inmovilizado
                </p>
              </div>
            )}
          </div>

          {valuation.productosConAlerta > 0 && (
            <div
              data-testid="alerta-costo-margen-inventario"
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708] text-sm font-semibold flex items-center gap-2.5"
            >
              <AlertTriangle size={18} className="shrink-0" />
              <span>
                Hay {valuation.productosConAlerta} producto(s) con costo $ 0 o margen negativo: el valor en venta puede verse inflado.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Panel fijo/persistente de alertas en tiempo real */}
      <div
        data-testid="panel-alertas-inventario"
        className={`sticky top-14 z-20 rounded-xl border shadow-xs backdrop-blur-sm px-3.5 py-2.5 space-y-2.5 ${
          alerts.duplicados.length > 0 || alerts.agotados.length > 0
            ? 'bg-[#FFFDF9]/95 border-[#FEDF89]'
            : alerts.totalAlertas > 0
              ? 'bg-white/95 border-slate-200'
              : 'bg-[#ECFDF3]/95 border-[#ABEFC6]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                alerts.duplicados.length > 0 || alerts.agotados.length > 0
                  ? 'text-[#B42318]'
                  : alerts.totalAlertas > 0
                    ? 'text-[#B54708]'
                    : 'text-[#027A48]'
              }`}
            >
              <AlertTriangle size={16} className="shrink-0" />
              <span>
                {alerts.totalAlertas > 0
                  ? `Alertas de inventario (${alerts.totalAlertas})`
                  : 'Alertas de inventario: sin novedades'}
              </span>
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFiltroAlerta('todos')}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-[13px] font-bold transition-colors whitespace-nowrap ${
                  filtroAlerta === 'todos'
                    ? 'bg-[#0A2540] border-[#0A2540] text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Todos ({productos.length})
              </button>
              <button
                type="button"
                data-testid="filtro-alerta-duplicados"
                onClick={() => {
                  setTab('existencias');
                  setFiltroAlerta((prev) => (prev === 'duplicados' ? 'todos' : 'duplicados'));
                  if (alerts.duplicados.length > 0) setAlertasExpandidas(true);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-[13px] font-bold transition-colors whitespace-nowrap ${
                  filtroAlerta === 'duplicados'
                    ? 'bg-[#B42318] border-[#B42318] text-white'
                    : alerts.duplicados.length > 0
                      ? 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318] hover:bg-[#FEE4E2]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Repetidos ({alerts.duplicados.length})
              </button>
              <button
                type="button"
                data-testid="filtro-alerta-agotados"
                onClick={() => {
                  setTab('existencias');
                  setFiltroAlerta((prev) => (prev === 'agotados' ? 'todos' : 'agotados'));
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-[13px] font-bold transition-colors whitespace-nowrap ${
                  filtroAlerta === 'agotados'
                    ? 'bg-[#B42318] border-[#B42318] text-white'
                    : alerts.agotados.length > 0
                      ? 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318] hover:bg-[#FEE4E2]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Agotados ({alerts.agotados.length})
              </button>
              <button
                type="button"
                data-testid="filtro-alerta-bajo"
                onClick={() => {
                  setTab('existencias');
                  setFiltroAlerta((prev) => (prev === 'bajo' ? 'todos' : 'bajo'));
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-[13px] font-bold transition-colors whitespace-nowrap ${
                  filtroAlerta === 'bajo'
                    ? 'bg-[#B54708] border-[#B54708] text-white'
                    : alerts.bajoStock.length > 0
                      ? 'bg-[#FFFAEB] border-[#FEDF89] text-[#B54708] hover:bg-[#FEF0C7]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Stock bajo ({alerts.bajoStock.length})
              </button>
              <button
                type="button"
                data-testid="filtro-alerta-sin-ubicacion"
                onClick={() => {
                  setTab('existencias');
                  setFiltroAlerta((prev) => (prev === 'sin_ubicacion' ? 'todos' : 'sin_ubicacion'));
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg border text-[13px] font-bold transition-colors whitespace-nowrap ${
                  filtroAlerta === 'sin_ubicacion'
                    ? 'bg-[#B54708] border-[#B54708] text-white'
                    : alerts.sinUbicacion.length > 0
                      ? 'bg-[#FFFAEB] border-[#FEDF89] text-[#B54708] hover:bg-[#FEF0C7]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Sin ubicación ({alerts.sinUbicacion.length})
              </button>
            </div>
          </div>

          {(alerts.duplicados.length > 0 || alerts.agotados.length > 0) && (
            <button
              type="button"
              data-testid="btn-toggle-detalles-alertas"
              onClick={() => setAlertasExpandidas((v) => !v)}
              className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[13px] font-bold text-[#0A2540] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{alertasExpandidas ? 'Ocultar detalles' : 'Ver detalles'}</span>
              {alertasExpandidas ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          )}
        </div>

        {alertasExpandidas && (alerts.duplicados.length > 0 || alerts.agotados.length > 0) && (
          <div className="pt-2 border-t border-slate-200/80 space-y-3 max-h-[320px] overflow-y-auto pr-1">
            {alerts.duplicados.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-bold text-[#B42318]">
                  Productos repetidos ({alerts.duplicados.length} grupo{alerts.duplicados.length === 1 ? '' : 's'})
                </p>
                {alerts.duplicados.map((grp) => (
                  <div
                    key={grp.key}
                    data-testid="grupo-duplicado-alerta"
                    className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2]/70 p-2.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0A2540]">{grp.label}</span>
                      {grp.motivos.map((m) => (
                        <span
                          key={m}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#FECDCA] text-[13px] font-semibold text-[#B42318]"
                        >
                          {m === 'codigoBarras' ? 'mismo código' : m === 'sku' ? 'mismo SKU' : 'mismo nombre'}
                        </span>
                      ))}
                    </div>
                    <div className="space-y-1.5">
                      {grp.items.map((item) => {
                        const ubi = getProductoUbicacion(item);
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#FECDCA]/80 rounded-lg px-3 py-2"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-[15px] font-bold text-[#0A2540] line-clamp-2">
                                {item.nombre}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-600">
                                <span className="font-mono font-semibold text-slate-700">
                                  SKU: {item.sku || '—'}
                                </span>
                                {item.codigoBarras && (
                                  <span className="font-mono">Cód: {item.codigoBarras}</span>
                                )}
                                <span className="font-semibold tabular-nums">
                                  Stock: {item.esServicio ? 'Servicio' : item.stockActual}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    ubi ? 'text-[#0A2540]' : 'text-[#B54708]'
                                  }`}
                                >
                                  <MapPin size={13} className="shrink-0" />
                                  <span>{ubi || 'Sin ubicación asignada'}</span>
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleJumpToProduct(item)}
                                className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[13px] font-bold text-[#0A2540]"
                              >
                                Ir al artículo
                              </button>
                              {onDeleteProducto && (
                                <button
                                  type="button"
                                  data-testid={`btn-eliminar-duplicado-${item.id}`}
                                  onClick={() => handleRequestDelete(item)}
                                  aria-label={`Eliminar ${item.nombre}`}
                                  className="min-h-[34px] px-3 py-1 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] hover:bg-[#FEE4E2] text-[13px] font-bold text-[#B42318] inline-flex items-center gap-1.5"
                                >
                                  <Trash2 size={14} />
                                  <span>Eliminar</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {alerts.agotados.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[#B42318]">
                  Stock acabado / agotado ({alerts.agotados.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {alerts.agotados.slice(0, 24).map((item) => {
                    const ubi = getProductoUbicacion(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleJumpToProduct(item)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] hover:bg-[#FEE4E2] text-[13px] text-left inline-flex items-center gap-1.5"
                      >
                        <span className="font-bold text-[#0A2540]">{item.nombre}</span>
                        <span className={ubi ? 'text-slate-700 font-medium' : 'text-[#B54708] font-semibold'}>
                          · {ubi || 'Sin ubicación asignada'}
                        </span>
                      </button>
                    );
                  })}
                  {alerts.agotados.length > 24 && (
                    <span className="px-2.5 py-1 text-[13px] font-semibold text-slate-600">
                      +{alerts.agotados.length - 24} más (usa el filtro Agotados)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Herramientas rápidas */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            const init: Record<string, boolean> = {};
            filtered.slice(0, 12).forEach((p) => {
              init[p.id] = true;
            });
            setSelectedLabelIds(init);
            setLabelsOpen(true);
          }}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0A2540] inline-flex items-center gap-1.5"
        >
          <Tag size={14} className="text-[#1E5EFF]" />
          <span>Etiquetas</span>
        </button>
        <button
          type="button"
          onClick={handleCopyStockBajo}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0A2540] inline-flex items-center gap-1.5"
        >
          <Copy size={14} className="text-[#027A48]" />
          <span>Stock bajo (WhatsApp)</span>
        </button>
        <button
          type="button"
          onClick={() => setSugeridoOpen(true)}
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0A2540] inline-flex items-center gap-1.5"
        >
          <Package size={14} className="text-[#1E5EFF]" />
          <span>Pedido sugerido 15d ({suggestedOrder.length})</span>
        </button>
        {onAddMerma && (
          <button
            type="button"
            onClick={() => {
              setMermaProdId(productosFisicos[0]?.id || '');
              setMermaOpen(true);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#B42318] inline-flex items-center gap-1.5"
          >
            <PackageMinus size={14} />
            <span>Merma / daño</span>
          </button>
        )}
        {onAdjustStockConteo && (
          <button
            type="button"
            onClick={handleOpenConteo}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0A2540] inline-flex items-center gap-1.5"
          >
            <ClipboardCheck size={14} className="text-[#1E5EFF]" />
            <span>Conteo físico</span>
          </button>
        )}
        {onBatchImportCsv && (
          <button
            type="button"
            onClick={() => {
              setCsvDiff(null);
              setCsvWarnings([]);
              setCsvError('');
              setCsvPin('');
              setCsvOpen(true);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0A2540] inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet size={14} className="text-[#027A48]" />
            <span>Importar CSV</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('existencias')}
          className={`px-4 py-2 rounded-md text-sm font-bold whitespace-nowrap ${
            tab === 'existencias' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          Existencias ({productos.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('compras')}
          className={`px-4 py-2 rounded-md text-sm font-bold whitespace-nowrap ${
            tab === 'compras' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          Compras ({compras.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('mermas')}
          className={`px-4 py-2 rounded-md text-sm font-bold whitespace-nowrap ${
            tab === 'mermas' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          Mermas ({mermas.length})
        </button>
      </div>

      {tab === 'existencias' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, SKU, código de barras o ubicación..."
                className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 bg-[#F5F7FA] text-[15px] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setSoloBajoStock((v) => !v)}
              className={`h-10 px-3.5 rounded-lg border text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                soloBajoStock
                  ? 'bg-[#FEF3F2] border-[#F04438] text-[#B42318]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <AlertTriangle size={15} />
              <span>Stock bajo ({lowProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSoloDormidos((v) => !v)}
              className={`h-10 px-3.5 rounded-lg border text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                soloDormidos
                  ? 'bg-[#FFFAEB] border-[#F79009] text-[#B54708]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Clock size={15} />
              <span>Dormido +{diasStockDormido}d ({dormantProducts.length})</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[13px] font-bold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-2.5">Artículo</th>
                    <th className="py-2.5 px-2">Conversión</th>
                    {canSeeCosts && (
                      <th className="py-2.5 px-2 text-right">Costo c/IVA</th>
                    )}
                    <th className="py-2.5 px-2 text-right">Precio final</th>
                    {canSeeCosts && (
                      <th className="py-2.5 px-2 text-right">Margen</th>
                    )}
                    <th className="py-2.5 px-2 text-right">Stock</th>
                    <th className="py-2.5 px-2 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canSeeCosts ? 7 : 5}
                        className="py-8 px-4 text-center text-[15px] text-slate-600"
                      >
                        No hay artículos que coincidan con el filtro actual.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((p) => (
                      <InventarioRow
                        key={p.id}
                        producto={p}
                        productoFotos={productoFotos}
                        canSeeCosts={canSeeCosts}
                        comboStock={p.esCombo ? (comboStockMap.get(p.id) ?? 0) : null}
                        dormantDays={dormantMap.get(p.id)}
                        isDuplicate={duplicateIdSet.has(p.id)}
                        highlighted={highlightedProdId === p.id}
                        onOpenCompra={openCompraForProduct}
                        onEdit={openProdModal}
                        onRequestDelete={onDeleteProducto ? handleRequestDelete : undefined}
                      />
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'compras' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Proveedor / Ref</th>
                  <th className="py-3 px-4">Artículo</th>
                  <th className="py-3 px-4">Origen pago</th>
                  <th className="py-3 px-4 text-right">Ingreso</th>
                  <th className="py-3 px-4 text-right">Total c/IVA</th>
                  {canSeeCosts && (
                    <th className="py-3 px-4 text-right">Costo unit. real</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {compras.length === 0 ? (
                  <tr>
                    <td colSpan={canSeeCosts ? 7 : 6} className="py-10 text-center text-slate-500">
                      Aún no hay compras registradas.
                    </td>
                  </tr>
                ) : (
                  compras.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTimeCO(c.fecha)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0A2540]">{c.proveedorNombre}</p>
                        <p className="text-xs text-slate-500 font-mono">{c.referencia}</p>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0A2540]">{c.productoNombre}</td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            c.origenPago === 'Efectivo de caja'
                              ? 'bg-[#FEF3F2] text-[#B42318]'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {c.origenPago || 'Transferencia / Externo'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-xs whitespace-nowrap">
                        {c.cantidadEmpaques} {c.unidadCompra}(s) × {c.factorConversion} ={' '}
                        <strong className="text-[#027A48]">+{c.unidadesIngresadas} und</strong>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap">
                        {formatCOP(c.costoTotalConIva)}
                      </td>
                      {canSeeCosts && (
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-[#1E5EFF] whitespace-nowrap">
                          {formatCOP(c.costoUnitarioReal)}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'mermas' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Artículo</th>
                  <th className="py-3 px-4 text-right">Cantidad</th>
                  <th className="py-3 px-4">Motivo</th>
                  <th className="py-3 px-4">Registró</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {mermas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      Sin mermas, daños ni consumos internos registrados.
                    </td>
                  </tr>
                ) : (
                  mermas.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTimeCO(m.fecha)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[#0A2540]">{m.productoNombre}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-[#B42318] tabular-nums">
                        -{m.cantidad}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <span className="font-semibold text-[#0A2540]">{m.motivo}</span>
                        {m.nota && <span className="block text-slate-500">{m.nota}</span>}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{m.registradoPor}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Registrar compra con factor de conversión y origen de pago */}
      {compraOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleGuardarCompra}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Package size={18} className="text-[#1E5EFF]" />
                <h3 className="text-sm sm:text-base font-bold text-[#0A2540]">
                  Registrar compra por caja / paquete
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCompraOpen(false)}
                aria-label="Cerrar compra"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto min-h-0 space-y-3 text-sm">
              <div>
                <label htmlFor="compra-prod" className="block text-xs font-semibold text-slate-700 mb-1">
                  Producto a ingresar *
                </label>
                <select
                  id="compra-prod"
                  value={compraProdId}
                  onChange={(e) => {
                    const next = productos.find((p) => p.id === e.target.value);
                    setCompraProdId(e.target.value);
                    if (next) setCompraFactor(String(next.factorConversion));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {productosFisicos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.unidadCompra} x{p.factorConversion})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="compra-prov" className="block text-xs font-semibold text-slate-700 mb-1">
                    Proveedor *
                  </label>
                  <select
                    id="compra-prov"
                    value={compraProvId}
                    onChange={(e) => setCompraProvId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    {proveedores.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="compra-ref" className="block text-xs font-semibold text-slate-700 mb-1">
                    Ref. remisión / soporte
                  </label>
                  <input
                    id="compra-ref"
                    type="text"
                    value={compraRef}
                    onChange={(e) => setCompraRef(e.target.value)}
                    placeholder="Ej: REM-4482"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ¿De dónde salió el dinero?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Transferencia / Externo', 'Efectivo de caja'] as const).map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => setCompraOrigenPago(op)}
                      className={`h-9 rounded-lg border text-xs font-bold ${
                        compraOrigenPago === op
                          ? op === 'Efectivo de caja'
                            ? 'bg-[#FEF3F2] border-[#F04438] text-[#B42318]'
                            : 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {op}
                    </button>
                  ))}
                </div>
                {compraOrigenPago === 'Efectivo de caja' && (
                  <p className="mt-1 text-[11px] text-[#B42318]">
                    Este monto se restará automáticamente del efectivo esperado en el cierre de caja de hoy.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="compra-empaques" className="block text-xs font-semibold text-slate-700 mb-1">
                    Cant. {selectedCompraProd?.unidadCompra || 'Caja'}s *
                  </label>
                  <input
                    id="compra-empaques"
                    type="number"
                    min={1}
                    value={compraEmpaques}
                    onChange={(e) => setCompraEmpaques(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="compra-factor" className="block text-xs font-semibold text-slate-700 mb-1">
                    Und. por empaque *
                  </label>
                  <input
                    id="compra-factor"
                    type="number"
                    min={1}
                    value={compraFactor}
                    onChange={(e) => setCompraFactor(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="compra-total" className="block text-xs font-semibold text-slate-700 mb-1">
                    Total c/IVA (COP) *
                  </label>
                  <input
                    id="compra-total"
                    type="number"
                    min={1}
                    value={compraTotalConIva}
                    onChange={(e) => setCompraTotalConIva(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm tabular-nums font-bold"
                  />
                </div>
              </div>

              <div
                data-testid="conversion-preview"
                className="rounded-lg border border-blue-200 bg-[#EAF1FF]/70 p-3 space-y-1 text-xs text-[#0A2540]"
              >
                <p className="font-bold">Cálculo automático (IVA incluido como mayor costo):</p>
                <div className="flex justify-between tabular-nums">
                  <span>Unidades que entran al stock:</span>
                  <strong className="text-[#027A48]">+{conversionPreview.unidadesIngresadas} unidades</strong>
                </div>
                {canSeeCosts && (
                  <>
                    <div className="flex justify-between tabular-nums">
                      <span>Costo unitario real de esta compra:</span>
                      <strong className="text-[#1E5EFF]">{formatCOP(conversionPreview.costoUnitarioConIva)}</strong>
                    </div>
                    <div className="flex justify-between tabular-nums">
                      <span>Nuevo costo promedio ponderado:</span>
                      <strong>{formatCOP(weightedPreview)}</strong>
                    </div>
                  </>
                )}
              </div>

              <div>
                <label htmlFor="compra-obs" className="block text-xs font-semibold text-slate-700 mb-1">
                  Observaciones
                </label>
                <input
                  id="compra-obs"
                  type="text"
                  value={compraObs}
                  onChange={(e) => setCompraObs(e.target.value)}
                  placeholder="Ej: Incluye IVA del proveedor como mayor costo"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompraOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold"
              >
                Ingresar al inventario
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Crear / Editar producto */}
      {prodModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProdForm}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-[#0A2540]">
                {editingProd ? 'Editar artículo' : 'Nuevo artículo'}
              </h3>
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-sm">
              {/* Foto opcional */}
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F7F9FC] border border-slate-200">
                <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 shrink-0 bg-white">
                  <ProductoAvatar
                    producto={previewProd}
                    fotosMap={productoFotos}
                    overrideSrc={previewOverride}
                    variant="preview"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div>
                    <p className="text-xs font-semibold text-[#0A2540]">Foto del artículo (opcional)</p>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {pendingFoto.type === 'set'
                        ? `Lista para guardar (~${pendingFoto.approxKb} KB, se guarda al confirmar).`
                        : pendingFoto.type === 'remove'
                          ? 'Se quitará la foto al guardar y se mostrará el ícono distintivo.'
                          : 'PNG, JPG o WEBP. Se optimiza y guarda en este computador.'}
                    </p>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5">
                    <input
                      ref={fotoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleSelectFoto}
                      className="hidden"
                      aria-label="Seleccionar foto del artículo"
                    />
                    <button
                      type="button"
                      disabled={isProcessingFoto}
                      onClick={() => fotoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold disabled:opacity-60"
                    >
                      {isProcessingFoto ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <ImagePlus size={13} />
                      )}
                      <span>{isProcessingFoto ? 'Procesando...' : 'Subir foto'}</span>
                    </button>
                    {hasVisibleFoto && (
                      <button
                        type="button"
                        onClick={handleRemoveFoto}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-[#FEF3F2] hover:border-[#FECDCA] hover:text-[#B42318] text-slate-700 text-xs font-semibold"
                      >
                        <Trash2 size={13} />
                        <span>Quitar foto</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Nombre *</label>
                <input
                  type="text"
                  required
                  value={pNombre}
                  onChange={(e) => setPNombre(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-[15px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-sku" className="block text-sm font-semibold text-slate-700 mb-1">
                    SKU (Código interno)
                  </label>
                  <input
                    id="prod-sku"
                    type="text"
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    placeholder="Auto si queda vacío"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-[15px]"
                  />
                </div>
                <div>
                  <label htmlFor="prod-barcode" className="block text-sm font-semibold text-slate-700 mb-1">
                    Código de barras
                  </label>
                  <input
                    id="prod-barcode"
                    type="text"
                    value={pBarcode}
                    onChange={(e) => setPBarcode(e.target.value)}
                    placeholder="Ej: 770123400001"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-[15px]"
                  />
                </div>
              </div>

              {/* Flags: Servicio, Precio variable, Favorito, Combo */}
              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-[#F7F9FC] border border-slate-200 text-sm">
                <label className="flex items-center gap-2 font-semibold text-[#0A2540] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pEsServicio}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setPEsServicio(next);
                      if (next) {
                        setPEsCombo(false);
                        setPCat('Impresión y Copias');
                        setPUnidadVenta('Impresión');
                      }
                    }}
                    className="w-4 h-4 accent-[#1E5EFF]"
                  />
                  <span>Es un servicio</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[#0A2540] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pPrecioVariable}
                    onChange={(e) => setPPrecioVariable(e.target.checked)}
                    className="w-4 h-4 accent-[#1E5EFF]"
                  />
                  <span>Precio variable</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[#0A2540] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pFavorito}
                    onChange={(e) => setPFavorito(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span>Favorito en Caja</span>
                </label>
                {!pEsServicio && (
                  <label className="flex items-center gap-2 font-semibold text-purple-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pEsCombo}
                      onChange={(e) => setPEsCombo(e.target.checked)}
                      className="w-4 h-4 accent-purple-600"
                    />
                    <span>Es Combo / Kit</span>
                  </label>
                )}
              </div>

              {/* Constructor Combo / Kit */}
              {!pEsServicio && pEsCombo && (
                <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200 space-y-2 text-xs">
                  <p className="font-bold text-purple-900">Componentes del Combo / Kit</p>
                  <div className="flex gap-1.5">
                    <select
                      value={comboAddId}
                      onChange={(e) => setComboAddId(e.target.value)}
                      className="flex-1 h-9 px-2 rounded-lg border border-purple-200 bg-white"
                    >
                      {productosFisicos
                        .filter((x) => x.id !== editingProd?.id)
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nombre} (stock: {x.stockActual})
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={comboAddQty}
                      onChange={(e) => setComboAddQty(e.target.value)}
                      className="w-16 h-9 px-2 rounded-lg border border-purple-200 bg-white text-right font-bold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleAddComboComp}
                      className="px-3 h-9 rounded-lg bg-purple-700 text-white font-bold"
                    >
                      +
                    </button>
                  </div>
                  {pComponentes.length === 0 ? (
                    <p className="text-purple-700 italic">Agrega al menos un producto físico.</p>
                  ) : (
                    <div className="space-y-1">
                      {pComponentes.map((comp) => {
                        const target = productos.find((x) => x.id === comp.productId);
                        return (
                          <div
                            key={comp.productId}
                            className="flex items-center justify-between bg-white px-2.5 py-1 rounded border border-purple-100"
                          >
                            <span>
                              <strong>{comp.cantidad}×</strong> {target?.nombre || comp.productId}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPComponentes((prev) =>
                                  prev.filter((c) => c.productId !== comp.productId)
                                )
                              }
                              className="text-[#B42318] font-bold"
                            >
                              Quitar
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Categoría</label>
                  <select
                    value={pCat}
                    onChange={(e) => setPCat(e.target.value as CategoriaProducto)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[15px]"
                  >
                    {CATEGORIAS_PRODUCTO.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Proveedor habitual</label>
                  <select
                    value={pProv}
                    onChange={(e) => setPProv(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[15px]"
                  >
                    {proveedores.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!pEsServicio && !pEsCombo && (
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-slate-200 space-y-2.5">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">Und. compra</label>
                      <input
                        type="text"
                        value={pUnidadCompra}
                        onChange={(e) => setPUnidadCompra(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[15px]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">Und. venta</label>
                      <input
                        type="text"
                        value={pUnidadVenta}
                        onChange={(e) => setPUnidadVenta(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[15px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="prod-factor" className="block text-sm font-semibold text-slate-700 mb-1">Factor conv.</label>
                      <input
                        id="prod-factor"
                        type="number"
                        min={1}
                        value={pFactor}
                        onChange={(e) => handleFactorChange(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white tabular-nums text-[15px]"
                      />
                    </div>
                  </div>
                  {canSeeCosts && (
                    <div>
                      <label
                        htmlFor="prod-costo-caja"
                        className="block text-sm font-semibold text-slate-700 mb-1"
                      >
                        Costo total compra c/IVA (Caja/Paquete){' '}
                        <span className="font-normal text-slate-500 text-[13px]">(opcional · calcula el costo unitario)</span>
                      </label>
                      <input
                        id="prod-costo-caja"
                        type="text"
                        inputMode="decimal"
                        value={pCostoTotalCaja}
                        onChange={(e) => handleCostoTotalCajaChange(e.target.value)}
                        placeholder="Ej: 67744 o 67.744"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white tabular-nums text-[15px]"
                      />
                      {parseSafeNumber(pCostoTotalCaja) > 0 && Math.floor(parseSafeNumber(pFactor)) > 0 && (
                        <p className="mt-1.5 text-[13px] font-medium text-slate-600 tabular-nums">
                          {formatCOP(Math.round(parseSafeNumber(pCostoTotalCaja)))} ÷ {Math.floor(parseSafeNumber(pFactor))} ={' '}
                          <span className="font-bold text-[#0A2540]">
                            {boxCostCalc.costoUnitarioExacto.toLocaleString('es-CO', {
                              minimumFractionDigits: 0,
                              maximumFractionDigits: 2,
                            })}
                          </span>{' '}
                          →{' '}
                          <span className="font-bold text-[#1E5EFF]">
                            {formatCOP(boxCostCalc.costoUnitarioRedondeado)} / und
                          </span>
                          {Math.round(parseSafeNumber(pCostoUnit)) !== boxCostCalc.costoUnitarioRedondeado && (
                            <span className="ml-1.5 text-[#B54708] font-semibold">
                              (editado manualmente)
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className={`grid ${canSeeCosts ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                {canSeeCosts && (
                  <div>
                    <label htmlFor="prod-costo" className="block text-sm font-semibold text-slate-700 mb-1">
                      Costo unitario c/IVA
                    </label>
                    <input
                      id="prod-costo"
                      type="text"
                      inputMode="decimal"
                      disabled={pEsServicio}
                      value={pCostoUnit}
                      onChange={(e) => setPCostoUnit(e.target.value)}
                      placeholder="Ej: 1000 o 1.000"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums text-[15px] disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="prod-precio" className="block text-sm font-semibold text-slate-700 mb-1">
                    Precio venta final único *
                  </label>
                  <input
                    id="prod-precio"
                    type="text"
                    inputMode="decimal"
                    required
                    value={pPrecioVenta}
                    onChange={(e) => setPPrecioVenta(e.target.value)}
                    placeholder="Ej: 2000 o 2.000"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums text-[15px] font-bold"
                  />
                </div>
              </div>

              {/* Ganancia y margen en vivo + alerta de pérdida */}
              {canSeeCosts && !pEsServicio && parseSafeNumber(pPrecioVenta) > 0 && parseSafeNumber(pCostoUnit) > 0 && (
                <div
                  data-testid="live-profit-indicator"
                  className={`rounded-lg px-3 py-2.5 text-sm border space-y-1 tabular-nums ${
                    liveProfit.estado === 'perdida' || liveProfit.estado === 'empate'
                      ? 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
                      : liveProfit.estado === 'bajo'
                        ? 'bg-[#FFFAEB] border-[#FEDF89] text-[#B54708]'
                        : 'bg-[#ECFDF3] border-[#ABEFC6] text-[#027A48]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <span>
                      Ganancia unitaria:{' '}
                      {liveProfit.gananciaUnitaria > 0
                        ? `+${formatCOP(liveProfit.gananciaUnitaria)}`
                        : liveProfit.gananciaUnitaria < 0
                          ? `-${formatCOP(Math.abs(liveProfit.gananciaUnitaria))}`
                          : formatCOP(0)}{' '}
                      por unidad
                    </span>
                    {liveProfit.estado === 'perdida' ? (
                      <span className="text-[13px] font-extrabold">¡Pérdida! Venta menor al costo</span>
                    ) : liveProfit.estado === 'empate' ? (
                      <span className="text-[13px] font-extrabold">¡Pérdida potencial! Precio igual al costo</span>
                    ) : liveProfit.estado === 'bajo' ? (
                      <span className="text-[13px] font-bold">Margen bajo (&lt;15%)</span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[13px] font-semibold opacity-95">
                    <span>
                      Margen s/venta: {liveProfit.margenSobreVentaPct.toLocaleString('es-CO')}%
                      <span className="opacity-75"> · s/costo: {liveProfit.margenSobreCostoPct.toLocaleString('es-CO')}%</span>
                    </span>
                    {!pEsCombo && (
                      <span>
                        Ganancia por {(pUnidadCompra.trim() || 'caja').toLowerCase()} (×{liveProfit.factorUsado}):{' '}
                        {liveProfit.gananciaPorCaja > 0
                          ? `+${formatCOP(liveProfit.gananciaPorCaja)}`
                          : liveProfit.gananciaPorCaja < 0
                            ? `-${formatCOP(Math.abs(liveProfit.gananciaPorCaja))}`
                            : formatCOP(0)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {canSeeCosts && !pEsServicio && !pEsCombo && parseSafeNumber(pCostoUnit) <= 0 && (
                <div className="rounded-lg px-3 py-2 text-[13px] font-semibold bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708]">
                  Costo en $ 0: no suma a Capital inmovilizado (solo a Valor en venta).
                </div>
              )}

              {/* Precio por volumen / mayorista */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#F7F9FC] border border-slate-200">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Cant. mín. mayorista (opc.)
                  </label>
                  <input
                    type="number"
                    min={2}
                    value={pCantMinMay}
                    onChange={(e) => setPCantMinMay(e.target.value)}
                    placeholder="Ej: 12"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white tabular-nums text-[15px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Precio mayorista unit. (COP)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pPrecioMay}
                    onChange={(e) => setPPrecioMay(e.target.value)}
                    placeholder="Ej: 2600"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white tabular-nums text-[15px]"
                  />
                </div>
              </div>

              {!pEsServicio && !pEsCombo && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="prod-stock" className="block text-sm font-semibold text-slate-700 mb-1">
                        Stock actual
                      </label>
                      <input
                        id="prod-stock"
                        type="text"
                        inputMode="decimal"
                        value={pStock}
                        onChange={(e) => setPStock(e.target.value)}
                        placeholder="Ej: 10 o 10,5"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums text-[15px]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">Stock mínimo</label>
                      <input
                        type="number"
                        min={0}
                        value={pMinStock}
                        onChange={(e) => setPMinStock(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums text-[15px]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">Vencimiento</label>
                      <input
                        type="date"
                        value={pFechaVenc}
                        onChange={(e) => setPFechaVenc(e.target.value)}
                        className="w-full h-10 px-2 rounded-lg border border-slate-300 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="prod-ubicacion" className="block text-sm font-semibold text-slate-700 mb-1">
                      Ubicación física (pasillo / estante / vitrina)
                    </label>
                    <input
                      id="prod-ubicacion"
                      type="text"
                      value={pUbicacion}
                      onChange={(e) => setPUbicacion(e.target.value)}
                      placeholder="Ej: Vitrina 1, Pasillo A · Estante 3, Nevera 1"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-[15px]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setProdModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold"
              >
                Guardar artículo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Selector de etiquetas */}
      {labelsOpen && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Seleccionar artículos para etiquetas</h3>
              <button type="button" onClick={() => setLabelsOpen(false)} className="p-1 text-slate-500">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-1.5 text-xs">
              {productos.map((p) => (
                <label
                  key={p.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedLabelIds[p.id])}
                      onChange={(e) =>
                        setSelectedLabelIds((prev) => ({ ...prev, [p.id]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#1E5EFF]"
                    />
                    <span className="font-semibold text-[#0A2540] truncate">{p.nombre}</span>
                    <span className="text-slate-400 font-mono text-[10px]">{p.sku}</span>
                  </span>
                  <span className="font-bold text-[#1E5EFF] tabular-nums shrink-0">
                    {formatCOP(p.precioVentaFinal)}
                  </span>
                </label>
              ))}
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setLabelsOpen(false)} className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                Cerrar
              </button>
              <button
                type="button"
                disabled={labelProducts.length === 0}
                onClick={() => {
                  setLabelsOpen(false);
                  setLabelsPreviewOpen(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#1E5EFF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Printer size={14} />
                <span>Vista previa ({labelProducts.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vista previa de etiquetas imprimibles */}
      {labelsPreviewOpen && (
        <PrintTicketPortal
          title={`Etiquetas de góndola / precio (${labelProducts.length})`}
          formato={labelFormat}
          availableFormats={['carta', '58mm']}
          onChangeFormato={setLabelFormat}
          onClose={() => setLabelsPreviewOpen(false)}
        >
          {labelFormat === '58mm' ? (
            <div className="space-y-2">
              {labelProducts.map((p) => (
                <div
                  key={p.id}
                  className="border border-dashed border-slate-500 p-2 text-center space-y-0.5"
                >
                  <p className="font-bold text-[10px] leading-tight break-words">{p.nombre}</p>
                  <p className="text-[9px] text-slate-600">{p.sku}</p>
                  <p className="text-base font-extrabold tabular-nums">
                    {formatCOP(p.precioVentaFinal)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {labelProducts.map((p) => (
                <div
                  key={p.id}
                  className="border border-slate-700 p-2.5 text-center space-y-1 break-inside-avoid"
                >
                  <p className="font-bold text-[11px] leading-tight">{p.nombre}</p>
                  <p className="text-[10px] text-slate-600">{p.sku}</p>
                  <p className="text-lg font-extrabold tabular-nums">
                    {formatCOP(p.precioVentaFinal)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </PrintTicketPortal>
      )}

      {/* Modal: Pedido sugerido 15 días */}
      {sugeridoOpen && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Pedido sugerido (próximos 15 días)</h3>
              <button type="button" onClick={() => setSugeridoOpen(false)} className="p-1 text-slate-500">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto text-xs space-y-2">
              {suggestedOrder.length === 0 ? (
                <p className="text-center text-slate-500 py-6">
                  Todo el inventario está cubierto según stock mínimo y rotación de 30 días.
                </p>
              ) : (
                suggestedOrder.map((row) => (
                  <div
                    key={row.producto.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-[#F7F9FC]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0A2540] truncate">{row.producto.nombre}</p>
                      <p className="text-[11px] text-slate-500">{row.motivo}</p>
                    </div>
                    <span className="font-extrabold text-[#1E5EFF] tabular-nums shrink-0">
                      Pedir {row.sugeridoUnidades} und
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setSugeridoOpen(false)} className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                Cerrar
              </button>
              <button
                type="button"
                disabled={suggestedOrder.length === 0}
                onClick={handleCopySugerido}
                className="px-3.5 py-2 rounded-lg bg-[#027A48] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Copy size={13} />
                <span>Copiar WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Merma / daño / consumo interno */}
      {mermaOpen && onAddMerma && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSubmitMerma} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Registrar merma / daño</h3>
              <button type="button" onClick={() => setMermaOpen(false)} className="p-1 text-slate-500">
                <X size={16} />
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Descuenta stock físico sin afectar el dinero de caja ni generar venta.
            </p>
            <select
              value={mermaProdId}
              onChange={(e) => setMermaProdId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
            >
              {productosFisicos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} (stock: {p.stockActual})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={mermaCantidad}
                onChange={(e) => setMermaCantidad(e.target.value)}
                placeholder="Cantidad"
                className="h-10 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums"
              />
              <select
                value={mermaMotivo}
                onChange={(e) => setMermaMotivo(e.target.value as 'Daño' | 'Vencimiento' | 'Consumo interno' | 'Pérdida' | 'Ajuste conteo')}
                className="h-10 px-2 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="Daño">Daño</option>
                <option value="Vencimiento">Vencimiento</option>
                <option value="Consumo interno">Consumo interno</option>
                <option value="Pérdida">Pérdida</option>
                <option value="Ajuste conteo">Ajuste conteo</option>
              </select>
            </div>
            <input
              type="text"
              value={mermaNota}
              onChange={(e) => setMermaNota(e.target.value)}
              placeholder="Nota opcional"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMermaOpen(false)} className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-3.5 py-2 rounded-lg bg-[#B42318] text-white text-xs font-bold">
                Descontar stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Importación CSV masiva */}
      {csvOpen && onBatchImportCsv && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleConfirmCsvImport} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Plantilla e importación masiva CSV</h3>
              <button type="button" onClick={() => setCsvOpen(false)} className="p-1 text-slate-500">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-bold text-[#0A2540]"
                >
                  <Download size={14} />
                  <span>Descargar plantilla CSV actual</span>
                </button>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleSelectCsvFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] font-bold"
                >
                  <Upload size={14} />
                  <span>Cargar archivo CSV</span>
                </button>
              </div>

              {csvError && (
                <p className="rounded-lg bg-[#FEF3F2] border border-[#FECDCA] px-3 py-2 text-[#B42318] font-semibold">
                  {csvError}
                </p>
              )}

              {csvWarnings.length > 0 && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900">
                  {csvWarnings.slice(0, 5).map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              )}

              {csvDiff && (
                <>
                  <p className="font-bold text-[#0A2540]">
                    Vista previa: {csvDiff.filter((r) => r.tipo === 'nuevo').length} nuevo(s),{' '}
                    {csvDiff.filter((r) => r.tipo === 'actualizar').length} a actualizar.
                  </p>
                  <div className="border border-slate-200 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 border-b border-slate-200 font-semibold">
                        <tr>
                          <th className="py-1.5 px-2">Acción</th>
                          <th className="py-1.5 px-2">SKU</th>
                          <th className="py-1.5 px-2">Nombre</th>
                          <th className="py-1.5 px-2 text-right">Precio</th>
                          <th className="py-1.5 px-2 text-right">Stock</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {csvDiff.map((row) => (
                          <tr key={row.sku}>
                            <td className="py-1 px-2 font-bold">
                              <span className={row.tipo === 'nuevo' ? 'text-[#027A48]' : 'text-[#1E5EFF]'}>
                                {row.tipo === 'nuevo' ? 'NUEVO' : 'ACT.'}
                              </span>
                            </td>
                            <td className="py-1 px-2 font-mono">{row.sku}</td>
                            <td className="py-1 px-2 truncate max-w-[180px]">{row.nombre}</td>
                            <td className="py-1 px-2 text-right font-bold">
                              {row.precioAnterior !== undefined && row.precioAnterior !== row.precioNuevo ? (
                                <span>
                                  <span className="line-through text-slate-400 mr-1">
                                    {formatCOP(row.precioAnterior)}
                                  </span>
                                  {formatCOP(row.precioNuevo)}
                                </span>
                              ) : (
                                formatCOP(row.precioNuevo)
                              )}
                            </td>
                            <td className="py-1 px-2 text-right">{row.stockNuevo}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                      <Lock size={13} />
                      <span>PIN de Propietaria / Administrador para aplicar cambios *</span>
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={csvPin}
                      onChange={(e) => {
                        setCsvPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                        setCsvError('');
                      }}
                      placeholder="••••"
                      className="w-36 h-9 px-3 rounded-lg border border-slate-300 text-center text-base font-bold tracking-[0.35em]"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setCsvOpen(false)} className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                Cancelar
              </button>
              {csvDiff && (
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                  Aplicar importación
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Modal: Conteo físico */}
      {conteoOpen && onAdjustStockConteo && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveConteo} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Modo conteo físico de inventario</h3>
              <button type="button" onClick={() => setConteoOpen(false)} className="p-1 text-slate-500">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Motivo del ajuste</label>
                <input
                  type="text"
                  required
                  value={conteoMotivo}
                  onChange={(e) => setConteoMotivo(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {productosFisicos.map((p) => {
                  const val = Math.max(0, Math.floor(Number(conteoValues[p.id]) || 0));
                  const diff = val - p.stockActual;
                  return (
                    <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#0A2540] truncate">{p.nombre}</p>
                        <p className="text-[10px] text-slate-500">
                          Sistema: {p.stockActual}
                          {diff !== 0 && (
                            <span
                              className={`ml-1.5 font-bold ${
                                diff > 0 ? 'text-[#027A48]' : 'text-[#B42318]'
                              }`}
                            >
                              ({diff > 0 ? '+' : ''}
                              {diff})
                            </span>
                          )}
                        </p>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={conteoValues[p.id] ?? String(p.stockActual)}
                        onChange={(e) =>
                          setConteoValues((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className="w-20 h-8 px-2 rounded border border-slate-300 text-right font-bold tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setConteoOpen(false)} className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                Guardar ajustes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Confirmación segura para eliminar artículo */}
      {productoAEliminar && (
        <div
          data-testid="modal-confirmar-eliminar"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0A2540]/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#FECDCA] shadow-2xl w-[95vw] max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#FEF3F2] border-b border-[#FECDCA] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#B42318]">
                <Trash2 size={20} className="shrink-0" />
                <h3 className="text-lg font-bold">Eliminar artículo</h3>
              </div>
              <button
                type="button"
                onClick={() => setProductoAEliminar(null)}
                aria-label="Cerrar confirmación"
                className="p-1.5 rounded-lg hover:bg-[#FEE4E2] text-[#B42318]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-[15px] text-[#0A2540] font-medium leading-relaxed">
                ¿Seguro que deseas eliminar &apos;<strong>{productoAEliminar.nombre}</strong>&apos;? Esta acción no se puede deshacer.
              </p>

              <div className="rounded-xl bg-[#F7F9FC] border border-slate-200 p-3.5 space-y-1.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 font-semibold">SKU / Código</span>
                  <span className="font-mono font-bold text-[#0A2540]">
                    {productoAEliminar.sku || '—'}
                    {productoAEliminar.codigoBarras ? ` · ${productoAEliminar.codigoBarras}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 font-semibold">Stock actual</span>
                  <span className="font-bold text-[#0A2540] tabular-nums">
                    {productoAEliminar.esServicio
                      ? 'Servicio'
                      : `${productoAEliminar.stockActual} ${productoAEliminar.unidadVenta}`}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 font-semibold">Ubicación</span>
                  <span
                    className={`font-bold inline-flex items-center gap-1 ${
                      getProductoUbicacion(productoAEliminar) ? 'text-[#0A2540]' : 'text-[#B54708]'
                    }`}
                  >
                    <MapPin size={14} className="shrink-0" />
                    <span>{getProductoUbicacion(productoAEliminar) || 'Sin ubicación asignada'}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProductoAEliminar(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="btn-confirmar-eliminar"
                onClick={handleConfirmDelete}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Trash2 size={15} />
                <span>Sí, eliminar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
