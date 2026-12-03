import React, { useEffect, useState } from 'react';
import { Building2, FileCheck, Printer, Shield, Users } from 'lucide-react';
import { Role, StoreConfig, User } from '../types';
import { formatDisplayName, validateStoreName } from '../utils/businessLogic';

interface ConfiguracionViewProps {
  storeConfig: StoreConfig;
  setStoreConfig: React.Dispatch<React.SetStateAction<StoreConfig>>;
  users: User[];
  setUsers: React.Dispatch<React.SetStateAction<User[]>>;
  onAddAudit: (action: string, entity: string, detail: string) => void;
  onToast: (type: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function ConfiguracionView({
  storeConfig,
  setStoreConfig,
  users,
  setUsers,
  onAddAudit,
  onToast,
}: ConfiguracionViewProps) {
  const [draft, setDraft] = useState<StoreConfig>(storeConfig);

  useEffect(() => {
    setDraft(storeConfig);
  }, [storeConfig]);

  const storeNameError = validateStoreName(draft.businessName);
  const hasChanges = JSON.stringify(draft) !== JSON.stringify(storeConfig);
  const canSave = !storeNameError && hasChanges;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (storeNameError || !hasChanges) return;
    const normalized: StoreConfig = {
      ...draft,
      businessName: draft.businessName.trim(),
    };
    setStoreConfig(normalized);
    onAddAudit(
      'Actualizar configuración',
      'Sistema',
      `Nombre de papelería actualizado a "${normalized.businessName}"`
    );
    onToast('success', 'Datos de la papelería actualizados');
  };

  const toggleUserActive = (userId: string) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, active: !u.active } : u))
    );
    onToast('info', 'Estado del usuario actualizado');
  };

  const changeUserRole = (userId: string, role: Role) => {
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
    onToast('success', `Rol actualizado a ${role}`);
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1200px] mx-auto space-y-6">
      <div>
        <p className="text-xs font-medium text-[#5B6770]">
          {formatDisplayName(storeConfig.businessName, 'Sin nombre')} / Configuración
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[#0A2540]">
          Configuración General y DIAN
        </h1>
      </div>

      {/* Current Store Name Reference */}
      <div className="bg-[#EAF1FF]/70 border border-[#DCE6FA] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Building2 size={16} className="text-[#1E5EFF] shrink-0" />
          <span className="text-[#5B6770]">Nombre actual de la papelería:</span>
          <strong
            data-testid="current-store-name-ref"
            className="text-sm font-bold text-[#0A2540]"
          >
            {formatDisplayName(storeConfig.businessName, 'Sin nombre')}
          </strong>
        </div>
        <span className="text-[11px] text-[#1E5EFF] font-medium">
          Se refleja en el logo, login, barra superior y facturas
        </span>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        {/* Datos de la papelería */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
            <Building2 size={16} className="text-[#1E5EFF]" />
            Datos de la papelería
          </h2>
          <div>
            <label
              htmlFor="store-business-name"
              className="block font-semibold text-[#1B1F24] mb-1"
            >
              Nombre de la papelería
            </label>
            <input
              id="store-business-name"
              type="text"
              value={draft.businessName}
              onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              placeholder="Ej. CandyFe Papelería"
              aria-invalid={Boolean(storeNameError)}
              aria-describedby="store-name-error"
              className={`w-full px-3 py-2 rounded-xl border bg-white text-[#1B1F24] focus:outline-none focus-visible:ring-2 ${
                storeNameError
                  ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                  : 'border-slate-200 focus:border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
              }`}
            />
            <p
              id="store-name-error"
              aria-live="polite"
              className={`text-[11px] mt-1 min-h-[16px] ${
                storeNameError ? 'text-[#F04438] font-medium' : 'text-[#5B6770]'
              }`}
            >
              {storeNameError || 'Mínimo 3 caracteres.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="store-nit" className="block font-semibold mb-1">
                NIT
              </label>
              <input
                id="store-nit"
                type="text"
                value={draft.nit}
                onChange={(e) => setDraft({ ...draft, nit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label htmlFor="store-regime" className="block font-semibold mb-1">
                Régimen
              </label>
              <input
                id="store-regime"
                type="text"
                value={draft.regime}
                onChange={(e) => setDraft({ ...draft, regime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>
          <div>
            <label htmlFor="store-address" className="block font-semibold mb-1">
              Dirección
            </label>
            <input
              id="store-address"
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="store-phone" className="block font-semibold mb-1">
                Teléfono
              </label>
              <input
                id="store-phone"
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label htmlFor="store-email" className="block font-semibold mb-1">
                Correo facturación
              </label>
              <input
                id="store-email"
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>
        </div>

        {/* Resolución DIAN y POS */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
            <FileCheck size={16} className="text-[#1E5EFF]" />
            Resolución DIAN y Certificado Digital
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="store-dian-res" className="block font-semibold mb-1">
                N° Resolución DIAN
              </label>
              <input
                id="store-dian-res"
                type="text"
                value={draft.dianResolution}
                onChange={(e) => setDraft({ ...draft, dianResolution: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label htmlFor="store-dian-prefix" className="block font-semibold mb-1">
                Prefijo autorizado
              </label>
              <input
                id="store-dian-prefix"
                type="text"
                value={draft.dianPrefix}
                onChange={(e) => setDraft({ ...draft, dianPrefix: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
          </div>
          <div>
            <label htmlFor="store-cert-owner" className="block font-semibold mb-1">
              Certificado digital
            </label>
            <input
              id="store-cert-owner"
              type="text"
              value={draft.certificateOwner}
              onChange={(e) => setDraft({ ...draft, certificateOwner: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>

          <h3 className="text-sm font-bold text-[#0A2540] pt-2 flex items-center gap-2">
            <Printer size={16} className="text-[#1E5EFF]" />
            Preferencias POS y Alertas
          </h3>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="posWidth"
                checked={draft.posWidth === '80mm'}
                onChange={() => setDraft({ ...draft, posWidth: '80mm' })}
                className="accent-[#1E5EFF]"
              />
              <span>Tirilla POS 80 mm</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="posWidth"
                checked={draft.posWidth === '58mm'}
                onChange={() => setDraft({ ...draft, posWidth: '58mm' })}
                className="accent-[#1E5EFF]"
              />
              <span>Tirilla POS 58 mm</span>
            </label>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.lowStockEmailAlerts}
              onChange={(e) => setDraft({ ...draft, lowStockEmailAlerts: e.target.checked })}
              className="accent-[#1E5EFF]"
            />
            <span>Enviar alerta por correo simulado cuando haya stock mínimo ({draft.alertEmail})</span>
          </label>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={!canSave}
              className="px-5 py-2.5 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold transition-colors"
            >
              Guardar cambios
            </button>
          </div>
        </div>
      </form>

      {/* Users & Roles Management */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Users size={17} className="text-[#1E5EFF]" />
          <h2 className="text-sm font-bold text-[#0A2540]">Usuarios y Roles</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F7F9FC] border-b border-slate-200 text-[#5B6770]">
                <th className="py-3 px-4">Usuario</th>
                <th className="py-3 px-4">Correo</th>
                <th className="py-3 px-4">Rol</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 font-semibold text-[#1B1F24] flex items-center gap-2.5">
                    <img src={u.avatar} alt={u.name} className="w-7 h-7 rounded-full object-cover" />
                    <span>{u.name}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#5B6770]">{u.email}</td>
                  <td className="py-3 px-4">
                    <select
                      aria-label={`Rol de ${u.name}`}
                      value={u.role}
                      onChange={(e) => changeUserRole(u.id, e.target.value as Role)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-medium"
                    >
                      <option value="Administrador">Administrador</option>
                      <option value="Cajero">Cajero</option>
                      <option value="Vendedor">Vendedor</option>
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${
                        u.active
                          ? 'bg-[#ECFDF3] text-[#027A48]'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Shield size={11} />
                      {u.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u.id)}
                      className="px-3 py-1 rounded-lg border border-slate-200 font-semibold text-[#0A2540] hover:bg-slate-50"
                    >
                      {u.active ? 'Desactivar' : 'Activar'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
