import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Edit3,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  CategoriaProducto,
  CompraProveedor,
  ProductoInterno,
  Proveedor,
} from '../../types/pos';
import { CATEGORIAS_PRODUCTO } from '../../data/candyfeSeed';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import {
  calculatePurchaseConversion,
  calculateUnitMargin,
  calculateWeightedAverageCost,
  isStockLow,
} from '../../utils/posLogic';

interface InventarioViewProps {
  productos: ProductoInterno[];
  proveedores: Proveedor[];
  compras: CompraProveedor[];
  onSaveProducto: (prod: ProductoInterno) => void;
  onRegistrarCompra: (compra: CompraProveedor, nuevoCostoPromedio: number) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function InventarioView({
  productos,
  proveedores,
  compras,
  onSaveProducto,
  onRegistrarCompra,
  onNotify,
}: InventarioViewProps) {
  const [tab, setTab] = useState<'existencias' | 'compras'>('existencias');
  const [busqueda, setBusqueda] = useState('');
  const [soloBajoStock, setSoloBajoStock] = useState(false);

  // Modal Compra por caja/paquete (Factor de conversión)
  const [compraOpen, setCompraOpen] = useState(false);
  const [compraProdId, setCompraProdId] = useState(productos[0]?.id || '');
  const [compraProvId, setCompraProvId] = useState(proveedores[0]?.id || '');
  const [compraRef, setCompraRef] = useState('');
  const [compraEmpaques, setCompraEmpaques] = useState('1');
  const [compraFactor, setCompraFactor] = useState('12');
  const [compraTotalConIva, setCompraTotalConIva] = useState('28560');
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
  const [pCostoUnit, setPCostoUnit] = useState('0');
  const [pPrecioVenta, setPPrecioVenta] = useState('0');
  const [pStock, setPStock] = useState('0');
  const [pMinStock, setPMinStock] = useState('6');

  const lowCount = useMemo(
    () => productos.filter((p) => p.activo && isStockLow(p.stockActual, p.stockMinimo)).length,
    [productos]
  );

  const filtered = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => {
      if (soloBajoStock && !isStockLow(p.stockActual, p.stockMinimo)) return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.codigoBarras.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q)
      );
    });
  }, [productos, busqueda, soloBajoStock]);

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

  const openCompraForProduct = (prod?: ProductoInterno) => {
    const target = prod || productos[0];
    if (!target) return;
    setCompraProdId(target.id);
    setCompraProvId(target.proveedorId || proveedores[0]?.id || '');
    setCompraRef('');
    setCompraEmpaques('1');
    setCompraFactor(String(target.factorConversion));
    setCompraTotalConIva(String(Math.round(target.costoUnitarioConIva * target.factorConversion)));
    setCompraObs('');
    setCompraOpen(true);
  };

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
      observaciones: compraObs.trim() || undefined,
    };

    onRegistrarCompra(nuevaCompra, nuevoCostoPromedio);
    setCompraOpen(false);
  };

  const openProdModal = (prod?: ProductoInterno) => {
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
      setPCostoUnit(String(prod.costoUnitarioConIva));
      setPPrecioVenta(String(prod.precioVentaFinal));
      setPStock(String(prod.stockActual));
      setPMinStock(String(prod.stockMinimo));
    } else {
      setEditingProd(null);
      setPNombre('');
      setPSku(`SKU-${Math.floor(100 + Math.random() * 899)}`);
      setPBarcode(`7701234${Math.floor(10000 + Math.random() * 89999)}`);
      setPCat('Escritura y Marcadores');
      setPProv(proveedores[0]?.id || '');
      setPUnidadCompra('Caja');
      setPUnidadVenta('Unidad');
      setPFactor('12');
      setPCostoUnit('0');
      setPPrecioVenta('0');
      setPStock('0');
      setPMinStock('6');
    }
    setProdModalOpen(true);
  };

  const handleSaveProdForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (pNombre.trim().length < 3) {
      onNotify('error', 'El nombre del artículo debe tener al menos 3 caracteres.');
      return;
    }
    const precio = Math.round(Number(pPrecioVenta) || 0);
    if (precio <= 0) {
      onNotify('error', 'El precio de venta final debe ser mayor a 0.');
      return;
    }
    const prod: ProductoInterno = {
      id: editingProd?.id || `prod-${Date.now()}`,
      nombre: pNombre.trim(),
      sku: pSku.trim().toUpperCase(),
      codigoBarras: pBarcode.trim(),
      categoria: pCat,
      proveedorId: pProv,
      unidadCompra: pUnidadCompra.trim() || 'Caja',
      unidadVenta: pUnidadVenta.trim() || 'Unidad',
      factorConversion: Math.max(1, Math.floor(Number(pFactor) || 1)),
      costoUnitarioConIva: Math.max(0, Math.round(Number(pCostoUnit) || 0)),
      precioVentaFinal: precio,
      stockActual: Math.max(0, Number(pStock) || 0),
      stockMinimo: Math.max(0, Number(pMinStock) || 0),
      imagen: editingProd?.imagen,
      activo: true,
      updatedAt: new Date().toISOString(),
    };
    onSaveProducto(prod);
    setProdModalOpen(false);
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">
            Inventario con factor de conversión
          </h2>
          <p className="text-sm text-slate-600">
            Compra por caja o paquete con IVA incluido (mayor costo) y vende por unidad a precio final único.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCompraForProduct()}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ArrowDownToLine size={16} />
            <span>Registrar compra (caja/paquete)</span>
          </button>
          <button
            type="button"
            onClick={() => openProdModal()}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus size={16} />
            <span>Nuevo artículo</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('existencias')}
          className={`px-4 py-1.5 rounded-md text-xs font-bold whitespace-nowrap ${
            tab === 'existencias' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          Existencias ({productos.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('compras')}
          className={`px-4 py-1.5 rounded-md text-xs font-bold whitespace-nowrap ${
            tab === 'compras' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
          }`}
        >
          Compras a proveedores ({compras.length})
        </button>
      </div>

      {tab === 'existencias' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, SKU o código de barras..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-[#F5F7FA] text-sm focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setSoloBajoStock((v) => !v)}
              className={`h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                soloBajoStock
                  ? 'bg-[#FEF3F2] border-[#F04438] text-[#B42318]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <AlertTriangle size={14} />
              <span>Solo stock bajo ({lowCount})</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Artículo</th>
                    <th className="py-2 px-3">Conversión</th>
                    <th className="py-2 px-3 text-right">Costo unit. (IVA incl.)</th>
                    <th className="py-2 px-3 text-right">Precio final</th>
                    <th className="py-2 px-3 text-right">Margen</th>
                    <th className="py-2 px-3 text-right">Stock</th>
                    <th className="py-2 px-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((p) => {
                    const low = isStockLow(p.stockActual, p.stockMinimo);
                    const margin = calculateUnitMargin(p.precioVentaFinal, p.costoUnitarioConIva);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <p className="font-bold text-[#0A2540]">{p.nombre}</p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {p.sku} · {p.codigoBarras}
                          </p>
                        </td>
                        <td className="py-2 px-3 text-xs text-slate-700 whitespace-nowrap">
                          1 {p.unidadCompra} ={' '}
                          <strong className="tabular-nums">{p.factorConversion}</strong>{' '}
                          {p.unidadVenta}(s)
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-slate-700 whitespace-nowrap">
                          {formatCOP(p.costoUnitarioConIva)}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold text-[#1E5EFF] whitespace-nowrap">
                          {formatCOP(p.precioVentaFinal)}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-xs text-[#027A48] font-semibold whitespace-nowrap">
                          {formatCOP(margin.gananciaPesos)} ({margin.margenPorcentaje}%)
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              p.stockActual <= 0 || low ? 'text-[#B42318]' : 'text-[#0A2540]'
                            }`}
                          >
                            {p.stockActual}
                          </span>
                          <span className="text-xs text-slate-400"> / mín {p.stockMinimo}</span>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openCompraForProduct(p)}
                              className="px-2 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-semibold"
                            >
                              + Ingresar {p.unidadCompra}
                            </button>
                            <button
                              type="button"
                              onClick={() => openProdModal(p)}
                              aria-label={`Editar ${p.nombre}`}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                            >
                              <Edit3 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Proveedor / Ref</th>
                  <th className="py-3 px-4">Artículo</th>
                  <th className="py-3 px-4 text-right">Ingreso</th>
                  <th className="py-3 px-4 text-right">Total c/IVA</th>
                  <th className="py-3 px-4 text-right">Costo unit. real</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {compras.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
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
                      <td className="py-3 px-4 text-right tabular-nums text-xs whitespace-nowrap">
                        {c.cantidadEmpaques} {c.unidadCompra}(s) × {c.factorConversion} ={' '}
                        <strong className="text-[#027A48]">+{c.unidadesIngresadas} und</strong>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap">
                        {formatCOP(c.costoTotalConIva)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold text-[#1E5EFF] whitespace-nowrap">
                        {formatCOP(c.costoUnitarioReal)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Registrar compra con factor de conversión */}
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
                  {productos.map((p) => (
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

              {/* Cálculo en vivo */}
              <div
                data-testid="conversion-preview"
                className="rounded-lg border border-blue-200 bg-[#EAF1FF]/70 p-3 space-y-1 text-xs text-[#0A2540]"
              >
                <p className="font-bold">Cálculo automático (IVA incluido como mayor costo):</p>
                <div className="flex justify-between tabular-nums">
                  <span>Unidades que entran al stock:</span>
                  <strong className="text-[#027A48]">+{conversionPreview.unidadesIngresadas} unidades</strong>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span>Costo unitario real de esta compra:</span>
                  <strong className="text-[#1E5EFF]">{formatCOP(conversionPreview.costoUnitarioConIva)}</strong>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span>Nuevo costo promedio ponderado:</span>
                  <strong>{formatCOP(weightedPreview)}</strong>
                </div>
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

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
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
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                <input
                  type="text"
                  required
                  value={pNombre}
                  onChange={(e) => setPNombre(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SKU</label>
                  <input
                    type="text"
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Código de barras</label>
                  <input
                    type="text"
                    value={pBarcode}
                    onChange={(e) => setPBarcode(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría</label>
                  <select
                    value={pCat}
                    onChange={(e) => setPCat(e.target.value as CategoriaProducto)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white"
                  >
                    {CATEGORIAS_PRODUCTO.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Proveedor habitual</label>
                  <select
                    value={pProv}
                    onChange={(e) => setPProv(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white"
                  >
                    {proveedores.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Und. compra</label>
                  <input
                    type="text"
                    value={pUnidadCompra}
                    onChange={(e) => setPUnidadCompra(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Und. venta</label>
                  <input
                    type="text"
                    value={pUnidadVenta}
                    onChange={(e) => setPUnidadVenta(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Factor conv.</label>
                  <input
                    type="number"
                    min={1}
                    value={pFactor}
                    onChange={(e) => setPFactor(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Costo unit. (IVA incluido)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pCostoUnit}
                    onChange={(e) => setPCostoUnit(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Precio venta final único *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={pPrecioVenta}
                    onChange={(e) => setPPrecioVenta(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock actual</label>
                  <input
                    type="number"
                    min={0}
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock mínimo</label>
                  <input
                    type="number"
                    min={0}
                    value={pMinStock}
                    onChange={(e) => setPMinStock(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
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
    </div>
  );
}
