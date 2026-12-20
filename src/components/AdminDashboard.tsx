import { useState } from 'react';
import { AlertCircle, CheckCircle2, Plus, Shield } from 'lucide-react';
import type { AppUser, Category, SupplierProfile, TransactionItem } from '../types/uptime';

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
  const [tab, setTab] = useState<'accounts' | 'activity' | 'categories' | 'audits'>('accounts');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {(['accounts', 'activity', 'categories', 'audits'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                tab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t === 'accounts'
                ? 'Users & Suppliers'
                : t === 'activity'
                ? 'Requests & Transactions'
                : t === 'categories'
                ? 'Categories'
                : 'Audit Logs'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Shield className="h-4 w-4 text-slate-700" />
          <span>Role-based Server Access Control Active</span>
        </div>
      </div>

      {tab === 'accounts' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                Supplier Verification & Reported Accounts ({suppliers.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {suppliers.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{s.businessName}</span>
                      {s.isVerified ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Pending verification</span>
                      )}
                      {s.isReported && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <AlertCircle className="h-3.5 w-3.5" /> Reported
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {s.businessType} · {s.city}
                      {s.reportReason ? ` · Report: ${s.reportReason}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onVerifySupplier(s.id, !s.isVerified, false)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {s.isVerified ? 'Revoke Verify' : 'Verify Supplier'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                Registered Platform Users ({users.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{u.displayName || u.email}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium capitalize text-slate-700">
                        {u.role}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold capitalize text-slate-700">
                        {u.status}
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
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {u.status === 'suspended' ? 'Reactivate' : 'Suspend'}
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
              Platform Requests ({requests.length})
            </h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {requests.map((r: any) => {
                const reqObj = r.request ?? r;
                return (
                  <div key={reqObj.id} className="flex items-center justify-between py-2.5">
                    <span className="font-mono font-semibold text-slate-800">
                      {reqObj.requestCode}
                    </span>
                    <span className="capitalize text-slate-600">
                      {String(reqObj.status).replace(/_/g, ' ')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">
              Retained Transactions ({transactions.length})
            </h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-mono font-semibold text-slate-800">
                      {t.transactionCode}
                    </span>
                    <p className="text-slate-600">{t.partSummary}</p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    INR {t.totalPrice.toLocaleString()}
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
              Spare-Part Categories ({categories.length})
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
            <h3 className="text-base font-bold text-slate-900">Add Category</h3>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category Name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Typical parts included"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Category
            </button>
          </form>
        </div>
      )}

      {tab === 'audits' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-bold text-slate-900">Audit Events</h3>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {auditLogs.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-mono font-semibold text-slate-900">{a.action}</span>
                  <span className="ml-2 text-slate-500">
                    {a.entityType} #{a.entityId ?? '—'} · Actor: {a.actorRole ?? 'system'}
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
