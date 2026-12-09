import { useState } from 'react';
import { CheckCircle2, Plus, X } from 'lucide-react';
import { AdminOverviewCharts } from '../components/admin/AdminOverviewCharts';
import { AdminPickupsSection } from '../components/admin/AdminPickupsSection';
import { AdminRewardsSection } from '../components/admin/AdminRewardsSection';
import { AdminUsersSection } from '../components/admin/AdminUsersSection';
import { useResourcify } from '../context/ResourcifyContext';

export function AdminDashboardPage() {
  const {
    currentUser,
    adminSection,
    setAdminSection,
    allPickups,
    allUsers,
    allRedemptions,
    rewards,
    approvePickup,
    rejectPickup,
    deletePickup,
    adminCreatePickup,
    markRedemptionFulfilled,
    addRewardItem,
    updateRewardItem,
    adjustRewardStock,
    deleteRewardItem,
    updateUserRole,
    adminUpdateUser,
  } = useResourcify();

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [addRewardTrigger, setAddRewardTrigger] = useState(0);

  if (!currentUser || currentUser.role !== 'admin') {
    return null;
  }

  const totalPlatformWasteKg = allPickups
    .filter((p) => p.status === 'Approved')
    .reduce((sum, p) => sum + p.weight_kg, 0);

  const pendingPickupsCount = allPickups.filter(
    (p) => p.status === 'Pending'
  ).length;

  const activeUsersCount = allUsers.filter(
    (u) => u.role === 'resident' || u.role === 'collector'
  ).length;

  const residentCount = allUsers.filter((u) => u.role === 'resident').length;
  const collectorCount = allUsers.filter((u) => u.role === 'collector').length;

  const totalEcoCoinsRedeemed = allRedemptions.reduce(
    (sum, r) => sum + r.ecocoins_spent,
    0
  );
  const totalActiveRewardsStock = rewards.reduce((sum, r) => sum + r.stock, 0);

  const handleHeaderAddReward = () => {
    if (adminSection !== 'overview' && adminSection !== 'catalog') {
      setAdminSection('catalog');
    }
    setAddRewardTrigger((n) => n + 1);
  };

  return (
    <main className="min-h-[calc(100vh-64px)] bg-[#F8F9FA] px-4 sm:px-8 py-8 sm:py-10">
      <div className="max-w-[1200px] mx-auto space-y-8">
        {feedbackMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 bg-[#E8F5E9] border border-[#4CAF50]/30 text-[#2E7D32] px-5 py-3.5 rounded-[12px]"
          >
            <div className="flex items-center gap-2.5 text-[14px] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{feedbackMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              aria-label="Dismiss notification"
              className="p-1 text-[#2E7D32] hover:bg-[#2E7D32]/10 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div>
            <h1 className="font-editorial text-[30px] sm:text-[36px] leading-[1.15] font-semibold text-[#212121] tracking-tight">
              Admin Control Center
            </h1>
            <p className="text-[15px] text-[#616161] mt-2">
              Manage platform rewards inventory, user roles, and recycling operations
            </p>
          </div>

          <button
            type="button"
            onClick={handleHeaderAddReward}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-[14px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2E7D32]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Reward Item
          </button>
        </div>

        {/* 3-Column Summary Metrics Row */}
        <section
          aria-label="Platform overview metrics"
          className="grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] p-6 sm:p-8 flex flex-col justify-between min-h-[168px]">
            <div>
              <p className="text-[14px] font-medium text-[#616161]">
                Total Platform Waste Recycled
              </p>
              <p className="mt-3 text-[38px] leading-none font-bold text-[#212121] tracking-tight tabular-nums">
                {Number(totalPlatformWasteKg.toFixed(1))} kg
              </p>
            </div>
            <p className="mt-5 pt-4 border-t border-[#F1F3F5] text-[13px] text-[#616161] tabular-nums">
              {pendingPickupsCount}{' '}
              {pendingPickupsCount === 1 ? 'pickup' : 'pickups'} awaiting weight verification
            </p>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] p-6 sm:p-8 flex flex-col justify-between min-h-[168px]">
            <div>
              <p className="text-[14px] font-medium text-[#616161]">
                Total Active Users
              </p>
              <p className="mt-3 text-[38px] leading-none font-bold text-[#212121] tracking-tight tabular-nums">
                {activeUsersCount}
              </p>
            </div>
            <p className="mt-5 pt-4 border-t border-[#F1F3F5] text-[13px] text-[#616161] tabular-nums">
              {residentCount} {residentCount === 1 ? 'Resident' : 'Residents'} ·{' '}
              {collectorCount} {collectorCount === 1 ? 'Collector' : 'Collectors'}
            </p>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] p-6 sm:p-8 flex flex-col justify-between min-h-[168px]">
            <div>
              <p className="text-[14px] font-medium text-[#616161]">
                EcoCoins Redeemed & Stock
              </p>
              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="text-[38px] leading-none font-bold text-[#212121] tracking-tight tabular-nums">
                  {totalEcoCoinsRedeemed}
                </span>
                <span className="text-[15px] font-medium text-[#616161]">
                  EcoCoins redeemed
                </span>
              </div>
            </div>
            <p className="mt-5 pt-4 border-t border-[#F1F3F5] text-[13px] text-[#616161] tabular-nums">
              <span className="font-semibold text-[#212121]">
                {totalActiveRewardsStock}
              </span>{' '}
              units across {rewards.length} active catalog items
            </p>
          </div>
        </section>

        {adminSection === 'overview' && (
          <AdminOverviewCharts
            pickups={allPickups}
            users={allUsers}
            rewards={rewards}
            redemptions={allRedemptions}
            onNavigateSection={setAdminSection}
          />
        )}

        {(adminSection === 'overview' || adminSection === 'pickups') && (
          <AdminPickupsSection
            pickups={allPickups}
            users={allUsers}
            onApprovePickup={approvePickup}
            onRejectPickup={rejectPickup}
            onDeletePickup={deletePickup}
            onCreatePickup={adminCreatePickup}
            onFeedback={setFeedbackMessage}
          />
        )}

        {(adminSection === 'overview' || adminSection === 'catalog') && (
          <AdminRewardsSection
            rewards={rewards}
            onAddReward={addRewardItem}
            onUpdateReward={updateRewardItem}
            onAdjustStock={adjustRewardStock}
            onDeleteReward={deleteRewardItem}
            onFeedback={setFeedbackMessage}
            externalAddTrigger={addRewardTrigger}
          />
        )}

        {(adminSection === 'overview' || adminSection === 'operations') && (
          <AdminUsersSection
            currentUserId={currentUser.id}
            users={allUsers}
            redemptions={allRedemptions}
            onUpdateUserRole={updateUserRole}
            onUpdateUser={adminUpdateUser}
            onMarkRedemptionFulfilled={markRedemptionFulfilled}
            onFeedback={setFeedbackMessage}
          />
        )}
      </div>
    </main>
  );
}
