import React, { useState } from 'react';
import { HandCoins, Plus, X } from 'lucide-react';
import {
  AbonoFiado,
  ClienteInterno,
  CompraProveedor,
  Proveedor,
} from '../../types/pos';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';

interface ClientesProveedoresViewProps {
  clientes: ClienteInterno[];
  proveedores: Proveedor[];
  abonos: AbonoFiado[];
  compras: CompraProveedor[];
  onSaveCliente: (cli: ClienteInterno) => void;
  onSaveProveedor: (prov: Proveedor) => void;
  onRegistrarAbono: (abono: AbonoFiado) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function ClientesProveedoresView({
  clientes,
  proveedores,
  abonos,
  compras,
  onSaveCliente,
  onSaveProveedor,
  onRegistrarAbono,
  onNotify,
}: ClientesProveedoresViewProps) {
  const [tab, setTab] = useState<'clientes' | 'proveedores'>('clientes');

  // Abono modal
  const [abonoCliente, setAbonoCliente] = useState<ClienteInterno | null>(null);
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoMetodo, setAbonoMetodo] = useState<'Efectivo' | 'Transferencia'>('Efectivo');
  const [abonoNota, setAbonoNota] = useState('');

  // Nuevo cliente modal
  const [cliModal, setCliModal] = useState(false);
  const [cNombre, setCNombre] = useState('');
  const [cDoc, setCDoc] = useState('');
  const [cTel, setCTel] = useState('');
  const [cCorreo, setCCorreo] = useState('');
  const [cDir, setCDir] = useState('');
  const [cNotas, setCNotas] = useState('');

  // Nuevo proveedor modal
  const [provModal, setProvModal] = useState(false);
  const [pNombre, setPNombre] = useState('');
  const [pNit, setPNit] = useState('');
  const [pTel, setPTel] = useState('');
  const [pDir, setPDir] = useState('');
  const [pNotas, setPNotas] = useState('');

  const totalFiados = clientes.reduce((sum, c) => sum + c.saldoFiado, 0);

  const handleSaveCli = (e: React.FormEvent) => {
    e.preventDefault();
    if (cNombre.trim().length < 3) {
      onNotify('error', 'Ingresa el nombre del cliente.');
      return;
    }
    onSaveCliente({
      id: `cli-${Date.now()}`,
      nombre: cNombre.trim(),
      documento: cDoc.trim(),
      telefono: cTel.trim(),
      correo: cCorreo.trim() || undefined,
      direccion: cDir.trim(),
      saldoFiado: 0,
      limiteFiado: 200000,
      notasPedidos: cNotas.trim(),
    });
    setCNombre('');
    setCDoc('');
    setCTel('');
    setCCorreo('');
    setCDir('');
    setCNotas('');
    setCliModal(false);
  };

  const handleSaveProv = (e: React.FormEvent) => {
    e.preventDefault();
    if (pNombre.trim().length < 3) {
      onNotify('error', 'Ingresa el nombre del proveedor.');
      return;
    }
    onSaveProveedor({
      id: `prov-${Date.now()}`,
      nombre: pNombre.trim(),
      nitDocumento: pNit.trim(),
      telefono: pTel.trim(),
      direccion: pDir.trim(),
      notas: pNotas.trim(),
    });
    setPNombre('');
    setPNit('');
    setPTel('');
    setPDir('');
    setPNotas('');
    setProvModal(false);
  };

  const handleAbonoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonoCliente) return;
    const monto = Math.round(Number(abonoMonto) || 0);
    if (monto <= 0 || monto > abonoCliente.saldoFiado) {
      onNotify('error', `Ingresa un monto entre $ 1 y ${formatCOP(abonoCliente.saldoFiado)}.`);
      return;
    }
    onRegistrarAbono({
      id: `abn-${Date.now()}`,
      clienteId: abonoCliente.id,
      clienteNombre: abonoCliente.nombre,
      fecha: new Date().toISOString(),
      monto,
      metodoPago: abonoMetodo,
      nota: abonoNota.trim() || 'Abono a saldo fiado',
    });
    setAbonoCliente(null);
    setAbonoMonto('');
    setAbonoNota('');
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Clientes, fiados y proveedores</h2>
          <p className="text-sm text-slate-600">
            Seguimiento de pedidos frecuentes, cartera fiada interna y compras a proveedores.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (tab === 'clientes' ? setCliModal(true) : setProvModal(true))}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <Plus size={16} />
          <span>{tab === 'clientes' ? 'Nuevo cliente' : 'Nuevo proveedor'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('clientes')}
            className={`px-4 py-1.5 rounded-md text-xs font-bold ${
              tab === 'clientes' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
            }`}
          >
            Clientes y fiados ({clientes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('proveedores')}
            className={`px-4 py-1.5 rounded-md text-xs font-bold ${
              tab === 'proveedores' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-slate-600'
            }`}
          >
            Proveedores ({proveedores.length})
          </button>
        </div>

        {tab === 'clientes' && (
          <p className="text-sm font-semibold text-slate-700 tabular-nums">
            Total por cobrar (fiados):{' '}
            <strong className="text-[#B54708]">{formatCOP(totalFiados)}</strong>
          </p>
        )}
      </div>

      {tab === 'clientes' ? (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Cliente</th>
                    <th className="py-2 px-3">Contacto</th>
                    <th className="py-2 px-3">Notas / pedidos frecuentes</th>
                    <th className="py-2 px-3 text-right">Saldo fiado</th>
                    <th className="py-2 px-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {clientes.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 px-3">
                        <p className="font-bold text-[#0A2540]">{c.nombre}</p>
                        <p className="text-[11px] text-slate-500 font-mono">{c.documento || 'Sin doc.'}</p>
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-600">
                        <p>{c.telefono || '—'}</p>
                        {c.correo && <p className="text-[#1E5EFF]">{c.correo}</p>}
                        {c.direccion && <p>{c.direccion}</p>}
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-600 max-w-xs">
                        {c.notasPedidos || '—'}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-extrabold tabular-nums whitespace-nowrap ${
                          c.saldoFiado > 0 ? 'text-[#B54708]' : 'text-[#027A48]'
                        }`}
                      >
                        {formatCOP(c.saldoFiado)}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        {c.saldoFiado > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAbonoCliente(c);
                              setAbonoMonto(String(c.saldoFiado));
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
                          >
                            <HandCoins size={14} />
                            <span>Registrar abono</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Al día</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Abonos recientes */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-[#0A2540] mb-3">Últimos abonos recibidos</h3>
            <div className="divide-y divide-slate-200">
              {abonos.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">Sin abonos registrados.</p>
              ) : (
                abonos.map((a) => (
                  <div key={a.id} className="py-2 flex items-center justify-between text-xs gap-3">
                    <div>
                      <strong className="text-[#0A2540]">{a.clienteNombre}</strong>
                      <span className="text-slate-500"> · {a.metodoPago} · {formatDateTimeCO(a.fecha)}</span>
                      <p className="text-slate-600">{a.nota}</p>
                    </div>
                    <strong className="text-[#027A48] tabular-nums">{formatCOP(a.monto)}</strong>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-2 px-3">Proveedor</th>
                  <th className="py-2 px-3">NIT / Doc.</th>
                  <th className="py-2 px-3">Contacto</th>
                  <th className="py-2 px-3">Notas</th>
                  <th className="py-2 px-3 text-right">Compras registradas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {proveedores.map((p) => {
                  const totalCompras = compras
                    .filter((c) => c.proveedorId === p.id)
                    .reduce((s, c) => s + c.costoTotalConIva, 0);
                  return (
                    <tr key={p.id}>
                      <td className="py-2 px-3 font-bold text-[#0A2540]">{p.nombre}</td>
                      <td className="py-2 px-3 font-mono text-xs text-slate-600">{p.nitDocumento}</td>
                      <td className="py-2 px-3 text-xs text-slate-600">
                        <p>{p.telefono}</p>
                        <p>{p.direccion}</p>
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-600 max-w-xs">{p.notas || '—'}</td>
                      <td className="py-2 px-3 text-right font-bold tabular-nums text-[#0A2540]">
                        {formatCOP(totalCompras)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Abono modal */}
      {abonoCliente && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAbonoSubmit} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A2540]">Registrar abono</h3>
              <button type="button" onClick={() => setAbonoCliente(null)} className="p-1 text-slate-500">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Cliente: <strong>{abonoCliente.nombre}</strong> · Saldo actual:{' '}
              <strong className="tabular-nums">{formatCOP(abonoCliente.saldoFiado)}</strong>
            </p>
            <input
              type="number"
              min={1}
              max={abonoCliente.saldoFiado}
              required
              value={abonoMonto}
              onChange={(e) => setAbonoMonto(e.target.value)}
              placeholder="Monto del abono COP"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums"
            />
            <select
              value={abonoMetodo}
              onChange={(e) => setAbonoMetodo(e.target.value as 'Efectivo' | 'Transferencia')}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white"
            >
              <option value="Efectivo">Efectivo</option>
              <option value="Transferencia">Transferencia</option>
            </select>
            <input
              type="text"
              value={abonoNota}
              onChange={(e) => setAbonoNota(e.target.value)}
              placeholder="Nota opcional"
              className="w-full h-10 px-3 rounded-lg border border-slate-300"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setAbonoCliente(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                Aplicar abono
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Nuevo cliente modal */}
      {cliModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveCli} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] overflow-y-auto p-4 space-y-2.5 text-sm">
            <h3 className="text-base font-bold text-[#0A2540]">Nuevo cliente</h3>
            <input type="text" required value={cNombre} onChange={(e) => setCNombre(e.target.value)} placeholder="Nombre completo o razón social *" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={cDoc} onChange={(e) => setCDoc(e.target.value)} placeholder="Cédula o NIT" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input type="text" value={cTel} onChange={(e) => setCTel(e.target.value)} placeholder="Teléfono" className="h-10 px-3 rounded-lg border border-slate-300" />
            </div>
            <input type="email" value={cCorreo} onChange={(e) => setCCorreo(e.target.value)} placeholder="Correo electrónico (opcional)" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            <input type="text" value={cDir} onChange={(e) => setCDir(e.target.value)} placeholder="Dirección (opcional)" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            <input type="text" value={cNotas} onChange={(e) => setCNotas(e.target.value)} placeholder="Pedidos frecuentes / notas" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCliModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancelar</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">Guardar cliente</button>
            </div>
          </form>
        </div>
      )}

      {/* Nuevo proveedor modal */}
      {provModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveProv} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] overflow-y-auto p-4 space-y-2.5 text-sm">
            <h3 className="text-base font-bold text-[#0A2540]">Nuevo proveedor</h3>
            <input type="text" required value={pNombre} onChange={(e) => setPNombre(e.target.value)} placeholder="Nombre o razón social *" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={pNit} onChange={(e) => setPNit(e.target.value)} placeholder="NIT" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input type="text" value={pTel} onChange={(e) => setPTel(e.target.value)} placeholder="Teléfono" className="h-10 px-3 rounded-lg border border-slate-300" />
            </div>
            <input type="text" value={pDir} onChange={(e) => setPDir(e.target.value)} placeholder="Dirección" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            <input type="text" value={pNotas} onChange={(e) => setPNotas(e.target.value)} placeholder="Notas de entrega / pagos" className="w-full h-10 px-3 rounded-lg border border-slate-300" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setProvModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancelar</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">Guardar proveedor</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
