import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { SAMPLE_WASTE_PHOTOS } from '../../data/seedData';
import { PickupRecord, PickupStatus, ResidentUser } from '../../types/resourcify';
import { downloadCsv } from '../../utils/csvExport';
import { compressImageToDataUrl } from '../../utils/imageCompression';
import { ResilientImage } from '../ResilientImage';
import { StatusBadge } from '../StatusBadge';

type QueueFilter = 'All' | PickupStatus;

interface BookPickupPayload {
  pickup_date: string;
  address: string;
  weight_kg: number;
  photo_url: string;
  waste_summary: string;
}

interface AdminPickupsSectionProps {
  pickups: PickupRecord[];
  users: ResidentUser[];
  onApprovePickup: (
    pickupId: string,
    verifiedWeightKg: number,
    note?: string
  ) => Promise<void>;
  onRejectPickup: (pickupId: string, reason: string) => Promise<void>;
  onDeletePickup: (pickupId: string) => Promise<void>;
  onCreatePickup: (
    residentId: string,
    payload: BookPickupPayload
  ) => Promise<PickupRecord>;
  onFeedback: (message: string) => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }) +
    ' · ' +
    d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    })
  );
}

function defaultDateTimeLocal(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function AdminPickupsSection({
  pickups,
  users,
  onApprovePickup,
  onRejectPickup,
  onDeletePickup,
  onCreatePickup,
  onFeedback,
}: AdminPickupsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [queueFilter, setQueueFilter] = useState<QueueFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [weightOverrides, setWeightOverrides] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [previewPickup, setPreviewPickup] = useState<PickupRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Admin Create Pickup Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedResidentId, setSelectedResidentId] = useState('');
  const [pickupDate, setPickupDate] = useState(defaultDateTimeLocal);
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupWeight, setPickupWeight] = useState('8.5');
  const [wasteSummary, setWasteSummary] = useState('');
  const [photoUrl, setPhotoUrl] = useState(SAMPLE_WASTE_PHOTOS[0].url);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

  const sortedUsers = [...users].sort((a, b) => {
    if (a.role === 'resident' && b.role !== 'resident') return -1;
    if (a.role !== 'resident' && b.role === 'resident') return 1;
    return a.full_name.localeCompare(b.full_name);
  });

  const statusCounts: Record<QueueFilter, number> = {
    All: pickups.length,
    Pending: pickups.filter((p) => p.status === 'Pending').length,
    Approved: pickups.filter((p) => p.status === 'Approved').length,
    Rejected: pickups.filter((p) => p.status === 'Rejected').length,
  };

  const filteredPickups = pickups.filter((pickup) => {
    if (queueFilter !== 'All' && pickup.status !== queueFilter) {
      return false;
    }
    if (!searchQuery.trim()) return true;
    const resident = userMap[pickup.resident_id];
    const q = searchQuery.trim().toLowerCase();
    return (
      pickup.waste_summary.toLowerCase().includes(q) ||
      pickup.address.toLowerCase().includes(q) ||
      (resident?.full_name.toLowerCase().includes(q) ?? false) ||
      (resident?.email.toLowerCase().includes(q) ?? false)
    );
  });

  const openCreateModal = () => {
    const initialUser = sortedUsers[0];
    setSelectedResidentId(initialUser?.id ?? '');
    setPickupDate(defaultDateTimeLocal());
    setPickupAddress(initialUser?.address ?? '');
    setPickupWeight('8.5');
    setWasteSummary('');
    setPhotoUrl(SAMPLE_WASTE_PHOTOS[0].url);
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleResidentChange = (nextId: string) => {
    setSelectedResidentId(nextId);
    const matched = userMap[nextId];
    if (matched) {
      setPickupAddress(matched.address);
    }
  };

  const handleCustomPhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCreateError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    setCreateError(null);
    try {
      const compressed = await compressImageToDataUrl(file, 720);
      setPhotoUrl(compressed);
    } catch {
      setCreateError('Unable to read the selected photo.');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (!selectedResidentId) {
      setCreateError('Please select a resident account.');
      return;
    }
    const parsedWeight = Number.parseFloat(pickupWeight);
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      setCreateError('Estimated weight must be greater than 0 kg.');
      return;
    }
    if (!pickupAddress.trim()) {
      setCreateError('Pickup street address is required.');
      return;
    }

    setIsCreating(true);
    try {
      const isoDate = pickupDate
        ? new Date(pickupDate).toISOString()
        : new Date().toISOString();
      const created = await onCreatePickup(selectedResidentId, {
        pickup_date: isoDate,
        address: pickupAddress.trim(),
        weight_kg: parsedWeight,
        photo_url: photoUrl,
        waste_summary:
          wasteSummary.trim() || 'Sorted household recyclables (Admin logged)',
      });
      const targetUser = userMap[selectedResidentId];
      onFeedback(
        `Logged pickup ${created.id} for ${
          targetUser?.full_name ?? 'Resident'
        } (${parsedWeight.toFixed(1)} kg).`
      );
      setCreateOpen(false);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Could not log pickup request.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleApprove = async (pickup: PickupRecord) => {
    const rawWeight = weightOverrides[pickup.id] ?? String(pickup.weight_kg);
    const parsedWeight = Number.parseFloat(rawWeight);
    const finalWeight =
      Number.isFinite(parsedWeight) && parsedWeight > 0
        ? parsedWeight
        : pickup.weight_kg;
    const coins = Math.round(finalWeight * 10);
    const residentName = userMap[pickup.resident_id]?.full_name ?? 'Resident';
    setBusyId(pickup.id);
    try {
      await onApprovePickup(pickup.id, finalWeight, noteInputs[pickup.id]);
      onFeedback(
        `Approved ${finalWeight.toFixed(1)} kg for ${residentName} (+${coins} EcoCoins credited).`
      );
      if (previewPickup?.id === pickup.id) {
        setPreviewPickup(null);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (pickup: PickupRecord) => {
    const residentName = userMap[pickup.resident_id]?.full_name ?? 'Resident';
    const reason =
      noteInputs[pickup.id]?.trim() ||
      'Sorted items did not meet cleanliness or separation standards.';
    setBusyId(pickup.id);
    try {
      await onRejectPickup(pickup.id, reason);
      onFeedback(`Marked pickup from ${residentName} as Rejected.`);
      if (previewPickup?.id === pickup.id) {
        setPreviewPickup(null);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (pickup: PickupRecord) => {
    const residentName = userMap[pickup.resident_id]?.full_name ?? 'Resident';
    setBusyId(pickup.id);
    try {
      await onDeletePickup(pickup.id);
      setConfirmDeleteId(null);
      onFeedback(`Deleted pickup record for ${residentName}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Pickup ID',
      'Resident Name',
      'Resident Email',
      'Status',
      'Pickup Date',
      'Weight (kg)',
      'EcoCoins Awarded',
      'Waste Summary',
      'Address',
      'Reviewer Note',
    ];
    const rows = filteredPickups.map((p) => {
      const resident = userMap[p.resident_id];
      return [
        p.id,
        resident?.full_name ?? 'Resident',
        resident?.email ?? '',
        p.status,
        p.pickup_date,
        p.weight_kg,
        p.ecocoins_awarded,
        p.waste_summary,
        p.address,
        p.reviewer_note ?? '',
      ];
    });
    downloadCsv('resourcify-pickups.csv', headers, rows);
    onFeedback(
      `Exported ${filteredPickups.length} pickup ${
        filteredPickups.length === 1 ? 'record' : 'records'
      } to CSV.`
    );
  };

  return (
    <>
      <section
        aria-labelledby="pickup-oversight-heading"
        className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden"
      >
        <div className="px-6 sm:px-8 py-6 border-b border-[#E5E7EB] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2
                id="pickup-oversight-heading"
                className="text-[18px] font-semibold text-[#212121] tracking-tight"
              >
                Pickup Requests & Verification
              </h2>
              <p className="text-[13px] text-[#616161] mt-0.5">
                Inspect sorted waste submissions, verify collection weights, or log new pickups
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredPickups.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#212121] bg-[#FFFFFF] hover:bg-[#F8F9FA] disabled:opacity-50 border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                disabled={sortedUsers.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Log Pickup
              </button>
            </div>
          </div>

          {/* Search & Status Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div
              role="tablist"
              aria-label="Filter pickup requests by status"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg self-start"
            >
              {(['All', 'Pending', 'Approved', 'Rejected'] as QueueFilter[]).map(
                (statusOpt) => {
                  const active = queueFilter === statusOpt;
                  return (
                    <button
                      key={statusOpt}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setQueueFilter(statusOpt)}
                      className={`px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                        active
                          ? 'bg-[#FFFFFF] text-[#212121] border border-[#E5E7EB]'
                          : 'text-[#616161] hover:text-[#212121] border border-transparent'
                      }`}
                    >
                      {statusOpt} ({statusCounts[statusOpt]})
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search resident, address, or material..."
                aria-label="Search pickup submissions"
                className="w-full lg:w-72 pl-9 pr-3 py-1.5 text-[13px] text-[#212121] bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2E7D32] focus:bg-[#FFFFFF]"
              />
            </div>
          </div>
        </div>

        {filteredPickups.length === 0 ? (
          <div className="px-8 py-12 text-center">
            <p className="text-[15px] font-medium text-[#212121]">
              {pickups.length === 0
                ? 'No pickup requests logged yet'
                : 'No pickups match this filter'}
            </p>
            <p className="text-[13px] text-[#616161] mt-1">
              {pickups.length === 0
                ? 'Schedule a household collection or wait for residents to submit sorted bags.'
                : 'Try clearing the search query or switching status tabs.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#E5E7EB]">
            {filteredPickups.map((pickup) => {
              const resident = userMap[pickup.resident_id];
              const weightValue =
                weightOverrides[pickup.id] ?? String(pickup.weight_kg);
              const numericWeight = Number.parseFloat(weightValue);
              const previewCoins =
                Number.isFinite(numericWeight) && numericWeight > 0
                  ? Math.round(numericWeight * 10)
                  : 0;
              const isBusy = busyId === pickup.id;

              return (
                <li
                  key={pickup.id}
                  className="px-6 sm:px-8 py-5 hover:bg-[#F8F9FA]/60 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setPreviewPickup(pickup)}
                        className="shrink-0 rounded-[8px] overflow-hidden border border-[#E5E7EB] hover:opacity-90 transition-opacity cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D32]"
                        aria-label={`Inspect sorted waste photo from ${
                          resident?.full_name ?? 'Resident'
                        }`}
                      >
                        <ResilientImage
                          src={pickup.photo_url}
                          alt={pickup.waste_summary}
                          fallbackLabel="Waste"
                          className="w-16 h-16 object-cover"
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-[15px] font-semibold text-[#212121]">
                            {resident?.full_name ?? 'Resident Household'}
                          </span>
                          <StatusBadge status={pickup.status as PickupStatus} />
                          {resident?.email && (
                            <span className="text-[12px] text-[#616161]">
                              {resident.email}
                            </span>
                          )}
                        </div>

                        <p className="text-[14px] text-[#212121] mt-1">
                          {pickup.waste_summary}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#616161] tabular-nums">
                          <span>{formatDateTime(pickup.pickup_date)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{pickup.weight_kg} kg</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-md">
                            {pickup.address.replace(/\n/g, ', ')}
                          </span>
                        </div>

                        {pickup.reviewer_note && pickup.status !== 'Pending' && (
                          <p className="mt-2 text-[12px] text-[#616161] bg-[#F8F9FA] border border-[#E5E7EB] rounded-md px-3 py-1.5 inline-block">
                            Note: {pickup.reviewer_note}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-end gap-3 shrink-0">
                      {pickup.status === 'Pending' ? (
                        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-end gap-3 lg:w-[440px]">
                          <div className="flex-1 grid grid-cols-2 gap-2.5">
                            <div>
                              <label
                                htmlFor={`weight-${pickup.id}`}
                                className="block text-[11px] font-medium text-[#616161] mb-1"
                              >
                                Verified kg (+{previewCoins} coins)
                              </label>
                              <input
                                id={`weight-${pickup.id}`}
                                type="number"
                                min="0.5"
                                step="0.5"
                                value={weightValue}
                                onChange={(e) =>
                                  setWeightOverrides((prev) => ({
                                    ...prev,
                                    [pickup.id]: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-[13px] text-[#212121] bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor={`note-${pickup.id}`}
                                className="block text-[11px] font-medium text-[#616161] mb-1"
                              >
                                Reviewer note
                              </label>
                              <input
                                id={`note-${pickup.id}`}
                                type="text"
                                value={noteInputs[pickup.id] ?? ''}
                                onChange={(e) =>
                                  setNoteInputs((prev) => ({
                                    ...prev,
                                    [pickup.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional note"
                                className="w-full px-2.5 py-1.5 text-[13px] text-[#212121] bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2E7D32]"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApprove(pickup)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReject(pickup)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[13px] font-medium text-[#D32F2F] bg-[#FFFFFF] hover:bg-[#D32F2F]/8 disabled:opacity-50 border border-[#D32F2F]/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              Reject
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-left sm:text-right shrink-0">
                          <p
                            className={`text-[15px] font-semibold tabular-nums whitespace-nowrap ${
                              pickup.status === 'Approved'
                                ? 'text-[#2E7D32]'
                                : 'text-[#616161]'
                            }`}
                          >
                            +{pickup.ecocoins_awarded} EcoCoins
                          </p>
                          <p className="text-[12px] text-[#616161] mt-0.5 tabular-nums whitespace-nowrap">
                            {pickup.weight_kg} kg recorded
                          </p>
                        </div>
                      )}

                      {/* Delete Action with Inline Confirmation */}
                      <div className="flex items-center justify-end gap-2 shrink-0">
                        {confirmDeleteId === pickup.id ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(pickup)}
                              className="px-2.5 py-1.5 text-[12px] font-semibold text-[#FFFFFF] bg-[#D32F2F] hover:bg-[#B71C1C] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 text-[12px] font-medium text-[#616161] hover:text-[#212121] border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(pickup.id)}
                            aria-label={`Delete pickup from ${
                              resident?.full_name ?? 'Resident'
                            }`}
                            className="p-2 text-[#616161] hover:text-[#D32F2F] hover:bg-[#D32F2F]/8 border border-[#E5E7EB] hover:border-[#D32F2F]/25 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Photo Inspection Lightbox Modal */}
      {previewPickup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pickup-preview-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setPreviewPickup(null)}
        >
          <div
            className="w-full max-w-[600px] bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3
                    id="pickup-preview-title"
                    className="text-[16px] font-semibold text-[#212121]"
                  >
                    {userMap[previewPickup.resident_id]?.full_name ??
                      'Resident Submission'}
                  </h3>
                  <StatusBadge status={previewPickup.status} />
                </div>
                <p className="text-[12px] text-[#616161] mt-0.5 tabular-nums">
                  {formatDateTime(previewPickup.pickup_date)} ·{' '}
                  {previewPickup.weight_kg} kg declared
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPickup(null)}
                aria-label="Close inspection preview"
                className="p-1.5 text-[#616161] hover:text-[#212121] hover:bg-[#F8F9FA] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="rounded-[12px] overflow-hidden border border-[#E5E7EB] bg-[#F8F9FA]">
                <ResilientImage
                  src={previewPickup.photo_url}
                  alt={previewPickup.waste_summary}
                  fallbackLabel="Sorted recyclables"
                  className="w-full max-h-[340px] object-cover"
                />
              </div>

              <div className="space-y-1.5 text-[13px]">
                <p className="font-medium text-[#212121]">
                  {previewPickup.waste_summary}
                </p>
                <p className="text-[#616161]">
                  Address: {previewPickup.address.replace(/\n/g, ', ')}
                </p>
              </div>

              {previewPickup.status === 'Pending' && (
                <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="modal-weight-input"
                        className="block text-[12px] font-medium text-[#616161] mb-1"
                      >
                        Verified Weight (kg)
                      </label>
                      <input
                        id="modal-weight-input"
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={
                          weightOverrides[previewPickup.id] ??
                          String(previewPickup.weight_kg)
                        }
                        onChange={(e) =>
                          setWeightOverrides((prev) => ({
                            ...prev,
                            [previewPickup.id]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="modal-note-input"
                        className="block text-[12px] font-medium text-[#616161] mb-1"
                      >
                        Reviewer Note
                      </label>
                      <input
                        id="modal-note-input"
                        type="text"
                        value={noteInputs[previewPickup.id] ?? ''}
                        onChange={(e) =>
                          setNoteInputs((prev) => ({
                            ...prev,
                            [previewPickup.id]: e.target.value,
                          }))
                        }
                        placeholder="Optional approval or rejection reason"
                        className="w-full px-3 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2E7D32]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={busyId === previewPickup.id}
                      onClick={() => void handleReject(previewPickup)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-[#D32F2F] border border-[#D32F2F]/25 hover:bg-[#D32F2F]/8 rounded-lg transition-colors cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" aria-hidden="true" />
                      Reject Submission
                    </button>
                    <button
                      type="button"
                      disabled={busyId === previewPickup.id}
                      onClick={() => void handleApprove(previewPickup)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] rounded-lg transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                      Approve & Credit Coins
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin Log Pickup Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-pickup-title"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-[540px] bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <h3
                id="log-pickup-title"
                className="text-[17px] font-semibold text-[#212121]"
              >
                Log Resident Pickup
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-[#616161] hover:text-[#212121] hover:bg-[#F8F9FA] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateSubmit(e)}
              className="p-6 space-y-4 overflow-y-auto"
              noValidate
            >
              {createError && (
                <div
                  role="alert"
                  className="px-4 py-2.5 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-[#D32F2F] text-[13px] font-medium"
                >
                  {createError}
                </div>
              )}

              <div>
                <label
                  htmlFor="pickup-resident-select"
                  className="block text-[13px] font-medium text-[#212121] mb-1.5"
                >
                  Resident Account
                </label>
                <select
                  id="pickup-resident-select"
                  value={selectedResidentId}
                  onChange={(e) => handleResidentChange(e.target.value)}
                  className="w-full px-3.5 py-2 text-[14px] text-[#212121] bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                >
                  {sortedUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.email}) — {u.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="pickup-date-input"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Collection Date & Time
                  </label>
                  <input
                    id="pickup-date-input"
                    type="datetime-local"
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pickup-weight-input"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Estimated Weight (kg)
                  </label>
                  <input
                    id="pickup-weight-input"
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={pickupWeight}
                    onChange={(e) => setPickupWeight(e.target.value)}
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="pickup-summary-input"
                  className="block text-[13px] font-medium text-[#212121] mb-1.5"
                >
                  Sorted Materials Summary
                </label>
                <input
                  id="pickup-summary-input"
                  type="text"
                  value={wasteSummary}
                  onChange={(e) => setWasteSummary(e.target.value)}
                  placeholder="Rinsed clear PET, cardboard & aluminum cans"
                  className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <div>
                <label
                  htmlFor="pickup-address-input"
                  className="block text-[13px] font-medium text-[#212121] mb-1.5"
                >
                  Pickup Address
                </label>
                <textarea
                  id="pickup-address-input"
                  rows={2}
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                  className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32] resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="block text-[13px] font-medium text-[#212121]">
                    Sorted Waste Photo
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2E7D32] hover:underline cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    Upload photo
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) =>
                      void handleCustomPhotoUpload(e.target.files?.[0])
                    }
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {SAMPLE_WASTE_PHOTOS.map((preset) => {
                    const selected = photoUrl === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setPhotoUrl(preset.url)}
                        className={`p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#2E7D32] bg-[#E8F5E9]/40'
                            : 'border-[#E5E7EB] hover:border-[#D1D5DB]'
                        }`}
                      >
                        <ResilientImage
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-14 rounded object-cover"
                        />
                        <span className="block text-[11px] font-medium text-[#212121] mt-1 truncate">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-[13px] font-medium text-[#212121] border border-[#E5E7EB] hover:bg-[#F8F9FA] rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-5 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {isCreating ? 'Logging...' : 'Create Pickup Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
