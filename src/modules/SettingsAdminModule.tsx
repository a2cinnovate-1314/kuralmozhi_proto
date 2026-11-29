import { useRef, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Bell,
  Database,
  Download,
  Upload,
  RotateCcw,
  Plus,
  Check,
  Server,
} from 'lucide-react';
import { ALL_MODULE_KEYS, MODULE_METADATA } from '../data/businessPresets';
import { formatINR, getDateOffsetISO } from '../engine/calculations';
import { useActiveSnapshot, useAppStore } from '../store/useAppStore';
import type { LanguageCode, StaffRole } from '../types/business';
import {
  ConfirmDialog,
  GlassCard,
  InputField,
  Modal,
  PastelBadge,
  PrimaryButton,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

export function SettingsAdminModule() {
  const snapshot = useActiveSnapshot();
  const {
    updateProfile,
    toggleModule,
    addOrUpdateStaff,
    addReminder,
    updateReminderStatus,
    resetActiveDemo,
    exportBackupJson,
    importBackupJson,
    testVoice,
    pushToast,
    liveForm,
    setSubTab,
    setOpenForm,
    updateReminderDraft,
  } = useAppStore();

  const tab = liveForm.subTabs.settings;
  const setTab = (next: 'profile' | 'staff' | 'reminders' | 'security') =>
    setSubTab('settings', next);
  const [resetConfirm, setResetConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Staff modal
  const [localStaffModal, setLocalStaffModal] = useState(false);
  const staffModal = localStaffModal || liveForm.activeForm === 'new_staff';
  const setStaffModal = (open: boolean) => {
    setLocalStaffModal(open);
    if (!open) setOpenForm(null);
  };
  const [stName, setStName] = useState('');
  const [stRole, setStRole] = useState<StaffRole>('Cashier');
  const [stPhone, setStPhone] = useState('');

  // Reminder modal
  const [localRemModal, setLocalRemModal] = useState(false);
  const remModal = localRemModal || liveForm.activeForm === 'new_reminder';
  const setRemModal = (open: boolean) => {
    setLocalRemModal(open);
    if (!open) setOpenForm(null);
  };
  const remTitle = liveForm.reminderDraft.title;
  const setRemTitle = (val: string) => updateReminderDraft({ title: val });
  const remDesc = liveForm.reminderDraft.description;
  const setRemDesc = (val: string) => updateReminderDraft({ description: val });
  const [remDue, setRemDue] = useState(getDateOffsetISO(1));
  const [remRecurring, setRemRecurring] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');

  // Security PIN unlock demo
  const [pinVerified, setPinVerified] = useState(false);
  const [pinInput, setPinInput] = useState('');

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stName.trim()) return;
    await addOrUpdateStaff({
      name: stName.trim(),
      role: stRole,
      phone: stPhone.trim() || '98400 00000',
      active: true,
      permissions:
        stRole === 'Owner' || stRole === 'Manager'
          ? ['all']
          : ['sales_billing', 'customers', 'expenses'],
    });
    setStaffModal(false);
    setStName('');
    setStPhone('');
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    await addReminder({
      type: 'custom',
      title: remTitle.trim(),
      description: remDesc.trim(),
      dueDate: remDue,
      recurring: remRecurring,
      status: 'active',
      severity: 'info',
    });
    setRemModal(false);
    setRemTitle('');
    setRemDesc('');
  };

  const handleExport = async () => {
    const json = await exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kuralmozhi_backup_${getDateOffsetISO(0)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Backup Downloaded', tone: 'success' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
    } catch (err) {
      pushToast({
        title: 'Restore Failed',
        description: err instanceof Error ? err.message : 'Invalid JSON file',
        tone: 'error',
      });
    }
  };

  const needsPin = snapshot.profile.securitySettings.requirePinForSettings && !pinVerified;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Settings, Staff, Reminders & Security"
        subtitle="Configure business profile, optional modules, voice preferences, team & backups"
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'profile', label: 'Business & Modules' },
          { id: 'staff', label: `Staff (${snapshot.staff.length})` },
          { id: 'reminders', label: `Alerts & Reminders (${snapshot.reminders.length})` },
          { id: 'security', label: 'Security, Audit & Backup' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 rounded-2xl text-xs font-semibold cursor-pointer ${
              tab === t.id ? 'bg-[#961F35] text-white' : 'bg-white/80 text-[#6F554E]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {needsPin ? (
        <GlassCard className="max-w-md space-y-3">
          <h3 className="font-display text-lg font-bold">Settings PIN Lock</h3>
          <p className="text-xs text-[#6F554E]">
            Enter your security PIN to modify settings (Demo default: {snapshot.profile.securitySettings.demoPin}).
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="PIN"
              className="rounded-xl border border-[#B74732]/20 bg-white px-3 py-2 text-sm"
            />
            <PrimaryButton
              variant="burgundy"
              onClick={() => {
                if (pinInput === snapshot.profile.securitySettings.demoPin) {
                  setPinVerified(true);
                } else {
                  pushToast({ title: 'Incorrect PIN', tone: 'error' });
                }
              }}
            >
              Unlock
            </PrimaryButton>
          </div>
        </GlassCard>
      ) : (
        <>
          {tab === 'profile' && (
            <div className="space-y-5">
              <GlassCard className="space-y-4">
                <h3 className="font-display text-lg font-bold">Business Profile & Voice</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <InputField
                    label="Business Name"
                    value={snapshot.profile.name}
                    onChange={(e) => void updateProfile({ name: e.target.value })}
                  />
                  <InputField
                    label="Owner Name"
                    value={snapshot.profile.ownerName}
                    onChange={(e) => void updateProfile({ ownerName: e.target.value })}
                  />
                  <SelectField
                    label="Preferred Language"
                    value={snapshot.profile.preferredLanguage}
                    onChange={(e) =>
                      void updateProfile({ preferredLanguage: e.target.value as LanguageCode })
                    }
                  >
                    <option value="tanglish">Tanglish</option>
                    <option value="ta">Tamil (தமிழ்)</option>
                    <option value="en">English</option>
                  </SelectField>
                  <InputField
                    label="Invoice Prefix"
                    value={snapshot.profile.invoicePrefix}
                    onChange={(e) => void updateProfile({ invoicePrefix: e.target.value })}
                  />
                  <InputField
                    label="Financial Year"
                    value={snapshot.profile.financialYear}
                    onChange={(e) => void updateProfile({ financialYear: e.target.value })}
                  />
                  <InputField
                    label="GSTIN"
                    value={snapshot.profile.gstin ?? ''}
                    onChange={(e) => void updateProfile({ gstin: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#B74732]/12">
                  <div className="flex items-center gap-4 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={snapshot.profile.gstRegistered}
                        onChange={(e) => void updateProfile({ gstRegistered: e.target.checked })}
                        className="accent-[#961F35]"
                      />
                      GST Registered
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-semibold">
                      <span>Speech Rate ({snapshot.profile.voiceSettings.rate}x)</span>
                      <input
                        type="range"
                        min="0.7"
                        max="1.3"
                        step="0.05"
                        value={snapshot.profile.voiceSettings.rate}
                        onChange={(e) =>
                          void updateProfile({
                            voiceSettings: {
                              ...snapshot.profile.voiceSettings,
                              rate: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </label>
                  </div>
                  <PrimaryButton size="sm" variant="soft" onClick={testVoice}>
                    Test Voice Output
                  </PrimaryButton>
                </div>
              </GlassCard>

              <GlassCard className="space-y-3">
                <h3 className="font-display text-lg font-bold">
                  Universal Module Configuration (22 Modules)
                </h3>
                <p className="text-xs text-[#6F554E]">
                  Enable or disable optional modules to tailor KuralMozhi to your business type.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {ALL_MODULE_KEYS.map((mk) => {
                    const meta = MODULE_METADATA[mk];
                    const enabled = snapshot.profile.enabledModules[mk];
                    return (
                      <label
                        key={mk}
                        className={`flex items-start gap-2.5 p-3 rounded-2xl border cursor-pointer transition-colors ${
                          enabled
                            ? 'bg-[#E4F5E9]/65 border-[#1D6B42]/25'
                            : 'bg-white/60 border-[#B74732]/10 opacity-75'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={meta.alwaysOn}
                          checked={enabled}
                          onChange={(e) => void toggleModule(mk, e.target.checked)}
                          className="accent-[#961F35] mt-0.5"
                        />
                        <div className="text-xs">
                          <p className="font-bold text-[#2C1814]">{meta.label}</p>
                          <p className="text-[#6F554E]">{meta.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </GlassCard>
            </div>
          )}

          {tab === 'staff' && (
            <GlassCard className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  <Users className="w-5 h-5 text-[#961F35]" /> Staff Directory & Sales Performance
                </div>
                <PrimaryButton size="sm" variant="burgundy" onClick={() => setStaffModal(true)}>
                  <Plus className="w-4 h-4" /> Add Staff
                </PrimaryButton>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#6F554E] border-b border-[#B74732]/15">
                    <th className="py-2">Name</th>
                    <th className="py-2">Role</th>
                    <th className="py-2">Phone</th>
                    <th className="py-2">Permissions</th>
                    <th className="py-2 text-right">Bills</th>
                    <th className="py-2 text-right">Staff Sales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B74732]/10">
                  {snapshot.staff.map((st) => {
                    const bills = snapshot.sales.filter(
                      (s) => s.staffId === st.id && s.status !== 'cancelled',
                    );
                    const total = bills.reduce((a, b) => a + b.grandTotal, 0);
                    return (
                      <tr key={st.id}>
                        <td className="py-2.5 font-semibold">{st.name}</td>
                        <td className="py-2.5">
                          <PastelBadge tone="lavender">{st.role}</PastelBadge>
                        </td>
                        <td className="py-2.5 text-xs">{st.phone}</td>
                        <td className="py-2.5 text-xs text-[#6F554E]">
                          {st.permissions.join(', ')}
                        </td>
                        <td className="py-2.5 text-right">{bills.length}</td>
                        <td className="py-2.5 text-right font-bold text-[#961F35]">
                          {formatINR(total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </GlassCard>
          )}

          {tab === 'reminders' && (
            <GlassCard className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-lg font-bold">
                  <Bell className="w-5 h-5 text-[#961F35]" /> Alerts & Reminders
                </div>
                <PrimaryButton size="sm" variant="burgundy" onClick={() => setRemModal(true)}>
                  <Plus className="w-4 h-4" /> Custom Reminder
                </PrimaryButton>
              </div>
              <div className="space-y-2.5">
                {snapshot.reminders.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FFF8F2] border border-[#B74732]/12"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{r.title}</span>
                        <PastelBadge tone={r.status === 'done' ? 'mint' : 'peach'}>
                          {r.status}
                        </PastelBadge>
                        {r.recurring && r.recurring !== 'none' && (
                          <PastelBadge tone="blue">{r.recurring}</PastelBadge>
                        )}
                      </div>
                      <p className="text-xs text-[#6F554E] mt-0.5">
                        {r.description} · Due {r.dueDate}
                      </p>
                    </div>
                    {r.status !== 'done' && (
                      <PrimaryButton
                        size="sm"
                        variant="soft"
                        onClick={() => void updateReminderStatus(r.id, 'done')}
                      >
                        <Check className="w-3.5 h-3.5" /> Mark Done
                      </PrimaryButton>
                    )}
                  </div>
                ))}
              </div>
            </GlassCard>
          )}

          {tab === 'security' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <GlassCard className="space-y-3">
                  <div className="flex items-center gap-2 font-display text-lg font-bold">
                    <ShieldCheck className="w-5 h-5 text-[#961F35]" /> Security & Controls
                  </div>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={snapshot.profile.securitySettings.requireConfirmationForFinance}
                      onChange={(e) =>
                        void updateProfile({
                          securitySettings: {
                            ...snapshot.profile.securitySettings,
                            requireConfirmationForFinance: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#961F35]"
                    />
                    Require explicit confirmation for voice financial operations
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={snapshot.profile.securitySettings.requirePinForSettings}
                      onChange={(e) =>
                        void updateProfile({
                          securitySettings: {
                            ...snapshot.profile.securitySettings,
                            requirePinForSettings: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#961F35]"
                    />
                    Require PIN lock for Settings (Demo PIN: {snapshot.profile.securitySettings.demoPin})
                  </label>
                  <div className="p-3 rounded-2xl bg-[#DCEEFF]/60 text-xs text-[#1E5A96] flex items-start gap-2">
                    <Server className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Backend Architecture Ready:</strong> Currently using{' '}
                      <code>DemoRepository</code> (IndexedDB via Dexie.js) with strict per-business
                      isolation. Prepared <code>ApiRepository</code> for Python FastAPI + PostgreSQL
                      REST & WebSocket integration.
                    </span>
                  </div>
                </GlassCard>

                <GlassCard className="space-y-3">
                  <div className="flex items-center gap-2 font-display text-lg font-bold">
                    <Database className="w-5 h-5 text-[#961F35]" /> Backup, Restore & Demo Reset
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <PrimaryButton size="sm" variant="soft" onClick={() => void handleExport()}>
                      <Download className="w-4 h-4" /> Export JSON Backup
                    </PrimaryButton>
                    <PrimaryButton
                      size="sm"
                      variant="outline"
                      onClick={() => fileRef.current?.click()}
                    >
                      <Upload className="w-4 h-4" /> Restore Backup
                    </PrimaryButton>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={(e) => void handleImportFile(e)}
                    />
                    <PrimaryButton
                      size="sm"
                      variant="danger"
                      onClick={() => setResetConfirm(true)}
                    >
                      <RotateCcw className="w-4 h-4" /> Reset Demo Data
                    </PrimaryButton>
                  </div>
                </GlassCard>
              </div>

              <GlassCard>
                <h3 className="font-display text-lg font-bold mb-3">Audit Logs</h3>
                <div className="space-y-2 max-h-64 overflow-y-auto km-scrollbar">
                  {snapshot.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FFF8F2] text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#961F35]">{log.action}</span>
                        <span className="text-[#6F554E] ml-2">{log.details}</span>
                      </div>
                      <PastelBadge tone={log.channel === 'voice' ? 'lavender' : 'peach'}>
                        {log.channel.toUpperCase()} · {log.timestamp.slice(0, 16).replace('T', ' ')}
                      </PastelBadge>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </div>
          )}
        </>
      )}

      {/* Add Staff Modal */}
      <Modal open={staffModal} onClose={() => setStaffModal(false)} title="Add Staff Member">
        <form onSubmit={(e) => void handleSaveStaff(e)} className="space-y-3.5">
          <InputField label="Name *" required value={stName} onChange={(e) => setStName(e.target.value)} />
          <SelectField label="Role" value={stRole} onChange={(e) => setStRole(e.target.value as StaffRole)}>
            <option value="Manager">Manager</option>
            <option value="Cashier">Cashier</option>
            <option value="Accountant">Accountant</option>
            <option value="Staff">Staff</option>
          </SelectField>
          <InputField label="Phone" value={stPhone} onChange={(e) => setStPhone(e.target.value)} />
          <div className="flex justify-end gap-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setStaffModal(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save Staff
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Add Reminder Modal */}
      <Modal open={remModal} onClose={() => setRemModal(false)} title="Create Reminder">
        <form onSubmit={(e) => void handleAddReminder(e)} className="space-y-3.5">
          <InputField label="Title *" required value={remTitle} onChange={(e) => setRemTitle(e.target.value)} />
          <InputField label="Notes" value={remDesc} onChange={(e) => setRemDesc(e.target.value)} />
          <InputField label="Due Date" type="date" value={remDue} onChange={(e) => setRemDue(e.target.value)} />
          <SelectField label="Recurrence" value={remRecurring} onChange={(e) => setRemRecurring(e.target.value as typeof remRecurring)}>
            <option value="none">One-time</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </SelectField>
          <div className="flex justify-end gap-2">
            <PrimaryButton type="button" variant="outline" onClick={() => setRemModal(false)}>
              Cancel
            </PrimaryButton>
            <PrimaryButton type="submit" variant="burgundy">
              Save Reminder
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={resetConfirm}
        title="Reset Active Demo Business Data?"
        message={`This will restore "${snapshot.profile.name}" to its initial sample dataset and clear any edits made in this demo workspace.`}
        confirmLabel="Yes, Reset Demo Data"
        tone="danger"
        onConfirm={() => {
          void resetActiveDemo();
          setResetConfirm(false);
        }}
        onCancel={() => setResetConfirm(false)}
      />
    </div>
  );
}
