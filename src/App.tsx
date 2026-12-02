import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Settings,
  CreditCard,
  ShoppingBag,
  Fuel,
  HeartPulse,
  Laptop,
  Receipt,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Trash2,
  Edit3,
  Download,
  Upload,
  X,
  Check,
  Sparkles,
  Info,
  Store,
  Smartphone,
  ShieldCheck,
  HardDrive,
  Link2,
  Unlink,
  FolderSync,
  Award,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

// ============================================================================
// 1. DOMAIN TYPES & INTERFACES
// ============================================================================

export type CardType = 'absa' | 'discovery';

export interface PartnerStore {
  id: string;
  name: string;
  /** True for physical card-present in-store (counts toward R3,000 Groceries sub-cap) */
  isInStore?: boolean;
}

export interface RewardCategory {
  id: string;
  name: string;
  iconName: 'groceries' | 'fuel' | 'health' | 'digital' | 'general';
  hardCap: number;
  /** Optional sub-cap for physical in-store spend (e.g., Groceries R3,000 in-store vs R4,000 combined) */
  inStoreSubCap?: number;
  earnRate: number; // Percentage, e.g., 30 for 30%
  stores: PartnerStore[];
}

export interface DiscoveryPartnerStore {
  id: string;
  name: string;
  program: 'HealthyFood' | 'HealthyCare' | 'HealthyGear' | 'Fuel & Transport' | 'Retail & Miles+';
  /** Percentage earned back in Discovery Miles value on Gold Tier + Vitality Gold */
  earnRatePercent: number;
}

export interface DiscoveryGoldConfig {
  tierLabel: string;
  /** Base earn % on non-partner Discovery Credit Card spend (e.g. 1% = 10 Miles per R100) */
  baseEarnPercent: number;
  stores: DiscoveryPartnerStore[];
}

export interface Transaction {
  id: string;
  amount: number;
  storeName: string;
  storeId?: string;
  categoryId: string;
  isInStore: boolean;
  cardUsed: CardType;
  date: string; // YYYY-MM-DD in local time
  note?: string;
  createdAt: number;
}

export interface CycleRange {
  start: Date;
  end: Date;
  startStr: string; // YYYY-MM-DD
  endStr: string; // YYYY-MM-DD
  label: string;
  daysRemaining: number;
  isCurrent: boolean;
  isFuture: boolean;
}

export interface CategoryMetrics {
  category: RewardCategory;
  absaTotalSpent: number;
  /** Total qualifying spend eligible for 30% partner cashback (respects R3,000 in-store sub-cap & R4,000 pool) */
  absaQualifyingSpend: number;
  absaInStoreSpent: number;
  /** Qualifying in-store spend capped at R3,000 */
  absaInStoreQualifying: number;
  /** In-store spend exceeding R3,000 sub-cap (earns 0% partner cashback) */
  absaInStoreExcess: number;
  absaOnlineSpent: number;
  discoverySpent: number;
  combinedRemaining: number;
  inStoreRemaining?: number;
  estimatedCashback: number;
  isCombinedCapped: boolean;
  isInStoreCapped: boolean;
}

export interface AppBackupPayload {
  version: number;
  exportedAt: string;
  transactions: Transaction[];
  categories: RewardCategory[];
  discoveryConfig?: DiscoveryGoldConfig;
}

export interface FileSyncState {
  isSupported: boolean;
  isLinked: boolean;
  storageMode: 'none' | 'native-fs';
  needsReconnect: boolean;
  fileName: string | null;
  lastSyncedAt: string | null;
  error: string | null;
}

// ============================================================================
// 2. DEFAULT CONFIGURATION (ABSA TIER 5 & DISCOVERY GOLD × VITALITY GOLD)
// ============================================================================

export const DEFAULT_CATEGORIES: RewardCategory[] = [
  {
    id: 'groceries',
    name: 'Groceries',
    iconName: 'groceries',
    hardCap: 4000,
    inStoreSubCap: 3000,
    earnRate: 30,
    stores: [
      { id: 'checkers', name: 'Checkers', isInStore: true },
      { id: 'shoprite', name: 'Shoprite', isInStore: true },
      { id: 'woolworths', name: 'Woolworths', isInStore: true },
      { id: 'flm', name: "Food Lover's Market", isInStore: true },
      { id: 'sixty60', name: 'Sixty60', isInStore: false },
    ],
  },
  {
    id: 'fuel',
    name: 'Fuel',
    iconName: 'fuel',
    hardCap: 3000,
    earnRate: 30,
    stores: [
      { id: 'sasol', name: 'Sasol', isInStore: true },
      { id: 'shell', name: 'Shell', isInStore: true },
    ],
  },
  {
    id: 'health',
    name: 'Health & Beauty',
    iconName: 'health',
    hardCap: 3000,
    earnRate: 30,
    stores: [{ id: 'clicks', name: 'Clicks', isInStore: true }],
  },
  {
    id: 'digital',
    name: 'Digital & Lifestyle',
    iconName: 'digital',
    hardCap: 3000,
    earnRate: 30,
    stores: [{ id: 'takealot', name: 'Takealot', isInStore: false }],
  },
];

export const DEFAULT_DISCOVERY_GOLD_CONFIG: DiscoveryGoldConfig = {
  tierLabel: 'Discovery Bank Gold × Vitality Gold',
  baseEarnPercent: 1,
  stores: [
    { id: 'disc-checkers', name: 'Checkers', program: 'HealthyFood', earnRatePercent: 25 },
    { id: 'disc-sixty60', name: 'Sixty60', program: 'HealthyFood', earnRatePercent: 25 },
    { id: 'disc-woolworths', name: 'Woolworths', program: 'HealthyFood', earnRatePercent: 25 },
    { id: 'disc-clicks', name: 'Clicks', program: 'HealthyCare', earnRatePercent: 25 },
    { id: 'disc-dischem', name: 'Dis-Chem', program: 'HealthyCare', earnRatePercent: 25 },
    { id: 'disc-sportsmans', name: 'Sportsmans Warehouse', program: 'HealthyGear', earnRatePercent: 25 },
    { id: 'disc-totalsports', name: 'Totalsports', program: 'HealthyGear', earnRatePercent: 25 },
    { id: 'disc-shell', name: 'Shell', program: 'Fuel & Transport', earnRatePercent: 15 },
    { id: 'disc-bp', name: 'BP', program: 'Fuel & Transport', earnRatePercent: 15 },
    { id: 'disc-uber', name: 'Uber', program: 'Fuel & Transport', earnRatePercent: 15 },
    { id: 'disc-takealot', name: 'Takealot', program: 'Retail & Miles+', earnRatePercent: 10 },
  ],
};

// ============================================================================
// 3. DATE, CURRENCY, CHANNEL & REWARDS CALCULATION HELPERS
// ============================================================================

export function toLocalDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function formatZAR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-ZA', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
  return `R ${formatted}`;
}

export function formatMiles(miles: number): string {
  const safe = Number.isFinite(miles) ? Math.round(miles) : 0;
  return `Đ ${new Intl.NumberFormat('en-ZA', { maximumFractionDigits: 0 }).format(safe)}`;
}

export function formatFullHumanDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString('en-ZA', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Checks whether a store name/id represents Sixty60 Online (Card-Not-Present).
 * Plain "Checkers", "Checkers Hyper", "Shoprite", etc. always return false (In-Store).
 */
export function isSixty60Store(storeName: string, storeId?: string): boolean {
  const cleanId = (storeId || '').trim().toLowerCase();
  if (cleanId === 'sixty60' || cleanId === 'disc-sixty60' || cleanId === '6060') return true;
  if (cleanId === 'checkers' || cleanId === 'disc-checkers' || cleanId === 'shoprite') return false;

  const cleanName = (storeName || '').trim().toLowerCase();
  return cleanName.includes('sixty60') || cleanName.includes('6060');
}

export function resolveIsInStoreChannel(
  tx: Pick<Transaction, 'categoryId' | 'storeId' | 'storeName' | 'isInStore'>,
  categories: RewardCategory[]
): boolean {
  if (tx.categoryId === 'groceries') {
    if (isSixty60Store(tx.storeName, tx.storeId)) return false;
    const grocCat = categories.find((c) => c.id === 'groceries');
    const matchedStore = grocCat?.stores.find(
      (s) =>
        (tx.storeId && s.id === tx.storeId) ||
        s.name.trim().toLowerCase() === tx.storeName.trim().toLowerCase()
    );
    if (matchedStore && typeof matchedStore.isInStore === 'boolean') {
      return matchedStore.isInStore;
    }
    return true;
  }
  if (typeof tx.isInStore === 'boolean') return tx.isInStore;
  return !isSixty60Store(tx.storeName, tx.storeId);
}

/**
 * Absa Accrual Cycle: 16th of a month to 15th of the following month.
 */
export function getAbsaCycle(referenceDate: Date, offset = 0): CycleRange {
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0,
    0
  );
  const startMonthOffset = ref.getDate() >= 16 ? 0 : -1;
  const start = new Date(ref.getFullYear(), ref.getMonth() + startMonthOffset + offset, 16, 12, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 15, 12, 0, 0, 0);

  const today = new Date();
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0, 0);

  const isCurrent = todayMid >= start && todayMid <= end;
  const isFuture = start > todayMid;

  let daysRemaining = 0;
  if (isCurrent) {
    const msPerDay = 1000 * 60 * 60 * 24;
    daysRemaining = Math.max(0, Math.round((end.getTime() - todayMid.getTime()) / msPerDay) + 1);
  } else if (isFuture) {
    const msPerDay = 1000 * 60 * 60 * 24;
    daysRemaining = Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
  }

  const startMonthLabel = start.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
  const endMonthLabel = end.toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return {
    start,
    end,
    startStr: toLocalDateStr(start),
    endStr: toLocalDateStr(end),
    label: `${startMonthLabel} – ${endMonthLabel}`,
    daysRemaining,
    isCurrent,
    isFuture,
  };
}

/**
 * Discovery Miles Cycle: 1st to last day of the calendar month.
 */
export function getDiscoveryCycle(referenceDate: Date, offset = 0): CycleRange {
  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + offset,
    1,
    12,
    0,
    0,
    0
  );
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 12, 0, 0, 0);

  const today = new Date();
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0, 0);

  const isCurrent = todayMid >= start && todayMid <= end;
  const isFuture = start > todayMid;

  let daysRemaining = 0;
  if (isCurrent) {
    const msPerDay = 1000 * 60 * 60 * 24;
    daysRemaining = Math.max(0, Math.round((end.getTime() - todayMid.getTime()) / msPerDay) + 1);
  } else if (isFuture) {
    const msPerDay = 1000 * 60 * 60 * 24;
    daysRemaining = Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
  }

  const monthLabel = start.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });

  return {
    start,
    end,
    startStr: toLocalDateStr(start),
    endStr: toLocalDateStr(end),
    label: `1 – ${end.getDate()} ${monthLabel}`,
    daysRemaining,
    isCurrent,
    isFuture,
  };
}

export function isDateInCycle(dateStr: string, cycle: CycleRange): boolean {
  return dateStr >= cycle.startStr && dateStr <= cycle.endStr;
}

export function getDiscoveryStoreRate(
  storeName: string,
  config: DiscoveryGoldConfig
): { earnRatePercent: number; program: string; matchedStoreName: string } {
  const clean = storeName.trim().toLowerCase();
  const matched = config.stores.find((s) => {
    const sClean = s.name.trim().toLowerCase();
    if (sClean === 'checkers' && clean.includes('sixty60')) return false;
    return clean === sClean || clean.includes(sClean);
  });

  if (matched) {
    return {
      earnRatePercent: matched.earnRatePercent,
      program: matched.program,
      matchedStoreName: matched.name,
    };
  }

  return {
    earnRatePercent: config.baseEarnPercent,
    program: 'Base Card Spend',
    matchedStoreName: storeName || 'Other Store',
  };
}

/**
 * Calculates Discovery Miles (Đ) and ZAR equivalent (Đ 10 = R 1.00).
 */
export function calculateDiscoveryMilesForTx(
  amount: number,
  storeName: string,
  config: DiscoveryGoldConfig
): { miles: number; randValue: number; earnRatePercent: number; program: string } {
  const { earnRatePercent, program } = getDiscoveryStoreRate(storeName, config);
  const randValue = Math.max(0, amount) * (earnRatePercent / 100);
  const miles = Math.round(randValue * 10);
  return { miles, randValue, earnRatePercent, program };
}

/**
 * Calculates Absa Tier 5 Category metrics for a given cycle, enforcing:
 * - Total Grocery Pool Cap = R4,000 (shared between In-Store and Sixty60 Online)
 * - In-Store Card-Present Sub-Cap = R3,000 max (excess over R3,000 earns 0% partner earn)
 */
export function calculateCategoryMetrics(
  category: RewardCategory,
  cycleTransactions: Transaction[],
  allCategories: RewardCategory[]
): CategoryMetrics {
  const catTxs = cycleTransactions.filter((t) => t.categoryId === category.id);
  const absaTxs = catTxs.filter((t) => t.cardUsed === 'absa');
  const discTxs = catTxs.filter((t) => t.cardUsed === 'discovery');

  const absaTotalSpent = absaTxs.reduce((sum, t) => sum + t.amount, 0);
  const discoverySpent = discTxs.reduce((sum, t) => sum + t.amount, 0);

  let absaInStoreSpent = 0;
  let absaOnlineSpent = 0;

  for (const tx of absaTxs) {
    const isInStore = resolveIsInStoreChannel(tx, allCategories);
    if (isInStore) {
      absaInStoreSpent += tx.amount;
    } else {
      absaOnlineSpent += tx.amount;
    }
  }

  const combinedRemaining = Math.max(0, category.hardCap - absaTotalSpent);

  let absaInStoreQualifying = absaInStoreSpent;
  let absaInStoreExcess = 0;
  let inStoreRemaining: number | undefined = undefined;

  if (typeof category.inStoreSubCap === 'number') {
    absaInStoreQualifying = Math.min(absaInStoreSpent, category.inStoreSubCap);
    absaInStoreExcess = Math.max(0, absaInStoreSpent - category.inStoreSubCap);
    const subCapLeft = Math.max(0, category.inStoreSubCap - absaInStoreSpent);
    inStoreRemaining = Math.min(subCapLeft, combinedRemaining);
  }

  const absaQualifyingSpend = Math.min(
    category.hardCap,
    absaInStoreQualifying + absaOnlineSpent
  );
  const estimatedCashback = absaQualifyingSpend * (category.earnRate / 100);

  return {
    category,
    absaTotalSpent,
    absaQualifyingSpend,
    absaInStoreSpent,
    absaInStoreQualifying,
    absaInStoreExcess,
    absaOnlineSpent,
    discoverySpent,
    combinedRemaining,
    inStoreRemaining,
    estimatedCashback,
    isCombinedCapped: combinedRemaining <= 0,
    isInStoreCapped: typeof inStoreRemaining === 'number' && inStoreRemaining <= 0,
  };
}

// ============================================================================
// 4. STORAGE & DEVICE DISK FILE SYNC LAYER
// ============================================================================

const STORAGE_KEYS = {
  TRANSACTIONS: 'sa_rewards_tracker_transactions_v2',
  CATEGORIES: 'sa_rewards_tracker_categories_v2',
  DISCOVERY: 'sa_rewards_tracker_discovery_v2',
};

const IDB_DB_NAME = 'sa_rewards_disk_handles_db';
const IDB_STORE_NAME = 'handles';
const IDB_HANDLE_KEY = 'primary_ledger_handle';
const IDB_LEDGER_MIRROR_KEY = 'primary_ledger_json_mirror';

interface FileSystemWritableFileStreamLike {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  name: string;
  getFile?: () => Promise<File>;
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

function openHandleDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveHandleToIndexedDB(handle: FileSystemFileHandleLike): Promise<void> {
  const db = await openHandleDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).put(handle, IDB_HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function loadHandleFromIndexedDB(): Promise<FileSystemFileHandleLike | null> {
  const db = await openHandleDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const req = tx.objectStore(IDB_STORE_NAME).get(IDB_HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemFileHandleLike) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function clearHandleFromIndexedDB(): Promise<void> {
  const db = await openHandleDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).delete(IDB_HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function saveLedgerMirrorToIndexedDB(jsonContent: string): Promise<void> {
  const db = await openHandleDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).put(jsonContent, IDB_LEDGER_MIRROR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function loadLedgerMirrorFromIndexedDB(): Promise<string | null> {
  const db = await openHandleDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const req = tx.objectStore(IDB_STORE_NAME).get(IDB_LEDGER_MIRROR_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

class LocalStorageService {
  private notifyDiskSync(jsonContent: string): void {
    saveLedgerMirrorToIndexedDB(jsonContent).catch(() => {});
    localFileSync.syncJsonToDisk(jsonContent).catch(() => {});
  }

  public async getCategories(): Promise<RewardCategory[]> {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CATEGORIES);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(DEFAULT_CATEGORIES));
        return DEFAULT_CATEGORIES;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CATEGORIES;
    } catch {
      return DEFAULT_CATEGORIES;
    }
  }

  public async saveCategories(categories: RewardCategory[]): Promise<void> {
    localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
    this.notifyDiskSync(await this.exportJSON());
  }

  public async getDiscoveryConfig(): Promise<DiscoveryGoldConfig> {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DISCOVERY);
      if (!raw) {
        localStorage.setItem(
          STORAGE_KEYS.DISCOVERY,
          JSON.stringify(DEFAULT_DISCOVERY_GOLD_CONFIG)
        );
        return DEFAULT_DISCOVERY_GOLD_CONFIG;
      }
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.stores)) {
        return parsed as DiscoveryGoldConfig;
      }
      return DEFAULT_DISCOVERY_GOLD_CONFIG;
    } catch {
      return DEFAULT_DISCOVERY_GOLD_CONFIG;
    }
  }

  public async saveDiscoveryConfig(config: DiscoveryGoldConfig): Promise<void> {
    localStorage.setItem(STORAGE_KEYS.DISCOVERY, JSON.stringify(config));
    this.notifyDiskSync(await this.exportJSON());
  }

  public async getTransactions(): Promise<Transaction[]> {
    try {
      const categories = await this.getCategories();
      const raw = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((tx: Transaction) => ({
          ...tx,
          isInStore: resolveIsInStoreChannel(tx, categories),
        }))
        .sort((a: Transaction, b: Transaction) =>
          b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)
        );
    } catch {
      return [];
    }
  }

  public async saveTransaction(tx: Transaction): Promise<Transaction[]> {
    const categories = await this.getCategories();
    const normalizedTx: Transaction = {
      ...tx,
      isInStore: resolveIsInStoreChannel(tx, categories),
    };
    const existing = await this.getTransactions();
    const updated = [normalizedTx, ...existing].sort((a, b) =>
      b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)
    );
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(updated));
    this.notifyDiskSync(await this.exportJSON());
    return updated;
  }

  public async updateTransaction(tx: Transaction): Promise<Transaction[]> {
    const categories = await this.getCategories();
    const normalizedTx: Transaction = {
      ...tx,
      isInStore: resolveIsInStoreChannel(tx, categories),
    };
    const existing = await this.getTransactions();
    const updated = existing
      .map((item) => (item.id === normalizedTx.id ? normalizedTx : item))
      .sort((a, b) =>
        b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)
      );
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(updated));
    this.notifyDiskSync(await this.exportJSON());
    return updated;
  }

  public async deleteTransaction(id: string): Promise<Transaction[]> {
    const existing = await this.getTransactions();
    const updated = existing.filter((item) => item.id !== id);
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(updated));
    this.notifyDiskSync(await this.exportJSON());
    return updated;
  }

  public async exportJSON(): Promise<string> {
    const [transactions, categories, discoveryConfig] = await Promise.all([
      this.getTransactions(),
      this.getCategories(),
      this.getDiscoveryConfig(),
    ]);
    const payload: AppBackupPayload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      transactions,
      categories,
      discoveryConfig,
    };
    return JSON.stringify(payload, null, 2);
  }

  public async importJSON(
    jsonString: string,
    mode: 'merge' | 'replace'
  ): Promise<{
    transactions: Transaction[];
    categories: RewardCategory[];
    discoveryConfig: DiscoveryGoldConfig;
    importedCount: number;
  }> {
    const parsed = JSON.parse(jsonString);
    if (!parsed || !Array.isArray(parsed.transactions)) {
      throw new Error('Invalid backup JSON: missing transactions array.');
    }

    const categories: RewardCategory[] =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : await this.getCategories();

    const discoveryConfig: DiscoveryGoldConfig =
      parsed.discoveryConfig && Array.isArray(parsed.discoveryConfig.stores)
        ? parsed.discoveryConfig
        : await this.getDiscoveryConfig();

    const validIncoming: Transaction[] = parsed.transactions
      .filter(
        (t: unknown): t is Transaction =>
          Boolean(t) &&
          typeof (t as Transaction).id === 'string' &&
          typeof (t as Transaction).amount === 'number' &&
          typeof (t as Transaction).date === 'string'
      )
      .map((t: Transaction) => ({
        ...t,
        isInStore: resolveIsInStoreChannel(t, categories),
      }));

    let finalTransactions: Transaction[];
    if (mode === 'replace') {
      finalTransactions = validIncoming;
    } else {
      const current = await this.getTransactions();
      const map = new Map<string, Transaction>();
      current.forEach((t) => map.set(t.id, t));
      validIncoming.forEach((t) => map.set(t.id, t));
      finalTransactions = Array.from(map.values());
    }

    finalTransactions.sort((a, b) =>
      b.date === a.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)
    );

    localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
    localStorage.setItem(STORAGE_KEYS.DISCOVERY, JSON.stringify(discoveryConfig));
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(finalTransactions));

    return {
      transactions: finalTransactions,
      categories,
      discoveryConfig,
      importedCount: validIncoming.length,
    };
  }

  public async exportCSV(): Promise<string> {
    const [transactions, categories, discoveryConfig] = await Promise.all([
      this.getTransactions(),
      this.getCategories(),
      this.getDiscoveryConfig(),
    ]);
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    const headers = [
      'Date',
      'Store',
      'Category',
      'Channel',
      'Card Used',
      'Amount (ZAR)',
      'Est. Discovery Miles',
      'Note',
      'Absa Cycle',
      'Discovery Cycle',
    ];

    const rows = transactions.map((tx) => {
      const txDate = parseLocalDate(tx.date);
      const absaCycle = getAbsaCycle(txDate, 0);
      const discCycle = getDiscoveryCycle(txDate, 0);
      const catName =
        tx.categoryId === 'general' ? 'General / Other' : catMap.get(tx.categoryId) || tx.categoryId;
      const isInStore = resolveIsInStoreChannel(tx, categories);
      const milesInfo =
        tx.cardUsed === 'discovery'
          ? calculateDiscoveryMilesForTx(tx.amount, tx.storeName, discoveryConfig).miles
          : 0;

      const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

      return [
        escapeCsv(tx.date),
        escapeCsv(tx.storeName),
        escapeCsv(catName),
        escapeCsv(isInStore ? 'In-Store' : 'Online'),
        escapeCsv(tx.cardUsed === 'absa' ? 'Absa Credit' : 'Discovery Credit'),
        tx.amount.toFixed(2),
        milesInfo,
        escapeCsv(tx.note || ''),
        escapeCsv(absaCycle.label),
        escapeCsv(discCycle.label),
      ].join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  }
}

export const storageService = new LocalStorageService();

class LocalFileSyncManager {
  private fileHandle: FileSystemFileHandleLike | null = null;
  private storageMode: 'none' | 'native-fs' = 'none';
  private needsReconnect = false;
  private fileName: string | null = null;
  private lastSyncedAt: string | null = null;
  private error: string | null = null;
  private listeners = new Set<(state: FileSyncState) => void>();

  public isFilePickerSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'showSaveFilePicker' in window &&
      typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function'
    );
  }

  public isOpenPickerSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'showOpenFilePicker' in window &&
      typeof (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker === 'function'
    );
  }

  public getState(): FileSyncState {
    return {
      isSupported: this.isFilePickerSupported(),
      isLinked: this.storageMode === 'native-fs' && this.fileHandle !== null,
      storageMode: this.storageMode,
      needsReconnect: this.needsReconnect,
      fileName: this.fileName,
      lastSyncedAt: this.lastSyncedAt,
      error: this.error,
    };
  }

  public subscribe(listener: (state: FileSyncState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snapshot = this.getState();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  private formatNow(): string {
    return new Date().toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
  }

  /**
   * Restores a previously linked FileSystemFileHandle from IndexedDB on reload,
   * and reads transactions directly from the disk file if permission is granted.
   */
  public async restorePersistedLink(): Promise<{
    restoredTransactions?: Transaction[];
    restoredCategories?: RewardCategory[];
    restoredDiscoveryConfig?: DiscoveryGoldConfig;
  }> {
    const savedHandle = await loadHandleFromIndexedDB();
    if (!savedHandle) {
      this.notify();
      return {};
    }

    this.fileHandle = savedHandle;
    this.storageMode = 'native-fs';
    this.fileName = savedHandle.name || 'sa-rewards-ledger.json';

    try {
      if (savedHandle.queryPermission) {
        const perm = await savedHandle.queryPermission({ mode: 'readwrite' });
        this.needsReconnect = perm !== 'granted';
      } else {
        this.needsReconnect = false;
      }

      if (!this.needsReconnect && savedHandle.getFile) {
        const file = await savedHandle.getFile();
        const rawText = await file.text();
        if (rawText && rawText.trim().length > 2) {
          const imported = await storageService.importJSON(rawText, 'replace');
          this.lastSyncedAt = this.formatNow();
          this.notify();
          return {
            restoredTransactions: imported.transactions,
            restoredCategories: imported.categories,
            restoredDiscoveryConfig: imported.discoveryConfig,
          };
        }
      }
    } catch {
      this.needsReconnect = true;
    }

    this.notify();
    return {};
  }

  /**
   * Prompts the user to create and link a real JSON file directly on their device disk.
   * Uses showSaveFilePicker on desktop Chrome/Edge, and iOS Share Sheet ("Save to Files") / Download on iPhone Safari.
   */
  public async createAndLinkLocalFile(): Promise<{
    mode: 'live-handle' | 'ios-files-export';
    fileName: string;
  }> {
    const jsonContent = await storageService.exportJSON();
    const suggestedName = `sa-rewards-ledger-${toLocalDateStr(new Date())}.json`;

    if (this.isFilePickerSupported()) {
      try {
        const picker = (
          window as unknown as {
            showSaveFilePicker: (opts?: unknown) => Promise<FileSystemFileHandleLike>;
          }
        ).showSaveFilePicker;

        const handle = await picker({
          suggestedName,
          types: [
            {
              description: 'SA Rewards Ledger JSON',
              accept: { 'application/json': ['.json'] },
            },
          ],
        });

        const writable = await handle.createWritable();
        await writable.write(jsonContent);
        await writable.close();

        this.fileHandle = handle;
        this.storageMode = 'native-fs';
        this.needsReconnect = false;
        this.fileName = handle.name || suggestedName;
        this.lastSyncedAt = this.formatNow();
        this.error = null;
        await saveHandleToIndexedDB(handle);
        this.notify();

        return { mode: 'live-handle', fileName: this.fileName };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new Error('File creation cancelled.');
        }
        throw new Error(
          'Unable to open the device file picker here. Open the app directly in Safari/Chrome to save a file.'
        );
      }
    }

    // iOS Safari / Mobile Fallback: Use Web Share API with File ("Save to Files") or direct download
    const fileBlob = new Blob([jsonContent], { type: 'application/json' });
    const fileObj = new File([fileBlob], suggestedName, { type: 'application/json' });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [fileObj] })
    ) {
      try {
        await navigator.share({
          files: [fileObj],
          title: suggestedName,
        });
        this.lastSyncedAt = this.formatNow();
        this.notify();
        return { mode: 'ios-files-export', fileName: suggestedName };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new Error('Save to Files cancelled.');
        }
      }
    }

    // Standard Safari file download fallback -> saves straight to iPhone Files > Downloads
    const url = URL.createObjectURL(fileBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = suggestedName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    this.lastSyncedAt = this.formatNow();
    this.notify();
    return { mode: 'ios-files-export', fileName: suggestedName };
  }

  /**
   * Opens an existing JSON file from the device disk (or iPhone Files app via file input fallback),
   * loads its ledger into the app, and keeps it linked where supported.
   */
  public async openAndLinkExistingFile(): Promise<{
    fileName: string;
    importedCount: number;
    transactions: Transaction[];
    categories: RewardCategory[];
    discoveryConfig: DiscoveryGoldConfig;
  }> {
    if (this.isOpenPickerSupported()) {
      try {
        const openPicker = (
          window as unknown as {
            showOpenFilePicker: (opts?: unknown) => Promise<FileSystemFileHandleLike[]>;
          }
        ).showOpenFilePicker;

        const [handle] = await openPicker({
          multiple: false,
          types: [
            {
              description: 'SA Rewards Ledger JSON',
              accept: { 'application/json': ['.json'] },
            },
          ],
        });

        if (!handle || !handle.getFile) {
          throw new Error('Could not read the selected file.');
        }

        const file = await handle.getFile();
        const rawText = await file.text();
        const imported = await storageService.importJSON(rawText, 'replace');

        this.fileHandle = handle;
        this.storageMode = 'native-fs';
        this.needsReconnect = false;
        this.fileName = handle.name || file.name;
        this.lastSyncedAt = this.formatNow();
        this.error = null;
        await saveHandleToIndexedDB(handle);
        this.notify();

        return {
          fileName: this.fileName,
          importedCount: imported.importedCount,
          transactions: imported.transactions,
          categories: imported.categories,
          discoveryConfig: imported.discoveryConfig,
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new Error('File selection cancelled.');
        }
        throw err instanceof Error ? err : new Error('Failed to open local file.');
      }
    }

    // iOS Safari / Mobile Fallback: Open iPhone Files picker via <input type="file">
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json,text/plain';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          reject(new Error('File selection cancelled.'));
          return;
        }
        try {
          const rawText = await file.text();
          const imported = await storageService.importJSON(rawText, 'replace');
          this.lastSyncedAt = this.formatNow();
          this.notify();
          resolve({
            fileName: file.name,
            importedCount: imported.importedCount,
            transactions: imported.transactions,
            categories: imported.categories,
            discoveryConfig: imported.discoveryConfig,
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Invalid JSON ledger file.'));
        }
      };
      input.click();
    });
  }

  /**
   * Re-requests write permission for a persisted disk handle after a browser reload,
   * reads the disk file first so disk data is never lost, and re-enables live sync.
   */
  public async reconnectHandle(): Promise<{
    ok: boolean;
    transactions?: Transaction[];
    categories?: RewardCategory[];
    discoveryConfig?: DiscoveryGoldConfig;
  }> {
    if (!this.fileHandle) return { ok: false };
    try {
      if (this.fileHandle.requestPermission) {
        const perm = await this.fileHandle.requestPermission({ mode: 'readwrite' });
        if (perm !== 'granted') {
          this.error = 'Permission denied to write to the local file.';
          this.notify();
          return { ok: false };
        }
      }

      this.needsReconnect = false;
      this.error = null;

      let loadedTxs: Transaction[] | undefined;
      let loadedCats: RewardCategory[] | undefined;
      let loadedDisc: DiscoveryGoldConfig | undefined;

      if (this.fileHandle.getFile) {
        try {
          const file = await this.fileHandle.getFile();
          const rawText = await file.text();
          if (rawText && rawText.trim().length > 2) {
            const imported = await storageService.importJSON(rawText, 'replace');
            loadedTxs = imported.transactions;
            loadedCats = imported.categories;
            loadedDisc = imported.discoveryConfig;
          }
        } catch {
          // Proceed to write current state if newly created/empty
        }
      }

      const jsonContent = await storageService.exportJSON();
      await this.syncJsonToDisk(jsonContent);
      return {
        ok: true,
        transactions: loadedTxs,
        categories: loadedCats,
        discoveryConfig: loadedDisc,
      };
    } catch {
      this.error = 'Could not reconnect to disk file.';
      this.notify();
      return { ok: false };
    }
  }

  public async unlinkFile(): Promise<void> {
    this.fileHandle = null;
    this.storageMode = 'none';
    this.needsReconnect = false;
    this.fileName = null;
    this.lastSyncedAt = null;
    this.error = null;
    await clearHandleFromIndexedDB();
    this.notify();
  }

  public async syncJsonToDisk(jsonContent: string): Promise<void> {
    if (this.storageMode !== 'native-fs' || !this.fileHandle) return;
    if (this.needsReconnect) return;

    try {
      const writable = await this.fileHandle.createWritable();
      await writable.write(jsonContent);
      await writable.close();
      this.lastSyncedAt = this.formatNow();
      this.error = null;
      this.notify();
    } catch {
      this.needsReconnect = true;
      this.error = 'Disk file permission paused. Tap Reconnect to resume saving.';
      this.notify();
    }
  }
}

export const localFileSync = new LocalFileSyncManager();

// ============================================================================
// 5. PWA SETUP (HIGH-RES RASTER PNG APPLE-TOUCH-ICON & MANIFEST)
// ============================================================================

function renderAppIconPng(size: number): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#065f46');
    grad.addColorStop(1, '#10b981');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(2, size * 0.045);
    const cardW = size * 0.64;
    const cardH = size * 0.42;
    const cardX = (size - cardW) / 2;
    const cardY = size * 0.31;
    const r = size * 0.07;

    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, r);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(cardX, cardY + cardH * 0.24, cardW, cardH * 0.16);

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(cardX + cardW * 0.82, cardY + cardH * 0.72, size * 0.075, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(size * 0.14)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ZAR', size / 2, size * 0.22);

    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

function usePwaSetup() {
  useEffect(() => {
    const icon180 = renderAppIconPng(180);
    const icon512 = renderAppIconPng(512);

    const setAppleIcon = (sizes?: string) => {
      const selector = sizes
        ? `link[rel="apple-touch-icon"][sizes="${sizes}"]`
        : 'link[rel="apple-touch-icon"]:not([sizes])';
      let link = document.querySelector(selector) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'apple-touch-icon';
        if (sizes) link.sizes = sizes;
        document.head.appendChild(link);
      }
      if (icon180) link.href = icon180;
    };

    setAppleIcon();
    setAppleIcon('120x120');
    setAppleIcon('152x152');
    setAppleIcon('167x167');
    setAppleIcon('180x180');

    const ensureMeta = (name: string, content: string) => {
      let tag = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
      if (!tag) {
        tag = document.createElement('meta');
        tag.name = name;
        document.head.appendChild(tag);
      }
      tag.content = content;
    };

    ensureMeta('apple-mobile-web-app-capable', 'yes');
    ensureMeta('apple-mobile-web-app-status-bar-style', 'black-translucent');
    ensureMeta('apple-mobile-web-app-title', 'SA Rewards');
    ensureMeta('theme-color', '#020617');

    const manifest = {
      name: 'SA Rewards Spend Tracker',
      short_name: 'SA Rewards',
      description: 'Absa Tier 5 & Discovery Gold Credit Card Rewards Spend Tracker',
      start_url: '.',
      display: 'standalone',
      background_color: '#020617',
      theme_color: '#020617',
      icons: icon512
        ? [
            { src: icon180, sizes: '180x180', type: 'image/png' },
            { src: icon512, sizes: '512x512', type: 'image/png' },
          ]
        : [],
    };

    const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
    const manifestUrl = URL.createObjectURL(blob);
    let manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    manifestLink.href = manifestUrl;

    return () => {
      URL.revokeObjectURL(manifestUrl);
    };
  }, []);
}

// ============================================================================
// 6. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  usePwaSetup();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<RewardCategory[]>(DEFAULT_CATEGORIES);
  const [discoveryConfig, setDiscoveryConfig] = useState<DiscoveryGoldConfig>(
    DEFAULT_DISCOVERY_GOLD_CONFIG
  );
  const [isLoading, setIsLoading] = useState(true);

  const [absaOffset, setAbsaOffset] = useState(0);
  const [discoveryOffset, setDiscoveryOffset] = useState(0);

  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [historyFilter, setHistoryFilter] = useState<'active-cycle' | 'all' | 'absa' | 'discovery'>(
    'active-cycle'
  );
  const [showDiscoveryBreakdown, setShowDiscoveryBreakdown] = useState(false);

  const [fileSyncState, setFileSyncState] = useState<FileSyncState>(() => localFileSync.getState());
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string, type: 'success' | 'info' = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const unsub = localFileSync.subscribe(setFileSyncState);
    let mounted = true;

    // Request persistent storage on iOS Safari / mobile browsers so IndexedDB & localStorage aren't evicted
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }

    (async () => {
      const [loadedTxs, loadedCats, loadedDisc] = await Promise.all([
        storageService.getTransactions(),
        storageService.getCategories(),
        storageService.getDiscoveryConfig(),
      ]);

      // If localStorage was empty, check our IndexedDB mirror first
      let effectiveTxs = loadedTxs;
      let effectiveCats = loadedCats;
      let effectiveDisc = loadedDisc;

      if (effectiveTxs.length === 0) {
        const idbMirror = await loadLedgerMirrorFromIndexedDB();
        if (idbMirror) {
          try {
            const recovered = await storageService.importJSON(idbMirror, 'replace');
            effectiveTxs = recovered.transactions;
            effectiveCats = recovered.categories;
            effectiveDisc = recovered.discoveryConfig;
          } catch {
            // Ignore malformed mirror
          }
        }
      }

      const restored = await localFileSync.restorePersistedLink();
      if (!mounted) return;

      setTransactions(restored.restoredTransactions ?? effectiveTxs);
      setCategories(restored.restoredCategories ?? effectiveCats);
      setDiscoveryConfig(restored.restoredDiscoveryConfig ?? effectiveDisc);
      setIsLoading(false);
    })();

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const today = useMemo(() => new Date(), []);
  const absaCycle = useMemo(() => getAbsaCycle(today, absaOffset), [today, absaOffset]);
  const discoveryCycle = useMemo(
    () => getDiscoveryCycle(today, discoveryOffset),
    [today, discoveryOffset]
  );

  const absaCycleTxs = useMemo(
    () => transactions.filter((t) => isDateInCycle(t.date, absaCycle)),
    [transactions, absaCycle]
  );

  const discoveryCycleTxs = useMemo(
    () => transactions.filter((t) => isDateInCycle(t.date, discoveryCycle)),
    [transactions, discoveryCycle]
  );

  const categoryMetricsList = useMemo(
    () =>
      categories.map((cat) => calculateCategoryMetrics(cat, absaCycleTxs, categories)),
    [categories, absaCycleTxs]
  );

  const absaSummary = useMemo(() => {
    const allAbsaTxs = absaCycleTxs.filter((t) => t.cardUsed === 'absa');
    const totalAbsaSpend = allAbsaTxs.reduce((sum, t) => sum + t.amount, 0);
    const totalCashback = categoryMetricsList.reduce((sum, m) => sum + m.estimatedCashback, 0);
    return { totalAbsaSpend, totalCashback };
  }, [absaCycleTxs, categoryMetricsList]);

  const discoverySummary = useMemo(() => {
    const discTxs = discoveryCycleTxs.filter((t) => t.cardUsed === 'discovery');
    const totalSpent = discTxs.reduce((sum, t) => sum + t.amount, 0);
    let totalMiles = 0;
    let totalRandValue = 0;

    const byStore = new Map<
      string,
      { storeName: string; program: string; rate: number; spent: number; miles: number; randValue: number }
    >();

    for (const tx of discTxs) {
      const calc = calculateDiscoveryMilesForTx(tx.amount, tx.storeName, discoveryConfig);
      totalMiles += calc.miles;
      totalRandValue += calc.randValue;

      const key = tx.storeName.trim();
      const existing = byStore.get(key) || {
        storeName: key,
        program: calc.program,
        rate: calc.earnRatePercent,
        spent: 0,
        miles: 0,
        randValue: 0,
      };
      existing.spent += tx.amount;
      existing.miles += calc.miles;
      existing.randValue += calc.randValue;
      byStore.set(key, existing);
    }

    return {
      totalSpent,
      totalMiles,
      totalRandValue,
      storeBreakdown: Array.from(byStore.values()).sort((a, b) => b.miles - a.miles),
    };
  }, [discoveryCycleTxs, discoveryConfig]);

  const filteredHistory = useMemo(() => {
    return transactions.filter((tx) => {
      if (historyFilter === 'absa') return tx.cardUsed === 'absa';
      if (historyFilter === 'discovery') return tx.cardUsed === 'discovery';
      if (historyFilter === 'active-cycle') {
        return isDateInCycle(tx.date, absaCycle) || isDateInCycle(tx.date, discoveryCycle);
      }
      return true;
    });
  }, [transactions, historyFilter, absaCycle, discoveryCycle]);

  const handleSaveTransaction = async (txData: Omit<Transaction, 'id' | 'createdAt'>) => {
    if (editingTx) {
      const updated = await storageService.updateTransaction({
        ...txData,
        id: editingTx.id,
        createdAt: editingTx.createdAt,
      });
      setTransactions(updated);
      setEditingTx(null);
      setIsLogModalOpen(false);
      showToast('Transaction updated');
    } else {
      const newTx: Transaction = {
        ...txData,
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: Date.now(),
      };
      const updated = await storageService.saveTransaction(newTx);
      setTransactions(updated);
      setIsLogModalOpen(false);
      showToast(`Logged ${formatZAR(newTx.amount)} at ${newTx.storeName}`);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    const updated = await storageService.deleteTransaction(id);
    setTransactions(updated);
    showToast('Transaction deleted', 'info');
  };

  const renderCategoryIcon = (iconName: RewardCategory['iconName']) => {
    switch (iconName) {
      case 'groceries':
        return <ShoppingBag className="w-4 h-4 text-emerald-400" />;
      case 'fuel':
        return <Fuel className="w-4 h-4 text-sky-400" />;
      case 'health':
        return <HeartPulse className="w-4 h-4 text-rose-400" />;
      case 'digital':
        return <Laptop className="w-4 h-4 text-violet-400" />;
      default:
        return <Receipt className="w-4 h-4 text-amber-400" />;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-400 font-medium">Loading SA Rewards Tracker...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-28 selection:bg-emerald-500/30">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md pointer-events-none">
          <div
            className={`px-4 py-3 rounded-2xl shadow-2xl border backdrop-blur-md flex items-center gap-2.5 text-sm font-semibold ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-900/95 border-slate-700 text-slate-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">{toast.message}</span>
          </div>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-lg mx-auto px-4 pt-3 pb-3">
          {/* Dual Cycle Switchers + Settings Button */}
          <div className="flex items-stretch gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 min-w-0">
              {/* Absa Cycle Switcher (16th – 15th) */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setAbsaOffset((o) => o - 1)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                  aria-label="Previous Absa Cycle"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-center min-w-0 px-1">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                      Absa (16th–15th)
                    </span>
                    {absaCycle.isCurrent && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                        {absaCycle.daysRemaining}d left
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-100 truncate mt-0.5">
                    {absaCycle.label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAbsaOffset((o) => o + 1)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                  aria-label="Next Absa Cycle"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Discovery Cycle Switcher (Calendar Month) */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setDiscoveryOffset((o) => o - 1)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                  aria-label="Previous Discovery Month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-center min-w-0 px-1">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      Discovery Month
                    </span>
                    {discoveryCycle.isCurrent && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        {discoveryCycle.daysRemaining}d left
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-100 truncate mt-0.5">
                    {discoveryCycle.label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDiscoveryOffset((o) => o + 1)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                  aria-label="Next Discovery Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Open Settings"
              className="relative px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 flex items-center justify-center shrink-0 transition active:scale-95"
            >
              <Settings className="w-5 h-5" />
              {fileSyncState.isLinked && (
                <span
                  className={`absolute top-2 right-2 w-2 h-2 rounded-full ${
                    fileSyncState.needsReconnect ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
              )}
            </button>
          </div>

          {/* Only show a compact 1-tap Reconnect bar if a previously linked desktop file needs permission after refresh */}
          {fileSyncState.isLinked && fileSyncState.needsReconnect && (
            <div className="mt-2.5 rounded-2xl bg-amber-950/50 border border-amber-500/40 p-2.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-amber-200 truncate">
                  Linked File: {fileSyncState.fileName}
                </p>
                <p className="text-[11px] text-amber-300/80">
                  Tap Reconnect to read & sync your file
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await localFileSync.reconnectHandle();
                  if (res.ok) {
                    if (res.transactions) setTransactions(res.transactions);
                    if (res.categories) setCategories(res.categories);
                    if (res.discoveryConfig) setDiscoveryConfig(res.discoveryConfig);
                    showToast(`Loaded & synced ${fileSyncState.fileName}`);
                  }
                }}
                className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shrink-0 flex items-center gap-1 transition"
              >
                <FolderSync className="w-3.5 h-3.5" />
                Reconnect
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-lg mx-auto px-4 pt-4 space-y-5">
        {/* Top Dual Summary Cards */}
        <section className="grid grid-cols-2 gap-3">
          {/* Absa Tier 5 Summary */}
          <div className="rounded-2xl bg-gradient-to-br from-rose-950/50 via-slate-900 to-slate-900 border border-rose-500/30 p-3.5 shadow-lg">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                Absa Tier 5
              </span>
              <Sparkles className="w-3.5 h-3.5 text-rose-400" />
            </div>
            <p className="text-lg sm:text-xl font-black text-white tracking-tight">
              {formatZAR(absaSummary.totalAbsaSpend, false)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Cycle Spend</p>
            <div className="mt-2.5 pt-2 border-t border-rose-500/20 flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Est. Cashback</span>
              <span className="text-xs font-extrabold text-emerald-400">
                +{formatZAR(absaSummary.totalCashback)}
              </span>
            </div>
          </div>

          {/* Discovery Gold Summary */}
          <div className="rounded-2xl bg-gradient-to-br from-emerald-950/45 via-slate-900 to-slate-900 border border-emerald-500/30 p-3.5 shadow-lg">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Discovery Gold
              </span>
              <Award className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <p className="text-lg sm:text-xl font-black text-white tracking-tight">
              {formatZAR(discoverySummary.totalSpent, false)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Monthly Spend</p>
            <div className="mt-2.5 pt-2 border-t border-emerald-500/20 flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-300 truncate">Miles Back</span>
              <span className="text-xs font-extrabold text-amber-300 whitespace-nowrap">
                {formatMiles(discoverySummary.totalMiles)} (≈{' '}
                {formatZAR(discoverySummary.totalRandValue, false)})
              </span>
            </div>
          </div>
        </section>

        {/* Absa Tier 5 Category Routing Cards */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Absa Tier 5 Category Caps (16th – 15th)
            </h2>
            {absaOffset !== 0 && (
              <button
                type="button"
                onClick={() => setAbsaOffset(0)}
                className="text-xs font-bold text-rose-400 hover:text-rose-300"
              >
                Reset to Current
              </button>
            )}
          </div>

          {categoryMetricsList.map((metrics) => {
            const { category } = metrics;
            const overallPct = Math.min(100, (metrics.absaTotalSpent / category.hardCap) * 100);
            const hasSubCap = typeof category.inStoreSubCap === 'number';
            const inStorePct = hasSubCap
              ? Math.min(100, (metrics.absaInStoreSpent / (category.inStoreSubCap || 1)) * 100)
              : 0;

            return (
              <div
                key={category.id}
                className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-4 shadow-md space-y-3"
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-800/90 border border-slate-700/70 flex items-center justify-center shrink-0">
                      {renderCategoryIcon(category.iconName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-extrabold text-white truncate">
                          {category.name}
                        </h3>
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[10px] font-bold">
                          {category.earnRate}%
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {category.stores.map((s) => s.name).join(' • ')}
                      </p>
                    </div>
                  </div>

                  {/* Routing Decision Pill */}
                  {metrics.isCombinedCapped ? (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-extrabold whitespace-nowrap flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Cap Reached → Use Discovery
                    </span>
                  ) : hasSubCap && metrics.isInStoreCapped ? (
                    <span className="px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/40 text-sky-300 text-[11px] font-extrabold whitespace-nowrap">
                      In-Store Full • Sixty60 {formatZAR(metrics.combinedRemaining, false)} left
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-extrabold whitespace-nowrap">
                      Use Absa — {formatZAR(metrics.combinedRemaining, false)} left
                    </span>
                  )}
                </div>

                {/* Combined Progress Bar */}
                <div>
                  <div className="flex items-baseline justify-between text-xs mb-1.5">
                    <span className="font-bold text-slate-200">
                      {formatZAR(metrics.absaTotalSpent, false)}{' '}
                      <span className="text-slate-500 font-normal">
                        / {formatZAR(category.hardCap, false)} pool
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-400">
                      +{formatZAR(metrics.estimatedCashback)} earned
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        metrics.isCombinedCapped
                          ? 'bg-amber-400'
                          : overallPct >= 80
                          ? 'bg-emerald-400'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${overallPct}%` }}
                    />
                  </div>
                </div>

                {/* Groceries In-Store vs Sixty60 Pool Breakdown */}
                {hasSubCap && category.inStoreSubCap && (
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-emerald-400" />
                        In-Store (Card-Present):{' '}
                        <strong className="text-white">
                          {formatZAR(metrics.absaInStoreSpent, false)}
                        </strong>{' '}
                        / {formatZAR(category.inStoreSubCap, false)} max
                      </span>
                      <span
                        className={`font-bold ${
                          metrics.isInStoreCapped ? 'text-amber-300' : 'text-emerald-400'
                        }`}
                      >
                        {formatZAR(metrics.inStoreRemaining ?? 0, false)} left
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          metrics.isInStoreCapped ? 'bg-amber-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${inStorePct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                      <span className="flex items-center gap-1.5">
                        <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                        Sixty60 Online:{' '}
                        <strong className="text-slate-200">
                          {formatZAR(metrics.absaOnlineSpent, false)}
                        </strong>{' '}
                        (shares R4,000 pool)
                      </span>
                      <span>
                        Pool left:{' '}
                        <strong className="text-slate-200">
                          {formatZAR(metrics.combinedRemaining, false)}
                        </strong>
                      </span>
                    </div>

                    {metrics.absaInStoreExcess > 0 && (
                      <div className="rounded-lg bg-amber-500/15 border border-amber-500/35 px-2.5 py-1.5 text-[11px] text-amber-200 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          <strong>{formatZAR(metrics.absaInStoreExcess)}</strong> over R3,000
                          In-Store limit earned 0% partner cashback.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Discovery Gold × Vitality Gold Miles Breakdown Card */}
        <section className="rounded-2xl bg-slate-900/90 border border-slate-800/90 overflow-hidden shadow-md">
          <button
            type="button"
            onClick={() => setShowDiscoveryBreakdown((prev) => !prev)}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-800/40 transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                <Award className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-white truncate">
                  {discoveryConfig.tierLabel}
                </h2>
                <p className="text-[11px] text-amber-300 font-bold mt-0.5">
                  Earned: {formatMiles(discoverySummary.totalMiles)} (≈{' '}
                  {formatZAR(discoverySummary.totalRandValue)})
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-bold text-slate-400">
                {showDiscoveryBreakdown ? 'Hide' : 'Rates & Breakdown'}
              </span>
              {showDiscoveryBreakdown ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </button>

          {showDiscoveryBreakdown && (
            <div className="px-4 pb-4 pt-1 border-t border-slate-800/80 space-y-3">
              {/* Monthly Store Miles Earned */}
              {discoverySummary.storeBreakdown.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                    <span>This Month&apos;s Miles by Store</span>
                    <span className="text-amber-300">
                      Total: {formatMiles(discoverySummary.totalMiles)} (≈{' '}
                      {formatZAR(discoverySummary.totalRandValue)})
                    </span>
                  </div>
                  {discoverySummary.storeBreakdown.map((item) => (
                    <div
                      key={item.storeName}
                      className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800/80 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-white">{item.storeName}</span>
                        <span className="ml-2 text-[11px] text-slate-400">
                          {formatZAR(item.spent, false)} @ {item.rate}%
                        </span>
                      </div>
                      <span className="font-extrabold text-amber-300">
                        +{formatMiles(item.miles)} (≈ {formatZAR(item.randValue)})
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-1">
                  No Discovery Credit purchases logged in {discoveryCycle.label} yet.
                </p>
              )}

              {/* Configured Partner Earn-Back Rates */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Gold Tier Partner Earn-Back Rates (Đ 10 = R 1)
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="text-[11px] font-bold text-emerald-400 hover:underline"
                  >
                    Edit Rates
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {discoveryConfig.stores.map((s) => (
                    <span
                      key={s.id}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 flex items-center gap-1.5"
                    >
                      <span className="font-semibold">{s.name}</span>
                      <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-extrabold">
                        {s.earnRatePercent}%
                      </span>
                    </span>
                  ))}
                  <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400">
                    Base Spend: <strong className="text-slate-200">{discoveryConfig.baseEarnPercent}%</strong>
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Recent Transactions Feed */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Transactions ({filteredHistory.length})
            </h2>
            <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1">
              {(
                [
                  { id: 'active-cycle', label: 'Cycle' },
                  { id: 'absa', label: 'Absa' },
                  { id: 'discovery', label: 'Discovery' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    historyFilter === tab.id
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/60 border border-dashed border-slate-800 p-8 text-center">
              <Receipt className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-300">No transactions yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Tap &ldquo;+ Log Spend&rdquo; below after a purchase to track your caps and rewards.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredHistory.map((tx) => {
                const isAbsa = tx.cardUsed === 'absa';
                const isInStore = resolveIsInStoreChannel(tx, categories);
                const milesCalc = !isAbsa
                  ? calculateDiscoveryMilesForTx(tx.amount, tx.storeName, discoveryConfig)
                  : null;

                return (
                  <div
                    key={tx.id}
                    className="rounded-2xl bg-slate-900/90 border border-slate-800/90 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white truncate">
                          {tx.storeName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                            isAbsa
                              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {isAbsa ? 'Absa' : 'Discovery'}
                        </span>
                        {tx.categoryId === 'groceries' && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-semibold">
                            {isInStore ? 'In-Store' : 'Online'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mt-1">
                        <span>{formatFullHumanDate(tx.date)}</span>
                        {tx.note && <span>• {tx.note}</span>}
                        {milesCalc && (
                          <span className="text-amber-300 font-bold">
                            • +{formatMiles(milesCalc.miles)} (≈ {formatZAR(milesCalc.randValue)})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-black text-white">
                        {formatZAR(tx.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTx(tx);
                          setIsLogModalOpen(true);
                        }}
                        aria-label="Edit transaction"
                        className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTransaction(tx.id)}
                        aria-label="Delete transaction"
                        className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-950 text-slate-400 hover:text-rose-300 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Sticky Bottom "+ Log Spend" Floating Action Button */}
      <div className="fixed bottom-0 inset-x-0 z-30 p-4 bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent pointer-events-none">
        <div className="max-w-lg mx-auto pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setIsLogModalOpen(true);
            }}
            className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-base shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2 transition active:scale-[0.99]"
          >
            <Plus className="w-5 h-5 stroke-[2.75]" />
            Log Spend
          </button>
        </div>
      </div>

      {/* Log / Edit Spend Modal */}
      {isLogModalOpen && (
        <LogSpendModal
          categories={categories}
          discoveryConfig={discoveryConfig}
          allTransactions={transactions}
          editingTx={editingTx}
          onClose={() => {
            setIsLogModalOpen(false);
            setEditingTx(null);
          }}
          onSave={handleSaveTransaction}
        />
      )}

      {/* Settings & Data Modal */}
      {isSettingsOpen && (
        <SettingsModal
          categories={categories}
          discoveryConfig={discoveryConfig}
          fileSyncState={fileSyncState}
          onClose={() => setIsSettingsOpen(false)}
          onSaveCategories={async (updatedCats) => {
            await storageService.saveCategories(updatedCats);
            setCategories(updatedCats);
            showToast('Absa Tier 5 settings saved');
          }}
          onSaveDiscoveryConfig={async (updatedDisc) => {
            await storageService.saveDiscoveryConfig(updatedDisc);
            setDiscoveryConfig(updatedDisc);
            showToast('Discovery Gold settings saved');
          }}
          onImportedData={(txs, cats, disc) => {
            setTransactions(txs);
            setCategories(cats);
            setDiscoveryConfig(disc);
          }}
          onNotify={showToast}
        />
      )}
    </div>
  );
}

// ============================================================================
// 7. LOG / EDIT SPEND MODAL
// ============================================================================

interface LogSpendModalProps {
  categories: RewardCategory[];
  discoveryConfig: DiscoveryGoldConfig;
  allTransactions: Transaction[];
  editingTx: Transaction | null;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Promise<void>;
}

function LogSpendModal({
  categories,
  discoveryConfig,
  allTransactions,
  editingTx,
  onClose,
  onSave,
}: LogSpendModalProps) {
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  const [amountStr, setAmountStr] = useState(editingTx ? String(editingTx.amount) : '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    editingTx?.categoryId || 'groceries'
  );
  const [selectedStoreId, setSelectedStoreId] = useState<string>(editingTx?.storeId || 'checkers');
  const [storeName, setStoreName] = useState<string>(editingTx?.storeName || 'Checkers');
  const [isInStore, setIsInStore] = useState<boolean>(
    editingTx ? editingTx.isInStore : true
  );
  const [cardUsed, setCardUsed] = useState<CardType>(editingTx?.cardUsed || 'absa');
  const [manualCardOverride, setManualCardOverride] = useState<boolean>(Boolean(editingTx));
  const [dateStr, setDateStr] = useState<string>(editingTx?.date || toLocalDateStr(new Date()));
  const [note, setNote] = useState<string>(editingTx?.note || '');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  // Compute remaining Absa cap for the selected date's 16th-15th cycle
  const targetAbsaCycle = useMemo(() => getAbsaCycle(parseLocalDate(dateStr), 0), [dateStr]);
  const targetCycleTxs = useMemo(
    () =>
      allTransactions.filter(
        (t) => t.id !== editingTx?.id && isDateInCycle(t.date, targetAbsaCycle)
      ),
    [allTransactions, editingTx, targetAbsaCycle]
  );

  const selectedCategoryMetrics = useMemo(() => {
    const cat = categories.find((c) => c.id === selectedCategoryId);
    if (!cat) return null;
    return calculateCategoryMetrics(cat, targetCycleTxs, categories);
  }, [categories, selectedCategoryId, targetCycleTxs]);

  // Auto-select smart card unless manually overridden
  useEffect(() => {
    if (manualCardOverride) return;
    if (selectedCategoryId === 'general' || !selectedCategoryMetrics) {
      setCardUsed('discovery');
      return;
    }
    if (selectedCategoryMetrics.isCombinedCapped) {
      setCardUsed('discovery');
      return;
    }
    if (
      typeof selectedCategoryMetrics.inStoreRemaining === 'number' &&
      isInStore &&
      selectedCategoryMetrics.isInStoreCapped
    ) {
      setCardUsed('discovery');
      return;
    }
    setCardUsed('absa');
  }, [
    manualCardOverride,
    selectedCategoryId,
    selectedCategoryMetrics,
    isInStore,
  ]);

  const handleSelectPartnerStore = (catId: string, store: PartnerStore) => {
    setSelectedCategoryId(catId);
    setSelectedStoreId(store.id);
    setStoreName(store.name);
    const channelIsInStore =
      catId === 'groceries'
        ? !isSixty60Store(store.name, store.id) && (store.isInStore ?? true)
        : store.isInStore ?? true;
    setIsInStore(channelIsInStore);
    setManualCardOverride(false);
  };

  const handleSelectOtherStore = () => {
    setSelectedCategoryId('general');
    setSelectedStoreId('other');
    if (
      categories.some((c) =>
        c.stores.some((s) => s.name.toLowerCase() === storeName.trim().toLowerCase())
      )
    ) {
      setStoreName('');
    }
    setIsInStore(true);
    setManualCardOverride(false);
  };

  const parsedAmount = parseFloat(amountStr);
  const discoveryPreview =
    cardUsed === 'discovery' && Number.isFinite(parsedAmount) && parsedAmount > 0
      ? calculateDiscoveryMilesForTx(parsedAmount, storeName || 'Other Store', discoveryConfig)
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a valid Rand amount greater than R0.');
      return;
    }
    const finalStoreName = storeName.trim() || 'General Store';
    const finalIsInStore =
      selectedCategoryId === 'groceries'
        ? !isSixty60Store(finalStoreName, selectedStoreId) && isInStore
        : isInStore;

    await onSave({
      amount: Math.round(parsedAmount * 100) / 100,
      storeName: finalStoreName,
      storeId: selectedStoreId,
      categoryId: selectedCategoryId,
      isInStore: finalIsInStore,
      cardUsed,
      date: dateStr,
      note: note.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-md px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-white">
            {editingTx ? 'Edit Transaction' : 'Log Purchase'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {formError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs font-bold text-rose-200">
              {formError}
            </div>
          )}

          {/* Amount Input */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Amount (ZAR)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-500">
                R
              </span>
              <input
                ref={amountInputRef}
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder="0.00"
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value);
                  setFormError(null);
                }}
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-2xl font-black text-white"
              />
            </div>
          </div>

          {/* Store / Category Quick-Tap Chips */}
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
              Store & Category
            </label>

            {categories.map((cat) => (
              <div key={cat.id} className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-400">{cat.name}</p>
                <div className="flex flex-wrap gap-2">
                  {cat.stores.map((store) => {
                    const isSelected =
                      selectedCategoryId === cat.id &&
                      (selectedStoreId === store.id ||
                        storeName.trim().toLowerCase() === store.name.trim().toLowerCase());

                    return (
                      <button
                        key={store.id}
                        type="button"
                        onClick={() => handleSelectPartnerStore(cat.id, store)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                          isSelected
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md'
                            : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {store.name}
                        {cat.id === 'groceries' && (
                          <span
                            className={`ml-1.5 text-[10px] ${
                              isSelected ? 'text-slate-900 font-extrabold' : 'text-slate-500'
                            }`}
                          >
                            {store.isInStore ? '• In-Store' : '• Online'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Non-Partner / Other Store */}
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-bold text-slate-400">Other / Non-Partner</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectOtherStore}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border shrink-0 transition ${
                    selectedCategoryId === 'general'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-slate-950 text-slate-200 border-slate-800'
                  }`}
                >
                  Other Store
                </button>
                {selectedCategoryId === 'general' && (
                  <input
                    type="text"
                    placeholder="Enter store name (e.g. Dis-Chem, Uber)"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs font-semibold text-white"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Card Used Toggle */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Card Used
              </label>
              {selectedCategoryMetrics && selectedCategoryId !== 'general' && (
                <span className="text-[11px] font-semibold text-slate-400">
                  Absa pool left:{' '}
                  <strong className="text-emerald-400">
                    {formatZAR(selectedCategoryMetrics.combinedRemaining, false)}
                  </strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCardUsed('absa');
                  setManualCardOverride(true);
                }}
                className={`p-3 rounded-2xl border text-left transition ${
                  cardUsed === 'absa'
                    ? 'bg-rose-500/15 border-rose-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <p className="text-xs font-extrabold">Absa Credit</p>
                <p className="text-[11px] opacity-80 mt-0.5">Tier 5 (30% Back)</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCardUsed('discovery');
                  setManualCardOverride(true);
                }}
                className={`p-3 rounded-2xl border text-left transition ${
                  cardUsed === 'discovery'
                    ? 'bg-emerald-500/15 border-emerald-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <p className="text-xs font-extrabold">Discovery Credit</p>
                <p className="text-[11px] opacity-80 mt-0.5">
                  {discoveryPreview
                    ? `+${formatMiles(discoveryPreview.miles)} (≈ ${formatZAR(
                        discoveryPreview.randValue
                      )})`
                    : 'Discovery Miles'}
                </p>
              </button>
            </div>
          </div>

          {/* Date Override & Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Purchase Date
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs font-bold text-white"
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                Absa Cycle: {targetAbsaCycle.label}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Weekly groceries"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs font-semibold text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg transition active:scale-[0.99]"
          >
            {editingTx ? 'Save Changes' : 'Save Purchase'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 8. SETTINGS & DATA PORTABILITY MODAL
// ============================================================================

interface SettingsModalProps {
  categories: RewardCategory[];
  discoveryConfig: DiscoveryGoldConfig;
  fileSyncState: FileSyncState;
  onClose: () => void;
  onSaveCategories: (cats: RewardCategory[]) => Promise<void>;
  onSaveDiscoveryConfig: (cfg: DiscoveryGoldConfig) => Promise<void>;
  onImportedData: (
    txs: Transaction[],
    cats: RewardCategory[],
    disc: DiscoveryGoldConfig
  ) => void;
  onNotify: (msg: string, type?: 'success' | 'info') => void;
}

function SettingsModal({
  categories,
  discoveryConfig,
  fileSyncState,
  onClose,
  onSaveCategories,
  onSaveDiscoveryConfig,
  onImportedData,
  onNotify,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'absa' | 'discovery' | 'data'>('absa');
  const [draftCategories, setDraftCategories] = useState<RewardCategory[]>(() =>
    JSON.parse(JSON.stringify(categories))
  );
  const [newStoreInputs, setNewStoreInputs] = useState<Record<string, string>>({});
  const [newStoreInStoreFlags, setNewStoreInStoreFlags] = useState<Record<string, boolean>>({});

  const [draftDiscovery, setDraftDiscovery] = useState<DiscoveryGoldConfig>(() =>
    JSON.parse(JSON.stringify(discoveryConfig))
  );
  const [newDiscStoreName, setNewDiscStoreName] = useState('');
  const [newDiscStoreRate, setNewDiscStoreRate] = useState('15');
  const [newDiscProgram, setNewDiscProgram] =
    useState<DiscoveryPartnerStore['program']>('Retail & Miles+');

  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleUpdateCatField = (
    catId: string,
    field: 'hardCap' | 'inStoreSubCap' | 'earnRate',
    value: number
  ) => {
    setDraftCategories((prev) =>
      prev.map((c) => (c.id === catId ? { ...c, [field]: Math.max(0, value) } : c))
    );
  };

  const handleAddAbsaStore = (catId: string) => {
    const rawName = (newStoreInputs[catId] || '').trim();
    if (!rawName) return;
    const isInStoreFlag =
      catId === 'groceries'
        ? !isSixty60Store(rawName) && (newStoreInStoreFlags[catId] ?? true)
        : true;

    setDraftCategories((prev) =>
      prev.map((c) => {
        if (c.id !== catId) return c;
        if (c.stores.some((s) => s.name.toLowerCase() === rawName.toLowerCase())) return c;
        return {
          ...c,
          stores: [
            ...c.stores,
            {
              id: `store_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: rawName,
              isInStore: isInStoreFlag,
            },
          ],
        };
      })
    );
    setNewStoreInputs((prev) => ({ ...prev, [catId]: '' }));
  };

  const handleRemoveAbsaStore = (catId: string, storeId: string) => {
    setDraftCategories((prev) =>
      prev.map((c) =>
        c.id === catId ? { ...c, stores: c.stores.filter((s) => s.id !== storeId) } : c
      )
    );
  };

  const handleAddDiscoveryStore = () => {
    const clean = newDiscStoreName.trim();
    const rate = parseFloat(newDiscStoreRate);
    if (!clean || !Number.isFinite(rate) || rate < 0) return;

    setDraftDiscovery((prev) => ({
      ...prev,
      stores: [
        ...prev.stores,
        {
          id: `disc_${Date.now()}`,
          name: clean,
          program: newDiscProgram,
          earnRatePercent: rate,
        },
      ],
    }));
    setNewDiscStoreName('');
  };

  const handleExportJSON = async () => {
    const json = await storageService.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sa-rewards-backup-${toLocalDateStr(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('JSON backup downloaded');
  };

  const handleExportCSV = async () => {
    const csv = await storageService.exportCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sa-rewards-transactions-${toLocalDateStr(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('CSV report downloaded');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await storageService.importJSON(text, importMode);
      setDraftCategories(res.categories);
      setDraftDiscovery(res.discoveryConfig);
      onImportedData(res.transactions, res.categories, res.discoveryConfig);
      setImportStatus({
        type: 'success',
        text: `Imported ${res.importedCount} transactions (${importMode} mode).`,
      });
      onNotify(`Imported ${res.importedCount} transactions`);
    } catch (err) {
      setImportStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to import JSON file.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h2 className="text-base font-extrabold text-white">Settings & File Storage</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-2xl border border-slate-800">
            {(
              [
                { id: 'absa', label: 'Absa Caps' },
                { id: 'discovery', label: 'Discovery Gold' },
                { id: 'data', label: 'Disk File & Backup' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 px-2 rounded-xl text-xs font-extrabold transition ${
                  activeTab === tab.id
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {activeTab === 'absa' && (
            <div className="space-y-4">
              {draftCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-white">{cat.name}</h3>
                    <span className="text-[11px] font-bold text-slate-400">Absa Tier 5</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                        Hard Cap (R)
                      </label>
                      <input
                        type="number"
                        value={cat.hardCap}
                        onChange={(e) =>
                          handleUpdateCatField(cat.id, 'hardCap', Number(e.target.value))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                        Earn Rate (%)
                      </label>
                      <input
                        type="number"
                        value={cat.earnRate}
                        onChange={(e) =>
                          handleUpdateCatField(cat.id, 'earnRate', Number(e.target.value))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-white"
                      />
                    </div>
                  </div>

                  {typeof cat.inStoreSubCap === 'number' && (
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                        In-Store Card-Present Sub-Cap (R)
                      </label>
                      <input
                        type="number"
                        value={cat.inStoreSubCap}
                        onChange={(e) =>
                          handleUpdateCatField(cat.id, 'inStoreSubCap', Number(e.target.value))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-white"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">
                      Partner Stores
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {cat.stores.map((s) => (
                        <span
                          key={s.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200"
                        >
                          {s.name}
                          <button
                            type="button"
                            onClick={() => handleRemoveAbsaStore(cat.id, s.id)}
                            className="text-slate-500 hover:text-rose-400"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Add partner store..."
                        value={newStoreInputs[cat.id] || ''}
                        onChange={(e) =>
                          setNewStoreInputs((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        }
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                      />
                      {cat.id === 'groceries' && (
                        <button
                          type="button"
                          onClick={() =>
                            setNewStoreInStoreFlags((prev) => ({
                              ...prev,
                              [cat.id]: !(prev[cat.id] ?? true),
                            }))
                          }
                          className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-bold text-slate-300"
                        >
                          {(newStoreInStoreFlags[cat.id] ?? true) ? 'In-Store' : 'Online'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAddAbsaStore(cat.id)}
                        className="px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={async () => {
                  await onSaveCategories(draftCategories);
                  onClose();
                }}
                className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                Save Absa Settings
              </button>
            </div>
          )}

          {activeTab === 'discovery' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-white">
                    Base Discovery Card Earn Rate (%)
                  </h3>
                  <span className="text-[11px] text-amber-300 font-bold">Đ 10 = R 1.00</span>
                </div>
                <input
                  type="number"
                  step="0.5"
                  value={draftDiscovery.baseEarnPercent}
                  onChange={(e) =>
                    setDraftDiscovery((prev) => ({
                      ...prev,
                      baseEarnPercent: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-white"
                />
              </div>

              <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-white">
                  Partner Stores & Earn-Back %
                </h3>

                <div className="space-y-2">
                  {draftDiscovery.stores.map((store) => (
                    <div
                      key={store.id}
                      className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{store.name}</p>
                        <p className="text-[10px] text-slate-400">{store.program}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          step="1"
                          value={store.earnRatePercent}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setDraftDiscovery((prev) => ({
                              ...prev,
                              stores: prev.stores.map((s) =>
                                s.id === store.id ? { ...s, earnRatePercent: val } : s
                              ),
                            }));
                          }}
                          className="w-16 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs font-extrabold text-amber-300 text-right"
                        />
                        <span className="text-xs text-slate-400">%</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftDiscovery((prev) => ({
                              ...prev,
                              stores: prev.stores.filter((s) => s.id !== store.id),
                            }))
                          }
                          className="p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Discovery Store */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <p className="text-[11px] font-bold text-slate-400">Add Partner Store</p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Store name"
                      value={newDiscStoreName}
                      onChange={(e) => setNewDiscStoreName(e.target.value)}
                      className="col-span-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                    />
                    <input
                      type="number"
                      placeholder="%"
                      value={newDiscStoreRate}
                      onChange={(e) => setNewDiscStoreRate(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-amber-300"
                    />
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={newDiscProgram}
                      onChange={(e) =>
                        setNewDiscProgram(e.target.value as DiscoveryPartnerStore['program'])
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200"
                    >
                      <option value="HealthyFood">HealthyFood</option>
                      <option value="HealthyCare">HealthyCare</option>
                      <option value="HealthyGear">HealthyGear</option>
                      <option value="Fuel & Transport">Fuel & Transport</option>
                      <option value="Retail & Miles+">Retail & Miles+</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddDiscoveryStore}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await onSaveDiscoveryConfig(draftDiscovery);
                  onClose();
                }}
                className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                Save Discovery Settings
              </button>
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-4">
              {/* Direct Device Disk File Sync */}
              <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-emerald-400" />
                      Device Disk File Storage
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Link a real <code className="text-emerald-300">.json</code> file on your
                      device disk so every transaction writes straight to your file.
                    </p>
                  </div>
                </div>

                {fileSyncState.isLinked ? (
                  <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/30 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-300 truncate">
                        Linked: {fileSyncState.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await localFileSync.unlinkFile();
                          onNotify('Unlinked disk file', 'info');
                        }}
                        className="text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        Unlink
                      </button>
                    </div>
                    {fileSyncState.needsReconnect && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await localFileSync.reconnectHandle();
                          if (res.ok) {
                            if (res.transactions && res.categories && res.discoveryConfig) {
                              onImportedData(
                                res.transactions,
                                res.categories,
                                res.discoveryConfig
                              );
                            }
                            onNotify('Reconnected & synced disk file');
                          }
                        }}
                        className="w-full py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold"
                      >
                        Reconnect Disk File
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await localFileSync.createAndLinkLocalFile();
                          onNotify(`Created & linked ${res.fileName}`);
                        } catch (err) {
                          if (err instanceof Error && err.message !== 'File creation cancelled.') {
                            setImportStatus({ type: 'error', text: err.message });
                          }
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                      Create New File
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await localFileSync.openAndLinkExistingFile();
                          onImportedData(
                            res.transactions,
                            res.categories,
                            res.discoveryConfig
                          );
                          onNotify(`Loaded ${res.importedCount} entries from ${res.fileName}`);
                        } catch (err) {
                          if (err instanceof Error && err.message !== 'File selection cancelled.') {
                            setImportStatus({ type: 'error', text: err.message });
                          }
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                      Open Existing File
                    </button>
                  </div>
                )}
              </div>

              {/* Manual Export / Import */}
              <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-white">Export & Import Backups</h3>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportJSON}
                    className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-400" />
                    Export CSV
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300">Import JSON Backup</span>
                    <div className="flex rounded-lg bg-slate-900 p-0.5 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setImportMode('merge')}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                          importMode === 'merge' ? 'bg-slate-800 text-white' : 'text-slate-400'
                        }`}
                      >
                        Merge
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportMode('replace')}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                          importMode === 'replace' ? 'bg-slate-800 text-white' : 'text-slate-400'
                        }`}
                      >
                        Replace
                      </button>
                    </div>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-dashed border-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    Choose JSON File to Import
                  </button>

                  {importStatus && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-start gap-2 ${
                        importStatus.type === 'success'
                          ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-200'
                          : 'bg-rose-500/15 border border-rose-500/30 text-rose-200'
                      }`}
                    >
                      <Info className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{importStatus.text}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
                <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  100% private: your financial ledger never leaves your device unless you export it.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}