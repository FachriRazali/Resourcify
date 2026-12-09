import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { REWARD_IMAGE_PRESETS } from '../../data/seedData';
import { RewardProduct } from '../../types/resourcify';
import { compressImageToDataUrl } from '../../utils/imageCompression';
import { ResilientImage } from '../ResilientImage';

type StockFilter = 'All' | 'In Stock' | 'Low Stock' | 'Out of Stock';
type CategoryFilter = 'All' | RewardProduct['category'];

interface RewardDraft {
  name: string;
  partner: string;
  category: RewardProduct['category'];
  ecocoin_cost: string;
  unit_label: string;
  stock: string;
  image_url: string;
  description: string;
}

const EMPTY_REWARD_DRAFT: RewardDraft = {
  name: '',
  partner: '',
  category: 'Produce',
  ecocoin_cost: '150',
  unit_label: '1 bundle',
  stock: '20',
  image_url: REWARD_IMAGE_PRESETS[0].url,
  description: '',
};

interface AdminRewardsSectionProps {
  rewards: RewardProduct[];
  onAddReward: (payload: Omit<RewardProduct, 'id' | 'in_stock'>) => Promise<RewardProduct>;
  onUpdateReward: (
    id: string,
    payload: Omit<RewardProduct, 'id' | 'in_stock'>
  ) => Promise<void>;
  onAdjustStock: (id: string, nextStock: number) => Promise<void>;
  onDeleteReward: (id: string) => Promise<void>;
  onFeedback: (message: string) => void;
  externalAddTrigger?: number;
}

export function AdminRewardsSection({
  rewards,
  onAddReward,
  onUpdateReward,
  onAdjustStock,
  onDeleteReward,
  onFeedback,
  externalAddTrigger = 0,
}: AdminRewardsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [stockFilter, setStockFilter] = useState<StockFilter>('All');

  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [editingRewardId, setEditingRewardId] = useState<string | null>(null);
  const [rewardDraft, setRewardDraft] = useState<RewardDraft>(EMPTY_REWARD_DRAFT);
  const [rewardFormError, setRewardFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (externalAddTrigger > 0) {
      setEditingRewardId(null);
      setRewardDraft(EMPTY_REWARD_DRAFT);
      setRewardFormError(null);
      setRewardModalOpen(true);
    }
  }, [externalAddTrigger]);

  const filteredRewards = rewards.filter((item) => {
    if (categoryFilter !== 'All' && item.category !== categoryFilter) {
      return false;
    }
    if (stockFilter === 'In Stock' && item.stock <= 0) return false;
    if (stockFilter === 'Low Stock' && (item.stock === 0 || item.stock > 5)) {
      return false;
    }
    if (stockFilter === 'Out of Stock' && item.stock > 0) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.partner.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  const openAddModal = () => {
    setEditingRewardId(null);
    setRewardDraft(EMPTY_REWARD_DRAFT);
    setRewardFormError(null);
    setRewardModalOpen(true);
  };

  const openEditModal = (item: RewardProduct) => {
    setEditingRewardId(item.id);
    setRewardDraft({
      name: item.name,
      partner: item.partner,
      category: item.category,
      ecocoin_cost: String(item.ecocoin_cost),
      unit_label: item.unit_label,
      stock: String(item.stock),
      image_url: item.image_url,
      description: item.description,
    });
    setRewardFormError(null);
    setRewardModalOpen(true);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setRewardFormError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    setRewardFormError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720);
      setRewardDraft((prev) => ({ ...prev, image_url: dataUrl }));
    } catch {
      setRewardFormError('Unable to read the selected photo.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setRewardFormError(null);

    const parsedCost = Number.parseInt(rewardDraft.ecocoin_cost, 10);
    const parsedStock = Number.parseInt(rewardDraft.stock, 10);

    if (!rewardDraft.name.trim() || !rewardDraft.partner.trim()) {
      setRewardFormError('Item name and partner grocer are required.');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost <= 0) {
      setRewardFormError('EcoCoin price must be greater than 0.');
      return;
    }
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      setRewardFormError('Available stock cannot be negative.');
      return;
    }

    const payload = {
      name: rewardDraft.name.trim(),
      partner: rewardDraft.partner.trim(),
      category: rewardDraft.category,
      ecocoin_cost: parsedCost,
      unit_label: rewardDraft.unit_label.trim() || '1 unit',
      stock: parsedStock,
      image_url: rewardDraft.image_url.trim() || REWARD_IMAGE_PRESETS[0].url,
      description:
        rewardDraft.description.trim() ||
        'Sustainably sourced neighborhood grocery reward.',
    };

    setIsSaving(true);
    try {
      if (editingRewardId) {
        await onUpdateReward(editingRewardId, payload);
        onFeedback(`Updated "${payload.name}" in the Rewards Catalog.`);
      } else {
        await onAddReward(payload);
        onFeedback(`Added "${payload.name}" to the Rewards Catalog.`);
      }
      setRewardModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: RewardProduct) => {
    await onDeleteReward(item.id);
    setConfirmDeleteId(null);
    onFeedback(`Removed "${item.name}" from the Rewards Catalog.`);
  };

  return (
    <>
      <section
        aria-labelledby="rewards-catalog-heading"
        className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden"
      >
        <div className="px-6 sm:px-8 py-6 border-b border-[#E5E7EB] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2
                id="rewards-catalog-heading"
                className="text-[18px] font-semibold text-[#212121] tracking-tight"
              >
                Rewards Catalog
              </h2>
              <p className="text-[13px] text-[#616161] mt-0.5">
                Manage local grocery bundles, EcoCoin pricing, and live inventory stock
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[13px] text-[#616161] tabular-nums whitespace-nowrap">
                {filteredRewards.length} of {rewards.length}{' '}
                {rewards.length === 1 ? 'item' : 'items'}
              </span>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Reward Item
              </button>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Filter catalog by category"
                className="inline-flex items-center gap-1 p-1 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg"
              >
                {(['All', 'Produce', 'Pantry', 'Home Refills'] as CategoryFilter[]).map(
                  (cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#FFFFFF] text-[#212121] border border-[#E5E7EB]'
                            : 'text-[#616161] hover:text-[#212121] border border-transparent'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  }
                )}
              </div>

              <select
                aria-label="Filter by stock status"
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as StockFilter)}
                className="px-3 py-1.5 text-[12px] font-medium text-[#212121] bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32] cursor-pointer"
              >
                <option value="All">All Stock Levels</option>
                <option value="In Stock">In Stock (&gt; 0)</option>
                <option value="Low Stock">Low Stock (1–5)</option>
                <option value="Out of Stock">Out of Stock (0)</option>
              </select>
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
                placeholder="Search item or partner..."
                aria-label="Search rewards catalog"
                className="w-full lg:w-64 pl-9 pr-3 py-1.5 text-[13px] text-[#212121] bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2E7D32] focus:bg-[#FFFFFF]"
              />
            </div>
          </div>
        </div>

        {filteredRewards.length === 0 ? (
          <div className="px-8 py-12 text-center">
            <p className="text-[15px] font-medium text-[#212121]">
              {rewards.length === 0
                ? 'No reward items in catalog'
                : 'No rewards match your filters'}
            </p>
            <p className="text-[13px] text-[#616161] mt-1">
              {rewards.length === 0
                ? 'Add a grocery or home refill reward to make it available in the resident shop.'
                : 'Clear search or switch category/stock filters to view all items.'}
            </p>
            <button
              type="button"
              onClick={
                rewards.length === 0
                  ? openAddModal
                  : () => {
                      setCategoryFilter('All');
                      setStockFilter('All');
                      setSearchQuery('');
                    }
              }
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] rounded-lg transition-colors cursor-pointer"
            >
              {rewards.length === 0 ? 'Add Reward Item' : 'Reset Filters'}
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[#E5E7EB]">
            {filteredRewards.map((item) => {
              const isLowStock = item.stock > 0 && item.stock <= 5;
              const isOutOfStock = item.stock === 0;

              return (
                <li
                  key={item.id}
                  className="px-6 sm:px-8 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-[#F8F9FA]/60 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                    <ResilientImage
                      src={item.image_url}
                      alt={item.name}
                      fallbackLabel={item.name}
                      className="w-16 h-16 rounded-[8px] object-cover shrink-0 border border-[#E5E7EB]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-[15px] font-semibold text-[#212121]">
                          {item.name}
                        </h3>
                        <span className="text-[12px] text-[#616161]">
                          · {item.partner} · {item.category} · {item.unit_label}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#616161] mt-1 line-clamp-2 max-w-2xl">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 sm:gap-5 shrink-0">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold bg-[#4CAF50]/12 text-[#2E7D32] border border-[#4CAF50]/25 tabular-nums whitespace-nowrap">
                        {item.ecocoin_cost} EcoCoins
                      </span>

                      {/* Quick Stock Stepper */}
                      <div className="inline-flex items-center gap-1.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg px-2 py-1">
                        <button
                          type="button"
                          disabled={item.stock <= 0}
                          aria-label={`Decrease stock for ${item.name}`}
                          onClick={() => void onAdjustStock(item.id, item.stock - 1)}
                          className="p-1 text-[#616161] hover:text-[#212121] disabled:opacity-40 rounded cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span
                          className={`text-[13px] font-semibold tabular-nums min-w-[66px] text-center whitespace-nowrap ${
                            isOutOfStock
                              ? 'text-[#D32F2F]'
                              : isLowStock
                              ? 'text-[#D97706]'
                              : 'text-[#212121]'
                          }`}
                        >
                          {item.stock} in stock
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase stock for ${item.name}`}
                          onClick={() => void onAdjustStock(item.id, item.stock + 1)}
                          className="p-1 text-[#616161] hover:text-[#212121] rounded cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDelete(item)}
                            className="px-3 py-1.5 text-[12px] font-semibold text-[#FFFFFF] bg-[#D32F2F] hover:bg-[#B71C1C] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1.5 text-[12px] font-medium text-[#616161] hover:text-[#212121] border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="px-3.5 py-1.5 text-[13px] font-medium text-[#212121] bg-[#FFFFFF] hover:bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-[13px] font-medium text-[#D32F2F] hover:bg-[#D32F2F]/8 border border-[#D32F2F]/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Add / Edit Reward Item Modal */}
      {rewardModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reward-modal-title"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setRewardModalOpen(false)}
        >
          <div
            className="w-full max-w-[560px] bg-[#FFFFFF] border border-[#E5E7EB] rounded-[16px] overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <h3
                id="reward-modal-title"
                className="text-[17px] font-semibold text-[#212121]"
              >
                {editingRewardId ? 'Edit Reward Item' : 'Add Reward Item'}
              </h3>
              <button
                type="button"
                onClick={() => setRewardModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-[#616161] hover:text-[#212121] hover:bg-[#F8F9FA] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSave(e)}
              className="p-6 space-y-4 overflow-y-auto"
              noValidate
            >
              {rewardFormError && (
                <div
                  role="alert"
                  className="px-4 py-2.5 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-[#D32F2F] text-[13px] font-medium"
                >
                  {rewardFormError}
                </div>
              )}

              <div>
                <label
                  htmlFor="reward-name"
                  className="block text-[13px] font-medium text-[#212121] mb-1.5"
                >
                  Item Name
                </label>
                <input
                  id="reward-name"
                  type="text"
                  value={rewardDraft.name}
                  onChange={(e) =>
                    setRewardDraft((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="Seasonal Organic Produce Crate"
                  className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reward-partner"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Partner Grocer
                  </label>
                  <input
                    id="reward-partner"
                    type="text"
                    value={rewardDraft.partner}
                    onChange={(e) =>
                      setRewardDraft((prev) => ({ ...prev, partner: e.target.value }))
                    }
                    placeholder="Greenleaf Local Market"
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reward-category"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Category
                  </label>
                  <select
                    id="reward-category"
                    value={rewardDraft.category}
                    onChange={(e) =>
                      setRewardDraft((prev) => ({
                        ...prev,
                        category: e.target.value as RewardProduct['category'],
                      }))
                    }
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] bg-[#FFFFFF] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                  >
                    <option value="Produce">Produce</option>
                    <option value="Pantry">Pantry</option>
                    <option value="Home Refills">Home Refills</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="reward-cost"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    EcoCoin Price
                  </label>
                  <input
                    id="reward-cost"
                    type="number"
                    min="1"
                    value={rewardDraft.ecocoin_cost}
                    onChange={(e) =>
                      setRewardDraft((prev) => ({
                        ...prev,
                        ecocoin_cost: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reward-stock"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Available Stock
                  </label>
                  <input
                    id="reward-stock"
                    type="number"
                    min="0"
                    value={rewardDraft.stock}
                    onChange={(e) =>
                      setRewardDraft((prev) => ({
                        ...prev,
                        stock: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg tabular-nums focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reward-unit"
                    className="block text-[13px] font-medium text-[#212121] mb-1.5"
                  >
                    Unit Label
                  </label>
                  <input
                    id="reward-unit"
                    type="text"
                    value={rewardDraft.unit_label}
                    onChange={(e) =>
                      setRewardDraft((prev) => ({
                        ...prev,
                        unit_label: e.target.value,
                      }))
                    }
                    placeholder="4.5 kg harvest box"
                    className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="block text-[13px] font-medium text-[#212121]">
                    Product Photo
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2E7D32] hover:underline cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    Upload custom photo
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {REWARD_IMAGE_PRESETS.map((preset) => {
                    const selected = rewardDraft.image_url === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() =>
                          setRewardDraft((prev) => ({ ...prev, image_url: preset.url }))
                        }
                        className={`p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#2E7D32] bg-[#E8F5E9]/40'
                            : 'border-[#E5E7EB] hover:border-[#D1D5DB]'
                        }`}
                      >
                        <ResilientImage
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-16 rounded object-cover"
                        />
                        <span className="block text-[11px] font-medium text-[#212121] mt-1 truncate">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="reward-description"
                  className="block text-[13px] font-medium text-[#212121] mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="reward-description"
                  rows={3}
                  value={rewardDraft.description}
                  onChange={(e) =>
                    setRewardDraft((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Describe the contents and partner sourcing..."
                  className="w-full px-3.5 py-2 text-[14px] text-[#212121] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#2E7D32] resize-none"
                />
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRewardModalOpen(false)}
                  className="px-4 py-2 text-[13px] font-medium text-[#212121] border border-[#E5E7EB] hover:bg-[#F8F9FA] rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-[13px] font-semibold text-[#FFFFFF] bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {isSaving
                    ? 'Saving...'
                    : editingRewardId
                    ? 'Save Changes'
                    : 'Add Reward Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
