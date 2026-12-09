import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { REWARD_PRODUCTS } from '../data/seedData';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminSection,
  PageRoute,
  PickupRecord,
  RedemptionRecord,
  ResidentUser,
  RewardProduct,
  UserRole,
} from '../types/resourcify';

const BOOTSTRAPPED_ADMIN_EMAIL = 'fachrirazali03@gmail.com';
const QUERY_LIMIT = 200;

interface ProfileDraft {
  full_name?: string;
  phone?: string;
  address?: string;
}

interface BookPickupPayload {
  pickup_date: string;
  address: string;
  weight_kg: number;
  photo_url: string;
  waste_summary: string;
}

interface AdminUserUpdatePayload {
  full_name: string;
  phone: string;
  address: string;
  ecocoin_balance: number;
  total_waste_kg: number;
  ecocoins_earned_all_time: number;
}

type RewardFormPayload = Omit<RewardProduct, 'id' | 'in_stock'>;

interface ResourcifyContextValue {
  authReady: boolean;
  currentPage: PageRoute;
  adminSection: AdminSection;
  setAdminSection: (section: AdminSection) => void;
  navigate: (page: PageRoute) => void;
  currentUser: ResidentUser | null;
  pickups: PickupRecord[];
  redemptions: RedemptionRecord[];
  allPickups: PickupRecord[];
  allRedemptions: RedemptionRecord[];
  allUsers: ResidentUser[];
  allResidents: ResidentUser[];
  rewards: RewardProduct[];
  signInWithGoogle: (profileDraft?: ProfileDraft) => Promise<{ ok: boolean; error?: string }>;
  updateProfileDetails: (payload: Required<ProfileDraft>) => Promise<void>;
  logout: () => Promise<void>;
  bookPickup: (payload: BookPickupPayload) => Promise<PickupRecord>;
  adminCreatePickup: (residentId: string, payload: BookPickupPayload) => Promise<PickupRecord>;
  redeemReward: (
    product: RewardProduct
  ) => Promise<{ ok: boolean; error?: string; redemption?: RedemptionRecord }>;
  approvePickup: (pickupId: string, verifiedWeightKg: number, note?: string) => Promise<void>;
  rejectPickup: (pickupId: string, reason: string) => Promise<void>;
  deletePickup: (pickupId: string) => Promise<void>;
  markRedemptionFulfilled: (redemptionId: string) => Promise<void>;
  addRewardItem: (payload: RewardFormPayload) => Promise<RewardProduct>;
  updateRewardItem: (id: string, payload: RewardFormPayload) => Promise<void>;
  adjustRewardStock: (id: string, nextStock: number) => Promise<void>;
  deleteRewardItem: (id: string) => Promise<void>;
  updateUserRole: (userId: string, role: UserRole) => Promise<void>;
  adminUpdateUser: (userId: string, payload: AdminUserUpdatePayload) => Promise<void>;
}

const ResourcifyContext = createContext<ResourcifyContextValue | undefined>(undefined);

const VALID_PAGES: PageRoute[] = ['index', 'auth', 'dashboard', 'book_pickup', 'rewards', 'admin'];

function getInitialRoute(): PageRoute {
  const hash = window.location.hash.replace('#', '') as PageRoute;
  if (VALID_PAGES.includes(hash)) {
    return hash;
  }
  return 'index';
}

function mapDocToUser(id: string, data: Record<string, unknown>): ResidentUser {
  return {
    id,
    role: (data.role as UserRole) || 'resident',
    email: String(data.email ?? ''),
    full_name: String(data.full_name ?? 'Resident'),
    phone: String(data.phone ?? ''),
    address: String(data.address ?? ''),
    ecocoin_balance: Number(data.ecocoin_balance ?? 0),
    total_waste_kg: Number(data.total_waste_kg ?? 0),
    ecocoins_earned_all_time: Number(data.ecocoins_earned_all_time ?? 0),
  };
}

function mapDocToPickup(id: string, data: Record<string, unknown>): PickupRecord {
  return {
    id,
    resident_id: String(data.resident_id ?? ''),
    pickup_date: String(data.pickup_date ?? ''),
    address: String(data.address ?? ''),
    weight_kg: Number(data.weight_kg ?? 0),
    photo_url: String(data.photo_url ?? ''),
    waste_summary: String(data.waste_summary ?? ''),
    status: (data.status as PickupRecord['status']) || 'Pending',
    ecocoins_awarded: Number(data.ecocoins_awarded ?? 0),
    reviewer_note: data.reviewer_note ? String(data.reviewer_note) : undefined,
  };
}

function mapDocToReward(id: string, data: Record<string, unknown>): RewardProduct {
  return {
    id,
    name: String(data.name ?? ''),
    partner: String(data.partner ?? ''),
    category: (data.category as RewardProduct['category']) || 'Produce',
    ecocoin_cost: Number(data.ecocoin_cost ?? 0),
    unit_label: String(data.unit_label ?? ''),
    stock: Number(data.stock ?? 0),
    image_url: String(data.image_url ?? ''),
    description: String(data.description ?? ''),
    in_stock: Boolean(data.in_stock ?? true),
  };
}

function mapDocToRedemption(id: string, data: Record<string, unknown>): RedemptionRecord {
  return {
    id,
    resident_id: String(data.resident_id ?? ''),
    reward_name: String(data.reward_name ?? ''),
    partner_name: String(data.partner_name ?? ''),
    ecocoins_spent: Number(data.ecocoins_spent ?? 0),
    redeemed_at: String(data.redeemed_at ?? ''),
    voucher_code: String(data.voucher_code ?? ''),
    status: (data.status as RedemptionRecord['status']) || 'Ready for pickup',
  };
}

export function ResourcifyProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<ResidentUser | null>(null);
  const [currentPage, setCurrentPage] = useState<PageRoute>(getInitialRoute);
  const [adminSection, setAdminSection] = useState<AdminSection>('overview');

  const [allUsers, setAllUsers] = useState<ResidentUser[]>([]);
  const [allPickups, setAllPickups] = useState<PickupRecord[]>([]);
  const [allRedemptions, setAllRedemptions] = useState<RedemptionRecord[]>([]);
  const [rewards, setRewards] = useState<RewardProduct[]>([]);

  const navigate = useCallback((page: PageRoute) => {
    setCurrentPage(page);
    if (window.location.hash !== `#${page}`) {
      window.location.hash = page;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '') as PageRoute;
      if (VALID_PAGES.includes(hash)) {
        setCurrentPage(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const seedRewardsIfEmpty = useCallback(async () => {
    try {
      const snap = await getDocs(query(collection(db, 'rewards'), limit(5)));
      if (snap.empty) {
        const batch = writeBatch(db);
        for (const item of REWARD_PRODUCTS) {
          batch.set(doc(db, 'rewards', item.id), {
            id: item.id,
            name: item.name,
            partner: item.partner,
            category: item.category,
            ecocoin_cost: item.ecocoin_cost,
            unit_label: item.unit_label,
            stock: item.stock,
            image_url: item.image_url,
            description: item.description,
            in_stock: item.in_stock,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'rewards');
    }
  }, []);

  const ensureUserProfile = useCallback(
    async (fbUser: FirebaseUser, draft?: ProfileDraft): Promise<ResidentUser> => {
      const userRef = doc(db, 'users', fbUser.uid);
      const isBootAdmin =
        (fbUser.email ?? '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

      let existingSnap;
      try {
        existingSnap = await getDoc(userRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
      }

      if (existingSnap.exists()) {
        const mapped = mapDocToUser(
          existingSnap.id,
          existingSnap.data() as Record<string, unknown>
        );
        if (mapped.role === 'admin' || isBootAdmin) {
          void seedRewardsIfEmpty();
        }
        return mapped;
      }

      const assignedRole: UserRole = isBootAdmin ? 'admin' : 'resident';
      const newProfilePayload = {
        uid: fbUser.uid,
        role: assignedRole,
        email: fbUser.email ?? '',
        full_name:
          draft?.full_name?.trim() || fbUser.displayName || 'Resourcify Member',
        phone: draft?.phone?.trim() || '',
        address:
          draft?.address?.trim() || '742 Evergreen Terrace, San Francisco, CA 94110',
        ecocoin_balance: 50,
        total_waste_kg: 0,
        ecocoins_earned_all_time: 50,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(userRef, newProfilePayload);
        if (assignedRole === 'admin') {
          await setDoc(doc(db, 'admins', fbUser.uid), {
            uid: fbUser.uid,
            createdAt: serverTimestamp(),
          });
          await seedRewardsIfEmpty();
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${fbUser.uid}`);
      }

      return {
        id: fbUser.uid,
        role: assignedRole,
        email: newProfilePayload.email,
        full_name: newProfilePayload.full_name,
        phone: newProfilePayload.phone,
        address: newProfilePayload.address,
        ecocoin_balance: 50,
        total_waste_kg: 0,
        ecocoins_earned_all_time: 50,
      };
    },
    [seedRewardsIfEmpty]
  );

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setCurrentUser(null);
        setAllUsers([]);
        setAllPickups([]);
        setAllRedemptions([]);
        setRewards([]);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await ensureUserProfile(fbUser);
        setCurrentUser(profile);
        setCurrentPage((prev) => {
          if (prev === 'index' || prev === 'auth') {
            const target: PageRoute = profile.role === 'admin' ? 'admin' : 'dashboard';
            window.location.hash = target;
            return target;
          }
          return prev;
        });
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [ensureUserProfile]);

  // Attach real-time Firestore listeners once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser || !currentUser) return;

    const uid = firebaseUser.uid;
    const isAdmin = currentUser.role === 'admin';

    const unsubRewards = onSnapshot(
      query(collection(db, 'rewards'), limit(QUERY_LIMIT)),
      (snap) => {
        const list = snap.docs.map((d) =>
          mapDocToReward(d.id, d.data() as Record<string, unknown>)
        );
        setRewards(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'rewards');
      }
    );

    const unsubUsers = isAdmin
      ? onSnapshot(
          query(collection(db, 'users'), limit(QUERY_LIMIT)),
          (snap) => {
            const list = snap.docs.map((d) =>
              mapDocToUser(d.id, d.data() as Record<string, unknown>)
            );
            setAllUsers(list);
            const self = list.find((u) => u.id === uid);
            if (self) setCurrentUser(self);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'users');
          }
        )
      : onSnapshot(
          doc(db, 'users', uid),
          (snap) => {
            if (snap.exists()) {
              const userObj = mapDocToUser(
                snap.id,
                snap.data() as Record<string, unknown>
              );
              setCurrentUser(userObj);
              setAllUsers([userObj]);
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, `users/${uid}`);
          }
        );

    const pickupsSource = isAdmin
      ? query(collection(db, 'pickups'), limit(QUERY_LIMIT))
      : query(collection(db, 'pickups'), where('resident_id', '==', uid), limit(QUERY_LIMIT));

    const unsubPickups = onSnapshot(
      pickupsSource,
      (snap) => {
        const list = snap.docs
          .map((d) => mapDocToPickup(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.pickup_date.localeCompare(a.pickup_date));
        setAllPickups(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'pickups');
      }
    );

    const redemptionsSource = isAdmin
      ? query(collection(db, 'redemptions'), limit(QUERY_LIMIT))
      : query(collection(db, 'redemptions'), where('resident_id', '==', uid), limit(QUERY_LIMIT));

    const unsubRedemptions = onSnapshot(
      redemptionsSource,
      (snap) => {
        const list = snap.docs
          .map((d) => mapDocToRedemption(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.redeemed_at.localeCompare(a.redeemed_at));
        setAllRedemptions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'redemptions');
      }
    );

    return () => {
      unsubRewards();
      unsubUsers();
      unsubPickups();
      unsubRedemptions();
    };
  }, [authReady, firebaseUser, currentUser?.role]);

  const signInWithGoogle = useCallback(
    async (profileDraft?: ProfileDraft) => {
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        const profile = await ensureUserProfile(cred.user, profileDraft);
        setCurrentUser(profile);
        if (profile.role === 'admin') {
          setAdminSection('overview');
          navigate('admin');
        } else {
          navigate('dashboard');
        }
        return { ok: true };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to sign in with Google.';
        return { ok: false, error: message };
      }
    },
    [ensureUserProfile, navigate]
  );

  const updateProfileDetails = useCallback(
    async (payload: Required<ProfileDraft>) => {
      if (!currentUser) return;
      const userPath = `users/${currentUser.id}`;
      try {
        await updateDoc(doc(db, 'users', currentUser.id), {
          full_name: payload.full_name.trim(),
          phone: payload.phone.trim(),
          address: payload.address.trim(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    },
    [currentUser]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setCurrentUser(null);
    navigate('index');
  }, [navigate]);

  const bookPickup = useCallback(
    async (payload: BookPickupPayload): Promise<PickupRecord> => {
      if (!currentUser) {
        throw new Error('Authentication required to schedule a pickup.');
      }
      const id = `pk_${Date.now()}`;
      const record: PickupRecord = {
        id,
        resident_id: currentUser.id,
        pickup_date: payload.pickup_date,
        address: payload.address.trim(),
        weight_kg: Number(payload.weight_kg),
        photo_url: payload.photo_url,
        waste_summary: payload.waste_summary.trim() || 'Sorted household recyclables',
        status: 'Pending',
        ecocoins_awarded: 0,
      };

      try {
        await setDoc(doc(db, 'pickups', id), {
          ...record,
          resident_name: currentUser.full_name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `pickups/${id}`);
      }
      return record;
    },
    [currentUser]
  );

  const adminCreatePickup = useCallback(
    async (residentId: string, payload: BookPickupPayload): Promise<PickupRecord> => {
      const targetUser = allUsers.find((u) => u.id === residentId);
      if (!targetUser) {
        throw new Error('Selected resident account was not found.');
      }
      const id = `pk_${Date.now()}`;
      const record: PickupRecord = {
        id,
        resident_id: targetUser.id,
        pickup_date: payload.pickup_date,
        address: payload.address.trim() || targetUser.address,
        weight_kg: Number(payload.weight_kg),
        photo_url: payload.photo_url,
        waste_summary: payload.waste_summary.trim() || 'Sorted household recyclables',
        status: 'Pending',
        ecocoins_awarded: 0,
      };

      try {
        await setDoc(doc(db, 'pickups', id), {
          ...record,
          resident_name: targetUser.full_name,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `pickups/${id}`);
      }
      return record;
    },
    [allUsers]
  );

  const redeemReward = useCallback(
    async (product: RewardProduct) => {
      if (!currentUser) {
        return { ok: false, error: 'Please sign in to redeem rewards.' };
      }
      if (currentUser.ecocoin_balance < product.ecocoin_cost) {
        return {
          ok: false,
          error: `You need ${product.ecocoin_cost - currentUser.ecocoin_balance} more EcoCoins for this reward.`,
        };
      }
      if (product.stock <= 0) {
        return { ok: false, error: 'This reward item is currently out of stock.' };
      }

      const redId = `red_${Date.now()}`;
      const codeNum = Math.floor(1000 + Math.random() * 9000);
      const redeemedAtIso = new Date().toISOString();
      const voucherCode = `RSC-${codeNum}`;

      const batch = writeBatch(db);
      batch.set(doc(db, 'redemptions', redId), {
        id: redId,
        resident_id: currentUser.id,
        resident_name: currentUser.full_name,
        reward_id: product.id,
        reward_name: product.name,
        partner_name: product.partner,
        ecocoins_spent: product.ecocoin_cost,
        redeemed_at: redeemedAtIso,
        voucher_code: voucherCode,
        status: 'Ready for pickup',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', currentUser.id), {
        ecocoin_balance: currentUser.ecocoin_balance - product.ecocoin_cost,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'rewards', product.id), {
        stock: product.stock - 1,
        in_stock: product.stock - 1 > 0,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `redemptions/${redId}`);
      }

      const redemption: RedemptionRecord = {
        id: redId,
        resident_id: currentUser.id,
        reward_name: product.name,
        partner_name: product.partner,
        ecocoins_spent: product.ecocoin_cost,
        redeemed_at: redeemedAtIso,
        voucher_code: voucherCode,
        status: 'Ready for pickup',
      };
      return { ok: true, redemption };
    },
    [currentUser]
  );

  const approvePickup = useCallback(
    async (pickupId: string, verifiedWeightKg: number, note?: string) => {
      const target = allPickups.find((p) => p.id === pickupId);
      if (!target || target.status !== 'Pending') return;

      const resident = allUsers.find((u) => u.id === target.resident_id);
      const cleanWeight = Math.max(0.5, Number(verifiedWeightKg.toFixed(1)));
      const awardedCoins = Math.round(cleanWeight * 10);

      const batch = writeBatch(db);
      const pickupUpdate: Record<string, unknown> = {
        weight_kg: cleanWeight,
        status: 'Approved',
        ecocoins_awarded: awardedCoins,
        updatedAt: serverTimestamp(),
      };
      if (note?.trim()) {
        pickupUpdate.reviewer_note = note.trim();
      }
      batch.update(doc(db, 'pickups', pickupId), pickupUpdate);

      if (resident) {
        batch.update(doc(db, 'users', resident.id), {
          ecocoin_balance: resident.ecocoin_balance + awardedCoins,
          total_waste_kg: Number((resident.total_waste_kg + cleanWeight).toFixed(1)),
          ecocoins_earned_all_time: resident.ecocoins_earned_all_time + awardedCoins,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `pickups/${pickupId}`);
      }
    },
    [allPickups, allUsers]
  );

  const rejectPickup = useCallback(async (pickupId: string, reason: string) => {
    try {
      await updateDoc(doc(db, 'pickups', pickupId), {
        status: 'Rejected',
        ecocoins_awarded: 0,
        reviewer_note:
          reason.trim() ||
          'Sorted items did not meet cleanliness or separation standards.',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `pickups/${pickupId}`);
    }
  }, []);

  const deletePickup = useCallback(async (pickupId: string) => {
    try {
      await deleteDoc(doc(db, 'pickups', pickupId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `pickups/${pickupId}`);
    }
  }, []);

  const markRedemptionFulfilled = useCallback(async (redemptionId: string) => {
    try {
      await updateDoc(doc(db, 'redemptions', redemptionId), {
        status: 'Redeemed',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `redemptions/${redemptionId}`
      );
    }
  }, []);

  const addRewardItem = useCallback(async (payload: RewardFormPayload) => {
    const id = `rew_${Date.now()}`;
    const created: RewardProduct = {
      ...payload,
      id,
      in_stock: payload.stock > 0,
    };
    try {
      await setDoc(doc(db, 'rewards', id), {
        ...created,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rewards/${id}`);
    }
    return created;
  }, []);

  const updateRewardItem = useCallback(async (id: string, payload: RewardFormPayload) => {
    try {
      await updateDoc(doc(db, 'rewards', id), {
        ...payload,
        in_stock: payload.stock > 0,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rewards/${id}`);
    }
  }, []);

  const adjustRewardStock = useCallback(async (id: string, nextStock: number) => {
    const cleanStock = Math.max(0, Math.round(nextStock));
    try {
      await updateDoc(doc(db, 'rewards', id), {
        stock: cleanStock,
        in_stock: cleanStock > 0,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rewards/${id}`);
    }
  }, []);

  const deleteRewardItem = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'rewards', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `rewards/${id}`);
    }
  }, []);

  const updateUserRole = useCallback(async (userId: string, role: UserRole) => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', userId), {
      role,
      updatedAt: serverTimestamp(),
    });
    if (role === 'admin') {
      batch.set(doc(db, 'admins', userId), {
        uid: userId,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', userId));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  }, []);

  const adminUpdateUser = useCallback(
    async (userId: string, payload: AdminUserUpdatePayload) => {
      try {
        await updateDoc(doc(db, 'users', userId), {
          full_name: payload.full_name.trim(),
          phone: payload.phone.trim(),
          address: payload.address.trim(),
          ecocoin_balance: Math.max(0, Math.round(payload.ecocoin_balance)),
          total_waste_kg: Math.max(0, Number(payload.total_waste_kg.toFixed(1))),
          ecocoins_earned_all_time: Math.max(
            0,
            Math.round(payload.ecocoins_earned_all_time)
          ),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
      }
    },
    []
  );

  const pickups = currentUser
    ? allPickups.filter((p) => p.resident_id === currentUser.id)
    : [];

  const redemptions = currentUser
    ? allRedemptions.filter((r) => r.resident_id === currentUser.id)
    : [];

  const allResidents = allUsers.filter((u) => u.role === 'resident');

  return (
    <ResourcifyContext.Provider
      value={{
        authReady,
        currentPage,
        adminSection,
        setAdminSection,
        navigate,
        currentUser,
        pickups,
        redemptions,
        allPickups,
        allRedemptions,
        allUsers,
        allResidents,
        rewards,
        signInWithGoogle,
        updateProfileDetails,
        logout,
        bookPickup,
        adminCreatePickup,
        redeemReward,
        approvePickup,
        rejectPickup,
        deletePickup,
        markRedemptionFulfilled,
        addRewardItem,
        updateRewardItem,
        adjustRewardStock,
        deleteRewardItem,
        updateUserRole,
        adminUpdateUser,
      }}
    >
      {children}
    </ResourcifyContext.Provider>
  );
}

export function useResourcify() {
  const ctx = useContext(ResourcifyContext);
  if (!ctx) {
    throw new Error('useResourcify must be used inside ResourcifyProvider');
  }
  return ctx;
}
