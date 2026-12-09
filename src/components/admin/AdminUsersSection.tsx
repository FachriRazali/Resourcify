import React, { useState } from 'react';
import { Download, Search, Settings2, X } from 'lucide-react';
import {
  RedemptionRecord,
  RedemptionStatus,
  ResidentUser,
  UserRole,
} from '../../types/resourcify';
import { downloadCsv } from '../../utils/csvExport';

type RoleFilter = 'All' | UserRole;
type VoucherFilter = 'All' | RedemptionStatus;

interface AdminUserUpdatePayload {
  full_name: string;
  phone: string;
  address: string;
  ecocoin_balance: number;
  total_waste_kg: number;
  ecocoins_earned_all_time: number;
}

interface AdminUsersSectionProps {
  currentUserId: string;
  users: ResidentUser[];
  redemptions: RedemptionRecord[];
  onUpdateUserRole: (userId: string, role: UserRole) => Promise<void>;
  onUpdateUser: (
    userId: string,
    payload: AdminUserUpdatePayload
  ) => Promise<void>;
  onMarkRedemptionFulfilled: (redemptionId: string) => Promise<void>;
  onFeedback: (message: string) => void;
}

function getRoleBadgeStyle(role: UserRole): string {
  if (role === 'resident') {
    return 'bg-[#4CAF50]/12 text-[#2E7D32] border-[#4CAF50]/25';
  }
  if (role === 'collector') {
    return 'bg-[#F1F3F5] text-[#4B5563] border-[#D1D5DB]';
  }
  return 'bg-[#212121] text-[#FFFFFF] border-[#212121]';
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function AdminUsersSection({
  currentUserId,
  users,
  redemptions,
  onUpdateUserRole,
  onUpdateUser,
  onMarkRedemptionFulfilled,
  onFeedback,
}: AdminUsersSectionProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('All');
  const [userSearch, setUserSearch] = useState('');

  const [voucherFilter, setVoucherFilter] = useState<VoucherFilter>('All');
  const [voucherSearch, setVoucherSearch] = useState('');

  // Manage User Modal State
  const [editingUser, setEditingUser] = useState<ResidentUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [ecocoinBalance, setEcocoinBalance] = useState('0');
  const [totalWasteKg, setTotalWasteKg] = useState('0');
  const [earnedAllTime, setEarnedAllTime] = useState('0');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingUser, setIsSavingUser] = useState(false);

  const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

  const roleCounts: Record<RoleFilter, number> = {
    All: users.length,
    resident: users.filter((u) => u.role === 'resident').length,
    collector: users.filter((u) => u.role === 'collector').length,
    admin: users.filter((u) => u.role === 'admin').length,
  };

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'All' && u.role !== roleFilter) return false;
    if (!userSearch.trim()) return true;
    const q = userSearch.trim().toLowerCase();
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      u.address.toLowerCase().includes(q)
    );
  });

  const voucherCounts: Record<VoucherFilter, number> = {
    All: redemptions.length,
    'Ready for pickup': redemptions.filter(
      (r) => r.status === 'Ready for pickup'
    ).length,
    Redeemed: redemptions.filter((r) => r.status === 'Redeemed').length,
  };

  const filteredRedemptions = redemptions.filter((r) => {
    if (voucherFilter !== 'All' && r.status !== voucherFilter) return false;
    if (!voucherSearch.trim()) return true;
    const resident = userMap[r.resident_id];
    const q = voucherSearch.trim().toLowerCase();
    return (
      r.voucher_code.toLowerCase().includes(q) ||
      r.reward_name.toLowerCase().includes(q) ||
      r.partner_name.toLowerCase().includes(q) ||
      (resident?.full_name.toLowerCase().includes(q) ?? false)
    );
  });

  const openManageModal = (user: ResidentUser) => {
    setEditingUser(user);
    setFullName(user.full_name);
    setPhone(user.phone);
    setAddress(user.address);
    setEcocoinBalance(String(user.ecocoin_balance));
    setTotalWasteKg(String(user.total_waste_kg));
    setEarnedAllTime(String(user.ecocoins_earned_all_time));
    setFormError(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFormError(null);

    if (!fullName.trim()) {
      setFormError('Full name is required.');
      return;
    }

    const parsedBalance = Number.parseInt(ecocoinBalance, 10);
    const parsedWaste = Number.parseFloat(totalWasteKg);
    const parsedEarned = Number.parseInt(earnedAllTime, 10);

    if (!Number.isFinite(parsedBalance) || parsedBalance < 0) {
      setFormError('EcoCoin balance cannot be negative.');
      return;
    }
    if (!Number.isFinite(parsedWaste) || parsedWaste < 0) {
      setFormError('Total recycled weight cannot be negative.');
      return;
    }
    if (!Number.isFinite(parsedEarned) || parsedEarned < 0) {
      setFormError('All-time earned EcoCoins cannot be negative.');
      return;
    }

    setIsSavingUser(true);
    try {
      await onUpdateUser(editingUser.id, {
        full_name: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        ecocoin_balance: parsedBalance,
        total_waste_kg: parsedWaste,
        ecocoins_earned_all_time: parsedEarned,
      });
      onFeedback(`Updated account profile and balance for ${fullName.trim()}.`);
      setEditingUser(null);
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleExportUsersCsv = () => {
    const headers = [
      'User ID',
      'Full Name',
      'Email',
      'Phone',
      'Role',
      'EcoCoin Balance',
      'Total Recycled (kg)',
      'EcoCoins Earned All Time',
      'Address',
    ];
    const rows = filteredUsers.map((u) => [
      u.id,
      u.full_name,
      u.email,
      u.phone,
      u.role,
      u.ecocoin_balance,
      u.total_waste_kg,
      u.ecocoins_earned_all_time,
      u.address,
    ]);
    downloadCsv('resourcify-users.csv', headers, rows);
    onFeedback(`Exported ${filteredUsers.length} user accounts to CSV.`);
  };

  const handleExportVouchersCsv = () => {
    const headers = [
      'Voucher Code',
      'Reward Item',
      'Partner Grocer',
      'Resident Name',
      'Resident Email',
      'EcoCoins Spent',
      'Status',
      'Redeemed At',
    ];
    const rows = filteredRedemptions.map((r) => {
      const resident = userMap[r.resident_id];
      return [
        r.voucher_code,
        r.reward_name,
        r.partner_name,
        resident?.full_name ?? 'Resident',
        resident?.email ?? '',
        r.ecocoins_spent,
        r.status,
        r.redeemed_at,
      ];
    });
    downloadCsv('resourcify-vouchers.csv', headers, rows);
    onFeedback(
      `Exported ${filteredRedemptions.length} grocer vouchers to CSV.`
    );
  };

  return (
    <>
      <div className="space-y-8">
        {/* User Role & Balance Management */}
        <section
          aria-labelledby="user-roles-heading"
          className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden"
        >
          <div className="px-6 sm:px-8 py-6 border-b border-[#E5E7EB] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2
                  id="user-roles-heading"
                  className="text-[18px] font-semibold text-[#212121] tracking-tight"
                >
                  User Roles & Balances
                </h2>
                <p className="text-[13px] text-[#616161] mt-0.5">
                  Assign Resident, Collector, or Admin permissions and adjust household ledger balances
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportUsersCsv}
                disabled={filteredUsers.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#212121] bg-[#FFFFFF] hover:bg-[#F8F9FA] disabled:opacity-50 border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export Users CSV
              </button>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
              <div
                role="tablist"
                aria-label="Filter users by role"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg self-start"
              >
                {(
                  [
                    { key: 'All', label: 'All' },
                    { key: 'resident', label: 'Residents' },
                    { key: 'collector', label: 'Collectors' },
                    { key: 'admin', label: 'Admins' },
                  ] as { key: RoleFilter; label: string }[]
                ).map((tab) => {
                  const active = roleFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setRoleFilter(tab.key)}
                      className={`px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                        active
                          ? 'bg-[#FFFFFF] text-[#212121] border border-[#E5E7EB]'
                          : 'text-[#616161] hover:text-[#212121] border border-transparent'
                      }`}
                    >
                      {tab.label} ({roleCounts[tab.key]})
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, email, or street..."
                  aria-label="Search user accounts"
                  className="w-full lg:w-64 pl-9 pr-3 py-1.5 text-[13px] text-[#212121] bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2E7D32] focus:bg-[#FFFFFF]"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[12px] font-medium text-[#616161] bg-[#F8F9FA]">
                  <th className="py-3 px-6 sm:px-8">User Name</th>
                  <th className="py-3 px-4">Email & Phone</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 text-right">Recycled</th>
                  <th className="py-3 px-4 text-right">EcoCoin Balance</th>
                  <th className="py-3 px-6 sm:px-8 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] text-[14px]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 px-6 text-center text-[14px] text-[#616161]"
                    >
                      No accounts match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isSelfAdmin = user.id === currentUserId;
                    const roleLabel =
                      user.role.charAt(0).toUpperCase() + user.role.slice(1);
                    return (
                      <tr key={user.id} className="hover:bg-[#F8F9FA]/60">
                        <td className="py-4 px-6 sm:px-8">
                          <p className="font-semibold text-[#212121]">
                            {user.full_name}
                          </p>
                          <p className="text-[12px] text-[#616161] mt-0.5 truncate max-w-[240px]">
                            {user.address.split('\n')[0]}
                          </p>
                        </td>
                        <td className="py-4 px-4 text-[13px] text-[#616161]">
                          <p className="text-[#212121]">{user.email}</p>
                          {user.phone && (
                            <p className="text-[12px] text-[#616161] mt-0.5 tabular-nums">
                              {user.phone}
                            </p>
                          )}
                        </td>
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium border whitespace-nowrap ${getRoleBadgeStyle(
                                user.role
                              )}`}
                            >
                              {roleLabel}
                            </span>
                            <select
                              aria-label={`Change role for ${user.full_name}`}
                              disabled={isSelfAdmin}
                              value={user.role}
                              onChange={(e) => {
                                const nextRole = e.target.value as UserRole;
                                void onUpdateUserRole(user.id, nextRole).then(
                                  () => {
                                    onFeedback(
                                      `Updated ${user.full_name}'s role to ${
                                        nextRole.charAt(0).toUpperCase() +
                                        nextRole.slice(1)
                                      }.`
                                    );
                                  }
                                );
                              }}
                              className="px-2 py-1 text-[12px] text-[#212121] bg-[#FFFFFF] border border-[#E5E7EB] rounded-md focus:outline-none focus:border-[#2E7D32] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <option value="resident">Resident</option>
                              <option value="collector">Collector</option>
                              <option value="admin">Admin</option>
                            </select>
                          </div>
                        </td>
                        <td className="py-4 px-4 text-right text-[13px] text-[#616161] tabular-nums whitespace-nowrap">
                          {user.total_waste_kg} kg
                        </td>
                        <td className="py-4 px-4 text-right font-semibold text-[#212121] tabular-nums whitespace-nowrap">
                          {user.ecocoin_balance} EcoCoins
                        </td>
                        <td className="py-4 px-6 sm:px-8 text-right">
                          <button
                            type="button"
                            onClick={() => openManageModal(user)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#212121] bg-[#FFFFFF] hover:bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Manage
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Partner Voucher Redemptions */}
        <section
          aria-labelledby="partner-redemptions-heading"
          className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden"
        >
          <div className="px-6 sm:px-8 py-6 border-b border-[#E5E7EB] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2
                  id="partner-redemptions-heading"
                  className="text-[18px] font-semibold text-[#212121] tracking-tight"
                >
                  Partner Grocer Vouchers
                </h2>
                <p className="text-[13px] text-[#616161] mt-0.5">
                  Verify and mark resident reward vouchers once collected at partner grocers
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportVouchersCsv}
                disabled={filteredRedemptions.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#212121] bg-[#FFFFFF] hover:bg-[#F8F9FA] disabled:opacity-50 border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export Vouchers CSV
              </button>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
              <div
                role="tablist"
                aria-label="Filter vouchers by fulfillment status"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg self-start"
              >
                {(['All', 'Ready for pickup', 'Redeemed'] as VoucherFilter[]).map(
                  (statusOpt) => {
                    const active = voucherFilter === statusOpt;
                    return (
                      <button
                        key={statusOpt}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setVoucherFilter(statusOpt)}
                        className={`px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                          active
                            ? 'bg-[#FFFFFF] text-[#212121] border border-[#E5E7EB]'
                            : 'text-[#616161] hover:text-[#212121] border border-transparent'
                        }`}
                      >
                        {statusOpt} ({voucherCounts[statusOpt]})
                      </button>
                    );
                  }
                )}
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={voucherSearch}
                  onChange={(e) => setVoucherSearch(e.target.value)}
                  placeholder="Search voucher code or resident..."
                  aria-label="Search grocer vouchers"
                  className="w-full lg:w-64 pl-9 pr-3 py-1.5 text-[13px] text-[#212121] bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2E7D32] focus:bg-[#FFFFFF]"
                />
              </div>
            </div>
          </div>

          {filteredRedemptions.length === 0 ? (
            <div className="px-8 py-12 text-center text-[14px] text-[#616161]">
              {redemptions.length === 0
                ? 'No reward vouchers have been redeemed yet.'
                : 'No vouchers match your current search or filter.'}
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E7EB]">
              {filteredRedemptions.map((item) => {
                const resident = userMap[item.resident_id];
                return (
                  <li
                    key={item.id}
                    className="px-6 sm:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8F9FA]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[#212121]">
                          {item.reward_name}
                        </span>
                        <span className="font-mono text-[12px] font-medium px-2 py-0.5 rounded bg-[#F8F9FA] border border-[#E5E7EB] text-[#212121] tabular-nums">
                          {item.voucher_code}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#616161] mt-1">
                        {resident?.full_name ?? 'Resident'} · {item.partner_name} ·{' '}
                        <span>{formatDateTime(item.redeemed_at)}</span> ·{' '}
                        <span className="tabular-nums">
                          -{item.ecocoins_spent} EcoCoins
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-[13px] font-medium whitespace-nowrap ${
                          item.status === 'Ready for pickup'
                            ? 'text-[#D97706]'
                            : 'text-[#2E7D32]'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.status === 'Ready for pickup' && (
                        <button
                          type="button"
                          onClick={() =>
                            void onMarkRedemptionFulfilled(item.id).then(() => {
                              onFeedback(
                                `Voucher ${item.voucher_code} marked as Redeemed.`
                              );
                            })
                          }
                          className="px-3.5 py-1.5 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Mark Redeemed
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Manage User Profile & Balance Modal */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-user-title"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setEditingUser(null)}
        >
          <div
            className="w-full max-w-[520px] bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <div>
                <h3
                  id="manage-user-title"
                  className="text-[17px] font-semibold text-[#212121]"
                >
                  Manage Account
                </h3>
                <p className="text-[12px] text-[#616161] mt-0.5">
                  {editingUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close modal"
                className="p-1.5 text-[#616161] hover:text-[#212121] hover:bg-[#F8F9FA] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveUser(e)}
              className="p-6 space-y-4 overflow-y-auto"
              noValidate
            >
              {formError && (
                <div
                  role="alert"
                  className="px-4 py-2.5 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-[#D32F2F] text-[13px] font-medium"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="manage-full-name"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="manage-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manage-phone"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Phone Number
                  </label>
                  <input
                    id="manage-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="manage-address"
                  className="block text-[13px] font-medium text-[#212121] mb-1.5"
                >
                  Pickup Address
                </label>
                <textarea
                  id="manage-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32] resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#E5E7EB]">
                <div>
                  <label
                    htmlFor="manage-balance"
                    className="block text-[12px] font-medium text-[#212121] mb-1.5"
                  >
                    EcoCoin Balance
                  </label>
                  <input
                    id="manage-balance"
                    type="number"
                    min="0"
                    value={ecocoinBalance}
                    onChange={(e) => setEcocoinBalance(e.target.value)}
                    className="w-full px-3 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manage-waste-kg"
                    className="block text-[12px] font-medium text-[#212121] mb-1.5"
                  >
                    Total Recycled (kg)
                  </label>
                  <input
                    id="manage-waste-kg"
                    type="number"
                    min="0"
                    step="0.5"
                    value={totalWasteKg}
                    onChange={(e) => setTotalWasteKg(e.target.value)}
                    className="w-full px-3 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manage-earned-all"
                    className="block text-[12px] font-medium text-[#212121] mb-1.5"
                  >
                    All-Time Earned
                  </label>
                  <input
                    id="manage-earned-all"
                    type="number"
                    min="0"
                    value={earnedAllTime}
                    onChange={(e) => setEarnedAllTime(e.target.value)}
                    className="w-full px-3 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-[13px] font-medium text-[#212121] border border-[#E5E7EB] hover:bg-[#F8F9FA] rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingUser}
                  className="px-5 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {isSavingUser ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
