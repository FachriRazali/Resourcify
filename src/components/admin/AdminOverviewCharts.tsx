import { ArrowRight } from 'lucide-react';
import { AdminSection, PickupRecord, RedemptionRecord, ResidentUser, RewardProduct } from '../../types/resourcify';

interface AdminOverviewChartsProps {
  pickups: PickupRecord[];
  users: ResidentUser[];
  rewards: RewardProduct[];
  redemptions: RedemptionRecord[];
  onNavigateSection: (section: AdminSection) => void;
}

export function AdminOverviewCharts({
  pickups,
  users,
  rewards,
  redemptions,
  onNavigateSection,
}: AdminOverviewChartsProps) {
  const approvedPickups = pickups.filter((p) => p.status === 'Approved');
  const pendingPickups = pickups.filter((p) => p.status === 'Pending');
  const rejectedPickups = pickups.filter((p) => p.status === 'Rejected');

  const approvedKg = approvedPickups.reduce((s, p) => s + p.weight_kg, 0);
  const pendingKg = pendingPickups.reduce((s, p) => s + p.weight_kg, 0);
  const rejectedKg = rejectedPickups.reduce((s, p) => s + p.weight_kg, 0);
  const totalSubmittedKg = approvedKg + pendingKg + rejectedKg;

  const reviewedCount = approvedPickups.length + rejectedPickups.length;
  const approvalRate =
    reviewedCount > 0
      ? Math.round((approvedPickups.length / reviewedCount) * 100)
      : 0;

  const issuedCoins = approvedPickups.reduce((s, p) => s + p.ecocoins_awarded, 0);
  const redeemedCoins = redemptions.reduce((s, r) => s + r.ecocoins_spent, 0);
  const circulatingCoins = users
    .filter((u) => u.role === 'resident')
    .reduce((s, u) => s + u.ecocoin_balance, 0);

  const lowStockItems = rewards.filter((r) => r.stock <= 5);
  const readyVouchersCount = redemptions.filter(
    (r) => r.status === 'Ready for pickup'
  ).length;

  const topHouseholds = [...users]
    .filter((u) => u.role === 'resident')
    .sort((a, b) => b.total_waste_kg - a.total_waste_kg)
    .slice(0, 3);

  const pct = (part: number) =>
    totalSubmittedKg > 0 ? Math.round((part / totalSubmittedKg) * 100) : 0;

  return (
    <section
      aria-label="Operations analytics and action summary"
      className="grid grid-cols-1 lg:grid-cols-2 gap-6"
    >
      {/* Left Card: Recycling Pipeline & Approval Rate */}
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] p-6 sm:p-8 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E5E7EB]">
            <div>
              <h2 className="text-[18px] font-semibold text-[#212121] tracking-tight">
                Recycling Pipeline
              </h2>
              <p className="text-[13px] text-[#616161] mt-0.5">
                Volume distribution across verification states
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[22px] font-bold text-[#2E7D32] tabular-nums leading-none">
                {approvalRate}%
              </p>
              <p className="text-[12px] text-[#616161] mt-1">Approval rate</p>
            </div>
          </div>

          <div className="mt-6 space-y-5">
            {[
              {
                label: 'Approved & Credited',
                count: approvedPickups.length,
                kg: approvedKg,
                barClass: 'bg-[#2E7D32]',
              },
              {
                label: 'Pending Verification',
                count: pendingPickups.length,
                kg: pendingKg,
                barClass: 'bg-[#D97706]',
              },
              {
                label: 'Rejected Submissions',
                count: rejectedPickups.length,
                kg: rejectedKg,
                barClass: 'bg-[#D32F2F]',
              },
            ].map((row) => {
              const widthPct = pct(row.kg);
              return (
                <div key={row.label}>
                  <div className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="font-medium text-[#212121]">
                      {row.label}
                    </span>
                    <span className="text-[#616161] tabular-nums">
                      {row.count} {row.count === 1 ? 'pickup' : 'pickups'} ·{' '}
                      <span className="font-semibold text-[#212121]">
                        {Number(row.kg.toFixed(1))} kg
                      </span>
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-[#F1F3F5] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-7 pt-5 border-t border-[#E5E7EB] flex items-center justify-between gap-4">
          <span className="text-[13px] text-[#616161] tabular-nums">
            {pendingPickups.length > 0
              ? `${pendingPickups.length} pending pickup${pendingPickups.length === 1 ? '' : 's'} need review`
              : 'All pickup submissions verified'}
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('pickups')}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2E7D32] hover:text-[#256628] whitespace-nowrap cursor-pointer"
          >
            Open Pickups Queue
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Right Card: EcoCoin Economy & Top Households */}
      <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] p-6 sm:p-8 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E5E7EB]">
            <div>
              <h2 className="text-[18px] font-semibold text-[#212121] tracking-tight">
                EcoCoin Ledger & Alerts
              </h2>
              <p className="text-[13px] text-[#616161] mt-0.5">
                Live balance circulation, top households, and stock status
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('operations')}
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2E7D32] hover:text-[#256628] whitespace-nowrap cursor-pointer"
            >
              Manage Users
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* 3-column compact ledger stats */}
          <dl className="grid grid-cols-3 gap-4 py-5 border-b border-[#E5E7EB]">
            <div>
              <dt className="text-[12px] text-[#616161]">Issued</dt>
              <dd className="text-[20px] font-bold text-[#212121] tabular-nums mt-0.5">
                {issuedCoins}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-[#616161]">Redeemed</dt>
              <dd className="text-[20px] font-bold text-[#212121] tabular-nums mt-0.5">
                {redeemedCoins}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-[#616161]">In Wallets</dt>
              <dd className="text-[20px] font-bold text-[#2E7D32] tabular-nums mt-0.5">
                {circulatingCoins}
              </dd>
            </div>
          </dl>

          {/* Top households */}
          <div className="mt-5">
            <p className="text-[12px] font-medium text-[#616161] mb-2.5">
              Top Contributing Households
            </p>
            {topHouseholds.length === 0 ? (
              <p className="text-[13px] text-[#616161] py-2">
                No resident households registered yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#F1F3F5]">
                {topHouseholds.map((res, index) => (
                  <li
                    key={res.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-[13px]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[12px] text-[#616161] tabular-nums">
                        0{index + 1}.
                      </span>
                      <span className="font-medium text-[#212121] truncate">
                        {res.full_name}
                      </span>
                    </div>
                    <span className="text-[#616161] tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-[#212121]">
                        {res.total_waste_kg} kg
                      </span>{' '}
                      · {res.ecocoin_balance} coins
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Bottom operational alerts */}
        <div className="mt-5 pt-4 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <span className="text-[#616161] tabular-nums">
            {readyVouchersCount} voucher{readyVouchersCount === 1 ? '' : 's'} ready for pickup ·{' '}
            <span
              className={
                lowStockItems.length > 0 ? 'font-semibold text-[#D97706]' : ''
              }
            >
              {lowStockItems.length} low-stock reward
              {lowStockItems.length === 1 ? '' : 's'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('catalog')}
            className="text-[13px] font-semibold text-[#2E7D32] hover:text-[#256628] whitespace-nowrap cursor-pointer"
          >
            Check Inventory
          </button>
        </div>
      </div>
    </section>
  );
}
