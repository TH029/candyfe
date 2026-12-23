import React, { useMemo, useState } from 'react';
import { AlertTriangle, Copy, HandCoins, Lock, Plus, Printer, Trash2, X } from 'lucide-react';
import {
  AbonoFiado,
  ClienteInterno,
  CompraProveedor,
  ConfiguracionNegocio,
  FormatoRecibo,
  Proveedor,
} from '../../types/pos';
import { formatCOP, formatDateTimeCO } from '../../utils/formatters';
import { copyTextWithFallback, parseSafeNumber } from '../../utils/posLogic';
import {
  getRemainingLockoutSeconds,
  PinLockoutState,
  registerFailedPinAttempt,
  verifyPinAgainstHash,
} from '../../utils/pinSecurity';
import { PrintTicketPortal } from './PrintTicketPortal';

interface ClientesProveedoresViewProps {
  config?: ConfiguracionNegocio;
  clientes: ClienteInterno[];
  proveedores: Proveedor[];
  abonos: AbonoFiado[];
  compras: CompraProveedor[];
  allowedPinHashes: string[];
  onSaveCliente: (cli: ClienteInterno) => void;
  onUpdateClienteLimite?: (clienteId: string, limite: number) => void;
  onDeleteCliente?: (clienteId: string) => void;
  onSaveProveedor: (prov: Proveedor) => void;
  onRegistrarAbono: (abono: AbonoFiado) => void;
  onDeleteAbono: (abonoId: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function ClientesProveedoresView({
  config,
  clientes,
  proveedores,
  abonos,
  compras,
  allowedPinHashes,
  onSaveCliente,
  onUpdateClienteLimite,
  onDeleteCliente,
  onSaveProveedor,
  onRegistrarAbono,
  onDeleteAbono,
  onNotify,
}: ClientesProveedoresViewProps) {
  const [tab, setTab] = useState<'clientes' | 'proveedores'>('clientes');

  // Abono modal
  const [abonoCliente, setAbonoCliente] = useState<ClienteInterno | null>(null);
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoMetodo, setAbonoMetodo] = useState<'Efectivo' | 'Transferencia'>('Efectivo');
  const [abonoNota, setAbonoNota] = useState('');

  // Recibo de abono imprimible (48 mm útil en 58 mm)
  const [abonoAImprimir, setAbonoAImprimir] = useState<AbonoFiado | null>(null);
  const [abonoFormato, setAbonoFormato] = useState<FormatoRecibo>('58mm');

  // Editar cupo máximo de fiado
  const [limiteEditando, setLimiteEditando] = useState<ClienteInterno | null>(null);
  const [limiteValorStr, setLimiteValorStr] = useState('');

  // Eliminar abono con PIN
  const [abonoAEliminar, setAbonoAEliminar] = useState<AbonoFiado | null>(null);
  const [deleteAbonoPin, setDeleteAbonoPin] = useState('');
  const [deleteAbonoError, setDeleteAbonoError] = useState('');
  const [deleteLockout, setDeleteLockout] = useState<PinLockoutState>({
    failedAttempts: 0,
    lockedUntil: 0,
  });
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  // Nuevo cliente modal
  const [cliModal, setCliModal] = useState(false);
  const [cNombre, setCNombre] = useState('');
  const [cDoc, setCDoc] = useState('');
  const [cTel, setCTel] = useState('');
  const [cCorreo, setCCorreo] = useState('');
  const [cDir, setCDir] = useState('');
  const [cLimite, setCLimite] = useState('200000');
  const [cNotas, setCNotas] = useState('');

  // Nuevo proveedor modal
  const [provModal, setProvModal] = useState(false);
  const [pNombre, setPNombre] = useState('');
  const [pNit, setPNit] = useState('');
  const [pTel, setPTel] = useState('');
  const [pDir, setPDir] = useState('');
  const [pNotas, setPNotas] = useState('');

  // Eliminar cliente modal
  const [clienteAEliminar, setClienteAEliminar] = useState<ClienteInterno | null>(null);

  const totalFiados = useMemo(
    () => clientes.reduce((sum, c) => sum + Math.max(0, parseSafeNumber(c.saldoFiado)), 0),
    [clientes]
  );

  const handleConfirmDeleteCliente = () => {
    if (!clienteAEliminar || !onDeleteCliente) return;
    onDeleteCliente(clienteAEliminar.id);
    setClienteAEliminar(null);
  };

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
      limiteFiado: Math.max(0, Math.round(Number(cLimite) || 0)),
      notasPedidos: cNotas.trim(),
    });
    setCNombre('');
    setCDoc('');
    setCTel('');
    setCCorreo('');
    setCDir('');
    setCLimite('200000');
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
    const saldoAnterior = Math.max(0, Math.round(abonoCliente.saldoFiado));
    const saldoNuevo = Math.max(0, saldoAnterior - monto);
    onRegistrarAbono({
      id: `abn-${Date.now()}`,
      clienteId: abonoCliente.id,
      clienteNombre: abonoCliente.nombre,
      fecha: new Date().toISOString(),
      monto,
      metodoPago: abonoMetodo,
      nota: abonoNota.trim() || 'Abono a saldo fiado',
      origenTipo: 'fiado',
      saldoAnterior,
      saldoNuevo,
    });
    setAbonoCliente(null);
    setAbonoMonto('');
    setAbonoNota('');
  };

  const handleCopyRecordatorio = async (cli: ClienteInterno) => {
    const negocio = config?.nombreComercial || 'MISELANEA Y PAPELERIA CANDYFE';
    const msg = `Hola ${cli.nombre}, te saludamos de ${negocio}. Te recordamos tu saldo pendiente en cuenta fiada por valor de ${formatCOP(
      cli.saldoFiado
    )}. ¡Muchas gracias por tu confianza!`;
    const ok = await copyTextWithFallback(msg);
    if (ok) {
      onNotify('success', `Recordatorio de ${cli.nombre} copiado para WhatsApp.`);
    } else {
      onNotify('warning', 'No se pudo copiar automáticamente.');
    }
  };

  const handleConfirmLimite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!limiteEditando || !onUpdateClienteLimite) return;
    const next = Math.max(0, Math.round(Number(limiteValorStr) || 0));
    onUpdateClienteLimite(limiteEditando.id, next);
    setLimiteEditando(null);
  };

  const handleConfirmDeleteAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonoAEliminar) return;

    const remaining = getRemainingLockoutSeconds(deleteLockout);
    if (remaining > 0) {
      setDeleteAbonoError(`Demasiados intentos fallidos. Espera ${remaining} s e intenta de nuevo.`);
      return;
    }
    if (!/^\d{4}$/.test(deleteAbonoPin)) {
      setDeleteAbonoError('Ingresa un PIN numérico de 4 dígitos.');
      return;
    }
    if (allowedPinHashes.length === 0) {
      setDeleteAbonoError('No hay un PIN de Propietaria / Administrador configurado.');
      return;
    }

    setIsVerifyingPin(true);
    try {
      let valid = false;
      for (const hash of allowedPinHashes) {
        if (await verifyPinAgainstHash(deleteAbonoPin, hash)) {
          valid = true;
          break;
        }
      }
      if (!valid) {
        const nextLock = registerFailedPinAttempt(deleteLockout);
        setDeleteLockout(nextLock);
        const secs = getRemainingLockoutSeconds(nextLock);
        setDeleteAbonoPin('');
        setDeleteAbonoError(
          secs > 0
            ? `PIN incorrecto. Bloqueado por ${secs} segundos.`
            : 'PIN de Propietaria / Administrador incorrecto.'
        );
        return;
      }
      setDeleteLockout({ failedAttempts: 0, lockedUntil: 0 });
      onDeleteAbono(abonoAEliminar.id);
      setAbonoAEliminar(null);
      setDeleteAbonoPin('');
      setDeleteAbonoError('');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Clientes, fiados y proveedores</h2>
          <p className="text-sm text-slate-600">
            Seguimiento de pedidos frecuentes, cupos de fiado, recibos de abono y compras a proveedores.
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
                    <th className="py-2 px-3 text-right">Cupo fiado</th>
                    <th className="py-2 px-3 text-right">Saldo fiado</th>
                    <th className="py-2 px-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {clientes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                        No hay clientes registrados.
                      </td>
                    </tr>
                  ) : (
                    clientes.map((c) => {
                      const saldoActual = Math.max(0, parseSafeNumber(c.saldoFiado));
                      const limiteActual = Math.max(0, parseSafeNumber(c.limiteFiado));
                      const overLimit = limiteActual > 0 && saldoActual >= limiteActual;
                      return (
                        <tr key={c.id}>
                          <td className="py-2 px-3">
                            <p className="font-bold text-[#0A2540]">{c.nombre}</p>
                            <p className="text-[11px] text-slate-500 font-mono">{c.documento || 'Sin doc.'}</p>
                            {c.notasPedidos && (
                              <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                                {c.notasPedidos}
                              </p>
                            )}
                          </td>
                          <td className="py-2 px-3 text-xs text-slate-600">
                            <p>{c.telefono || '—'}</p>
                            {c.correo && <p className="text-[#1E5EFF]">{c.correo}</p>}
                            {c.direccion && <p>{c.direccion}</p>}
                          </td>
                          <td className="py-2 px-3 text-right text-xs tabular-nums whitespace-nowrap">
                            <span className="font-semibold text-slate-700">
                              {formatCOP(limiteActual)}
                            </span>
                            {onUpdateClienteLimite && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLimiteEditando(c);
                                  setLimiteValorStr(String(limiteActual));
                                }}
                                className="ml-1.5 text-[11px] font-bold text-[#1E5EFF] hover:underline"
                              >
                                Editar
                              </button>
                            )}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-extrabold tabular-nums whitespace-nowrap ${
                              saldoActual > 0 ? 'text-[#B54708]' : 'text-[#027A48]'
                            }`}
                          >
                            {formatCOP(saldoActual)}
                            {overLimit && (
                              <span className="block text-[10px] font-bold text-[#B42318]">
                                Cupo alcanzado
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {saldoActual > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyRecordatorio(c)}
                                    title="Copiar recordatorio para WhatsApp"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                                  >
                                    <Copy size={13} />
                                    <span>WhatsApp</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAbonoCliente(c);
                                      setAbonoMonto(String(saldoActual));
                                    }}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
                                  >
                                    <HandCoins size={14} />
                                    <span>Registrar abono</span>
                                  </button>
                                </>
                              ) : (
                                <span className="text-xs text-slate-400 mr-1">Al día</span>
                              )}
                              {onDeleteCliente && (
                                <button
                                  type="button"
                                  data-testid={`btn-eliminar-cliente-${c.id}`}
                                  onClick={() => setClienteAEliminar(c)}
                                  aria-label={`Eliminar ${c.nombre}`}
                                  title="Eliminar cliente"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] hover:bg-[#FEE4E2] text-[#B42318] text-xs font-semibold transition-colors"
                                >
                                  <Trash2 size={13} />
                                  <span>Eliminar</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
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
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-[#0A2540]">{a.clienteNombre}</strong>
                        {a.origenTipo === 'encargo' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#EAF1FF] text-[#1E5EFF] text-[10px] font-bold">
                            Encargo
                          </span>
                        )}
                        <span className="text-slate-500">
                          · {a.metodoPago} · {formatDateTimeCO(a.fecha)}
                        </span>
                      </div>
                      <p className="text-slate-600 break-words">{a.nota}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <strong className="text-[#027A48] tabular-nums whitespace-nowrap mr-1">
                        {formatCOP(a.monto)}
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          setAbonoFormato('58mm');
                          setAbonoAImprimir(a);
                        }}
                        aria-label="Imprimir recibo de abono"
                        title="Imprimir recibo de abono"
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#EAF1FF] hover:border-[#1E5EFF] text-slate-600 hover:text-[#1E5EFF] transition-colors"
                      >
                        <Printer size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAbonoAEliminar(a);
                          setDeleteAbonoPin('');
                          setDeleteAbonoError('');
                        }}
                        aria-label="Eliminar abono"
                        title="Eliminar abono"
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#FEF3F2] hover:border-[#FECDCA] text-slate-500 hover:text-[#B42318] transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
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
                  const comprasProv = compras.filter((c) => c.proveedorId === p.id);
                  const totalCompras = comprasProv.reduce((s, c) => s + c.costoTotalConIva, 0);
                  const comprasCaja = comprasProv.filter((c) => c.origenPago === 'Efectivo de caja').length;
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
                        <span className="block">{formatCOP(totalCompras)}</span>
                        <span className="block text-[10px] font-normal text-slate-500">
                          {comprasProv.length} compra(s)
                          {comprasCaja > 0 ? ` · ${comprasCaja} de caja` : ''}
                        </span>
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

      {/* Editar límite de fiado */}
      {limiteEditando && onUpdateClienteLimite && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleConfirmLimite} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-xs p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Cupo máximo de fiado</h3>
              <button type="button" onClick={() => setLimiteEditando(null)} className="p-1 text-slate-500">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-slate-600">{limiteEditando.nombre}</p>
            <input
              type="number"
              min={0}
              required
              autoFocus
              value={limiteValorStr}
              onChange={(e) => setLimiteValorStr(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums"
            />
            <p className="text-[11px] text-slate-500">
              Usa 0 si no deseas restringir cupo para este cliente.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLimiteEditando(null)} className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-3.5 py-2 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                Guardar cupo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Recibo de abono imprimible (48 mm útil en 58 mm) */}
      {abonoAImprimir && (
        <PrintTicketPortal
          title={`Recibo de abono · ${abonoAImprimir.clienteNombre}`}
          formato={abonoFormato}
          availableFormats={['58mm', '80mm']}
          onChangeFormato={setAbonoFormato}
          onClose={() => setAbonoAImprimir(null)}
        >
          <div className="text-center border-b border-dashed border-slate-400 pb-2 space-y-0.5">
            <p className="font-bold uppercase break-words">
              {config?.nombreComercial || 'MISELANEA Y PAPELERIA CANDYFE'}
            </p>
            <p className="font-bold">No responsable de IVA</p>
            <p className="text-[9.5px]">NIT: {config?.nit || '30088664-8'}</p>
            <p className="font-extrabold pt-1">
              {abonoAImprimir.origenTipo === 'encargo'
                ? 'RECIBO DE ABONO (ENCARGO)'
                : 'RECIBO DE ABONO FIADO'}
            </p>
            <p className="text-[9.5px]">{formatDateTimeCO(abonoAImprimir.fecha)}</p>
          </div>

          <div className="py-2 border-b border-dashed border-slate-400 space-y-1">
            <p className="break-words">
              <strong>Cliente:</strong> {abonoAImprimir.clienteNombre}
            </p>
            <p>
              <strong>Medio:</strong> {abonoAImprimir.metodoPago}
            </p>
            {abonoAImprimir.nota && (
              <p className="break-words">
                <strong>Nota:</strong> {abonoAImprimir.nota}
              </p>
            )}
          </div>

          <div className="py-2 border-b border-dashed border-slate-400 space-y-1 tabular-nums">
            {typeof abonoAImprimir.saldoAnterior === 'number' && (
              <div className="flex justify-between gap-2">
                <span>Saldo anterior</span>
                <span>{formatCOP(abonoAImprimir.saldoAnterior)}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 font-extrabold text-[11px]">
              <span>Abono recibido</span>
              <span>{formatCOP(abonoAImprimir.monto)}</span>
            </div>
            {typeof abonoAImprimir.saldoNuevo === 'number' && (
              <div className="flex justify-between gap-2 font-bold">
                <span>Saldo nuevo</span>
                <span>{formatCOP(abonoAImprimir.saldoNuevo)}</span>
              </div>
            )}
          </div>

          <div className="mt-3 border border-slate-500 p-1.5 text-center" style={{ minHeight: '2cm' }}>
            <p className="text-[9px] text-slate-600">Sello / Firma recibí conforme</p>
            <p className="mt-8 font-bold text-[10px]">
              {config?.propietaria || 'Candelaria Pérez García'}
            </p>
          </div>

          <p className="pt-2 text-center text-[9px] leading-tight">
            Comprobante interno de control. No constituye factura electrónica.
          </p>
        </PrintTicketPortal>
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
            <div className="grid grid-cols-2 gap-3">
              <input type="email" value={cCorreo} onChange={(e) => setCCorreo(e.target.value)} placeholder="Correo (opcional)" className="h-10 px-3 rounded-lg border border-slate-300" />
              <input type="number" min={0} value={cLimite} onChange={(e) => setCLimite(e.target.value)} placeholder="Cupo fiado COP" className="h-10 px-3 rounded-lg border border-slate-300 text-right tabular-nums" />
            </div>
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

      {/* Confirmar eliminación de abono con PIN */}
      {abonoAEliminar && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="eliminar-abono-cli-title"
        >
          <form
            onSubmit={handleConfirmDeleteAbono}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock size={16} className="text-[#B42318]" />
                <h3 id="eliminar-abono-cli-title" className="text-sm font-bold text-[#0A2540]">
                  Eliminar abono fiado
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAbonoAEliminar(null)}
                aria-label="Cancelar eliminación de abono"
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-3 text-sm">
              <div className="rounded-lg bg-[#FEF3F2] border border-[#FECDCA] p-3 space-y-1">
                <p className="font-bold text-[#0A2540] break-words">{abonoAEliminar.clienteNombre}</p>
                <p className="text-xs text-slate-600">
                  {abonoAEliminar.nota || 'Abono'} · {abonoAEliminar.metodoPago} ·{' '}
                  {formatDateTimeCO(abonoAEliminar.fecha)}
                </p>
                <p className="text-base font-extrabold text-[#B42318] tabular-nums">
                  {formatCOP(abonoAEliminar.monto)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="delete-abono-cli-pin"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  PIN de Propietaria / Administrador (4 dígitos)
                </label>
                <input
                  id="delete-abono-cli-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={deleteAbonoPin}
                  onChange={(e) => {
                    setDeleteAbonoPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    if (deleteAbonoError) setDeleteAbonoError('');
                  }}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-center text-lg font-bold tracking-[0.4em] tabular-nums focus:border-[#1E5EFF] focus:outline-none"
                />
                {deleteAbonoError && (
                  <p className="mt-1.5 text-xs font-semibold text-[#B42318]">{deleteAbonoError}</p>
                )}
              </div>

              <p className="text-[11px] text-slate-500">
                Si el cliente sigue existiendo, se restaurará su saldo fiado. También se recalculará el efectivo esperado en caja.
              </p>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAbonoAEliminar(null)}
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

      {/* Modal: Confirmación segura para eliminar cliente */}
      {clienteAEliminar && (() => {
        const saldoCliente = Math.max(0, Math.round(parseSafeNumber(clienteAEliminar.saldoFiado)));
        return (
          <div
            data-testid="modal-confirmar-eliminar-cliente"
            role="dialog"
            aria-modal="true"
            aria-labelledby="eliminar-cliente-title"
            className="fixed inset-0 z-50 bg-[#0A2540]/60 flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-2xl border border-[#FECDCA] shadow-2xl w-[95vw] max-w-md overflow-hidden">
              <div className="px-5 py-4 bg-[#FEF3F2] border-b border-[#FECDCA] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#B42318]">
                  <Trash2 size={20} className="shrink-0" />
                  <h3 id="eliminar-cliente-title" className="text-base font-bold">
                    Eliminar cliente
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setClienteAEliminar(null)}
                  aria-label="Cerrar confirmación"
                  className="p-1.5 rounded-lg hover:bg-[#FEE4E2] text-[#B42318]"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-sm text-[#0A2540] font-medium leading-relaxed">
                  ¿Seguro que deseas eliminar a <strong>{clienteAEliminar.nombre}</strong>? Esta acción no borra el historial de ventas, pero el cliente dejará de aparecer en la lista.
                </p>

                <div className="rounded-xl bg-[#F7F9FC] border border-slate-200 p-3.5 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Cliente</span>
                    <span className="font-bold text-[#0A2540] text-right">
                      {clienteAEliminar.nombre}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Documento / NIT</span>
                    <span className="font-mono font-bold text-[#0A2540]">
                      {clienteAEliminar.documento || 'Sin documento'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Saldo fiado actual</span>
                    <span
                      className={`font-extrabold tabular-nums ${
                        saldoCliente > 0 ? 'text-[#B42318]' : 'text-[#027A48]'
                      }`}
                    >
                      {formatCOP(saldoCliente)}
                    </span>
                  </div>
                </div>

                {saldoCliente > 0 && (
                  <div
                    data-testid="alerta-saldo-cliente-eliminar"
                    role="alert"
                    className="rounded-xl bg-[#FFFAEB] border border-[#FEDF89] px-3.5 py-3 flex items-start gap-2.5 text-[#B54708] text-sm font-semibold leading-snug"
                  >
                    <AlertTriangle size={18} className="shrink-0 mt-0.5 text-[#B42318]" />
                    <span>
                      Este cliente aún tiene un saldo fiado de {formatCOP(saldoCliente)}. Si lo eliminas, se perderá el registro de su deuda.
                    </span>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClienteAEliminar(null)}
                  className="min-h-[38px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  data-testid="btn-confirmar-eliminar-cliente"
                  onClick={handleConfirmDeleteCliente}
                  className="min-h-[38px] px-4 py-2 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Trash2 size={15} />
                  <span>Sí, eliminar</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
