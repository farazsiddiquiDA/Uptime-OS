import { useState } from 'react';
import { AlertCircle, CheckCircle2, Plus, Shield } from 'lucide-react';
import type { AppUser, Category, SupplierProfile, TransactionItem } from '../types/uptime';
import { useLanguage } from '../lib/i18nContext';

interface AdminDashboardProps {
  users: AppUser[];
  suppliers: SupplierProfile[];
  requests: any[];
  transactions: TransactionItem[];
  categories: Category[];
  auditLogs: any[];
  onToggleUserStatus: (userId: number, status: 'active' | 'suspended') => Promise<void>;
  onVerifySupplier: (
    supplierId: number,
    isVerified: boolean,
    isReported: boolean,
  ) => Promise<void>;
  onCreateCategory: (name: string, description: string) => Promise<void>;
}

export function AdminDashboard({
  users,
  suppliers,
  requests,
  transactions,
  categories,
  auditLogs,
  onToggleUserStatus,
  onVerifySupplier,
  onCreateCategory,
}: AdminDashboardProps) {
  const { t, tStatus } = useLanguage();
  const [tab, setTab] = useState<'accounts' | 'activity' | 'categories' | 'audits'>('accounts');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {(['accounts', 'activity', 'categories', 'audits'] as const).map((tabKey) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setTab(tabKey)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === tabKey ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {tabKey === 'accounts'
                ? t('admin.tabAccounts')
                : tabKey === 'activity'
                ? t('admin.tabActivity')
                : tabKey === 'categories'
                ? t('admin.tabCategories')
                : t('admin.tabAudits')}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Shield className="h-4 w-4 text-slate-700" />
          <span>{t('admin.rbacLabel')}</span>
        </div>
      </div>

      {tab === 'accounts' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {t('admin.suppliersTitle', { count: suppliers.length })}
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {suppliers.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{s.businessName}</span>
                      {s.isVerified ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {t('admin.verified')}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">{t('admin.pendingVerify')}</span>
                      )}
                      {s.isReported && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <AlertCircle className="h-3.5 w-3.5" /> {t('admin.reported')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {s.businessType} · {s.city}
                      {s.reportReason ? ` · ${t('admin.reportPrefix')} ${s.reportReason}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onVerifySupplier(s.id, !s.isVerified, false)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      {s.isVerified ? t('admin.revokeVerify') : t('admin.verifySupplier')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {t('admin.usersTitle', { count: users.length })}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">{t('admin.colUser')}</th>
                    <th className="px-4 py-3">{t('admin.colRole')}</th>
                    <th className="px-4 py-3">{t('admin.colStatus')}</th>
                    <th className="px-4 py-3 text-right">{t('admin.colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{u.displayName || u.email}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {tStatus(u.role)}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                        {tStatus(u.status)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleUserStatus(
                                u.id,
                                u.status === 'suspended' ? 'active' : 'suspended',
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {u.status === 'suspended' ? t('admin.reactivate') : t('admin.suspend')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">
              {t('admin.requestsTitle', { count: requests.length })}
            </h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {requests.map((r: any) => {
                const reqObj = r.request ?? r;
                return (
                  <div key={reqObj.id} className="flex items-center justify-between py-2.5">
                    <span className="font-mono font-semibold text-slate-800">
                      {reqObj.requestCode}
                    </span>
                    <span className="text-slate-600">{tStatus(String(reqObj.status))}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">
              {t('admin.transactionsTitle', { count: transactions.length })}
            </h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {transactions.map((txn) => (
                <div key={txn.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-mono font-semibold text-slate-800">
                      {txn.transactionCode}
                    </span>
                    <p className="text-slate-600">{txn.partSummary}</p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    INR {txn.totalPrice.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">
              {t('admin.categoriesTitle', { count: categories.length })}
            </h3>
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              {categories.map((c) => (
                <div key={c.id} className="py-2.5">
                  <p className="font-semibold text-slate-900">{c.name}</p>
                  <p className="text-xs text-slate-500">{c.description}</p>
                </div>
              ))}
            </div>
          </div>

          <form
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!catName.trim()) return;
              await onCreateCategory(catName.trim(), catDesc.trim());
              setCatName('');
              setCatDesc('');
            }}
          >
            <h3 className="text-base font-bold text-slate-900">{t('admin.addCategoryTitle')}</h3>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={t('admin.catNamePh')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder={t('admin.catDescPh')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('admin.createCategory')}
            </button>
          </form>
        </div>
      )}

      {tab === 'audits' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-bold text-slate-900">{t('admin.auditsTitle')}</h3>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {auditLogs.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-mono font-semibold text-slate-900">{a.action}</span>
                  <span className="ml-2 text-slate-500">
                    {a.entityType} #{a.entityId ?? '—'} · {t('admin.actorPrefix')}{' '}
                    {a.actorRole ? tStatus(a.actorRole) : 'system'}
                  </span>
                </div>
                <span className="font-mono text-slate-400 tabular-nums">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
