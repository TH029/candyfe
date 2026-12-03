import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Invoice, Product } from '../types';
import { getStockStatus } from '../utils/businessLogic';
import { formatCOP, formatDateCO } from '../utils/formatters';

interface ReportesViewProps {
  products: Product[];
  invoices: Invoice[];
  onToast: (type: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function ReportesView({ products, invoices, onToast }: ReportesViewProps) {
  const [period, setPeriod] = useState<'dia' | 'semana' | 'mes' | 'anio'>('mes');

  const validInvoices = useMemo(
    () => invoices.filter((i) => i.dianStatus !== 'Borrador' && i.dianStatus !== 'Rechazada'),
    [invoices]
  );

  const metrics = useMemo(() => {
    const totalSales = validInvoices.reduce((acc, i) => acc + i.total, 0);
    const totalIva = validInvoices.reduce((acc, i) => acc + i.ivaTotal, 0);

    const byCategory: Record<string, number> = {};
    const productSalesMap: Record<string, { name: string; qty: number; revenue: number }> = {};

    for (const inv of validInvoices) {
      for (const it of inv.items) {
        const prod = products.find((p) => p.id === it.productId);
        const cat = prod?.category || 'Otros';
        byCategory[cat] = (byCategory[cat] || 0) + it.unitPrice * it.quantity;
        if (!productSalesMap[it.productId]) {
          productSalesMap[it.productId] = { name: it.name, qty: 0, revenue: 0 };
        }
        productSalesMap[it.productId].qty += it.quantity;
        productSalesMap[it.productId].revenue += it.unitPrice * it.quantity;
      }
    }

    const sortedTop = [...products]
      .sort((a, b) => b.recentSales30d - a.recentSales30d)
      .slice(0, 5);
    const sortedBottom = [...products]
      .sort((a, b) => a.recentSales30d - b.recentSales30d)
      .slice(0, 5);

    const porAcabarse = products.filter(
      (p) => getStockStatus(p.stock, p.minStock) === 'por_acabarse'
    );
    const saludables = products.filter(
      (p) => getStockStatus(p.stock, p.minStock) === 'saludable'
    );

    const maxCat = Math.max(1, ...Object.values(byCategory));

    return {
      totalSales,
      totalIva,
      byCategory,
      maxCat,
      sortedTop,
      sortedBottom,
      porAcabarse,
      saludables,
    };
  }, [validInvoices, products]);

  const exportCsv = (title: string, rows: Array<Array<string | number>>) => {
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}_${formatDateCO(new Date()).replace(/\//g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', `Reporte "${title}" exportado en CSV`);
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#5B6770]">CandyFe / Reportes</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#0A2540]">
            Reportes Financieros e Inventario
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 text-xs font-semibold">
            {(
              [
                { id: 'dia', label: 'Día' },
                { id: 'semana', label: 'Semana' },
                { id: 'mes', label: 'Mes' },
                { id: 'anio', label: 'Año' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg ${
                  period === p.id ? 'bg-[#1E5EFF] text-white' : 'text-[#5B6770]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#0A2540]"
          >
            <Printer size={14} />
            Imprimir / PDF
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-[#5B6770]">Ventas acumuladas ({period})</p>
          <p className="text-2xl font-extrabold text-[#1E5EFF] tabular-nums mt-1">
            {formatCOP(metrics.totalSales)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-[#5B6770]">IVA 19% generado</p>
          <p className="text-2xl font-extrabold text-[#0A2540] tabular-nums mt-1">
            {formatCOP(metrics.totalIva)}
          </p>
        </div>
        <div className="bg-[#FEF3F2] rounded-xl border border-[#FECDCA] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#B42318] font-semibold">Por acabarse</p>
            <p className="text-2xl font-extrabold text-[#F04438] tabular-nums mt-1">
              {metrics.porAcabarse.length}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportCsv('productos_por_acabarse', [
                ['Producto', 'SKU', 'Stock', 'Minimo'],
                ...metrics.porAcabarse.map((p) => [`"${p.name}"`, p.sku, p.stock, p.minStock]),
              ])
            }
            className="p-2 rounded-xl bg-white border border-[#FECDCA] text-[#B42318]"
            title="Exportar CSV"
          >
            <Download size={16} />
          </button>
        </div>
        <div className="bg-[#ECFDF3] rounded-xl border border-[#ABEFC6] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#027A48] font-semibold">Stock saludable</p>
            <p className="text-2xl font-extrabold text-[#12B76A] tabular-nums mt-1">
              {metrics.saludables.length}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportCsv('productos_stock_saludable', [
                ['Producto', 'SKU', 'Stock', 'Minimo'],
                ...metrics.saludables.map((p) => [`"${p.name}"`, p.sku, p.stock, p.minStock]),
              ])
            }
            className="p-2 rounded-xl bg-white border border-[#ABEFC6] text-[#027A48]"
            title="Exportar CSV"
          >
            <Download size={16} />
          </button>
        </div>
      </div>

      {/* Category sales & Top/Bottom products */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0A2540]">Ventas por categoría</h2>
          <div className="space-y-2.5 text-xs">
            {Object.entries(metrics.byCategory).map(([cat, val]) => {
              const pct = Math.round((val / metrics.maxCat) * 100);
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between tabular-nums">
                    <span className="truncate pr-2">{cat}</span>
                    <span className="font-bold text-[#0A2540]">{formatCOP(val)}</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#1E5EFF] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0A2540]">Productos más vendidos (30 días)</h2>
          <div className="space-y-2 text-xs">
            {metrics.sortedTop.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                <span className="font-medium truncate pr-2">{idx + 1}. {p.name}</span>
                <span className="font-bold text-[#12B76A] tabular-nums">{p.recentSales30d} uds</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0A2540]">Productos con menor rotación</h2>
          <div className="space-y-2 text-xs">
            {metrics.sortedBottom.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                <span className="font-medium truncate pr-2">{idx + 1}. {p.name}</span>
                <span className="font-bold text-[#F79009] tabular-nums">{p.recentSales30d} uds</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
