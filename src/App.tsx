import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Download,
  FileText,
  Gift,
  History,
  ImagePlus,
  LayoutDashboard,
  MoreHorizontal,
  Moon,
  Minus,
  Package,
  Pencil,
  Palette,
  Plus,
  Search,
  Settings,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Smartphone,
  Store,
  Truck,
  Trash2,
  TriangleAlert,
  UserPlus,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { db, seedDatabase, type AccountRole, type AccountStatus, type Budget, type Catalog, type Client, type Company, type CompanyMembership, type Product, type Receivable, type Sale, type StockMovement, type UserAccount } from './db';
import { fetchCompanySnapshot, fetchRemoteVersion, isSupabaseConfigured, saveCompanySnapshot, SnapshotConflictError, supabase, type CompanySnapshotPayload } from './supabase';
import type { Session } from '@supabase/supabase-js';
import { APP_VERSION, openWhatsNew } from './version';

type View = 'home' | 'sales' | 'clients' | 'inventory' | 'catalog' | 'finance' | 'reports' | 'settings';
type Modal = 'product' | 'client' | 'stock' | 'history' | null;
type CartLine = { productId: number; quantity: number; isGift: boolean };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const navigation: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'home', label: 'Início', icon: LayoutDashboard },
  { id: 'sales', label: 'Vendas', icon: ShoppingCart },
  { id: 'clients', label: 'Clientes', icon: UsersRound },
  { id: 'inventory', label: 'Produtos e estoque', icon: Package },
  { id: 'catalog', label: 'Catálogo', icon: Store },
  { id: 'finance', label: 'Financeiro', icon: WalletCards },
  { id: 'reports', label: 'Relatórios', icon: BarChart3 },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

const money = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const dateShort = (value: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date(value));
const dateLong = (value: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(value));
const todayLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
/** Greeting by local time: morning 5h–11h59, afternoon 12h–17h59, night otherwise. */
function greetingFor(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return { text: 'Bom dia', icon: '☀' };
  if (hour >= 12 && hour < 18) return { text: 'Boa tarde', icon: '☀' };
  return { text: 'Boa noite', icon: '☾' };
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toLocaleUpperCase('pt-BR');
}

const emptySnapshot: CompanySnapshotPayload = { products: [], clients: [], sales: [], movements: [], receivables: [], budgets: [] };
const fileSlug = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'loja';

/** Resizes a photo to at most 900px and JPEG-compresses it, so each product image stays small to sync. */
function compressImage(file: File, maxSide = 900, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext('2d');
      if (!context) { URL.revokeObjectURL(url); reject(new Error('Canvas indisponível')); return; }
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagem inválida')); };
    image.src = url;
  });
}
const roleDescriptions: Record<AccountRole, string> = {
  'general-admin': 'Acesso total: todas as empresas, usuários e configurações.',
  'company-admin': 'Administra as empresas selecionadas.',
  manager: 'Gerencia vendas, produtos, estoque e financeiro das empresas selecionadas.',
  seller: 'Registra vendas, orçamentos e clientes.',
  stock: 'Cuida de produtos e movimentações de estoque.',
  finance: 'Acompanha recebimentos e relatórios financeiros.',
};
const roleLabels: Record<AccountRole, string> = {
  'general-admin': 'Administrador geral',
  'company-admin': 'Administrador da empresa',
  manager: 'Gerente',
  seller: 'Vendedor',
  stock: 'Estoquista',
  finance: 'Financeiro',
};

function App() {
  const [view, setView] = useState<View>('home');
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>([]);
  const [memberships, setMemberships] = useState<CompanyMembership[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<number | null>(null);
  const [demoAdminId, setDemoAdminId] = useState<number | null>(null);
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false);
  const [authSession, setAuthSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [cloudProfileStatus, setCloudProfileStatus] = useState<AccountStatus | null>(null);
  const [cloudRole, setCloudRole] = useState<AccountRole | null>(null);
  const [cloudLoading, setCloudLoading] = useState(isSupabaseConfigured);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Modal>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [productPhoto, setProductPhoto] = useState('');
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [stockMode, setStockMode] = useState<'entry' | 'adjustment'>('entry');
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [payment, setPayment] = useState('Pix');
  const [installmentCount, setInstallmentCount] = useState(1);
  const [discountMode, setDiscountMode] = useState<'amount' | 'percent'>('amount');
  const [discountValue, setDiscountValue] = useState('');
  const [freightEnabled, setFreightEnabled] = useState(false);
  const [freightCents, setFreightCents] = useState(0);
  const [freightCourtesy, setFreightCourtesy] = useState(false);
  const [selectedHistoryClient, setSelectedHistoryClient] = useState<Client | null>(null);
  const [historyTab, setHistoryTab] = useState<OrderKind>('sale');
  const [editClient, setEditClient] = useState<Client | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('vf-theme') === 'dark' ? 'dark' : 'light');
  const [companyColor, setCompanyColor] = useState(() => localStorage.getItem('vf-company-color') ?? '#64748b');
  const [promotionDays, setPromotionDays] = useState(() => Number(localStorage.getItem('vf-promotion-days') ?? 30));
  const [filterSales, setFilterSales] = useState(false);
  const [salesStart, setSalesStart] = useState('');
  const [salesEnd, setSalesEnd] = useState('');
  const [promotionStart, setPromotionStart] = useState(() => localStorage.getItem('vf-promotion-start') ?? '');
  const [promotionEnd, setPromotionEnd] = useState(() => localStorage.getItem('vf-promotion-end') ?? '');
  const [toast, setToast] = useState('');
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState<number | null>(null);
  const [catalogEditor, setCatalogEditor] = useState<Catalog | 'new' | null>(null);

  const refresh = async (companyId = activeCompanyId) => {
    if (!companyId) return;
    const [nextProducts, nextClients, nextSales, nextReceivables, nextBudgets, nextMovements, nextCompanies, nextAccounts, nextMemberships, nextCatalogs] = await Promise.all([
      db.products.where('companyId').equals(companyId).toArray(),
      db.clients.where('companyId').equals(companyId).toArray(),
      db.sales.where('companyId').equals(companyId).toArray().then((items) => items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
      db.receivables.where('companyId').equals(companyId).toArray().then((items) => items.sort((a, b) => a.dueDate.localeCompare(b.dueDate))),
      db.budgets.where('companyId').equals(companyId).toArray().then((items) => items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
      db.movements.where('companyId').equals(companyId).toArray().then((items) => items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
      db.companies.orderBy('name').toArray(),
      db.userAccounts.toArray(),
      db.memberships.toArray(),
      db.catalogs.where('companyId').equals(companyId).toArray().then((items) => items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
    ]);
    setProducts(nextProducts);
    setClients(nextClients);
    setSales(nextSales);
    setReceivables(nextReceivables);
    setBudgets(nextBudgets);
    setMovements(nextMovements);
    setCompanies(supabase ? nextCompanies.filter((company) => company.remoteId) : nextCompanies);
    setUserAccounts(supabase ? nextAccounts.filter((account) => account.remoteId) : nextAccounts);
    setMemberships(nextMemberships);
    setCatalogs(nextCatalogs);
    setLoading(false);
  };

  const syncCompanySnapshot = async (companyId = activeCompanyId) => {
    if (!supabase || !companyId) return;
    const company = await db.companies.get(companyId);
    if (!company?.remoteId) return;
    const [companyProducts, companyClients, companySales, companyMovements, companyReceivables, companyBudgets, companyCatalogs] = await Promise.all([
      db.products.where('companyId').equals(companyId).toArray(),
      db.clients.where('companyId').equals(companyId).toArray(),
      db.sales.where('companyId').equals(companyId).toArray(),
      db.movements.where('companyId').equals(companyId).toArray(),
      db.receivables.where('companyId').equals(companyId).toArray(),
      db.budgets.where('companyId').equals(companyId).toArray(),
      db.catalogs.where('companyId').equals(companyId).toArray(),
    ]);
    const withoutLocalCompanyId = <T extends { companyId: number }>(items: T[]) => items.map(({ companyId: _localCompanyId, ...item }) => item);
    try {
      await saveCompanySnapshot(company.remoteId, {
        products: withoutLocalCompanyId(companyProducts),
        clients: withoutLocalCompanyId(companyClients),
        sales: withoutLocalCompanyId(companySales),
        movements: withoutLocalCompanyId(companyMovements),
        receivables: withoutLocalCompanyId(companyReceivables),
        budgets: withoutLocalCompanyId(companyBudgets),
        catalogs: withoutLocalCompanyId(companyCatalogs),
      });
      return true;
    } catch (error) {
      if (error instanceof SnapshotConflictError) {
        // Someone else saved first: discard this device's unsaved change and load the latest data.
        const latest = await fetchCompanySnapshot(company.remoteId);
        await hydrateCompanySnapshot(companyId, latest ?? emptySnapshot);
        await refresh(companyId);
        notify('Outro usuário alterou os dados ao mesmo tempo. Os dados foram atualizados; refaça a última operação.');
      } else {
        notify(`Não foi possível salvar na nuvem: ${error instanceof Error ? error.message : 'erro desconhecido'}. Verifique a internet e tente novamente.`);
      }
      return false;
    }
  };

  /** Downloads the company's data from the cloud if another device changed it since the last load. */
  const pullLatestSnapshot = async (companyId = activeCompanyId) => {
    if (!supabase || !companyId) return;
    const company = await db.companies.get(companyId);
    if (!company?.remoteId) return;
    try {
      if ((await fetchRemoteVersion(company.remoteId)) === null) return;
      const latest = await fetchCompanySnapshot(company.remoteId);
      await hydrateCompanySnapshot(companyId, latest ?? emptySnapshot);
      await refresh(companyId);
    } catch {
      // Offline or temporary failure: keep working with the local copy; the save step reports errors.
    }
  };

  const hydrateCompanySnapshot = async (companyId: number, snapshot: CompanySnapshotPayload) => {
    const rowsForCompany = <T extends object>(items: unknown[] | undefined) => (items ?? []).map((item) => ({ ...(item as T), companyId }));
    await db.transaction('rw', [db.products, db.clients, db.sales, db.movements, db.receivables, db.budgets, db.catalogs], async () => {
      await Promise.all([
        db.products.where('companyId').equals(companyId).delete(),
        db.clients.where('companyId').equals(companyId).delete(),
        db.sales.where('companyId').equals(companyId).delete(),
        db.movements.where('companyId').equals(companyId).delete(),
        db.receivables.where('companyId').equals(companyId).delete(),
        db.budgets.where('companyId').equals(companyId).delete(),
        db.catalogs.where('companyId').equals(companyId).delete(),
      ]);
      if (snapshot.products?.length) await db.products.bulkPut(rowsForCompany<Product>(snapshot.products));
      if (snapshot.clients?.length) await db.clients.bulkPut(rowsForCompany<Client>(snapshot.clients));
      if (snapshot.sales?.length) await db.sales.bulkPut(rowsForCompany<Sale>(snapshot.sales));
      if (snapshot.movements?.length) await db.movements.bulkPut(rowsForCompany<StockMovement>(snapshot.movements));
      if (snapshot.receivables?.length) await db.receivables.bulkPut(rowsForCompany<Receivable>(snapshot.receivables));
      if (snapshot.budgets?.length) await db.budgets.bulkPut(rowsForCompany<Budget>(snapshot.budgets));
      if (snapshot.catalogs?.length) await db.catalogs.bulkPut(rowsForCompany<Catalog>(snapshot.catalogs));
    });
  };

  const loadCloudContext = async (session: Session) => {
    if (!supabase) return;
    const { data: profile, error: profileError } = await supabase.from('profiles')
      .select('id,email,full_name,role,access_status,created_at')
      .eq('id', session.user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error('Perfil não encontrado. Verifique a migração do banco.');
    setCloudProfileStatus(profile.access_status as AccountStatus);
    setCloudRole(profile.role as AccountRole);
    if (profile.access_status !== 'active') {
      setLoading(false);
      setCloudLoading(false);
      return;
    }

    const [companyResult, membershipResult, profileResult] = await Promise.all([
      supabase.from('companies').select('*').order('name'),
      supabase.from('company_memberships').select('user_id,company_id,role,status'),
      supabase.from('profiles').select('id,email,full_name,role,access_status,created_at'),
    ]);
    if (companyResult.error) throw companyResult.error;
    if (membershipResult.error) throw membershipResult.error;
    if (profileResult.error && profile.role === 'general-admin') throw profileResult.error;
    const cloudCompanies = companyResult.data ?? [];
    const visibleProfiles = profile.role === 'general-admin' ? profileResult.data ?? [] : [profile];
    const localCompanyIds = new Map<string, number>();

    for (const remoteCompany of cloudCompanies) {
      const localCompanies = await db.companies.toArray();
      // Match only by remote id, so demo/local data in this browser is never uploaded to the cloud.
      let localCompany = localCompanies.find((item) => item.remoteId === remoteCompany.id);
      const companyData = { name: remoteCompany.name, city: remoteCompany.city ?? undefined, active: remoteCompany.active !== false };
      if (localCompany?.id) {
        await db.companies.update(localCompany.id, companyData);
        localCompany = await db.companies.get(localCompany.id);
      }
      if (!localCompany?.id) {
        const id = await db.companies.add({ remoteId: remoteCompany.id, ...companyData, createdAt: remoteCompany.created_at });
        localCompany = await db.companies.get(id);
      }
      if (localCompany?.id) localCompanyIds.set(remoteCompany.id, localCompany.id);
    }

    const localUserIds = new Map<string, number>();
    for (const remoteUser of visibleProfiles) {
      let localUser = (await db.userAccounts.toArray()).find((user) => user.remoteId === remoteUser.id || user.email === remoteUser.email);
      const userData = {
        remoteId: remoteUser.id,
        name: remoteUser.full_name || remoteUser.email,
        email: remoteUser.email,
        role: remoteUser.role as AccountRole,
        status: remoteUser.access_status as AccountStatus,
        createdAt: remoteUser.created_at,
      };
      if (localUser?.id) await db.userAccounts.update(localUser.id, userData);
      else {
        const id = await db.userAccounts.add(userData);
        localUser = await db.userAccounts.get(id);
      }
      if (localUser?.id) localUserIds.set(remoteUser.id, localUser.id);
    }

    const remoteMemberships = membershipResult.data ?? [];
    // Rebuild links from the server so removed accesses disappear on this device too.
    await db.memberships.clear();
    if (profile.role === 'general-admin') {
      for (const company of cloudCompanies) {
        const localCompanyId = localCompanyIds.get(company.id);
        const localUserId = localUserIds.get(profile.id);
        if (localCompanyId && localUserId) await db.memberships.put({ userId: localUserId, remoteUserId: profile.id, companyId: localCompanyId });
      }
    }
    for (const membership of remoteMemberships) {
      const localCompanyId = localCompanyIds.get(membership.company_id);
      const localUserId = localUserIds.get(membership.user_id);
      // Other users' links are shown even when disabled (for editing); the signed-in user only gets active ones.
      if (localCompanyId && localUserId && (membership.status === 'active' || membership.user_id !== profile.id)) {
        await db.memberships.put({ userId: localUserId, remoteUserId: membership.user_id, companyId: localCompanyId });
      }
    }

    const localUserId = localUserIds.get(profile.id);
    if (!localUserId) throw new Error('Não foi possível vincular o perfil autenticado.');
    setDemoAdminId(localUserId);
    const savedRemoteCompanyId = localStorage.getItem('vf-active-company-remote');
    const activeCloudCompanies = cloudCompanies.filter((company) => company.active !== false);
    const allowedRemoteCompanyIds = profile.role === 'general-admin'
      ? (activeCloudCompanies.length ? activeCloudCompanies : cloudCompanies).map((company) => company.id)
      : remoteMemberships.filter((membership) => membership.status === 'active').map((membership) => membership.company_id);
    const chosenRemoteCompanyId = allowedRemoteCompanyIds.includes(savedRemoteCompanyId ?? '') ? savedRemoteCompanyId! : allowedRemoteCompanyIds[0];
    const chosenLocalCompanyId = localCompanyIds.get(chosenRemoteCompanyId);
    if (!chosenLocalCompanyId) {
      setLoading(false);
      setCloudLoading(false);
      return;
    }
    localStorage.setItem('vf-active-company-remote', chosenRemoteCompanyId);
    setActiveCompanyId(chosenLocalCompanyId);
    const snapshot = await fetchCompanySnapshot(chosenRemoteCompanyId);
    await hydrateCompanySnapshot(chosenLocalCompanyId, snapshot ?? emptySnapshot);
    await refresh(chosenLocalCompanyId);
    setCloudLoading(false);
  };

  useEffect(() => {
    if (supabase) {
      const callbackParams = new URLSearchParams(window.location.hash.slice(1));
      const callbackErrorCode = callbackParams.get('error_code');
      if (callbackErrorCode === 'otp_expired') {
        setCanResendConfirmation(true);
        setAuthError('O link de confirmação expirou. Informe seu e-mail e solicite um novo link.');
        window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`);
      }
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setAuthSession(session);
        setAuthLoading(false);
      });
      void supabase.auth.getSession().then(({ data, error }) => {
        if (error && callbackErrorCode !== 'otp_expired') {
          setAuthError('Não foi possível verificar sua sessão. Tente entrar novamente.');
        }
        setAuthSession(data.session);
        setAuthLoading(false);
      });
      const captureInstall = (event: Event) => {
        event.preventDefault();
        setInstallEvent(event as InstallPromptEvent);
      };
      window.addEventListener('beforeinstallprompt', captureInstall);
      return () => {
        subscription.unsubscribe();
        window.removeEventListener('beforeinstallprompt', captureInstall);
      };
    }
    void seedDatabase().then(async ({ companyId, adminId }) => {
      const allMemberships = await db.memberships.toArray();
      const savedCompanyId = Number(localStorage.getItem('vf-active-company'));
      const savedCompanyIsAllowed = allMemberships.some((membership) => membership.userId === adminId && membership.companyId === savedCompanyId);
      const selectedCompanyId = savedCompanyIsAllowed ? savedCompanyId : companyId;
      setDemoAdminId(adminId);
      setActiveCompanyId(selectedCompanyId);
      localStorage.setItem('vf-active-company', String(selectedCompanyId));
      await refresh(selectedCompanyId);
    });
    const captureInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', captureInstall);
    return () => window.removeEventListener('beforeinstallprompt', captureInstall);
  }, []);

  useEffect(() => {
    if (!supabase || !authSession) {
      if (supabase) {
        setCloudProfileStatus(null);
        setCloudLoading(false);
      }
      return;
    }
    let cancelled = false;
    setCloudLoading(true);
    void loadCloudContext(authSession).catch((error: unknown) => {
      if (!cancelled) {
        setAuthError(error instanceof Error ? error.message : 'Não foi possível carregar os dados da conta.');
        setCloudLoading(false);
      }
    });
    return () => { cancelled = true; };
    // Reload only when the signed-in user changes, not on every hourly token refresh.
  }, [authSession?.user.id]);

  // Keep this device up to date with changes made on other devices.
  useEffect(() => {
    if (!supabase || !authSession || !activeCompanyId) return;
    const pull = () => { if (document.visibilityState === 'visible') void pullLatestSnapshot(activeCompanyId); };
    const timer = window.setInterval(pull, 60_000);
    window.addEventListener('focus', pull);
    document.addEventListener('visibilitychange', pull);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', pull);
      document.removeEventListener('visibilitychange', pull);
    };
  }, [authSession?.user.id, activeCompanyId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.setProperty('--brand', companyColor);
    localStorage.setItem('vf-theme', theme);
    localStorage.setItem('vf-company-color', companyColor);
    localStorage.setItem('vf-promotion-days', String(promotionDays));
    localStorage.setItem('vf-promotion-start', promotionStart);
    localStorage.setItem('vf-promotion-end', promotionEnd);
  }, [theme, companyColor, promotionDays, promotionStart, promotionEnd]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const pageTitle = navigation.find((item) => item.id === view)?.label ?? 'Início';
  const activeCompany = companies.find((company) => company.id === activeCompanyId);
  const storeName = activeCompany?.name ?? "Barcelo's Jóias";
  const currentUserName = userAccounts.find((user) => user.id === demoAdminId)?.name
    || (authSession?.user.user_metadata?.full_name as string | undefined)
    || authSession?.user.email?.split('@')[0]
    || 'Usuário';
  const currentUserInitials = initialsOf(currentUserName);
  const accessibleCompanies = companies.filter((company) => company.active !== false && memberships.some((membership) => membership.userId === demoAdminId && membership.companyId === company.id));
  const activeProducts = products.filter((product) => product.active);
  const lowStock = activeProducts.filter((product) => product.stock <= product.minimumStock);
  const cartTotal = cart.reduce((total, item) => {
    const product = products.find((entry) => entry.id === item.productId);
    return total + (item.isGift ? 0 : (product?.priceCents ?? 0) * item.quantity);
  }, 0);
  const enteredDiscount = Math.max(0, Number(discountValue.replace(',', '.')) || 0);
  const discountCents = Math.min(cartTotal, discountMode === 'percent'
    ? Math.round(cartTotal * Math.min(100, enteredDiscount) / 100)
    : Math.round(enteredDiscount * 100));
  const payableFreight = freightEnabled && !freightCourtesy ? freightCents : 0;
  const orderTotal = cartTotal - discountCents + payableFreight;
  const clientBudgets = selectedHistoryClient ? budgets.filter((budget) => budget.clientId === selectedHistoryClient.id || (!budget.clientId && budget.clientName === selectedHistoryClient.name)) : [];
  const clientSales = selectedHistoryClient ? sales.filter((sale) => sale.clientId === selectedHistoryClient.id || (!sale.clientId && sale.clientName === selectedHistoryClient.name)) : [];
  const todaySales = sales.filter((sale) => new Date(sale.createdAt).toDateString() === new Date().toDateString());
  const todayTotal = todaySales.reduce((total, sale) => total + sale.totalCents, 0);
  const notify = (message: string) => setToast(message);

  const submitAuthentication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setAuthError('');
    setCanResendConfirmation(false);
    setAuthLoading(true);
    const result = authMode === 'signin'
      ? await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
      : await supabase.auth.signUp({ email: authEmail.trim(), password: authPassword, options: { data: { full_name: authName.trim() } } });
    setAuthLoading(false);
    if (result.error) {
      setAuthError(result.error.message.includes('Invalid login credentials') ? 'E-mail ou senha incorretos.' : result.error.message);
      return;
    }
    if (authMode === 'signup' && !result.data.session) {
      setAuthError('Conta criada. Confirme o e-mail enviado para continuar; o administrador precisará aprovar o acesso.');
    }
  };

  const resendConfirmation = async () => {
    if (!supabase) return;
    if (!authEmail.trim()) {
      setAuthError('Informe seu e-mail para enviarmos outro link.');
      return;
    }
    setAuthLoading(true);
    const { error } = await supabase.auth.resend({ type: 'signup', email: authEmail.trim() });
    setAuthLoading(false);
    if (error) {
      setAuthError('Não foi possível reenviar o link. Verifique o e-mail e tente novamente.');
      return;
    }
    setCanResendConfirmation(false);
    setAuthError('Solicitação enviada. Verifique sua caixa de entrada e a pasta de spam.');
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setCloudProfileStatus(null);
    setActiveCompanyId(null);
    setLoading(true);
  };

  if (supabase && authLoading) return <FullScreenMessage title="Conectando sua conta" text="Verificando a sessão com segurança..." />;
  if (supabase && !authSession) return <AuthScreen mode={authMode} name={authName} email={authEmail} password={authPassword} error={authError} busy={authLoading} canResend={canResendConfirmation} setMode={setAuthMode} setName={setAuthName} setEmail={setAuthEmail} setPassword={setAuthPassword} onSubmit={submitAuthentication} onResend={() => void resendConfirmation()} />;
  if (supabase && authSession && cloudLoading) return <FullScreenMessage title="Carregando sua empresa" text="Verificando permissões e sincronizando dados..." />;
  if (supabase && authSession && cloudProfileStatus !== 'active') return <AccessGate status={cloudProfileStatus} error={authError} onSignOut={() => void signOut()} />;

  const changeCompany = async (companyId: number) => {
    if (!accessibleCompanies.some((company) => company.id === companyId)) return notify('Este usuário não tem acesso à empresa selecionada.');
    const company = companies.find((entry) => entry.id === companyId);
    setActiveCompanyId(companyId);
    setCompanyMenuOpen(false);
    setCart([]);
    localStorage.setItem('vf-active-company', String(companyId));
    if (supabase && company?.remoteId) {
      localStorage.setItem('vf-active-company-remote', company.remoteId);
      const snapshot = await fetchCompanySnapshot(company.remoteId);
      await hydrateCompanySnapshot(companyId, snapshot ?? emptySnapshot);
    }
    await refresh(companyId);
    notify(`Empresa alterada para ${company?.name ?? 'empresa'}.`);
  };

  const createCompany = async (name: string, city: string) => {
    const companyName = name.trim();
    if (!companyName) return notify('Informe o nome da empresa.');
    let remoteId: string | undefined;
    if (supabase) {
      const { data, error } = await supabase.from('companies').insert({ name: companyName, city: city.trim() || null }).select('id').single();
      if (error) return notify(error.message);
      remoteId = data.id;
    }
    const companyId = await db.companies.add({ remoteId, name: companyName, city: city.trim() || undefined, createdAt: new Date().toISOString() });
    if (demoAdminId) await db.memberships.put({ userId: demoAdminId, companyId });
    setActiveCompanyId(companyId);
    setCompanyMenuOpen(false);
    localStorage.setItem('vf-active-company', String(companyId));
    if (remoteId) localStorage.setItem('vf-active-company-remote', remoteId);
    await refresh(companyId);
    if (remoteId) await syncCompanySnapshot(companyId);
    notify(`Empresa ${companyName} criada e vinculada ao administrador geral.`);
  };

  const createUserAccount = async (name: string, email: string, role: AccountRole, companyIds: number[]) => {
    const normalizedEmail = email.trim().toLocaleLowerCase('pt-BR');
    if (!name.trim() || !normalizedEmail || !companyIds.length) return notify('Informe nome, e-mail e ao menos uma empresa.');
    if (supabase) {
      if (cloudRole !== 'general-admin') return notify('A aprovação de contas está disponível para o administrador geral.');
      const { data: target, error: profileError } = await supabase.from('profiles').select('id').eq('email', normalizedEmail).maybeSingle();
      if (profileError) return notify(profileError.message);
      if (!target) return notify('Peça à pessoa para criar uma conta pelo botão “Solicitar acesso” antes de aprová-la.');
      const remoteCompanyIds = await Promise.all(companyIds.map(async (id) => (await db.companies.get(id))?.remoteId));
      if (remoteCompanyIds.some((id) => !id)) return notify('Uma empresa selecionada ainda não está no banco remoto.');
      const { error } = await supabase.rpc('approve_user', { target_user_id: target.id, new_role: role, company_ids: remoteCompanyIds });
      if (error) return notify(error.message);
      if (authSession) await loadCloudContext(authSession);
      return notify('Usuário aprovado e vinculado às empresas selecionadas.');
    }
    if (await db.userAccounts.where('email').equals(normalizedEmail).first()) return notify('Já existe um usuário com esse e-mail.');
    await db.transaction('rw', db.userAccounts, db.memberships, async () => {
      const userId = await db.userAccounts.add({ name: name.trim(), email: normalizedEmail, role, status: 'pending', createdAt: new Date().toISOString() });
      await db.memberships.bulkPut(companyIds.map((companyId) => ({ userId, companyId })));
    });
    await refresh();
    notify('Usuário adicionado como pendente de aprovação.');
  };

  const updateCompany = async (companyId: number, changes: { name?: string; city?: string; active?: boolean }) => {
    const company = companies.find((entry) => entry.id === companyId);
    if (!company) return;
    const name = changes.name !== undefined ? changes.name.trim() : company.name;
    if (!name) return notify('Informe o nome da empresa.');
    const city = changes.city !== undefined ? changes.city.trim() || undefined : company.city;
    const active = changes.active ?? company.active !== false;
    if (!active && accessibleCompanies.filter((entry) => entry.active !== false && entry.id !== companyId).length === 0) {
      return notify('Não é possível desabilitar a única empresa ativa.');
    }
    if (supabase && company.remoteId) {
      const update: Record<string, unknown> = { name, city: city ?? null };
      if (changes.active !== undefined) update.active = active;
      const { error } = await supabase.from('companies').update(update).eq('id', company.remoteId);
      if (error) {
        return notify(error.message.includes('active')
          ? 'Para desabilitar empresas, execute o script 20261210120000_company_status_user_edit.sql no Supabase.'
          : error.message);
      }
    }
    await db.companies.update(companyId, { name, city, active });
    if (!active && companyId === activeCompanyId) {
      const next = accessibleCompanies.find((entry) => entry.active !== false && entry.id !== companyId);
      if (next?.id) await changeCompany(next.id);
    } else {
      await refresh();
    }
    notify(changes.active === undefined ? 'Empresa atualizada.' : active ? `Empresa ${name} reativada.` : `Empresa ${name} desabilitada.`);
  };

  const saveUserAccess = async (userId: number, name: string, role: AccountRole, companyIds: number[], approve: boolean) => {
    const account = userAccounts.find((user) => user.id === userId);
    if (!account) return false;
    if (!companyIds.length) { notify('Selecione ao menos uma empresa.'); return false; }
    if (userId === demoAdminId && role !== 'general-admin' && account.role === 'general-admin') { notify('Você não pode remover seu próprio perfil de administrador geral.'); return false; }
    if (supabase && account.remoteId) {
      const remoteCompanyIds = companyIds.map((id) => companies.find((company) => company.id === id)?.remoteId);
      if (remoteCompanyIds.some((id) => !id)) { notify('Uma empresa selecionada ainda não está no banco remoto.'); return false; }
      const { error } = await supabase.rpc('update_user_access', { target_user_id: account.remoteId, new_full_name: name.trim(), new_role: role, company_ids: remoteCompanyIds });
      if (error) {
        notify(error.message.includes('update_user_access')
          ? 'Execute o script 20261210120000_company_status_user_edit.sql no Supabase para habilitar a edição de usuários.'
          : error.message);
        return false;
      }
      if (approve) {
        const { error: statusError } = await supabase.rpc('set_user_access', { target_user_id: account.remoteId, new_status: 'active' });
        if (statusError) { notify(statusError.message); return false; }
      }
      if (authSession) await loadCloudContext(authSession);
    } else {
      await db.transaction('rw', db.userAccounts, db.memberships, async () => {
        await db.userAccounts.update(userId, { name: name.trim() || account.name, role, ...(approve ? { status: 'active' as const } : {}) });
        await db.memberships.where('userId').equals(userId).delete();
        await db.memberships.bulkPut(companyIds.map((companyId) => ({ userId, companyId })));
      });
      await refresh();
    }
    notify(approve ? `Acesso de ${name.trim() || account.name} aprovado.` : 'Usuário atualizado.');
    return true;
  };

  const updateUserStatus = async (userId: number, status: AccountStatus) => {
    const account = userAccounts.find((user) => user.id === userId);
    if (supabase && account?.remoteId) {
      if (status === 'active') {
        const remoteCompanyIds = await Promise.all(memberships.filter((membership) => membership.userId === userId).map(async (membership) => (await db.companies.get(membership.companyId))?.remoteId));
        if (!remoteCompanyIds.length || remoteCompanyIds.some((id) => !id)) return notify('Selecione as empresas ao aprovar este usuário.');
        const { error } = await supabase.rpc('approve_user', { target_user_id: account.remoteId, new_role: account.role, company_ids: remoteCompanyIds });
        if (error) return notify(error.message);
      } else {
        const { error } = await supabase.rpc('set_user_access', { target_user_id: account.remoteId, new_status: status });
        if (error) return notify(error.message);
      }
      if (authSession) await loadCloudContext(authSession);
      return notify(status === 'active' ? 'Acesso permitido.' : 'Acesso desabilitado.');
    }
    await db.userAccounts.update(userId, { status });
    await refresh();
    notify(status === 'active' ? 'Acesso permitido.' : 'Acesso desabilitado.');
  };

  const deleteUserAccount = async (userId: number) => {
    if (userId === demoAdminId) return notify('Não é possível excluir o usuário da sessão atual.');
    const account = userAccounts.find((user) => user.id === userId);
    if (!account || !window.confirm(`Excluir o acesso de ${account.name}?`)) return;
    if (supabase && account.remoteId) {
      const { error } = await supabase.rpc('remove_user_access', { target_user_id: account.remoteId });
      if (error) return notify(error.message);
      await db.memberships.where('userId').equals(userId).delete();
      await db.userAccounts.update(userId, { status: 'disabled' });
      await refresh();
      return notify('Acesso removido. A conta de autenticação foi mantida desabilitada para preservar o histórico.');
    }
    await db.transaction('rw', db.userAccounts, db.memberships, async () => {
      await db.memberships.where('userId').equals(userId).delete();
      await db.userAccounts.delete(userId);
    });
    await refresh();
    notify('Usuário excluído.');
  };

  const addToCart = (product: Product) => {
    if (!product.id) return;
    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id && !item.isGift);
      if (existing) return current.map((item) => item.productId === product.id && !item.isGift ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, { productId: product.id!, quantity: 1, isGift: false }];
    });
  };

  const addGift = (product: Product) => {
    if (!product.id) return;
    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id && item.isGift);
      if (existing) return current.map((item) => item === existing ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, { productId: product.id!, quantity: 1, isGift: true }];
    });
  };

  const adjustCart = (productId: number, amount: number) => {
    setCart((current) => current
      .map((item) => item.productId === productId && !item.isGift ? { ...item, quantity: item.quantity + amount } : item)
      .filter((item) => item.quantity > 0));
  };

  const adjustGiftCart = (productId: number, amount: number) => {
    setCart((current) => current
      .map((item) => item.productId === productId && item.isGift ? { ...item, quantity: item.quantity + amount } : item)
      .filter((item) => item.quantity > 0));
  };

  const openProductForm = (product: Product | null = null) => {
    setEditProduct(product);
    setProductPhoto(product?.imageDataUrl ?? '');
    setModal('product');
  };

  const exportCatalog = async (catalog: Catalog | null, mode: 'share' | 'download') => {
    const items = catalog
      ? catalog.productIds.map((id) => activeProducts.find((product) => product.id === id)).filter((product): product is Product => Boolean(product))
      : activeProducts.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    if (!items.length) return notify('Este catálogo não tem produtos ativos.');
    const title = catalog?.name ?? 'Catálogo de produtos';
    const doc = buildCatalogPdf({ storeName, city: activeCompany?.city, title, subtitle: catalog?.subtitle, products: items, showPrices: catalog?.showPrices ?? true, color: companyColor });
    const fileName = `catalogo-${fileSlug(storeName)}-${fileSlug(title)}.pdf`;
    if (mode === 'share') {
      const file = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
      try {
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: `${storeName} - ${title}` });
          return;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    doc.save(fileName);
    notify('Catálogo baixado em PDF. Agora é só enviar o arquivo ao cliente.');
  };

  const saveCatalog = async (data: { name: string; subtitle: string; showPrices: boolean; productIds: number[] }) => {
    if (!activeCompanyId) return;
    const name = data.name.trim();
    if (!name || !data.productIds.length) return notify('Informe o nome e escolha ao menos um produto.');
    await pullLatestSnapshot();
    const now = new Date().toISOString();
    const record = { name, subtitle: data.subtitle.trim() || undefined, showPrices: data.showPrices, productIds: data.productIds, updatedAt: now };
    const editing = catalogEditor !== 'new' ? catalogEditor : null;
    if (editing?.id && await db.catalogs.get(editing.id)) await db.catalogs.update(editing.id, record);
    else await db.catalogs.add({ ...record, companyId: activeCompanyId, createdAt: now });
    if (supabase && !(await syncCompanySnapshot())) return;
    setCatalogEditor(null);
    await refresh();
    notify(`Catálogo ${name} salvo.`);
  };

  const deleteCatalog = async (catalog: Catalog) => {
    if (!catalog.id || !window.confirm(`Excluir o catálogo ${catalog.name}?`)) return;
    await pullLatestSnapshot();
    await db.catalogs.delete(catalog.id);
    if (supabase && !(await syncCompanySnapshot())) return;
    await refresh();
    notify('Catálogo excluído.');
  };

  const completeSale = async () => {
    if (!cart.length) return notify('Adicione ao menos um produto para finalizar.');
    const saleLines = cart.flatMap((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return product ? [{ productId: item.productId, name: product.name, quantity: item.quantity, unitPriceCents: item.isGift ? 0 : product.priceCents, isGift: item.isGift }] : [];
    });
    await pullLatestSnapshot();
    const number = `VD-${String(Date.now()).slice(-6)}`;
    try {
      await db.transaction('rw', db.products, db.movements, db.sales, db.receivables, async () => {
        for (const line of saleLines) {
          const product = await db.products.get(line.productId);
          if (!product || product.stock < line.quantity) throw new Error(`Estoque insuficiente para ${line.name}.`);
        }
        for (const line of saleLines) {
          const product = await db.products.get(line.productId);
          if (!product) continue;
          await db.products.update(line.productId, { stock: product.stock - line.quantity });
          await db.movements.add({
            companyId: activeCompanyId!,
            productId: line.productId,
            createdAt: new Date().toISOString(),
            kind: 'sale',
            quantity: -line.quantity,
            reason: `${line.isGift ? 'Brinde' : 'Venda'} ${number}`,
          });
        }
        const saleId = await db.sales.add({
          companyId: activeCompanyId!,
          number,
          createdAt: new Date().toISOString(),
          clientName: selectedClient?.name ?? 'Cliente não identificado',
          clientId: selectedClient?.id,
          payment,
          items: saleLines,
          totalCents: orderTotal,
          discountCents,
          freightCents: payableFreight,
          freightCourtesy: freightEnabled && freightCourtesy,
          installmentCount: payment === 'Crédito' ? installmentCount : undefined,
        });
        if (payment === 'Crédito' && installmentCount > 1) {
          const firstDueDate = new Date();
          const originalDay = firstDueDate.getDate();
          const baseMonth = firstDueDate.getMonth();
          firstDueDate.setDate(1);
          for (let index = 1; index <= installmentCount; index += 1) {
            const dueDate = new Date(firstDueDate);
            dueDate.setMonth(baseMonth + index);
            const lastDay = new Date(dueDate.getFullYear(), dueDate.getMonth() + 1, 0).getDate();
            dueDate.setDate(Math.min(originalDay, lastDay));
            const baseAmount = Math.floor(orderTotal / installmentCount);
            const amountCents = baseAmount + (index <= orderTotal % installmentCount ? 1 : 0);
            await db.receivables.add({
              companyId: activeCompanyId!,
              saleId,
              saleNumber: number,
              clientId: selectedClient?.id,
              clientName: selectedClient?.name ?? 'Cliente não identificado',
              installment: index,
              installmentCount,
              amountCents,
              dueDate: dueDate.toISOString(),
              status: 'open',
            });
          }
        }
      });
      setCart([]);
      setSelectedClient(null);
      setSelectedClient(null);
      setClientSearch('');
      setFreightEnabled(false);
      setFreightCents(0);
      setFreightCourtesy(false);
      setDiscountValue('');
      if (supabase && !(await syncCompanySnapshot())) return;
      await refresh();
      notify(`Venda ${number} finalizada com sucesso.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Não foi possível finalizar a venda.');
      await refresh();
    }
  };

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const price = Number(String(form.get('price')).replace(',', '.'));
    const cost = Number(String(form.get('cost') || 0).replace(',', '.'));
    const initialStock = Math.max(0, Number(form.get('stock') || 0));
    const name = String(form.get('name') ?? '').trim();
    const category = String(form.get('category') ?? '').trim();
    if (!name || !category || !Number.isFinite(price) || price <= 0 || !Number.isFinite(cost) || cost < 0) return notify('Informe nome, categoria e valores válidos.');
    await pullLatestSnapshot();
    const currentProducts = activeCompanyId ? await db.products.where('companyId').equals(activeCompanyId).toArray() : products;
    const nextCode = String(Math.max(0, ...currentProducts.map((product) => Number(product.code) || 0)) + 1).padStart(4, '0');
    const productData = {
        name,
        category,
        priceCents: Math.round(price * 100),
        costCents: Math.round(cost * 100),
        minimumStock: Math.max(0, Number(form.get('minimumStock') || 0)),
        imageDataUrl: String(form.get('imageDataUrl') || productPhoto || editProduct?.imageDataUrl || '') || undefined,
      };
    if (editProduct?.id) {
      await db.products.update(editProduct.id, productData);
    } else {
      await db.transaction('rw', db.products, db.movements, async () => {
        const productId = await db.products.add({ ...productData, companyId: activeCompanyId!, code: nextCode, stock: initialStock, active: true, createdAt: new Date().toISOString() });
        if (initialStock > 0) {
          await db.movements.add({ companyId: activeCompanyId!, productId, createdAt: new Date().toISOString(), kind: 'initial', quantity: initialStock, reason: 'Estoque inicial' });
        }
      });
    }
    setModal(null);
    setEditProduct(null);
    setProductPhoto('');
    if (supabase && !(await syncCompanySnapshot())) return;
    await refresh();
    notify('Produto cadastrado.');
  };

  const saveClient = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    const phone = String(form.get('phone') ?? '').trim();
    if (!name || !phone) return notify('Informe nome e WhatsApp do cliente.');
    const data = {
      name,
      phone,
      email: String(form.get('email') ?? '').trim() || undefined,
      cpf: String(form.get('cpf') ?? '').trim() || undefined,
      address: String(form.get('address') ?? '').trim() || undefined,
    };
    await pullLatestSnapshot();
    const editing = editClient;
    if (editing?.id && await db.clients.get(editing.id)) {
      await db.transaction('rw', [db.clients, db.sales, db.budgets, db.receivables], async () => {
        await db.clients.update(editing.id!, data);
        // Keep the name shown in past sales, budgets and installments in sync with the edited client.
        if (editing.name !== name) {
          await db.sales.where('clientId').equals(editing.id!).modify({ clientName: name });
          await db.receivables.filter((entry) => entry.clientId === editing.id).modify({ clientName: name });
          await db.budgets.filter((entry) => entry.clientId === editing.id).modify({ clientName: name });
        }
      });
    } else {
      await db.clients.add({ companyId: activeCompanyId!, ...data, active: true });
    }
    setModal(null);
    setEditClient(null);
    if (supabase && !(await syncCompanySnapshot())) return;
    await refresh();
    if (editing && selectedClient?.id === editing.id) setSelectedClient({ ...editing, ...data });
    notify(editing ? 'Cliente atualizado.' : 'Cliente cadastrado.');
  };

  const openClientForm = (client: Client | null) => {
    setEditClient(client);
    setModal('client');
  };

  const downloadOrder = async (kind: OrderKind, record: OrderRecord, mode: PdfMode) => {
    const doc = buildOrderPdf({ storeName, city: activeCompany?.city, color: companyColor, kind, record });
    const label = kind === 'sale' ? 'venda' : 'orcamento';
    const result = await deliverPdf(doc, `${label}-${record.number.toLowerCase()}.pdf`, `${kind === 'sale' ? 'Venda' : 'Orçamento'} ${record.number}`, mode);
    if (result === 'downloaded') notify(`PDF ${record.number} baixado.`);
  };

  const downloadClientHistory = async (kind: OrderKind) => {
    if (!selectedHistoryClient) return;
    const records: OrderRecord[] = kind === 'sale' ? clientSales : clientBudgets;
    if (!records.length) return notify('Não há registros para baixar.');
    const doc = buildHistoryPdf({ storeName, city: activeCompany?.city, color: companyColor, client: selectedHistoryClient, kind, records });
    await deliverPdf(doc, `historico-${kind === 'sale' ? 'compras' : 'orcamentos'}-${fileSlug(selectedHistoryClient.name)}.pdf`, selectedHistoryClient.name, 'download');
    notify('Histórico baixado em PDF.');
  };

  const saveBudget = async () => {
    if (!cart.length) return notify('Adicione ao menos um produto para gerar o orçamento.');
    if (!activeCompanyId) return;
    const lines = cart.flatMap((item) => {
      const product = products.find((entry) => entry.id === item.productId);
      return product ? [{ productId: item.productId, name: product.name, quantity: item.quantity, unitPriceCents: item.isGift ? 0 : product.priceCents, isGift: item.isGift }] : [];
    });
    const now = new Date();
    const budget: Budget = {
      companyId: activeCompanyId,
      number: `OR-${String(Date.now()).slice(-6)}`,
      createdAt: now.toISOString(),
      validUntil: new Date(now.getTime() + 7 * 86400000).toISOString(),
      clientId: selectedClient?.id,
      clientName: selectedClient?.name ?? 'Cliente não identificado',
      items: lines,
      freightCents: freightEnabled && !freightCourtesy ? freightCents : 0,
      freightCourtesy: freightEnabled && freightCourtesy,
      totalCents: orderTotal,
      discountCents,
      payment,
      installmentCount: payment === 'Crédito' ? installmentCount : undefined,
    };
    // Generate the PDF right away (still inside the click) so the browser allows the download.
    const doc = buildOrderPdf({ storeName, city: activeCompany?.city, color: companyColor, kind: 'budget', record: budget });
    doc.save(`orcamento-${budget.number.toLowerCase()}.pdf`);
    await pullLatestSnapshot();
    await db.budgets.add(budget);
    if (supabase && !(await syncCompanySnapshot())) return;
    await refresh();
    notify(`Orçamento ${budget.number} salvo no histórico de ${selectedClient ? selectedClient.name : 'orçamentos'} e baixado em PDF.`);
  };

  const saveStockMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stockProduct?.id) return;
    const form = new FormData(event.currentTarget);
    const quantity = Math.floor(Number(form.get('quantity')));
    const reason = String(form.get('reason') ?? '').trim();
    if (!quantity || quantity < 1 || !reason) return notify('Informe uma quantidade e o motivo da movimentação.');
    await pullLatestSnapshot();
    try {
      await db.transaction('rw', db.products, db.movements, async () => {
      const current = await db.products.get(stockProduct.id!);
      if (!current) return;
      if (stockMode === 'adjustment' && current.stock < quantity) throw new Error('A saída não pode ser maior que o saldo disponível.');
      const delta = stockMode === 'entry' ? quantity : -quantity;
      await db.products.update(current.id!, { stock: current.stock + delta });
      await db.movements.add({ companyId: activeCompanyId!, productId: current.id!, createdAt: new Date().toISOString(), kind: stockMode, quantity: delta, reason });
    });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Não foi possível registrar a movimentação.');
      return;
    }
    setModal(null);
    setStockProduct(null);
    if (supabase && !(await syncCompanySnapshot())) return;
    await refresh();
    notify(stockMode === 'entry' ? 'Entrada de estoque registrada.' : 'Saída de estoque registrada.');
  };

  const installApp = async () => {
    if (!installEvent) {
      setShowInstallHelp(true);
      return;
    }
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  };

  const openStock = (product: Product, mode: 'entry' | 'adjustment') => {
    setStockProduct(product);
    setStockMode(mode);
    setModal('stock');
  };

  const filteredProducts = activeProducts.filter((product) => `${product.name} ${product.code} ${product.category}`.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')));
  const filteredClients = clients.filter((client) => `${client.name} ${client.phone}`.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')));
  const matchingClientOptions = clients.filter((client) => `${client.name} ${client.phone}`.toLocaleLowerCase('pt-BR').includes(clientSearch.toLocaleLowerCase('pt-BR')));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#inicio" onClick={(event) => { event.preventDefault(); setView('home'); }}>
          <span className="brand-mark"><ShoppingBag size={21} strokeWidth={2.2} /></span>
          <span className="brand-copy"><strong>VendaFácil</strong><small>GESTÃO DA LOJA</small></span>
        </a>
        <div className="company-selector">
          <button className="company-switch" type="button" onClick={() => setCompanyMenuOpen(!companyMenuOpen)} aria-expanded={companyMenuOpen}>
            <span className="company-avatar">{(activeCompany?.name ?? 'AT').split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
            <span className="company-copy"><strong>{activeCompany?.name ?? 'Selecionar empresa'}</strong><small>Empresa ativa</small></span>
            <ChevronDown size={16} />
          </button>
          {companyMenuOpen && <div className="company-menu"><span className="section-kicker">EMPRESAS COM ACESSO</span>{accessibleCompanies.map((company) => <button key={company.id} type="button" className={company.id === activeCompanyId ? 'selected' : ''} onClick={() => void changeCompany(company.id!)}><span className="company-menu-avatar">{company.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span>{company.name}</span>{company.id === activeCompanyId && <Check size={15} />}</button>)}{!accessibleCompanies.length && <small className="company-menu-empty">Nenhuma empresa vinculada.</small>}</div>}
        </div>
        <div className="nav-caption">MENU PRINCIPAL</div>
        <nav className="main-nav" aria-label="Navegação principal">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`nav-item ${view === id ? 'selected' : ''}`} onClick={() => { setView(id); setQuery(''); }}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
              {id === 'inventory' && lowStock.length > 0 && <span className="nav-count">{lowStock.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-box">
            <span className="help-icon"><CircleDollarSign size={17} /></span>
            <strong>Venda de hoje</strong>
            <span>{money(todayTotal)}</span>
            <small>{todaySales.length} {todaySales.length === 1 ? 'pedido' : 'pedidos'} registrados</small>
          </div>
          <button className="profile-row" type="button" onClick={() => { if (supabase) void signOut(); }} aria-label={supabase ? 'Sair da conta' : 'Perfil do usuário'}>
            <span className="profile-avatar">{currentUserInitials}</span>
            <span className="profile-copy"><strong>{currentUserName}</strong><small>{cloudRole ? roleLabels[cloudRole] : 'Administrador geral'}</small></span>
            <ChevronDown size={15} />
          </button>
          <button className="version-label" type="button" onClick={openWhatsNew} title="Ver novidades">VendaFácil · versão {APP_VERSION}</button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-heading">
            <span className="date-label"><CalendarDays size={14} /> {todayLabel}</span>
            <h1>{pageTitle}</h1>
          </div>
          <div className="topbar-actions">
            <label className="global-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Buscar em ${pageTitle.toLocaleLowerCase('pt-BR')}`} aria-label={`Buscar em ${pageTitle}`} /><kbd>⌘ K</kbd></label>
            <button className="icon-button theme-toggle" type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'} title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
            <button className="install-button" type="button" onClick={() => void installApp()}><Download size={16} /><span>Instalar app</span></button>
            <button className="icon-button notification-button" type="button" aria-label="Notificações" onClick={() => notify(`${lowStock.length} produtos precisam de atenção.`)}><Bell size={18} />{lowStock.length > 0 && <i />}</button>
            <button className="top-user" type="button" aria-label={`Perfil de ${currentUserName}`} title={currentUserName}><span>{currentUserInitials}</span><ChevronDown size={14} /></button>
          </div>
        </header>

        {loading ? <div className="loading-state"><span className="loading-spinner" />Abrindo sua loja...</div> : (
          <div className="page-content">
            {accessibleCompanies.length > 1 && <label className="mobile-company-context"><Store size={15} /><span>Empresa</span><select aria-label="Trocar empresa" value={activeCompanyId ?? ''} onChange={(event) => void changeCompany(Number(event.target.value))}>{accessibleCompanies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select><ChevronDown size={14} /></label>}
            {view === 'home' && <Dashboard userName={currentUserName} sales={sales} products={activeProducts} lowStock={lowStock} todayTotal={todayTotal} todaySales={todaySales} promotionDays={promotionDays} promotionStart={promotionStart} promotionEnd={promotionEnd} onNavigate={setView} onMetricClick={(period) => { setView('sales'); setFilterSales(true); const end = new Date(); const start = new Date(); if (period === 'today') start.setHours(0, 0, 0, 0); else start.setDate(1); setSalesStart(start.toISOString().slice(0, 10)); setSalesEnd(end.toISOString().slice(0, 10)); }} />}
            {view === 'sales' && <>
              <SalesPage products={filteredProducts} allProducts={activeProducts} clients={matchingClientOptions} cart={cart.filter((item) => !item.isGift)} total={orderTotal} query={query} clientSearch={clientSearch} selectedClient={selectedClient} payment={payment} setQuery={setQuery} setClientSearch={setClientSearch} setSelectedClient={setSelectedClient} setPayment={setPayment} addToCart={addToCart} adjustCart={adjustCart} completeSale={() => void completeSale()} saveBudget={() => void saveBudget()} onQuickClient={() => openClientForm(null)} />
              <SalesAdvancedPanel products={activeProducts} cart={cart} total={orderTotal} discountCents={discountCents} discountMode={discountMode} discountValue={discountValue} payment={payment} installmentCount={installmentCount} freightEnabled={freightEnabled} freightCents={freightCents} freightCourtesy={freightCourtesy} sales={sales} budgets={budgets} filterSales={filterSales} salesStart={salesStart} salesEnd={salesEnd} setDiscountMode={setDiscountMode} setDiscountValue={setDiscountValue} setInstallmentCount={setInstallmentCount} setFreightEnabled={setFreightEnabled} setFreightCents={setFreightCents} setFreightCourtesy={setFreightCourtesy} setFilterSales={setFilterSales} setSalesStart={setSalesStart} setSalesEnd={setSalesEnd} addGift={addGift} adjustGiftCart={adjustGiftCart} saveBudget={() => void saveBudget()} />
            </>}
            {view === 'clients' && <><ClientsPage clients={filteredClients} onNew={() => openClientForm(null)} onEdit={openClientForm} onHistory={(client) => { setSelectedHistoryClient(client); setHistoryTab('sale'); setModal('history'); }} /><ClientHistoryBrowser clients={clients} budgets={budgets} onOpen={(client, tab) => { setSelectedHistoryClient(client); setHistoryTab(tab); setModal('history'); }} onDownload={(kind, record, mode) => void downloadOrder(kind, record, mode)} /></>}
            {view === 'inventory' && <><InventoryPage products={filteredProducts} movements={movements} onNew={() => openProductForm()} onStock={openStock} /><ProductPricingEditor products={filteredProducts} onEdit={openProductForm} /></>}
            {view === 'catalog' && <CatalogPage products={activeProducts} catalogs={catalogs} storeName={storeName} onNew={() => setCatalogEditor('new')} onEdit={setCatalogEditor} onDelete={(catalog) => void deleteCatalog(catalog)} onExport={(catalog, mode) => void exportCatalog(catalog, mode)} />}
            {view === 'finance' && <><FinancePage sales={sales} /><ReceivablesPanel receivables={receivables} /></>}
            {view === 'reports' && <ReportsPage sales={sales} products={activeProducts} clientsCount={clients.length} />}
            {view === 'settings' && <><SettingsPage onInstall={() => void installApp()} companyName={storeName} companyCity={activeCompany?.city} cloudMode={Boolean(supabase)} onEdit={(!supabase || cloudRole === 'general-admin') && activeCompanyId ? () => setEditingCompanyId(activeCompanyId) : undefined} /><ThemePromotionSettings theme={theme} setTheme={setTheme} companyColor={companyColor} setCompanyColor={setCompanyColor} promotionDays={promotionDays} setPromotionDays={setPromotionDays} promotionStart={promotionStart} setPromotionStart={setPromotionStart} promotionEnd={promotionEnd} setPromotionEnd={setPromotionEnd} />{(!supabase || cloudRole === 'general-admin') ? <UserAccessSettings cloudMode={Boolean(supabase)} companies={companies} users={userAccounts} memberships={memberships} currentUserId={demoAdminId} onCreateCompany={createCompany} onEditCompany={setEditingCompanyId} onToggleCompany={(companyId, active) => void updateCompany(companyId, { active })} onCreateUser={createUserAccount} onSaveUser={saveUserAccess} onUpdateStatus={updateUserStatus} onDeleteUser={deleteUserAccount} /> : <div className="access-demo-notice"><UsersRound size={16} /><span>O gerenciamento global de usuários e empresas é exclusivo do administrador geral. Solicite a ele qualquer alteração de acesso.</span></div>}</>}
          </div>
        )}
      </main>

      <nav className="mobile-nav" aria-label="Navegação móvel">
        {navigation.slice(0, 5).map(({ id, label, icon: Icon }) => (
          <button key={id} className={view === id ? 'selected' : ''} type="button" onClick={() => { setView(id); setQuery(''); setMobileMoreOpen(false); }}>
            <Icon size={19} /><span>{id === 'inventory' ? 'Estoque' : label}</span>
          </button>
        ))}
        <button className={mobileMoreOpen || navigation.slice(5).some((item) => item.id === view) ? 'selected' : ''} type="button" onClick={() => setMobileMoreOpen(!mobileMoreOpen)} aria-expanded={mobileMoreOpen}>
          <MoreHorizontal size={19} /><span>Mais</span>
        </button>
      </nav>
      {mobileMoreOpen && <button className="mobile-more-backdrop" type="button" aria-label="Fechar menu" onClick={() => setMobileMoreOpen(false)} />}
      {mobileMoreOpen && <div className="mobile-more-menu" role="menu">{navigation.slice(5).map(({ id, label, icon: Icon }) => <button key={id} type="button" className={view === id ? 'selected' : ''} onClick={() => { setView(id); setQuery(''); setMobileMoreOpen(false); }}><Icon size={17} />{label}</button>)}</div>}

      {catalogEditor && <CatalogEditorModal catalog={catalogEditor === 'new' ? null : catalogEditor} products={activeProducts} onClose={() => setCatalogEditor(null)} onSave={saveCatalog} />}
      {editingCompanyId !== null && (() => { const company = companies.find((entry) => entry.id === editingCompanyId); return company ? <CompanyEditModal company={company} onClose={() => setEditingCompanyId(null)} onSave={async (name, city) => { await updateCompany(company.id!, { name, city }); setEditingCompanyId(null); }} /> : null; })()}
      {modal && <ModalShell title={modal === 'product' ? editProduct ? 'Editar produto' : 'Novo produto' : modal === 'client' ? editClient ? 'Editar cliente' : 'Novo cliente' : modal === 'history' ? `Histórico de ${selectedHistoryClient?.name ?? 'cliente'}` : stockMode === 'entry' ? 'Entrada de estoque' : 'Saída de estoque'} onClose={() => { setModal(null); setStockProduct(null); setSelectedHistoryClient(null); setEditClient(null); }}>
        {modal === 'product' && <form className="form-stack" onSubmit={(event) => void saveProduct(event)}>
          <p className="form-hint">{editProduct ? `Código ${editProduct.code} · o estoque é ajustado na tela de estoque.` : 'O código será preenchido automaticamente.'}</p>
          <label>Nome do produto<input name="name" autoFocus defaultValue={editProduct?.name ?? ''} placeholder="Ex.: Camiseta essencial" required /></label>
          <div className="form-row"><label>Categoria<input name="category" defaultValue={editProduct?.category ?? ''} placeholder="Ex.: Roupas" required /></label><label>Preço de compra<input name="cost" type="number" min="0" step="0.01" defaultValue={editProduct ? ((editProduct.costCents ?? 0) / 100).toFixed(2) : ''} placeholder="0,00" /></label></div>
          <div className="form-row"><label>Preço de venda<input name="price" type="number" min="0.01" step="0.01" defaultValue={editProduct ? (editProduct.priceCents / 100).toFixed(2) : ''} placeholder="0,00" required /></label><label>Estoque mínimo<input name="minimumStock" type="number" min="0" step="1" defaultValue={editProduct?.minimumStock ?? 0} /></label></div>
          {!editProduct && <label>Estoque inicial<input name="stock" type="number" min="0" step="1" defaultValue="0" /></label>}
          {editProduct && <label>Estoque atual<input value={`${editProduct.stock} unidades`} readOnly /></label>}
          <label className="photo-upload-label">Foto do produto<input type="file" accept="image/*" capture="environment" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; void compressImage(file).then(setProductPhoto).catch(() => notify('Não foi possível ler esta imagem.')); }} /><span className="photo-upload-control"><ImagePlus size={18} /> Escolher foto ou abrir câmera <small>JPG, PNG ou imagem do aparelho</small></span></label>
          {productPhoto && <div className="photo-preview"><img src={productPhoto} alt="Prévia do produto" /><button className="icon-button small" type="button" aria-label="Remover foto" onClick={() => setProductPhoto('')}><X size={15} /></button></div>}
          <input type="hidden" name="imageDataUrl" value={productPhoto} />
          <div className="form-actions"><button className="button-secondary" type="button" onClick={() => { setModal(null); setEditProduct(null); setProductPhoto(''); }}>Cancelar</button><button className="button-primary" type="submit"><Check size={16} /> Salvar produto</button></div>
        </form>}
        {modal === 'client' && <form className="form-stack" key={editClient?.id ?? 'new'} onSubmit={(event) => void saveClient(event)}>
          <p className="form-hint">{editClient ? 'Altere os dados e salve. O nome também é atualizado nas vendas e orçamentos deste cliente.' : 'Cadastro rápido para agilizar o atendimento.'}</p>
          <label>Nome completo<input name="name" autoFocus defaultValue={editClient?.name ?? ''} placeholder="Nome do cliente" required /></label>
          <label>Celular / WhatsApp<input name="phone" type="tel" defaultValue={editClient?.phone ?? ''} placeholder="(00) 00000-0000" required /></label>
          <div className="form-row"><label>CPF <span className="optional-label">opcional</span><input name="cpf" inputMode="numeric" defaultValue={editClient?.cpf ?? ''} placeholder="000.000.000-00" /></label><label>Endereço <span className="optional-label">opcional</span><input name="address" defaultValue={editClient?.address ?? ''} placeholder="Rua, número, bairro" /></label></div>
          <label>E-mail <span className="optional-label">opcional</span><input name="email" type="email" defaultValue={editClient?.email ?? ''} placeholder="cliente@email.com" /></label>
          <div className="form-actions"><button className="button-secondary" type="button" onClick={() => { setModal(null); setEditClient(null); }}>Cancelar</button><button className="button-primary" type="submit"><Check size={16} /> Salvar cliente</button></div>
        </form>}
        {modal === 'stock' && <form className="form-stack" onSubmit={(event) => void saveStockMovement(event)}>
          <div className="stock-product-summary"><span className="product-glyph"><Package size={20} /></span><span><strong>{stockProduct?.name}</strong><small>Saldo atual: {stockProduct?.stock ?? 0} un.</small></span></div>
          <label>Quantidade<input name="quantity" autoFocus type="number" min="1" step="1" placeholder="0" required /></label>
          <label>Motivo<input name="reason" placeholder={stockMode === 'entry' ? 'Ex.: Compra do fornecedor' : 'Ex.: Ajuste de inventário'} required /></label>
          <div className="form-actions"><button className="button-secondary" type="button" onClick={() => setModal(null)}>Cancelar</button><button className="button-primary" type="submit"><Check size={16} /> Registrar</button></div>
        </form>}
        {modal === 'history' && selectedHistoryClient && <ClientHistory client={selectedHistoryClient} sales={clientSales} budgets={clientBudgets} tab={historyTab} setTab={setHistoryTab} onDownload={(kind, record, mode) => void downloadOrder(kind, record, mode)} onDownloadAll={(kind) => void downloadClientHistory(kind)} />}
      </ModalShell>}

      {showInstallHelp && <ModalShell title="Instalar VendaFácil" onClose={() => setShowInstallHelp(false)}>
        <div className="install-help"><span className="install-illustration"><Smartphone size={30} /></span><p>Adicione o sistema à tela inicial para abrir em modo de aplicativo.</p><ol><li>Toque em <strong>Compartilhar</strong> no navegador.</li><li>Escolha <strong>Adicionar à Tela de Início</strong>.</li><li>Confirme em <strong>Adicionar</strong>.</li></ol><button className="button-primary full-button" type="button" onClick={() => setShowInstallHelp(false)}>Entendi</button></div>
      </ModalShell>}
      {toast && <div className="toast-message" role="status"><Check size={17} />{toast}</div>}
    </div>
  );
}

function Dashboard({ userName, sales, products, lowStock, todayTotal, todaySales, promotionDays, promotionStart, promotionEnd, onNavigate, onMetricClick }: {
  userName: string;
  sales: Sale[]; products: Product[]; lowStock: Product[]; todayTotal: number; todaySales: Sale[]; promotionDays: number; promotionStart: string; promotionEnd: string; onNavigate: (view: View) => void; onMetricClick: (period: 'today' | 'month') => void;
}) {
  // Re-render every minute so the greeting changes while the app stays open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const greeting = greetingFor(now);
  const monthTotal = sales.filter((sale) => new Date(sale.createdAt).getMonth() === new Date().getMonth()).reduce((sum, sale) => sum + sale.totalCents, 0);
  const stockValue = products.reduce((sum, product) => sum + product.priceCents * product.stock, 0);
  const periodStart = promotionStart ? new Date(`${promotionStart}T00:00:00`) : new Date(Date.now() - promotionDays * 86400000);
  const periodEnd = promotionEnd ? new Date(`${promotionEnd}T23:59:59`) : new Date();
  const salesInPromotionWindow = sales.filter((sale) => {
    const date = new Date(sale.createdAt);
    return date >= periodStart && date <= periodEnd;
  });
  const unitsSold = (productId: number | undefined) => salesInPromotionWindow.flatMap((sale) => sale.items).filter((item) => item.productId === productId && !item.isGift).reduce((sum, item) => sum + item.quantity, 0);
  const rankedProducts = products.slice().sort((a, b) => unitsSold(b.id) - unitsSold(a.id));
  const slowProducts = rankedProducts.slice().sort((a, b) => unitsSold(a.id) - unitsSold(b.id)).slice(0, 4);
  const maxBar = Math.max(1, ...[34, 58, 42, 75, 55, 88, 63]);
  const days = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  return <>
    <div className="welcome-row"><div><div className="eyebrow">HOJE · {todayLabel.toUpperCase()}</div><h2>{greeting.text}, {userName.split(' ')[0]} <span>{greeting.icon}</span></h2><p>Aqui está o resumo da sua loja.</p></div><button className="button-primary" type="button" onClick={() => onNavigate('sales')}><Plus size={17} /> Nova venda</button></div>
    <section className="metric-grid" aria-label="Indicadores do dia">
      <MetricCard label="Vendas de hoje" value={money(todayTotal)} change={todaySales.length ? `${todaySales.length} pedidos` : 'Ainda sem vendas'} icon={CircleDollarSign} accent="green" trend={todaySales.length > 0} onClick={() => onMetricClick('today')} />
      <MetricCard label="Pedidos no mês" value={String(sales.filter((sale) => new Date(sale.createdAt).getMonth() === new Date().getMonth()).length)} change={`${money(monthTotal)} faturados`} icon={ShoppingBag} accent="blue" trend={false} onClick={() => onMetricClick('month')} />
      <MetricCard label="Produtos em estoque" value={String(products.reduce((sum, product) => sum + product.stock, 0))} change={`${products.length} produtos ativos`} icon={Package} accent="yellow" trend={false} onClick={() => onNavigate('inventory')} />
      <MetricCard label="Abaixo do mínimo" value={String(lowStock.length).padStart(2, '0')} change={lowStock.length ? 'Atenção necessária' : 'Tudo em dia'} icon={TriangleAlert} accent="coral" trend={false} onClick={() => onNavigate('inventory')} />
    </section>
    <section className="dashboard-grid">
      <div className="panel sales-chart-panel">
        <div className="panel-heading"><div><span className="section-kicker">DESEMPENHO</span><h3>Visão geral das vendas</h3></div><button className="select-button" type="button">Esta semana <ChevronDown size={14} /></button></div>
        <div className="chart-summary"><strong>{money(todayTotal)}</strong><span className={`trend-pill ${todaySales.length ? 'up' : ''}`}>{todaySales.length ? <ArrowUpRight size={14} /> : <Clock3 size={14} />}{todaySales.length ? 'Hoje' : 'Aguardando vendas'}</span><small>Faturamento registrado hoje</small></div>
        <div className="bar-chart" aria-label="Gráfico demonstrativo de vendas da semana">{[34, 58, 42, 75, 55, 88, 63].map((height, index) => <div className="bar-column" key={`${days[index]}-${index}`}><div className="bar-track"><span className={index === 5 ? 'bar-fill highlight' : 'bar-fill'} style={{ height: `${height / maxBar * 100}%` }} /></div><small>{days[index]}</small></div>)}</div>
        <div className="chart-legend"><span><i /> Vendas</span><span className="chart-note">Dados locais deste dispositivo</span></div>
      </div>
      <div className="panel alerts-panel">
        <div className="panel-heading"><div><span className="section-kicker">ACOMPANHAMENTO</span><h3>Precisa de atenção</h3></div><span className="alert-count">{lowStock.length}</span></div>
        {lowStock.length ? <div className="alert-list">{lowStock.slice(0, 3).map((product) => <div className="alert-row" key={product.id}><span className="alert-symbol"><TriangleAlert size={16} /></span><span className="alert-copy"><strong>{product.name}</strong><small>{product.stock === 0 ? 'Sem estoque' : `${product.stock} un. restantes`} · mínimo {product.minimumStock}</small></span><ArrowRight size={16} /></div>)}</div> : <div className="empty-alert"><span className="check-orb"><Check size={19} /></span><strong>Estoque em dia</strong><span>Nenhum produto abaixo do mínimo.</span></div>}
        <button className="text-action" type="button" onClick={() => onNavigate('inventory')}>Ver estoque completo <ArrowRight size={15} /></button>
      </div>
      <div className="panel recent-panel">
        <div className="panel-heading"><div><span className="section-kicker">MOVIMENTO</span><h3>Vendas recentes</h3></div><button className="text-action compact" type="button" onClick={() => onNavigate('sales')}>Ver todas <ArrowRight size={14} /></button></div>
        {sales.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Pedido</th><th>Cliente</th><th>Data</th><th>Pagamento</th><th className="align-right">Total</th></tr></thead><tbody>{sales.slice(0, 4).map((sale) => <tr key={sale.id}><td><strong className="order-id">{sale.number}</strong></td><td>{sale.clientName}</td><td>{dateShort(sale.createdAt)}</td><td><span className="status-dot"><i />{sale.payment}</span></td><td className="align-right"><strong>{money(sale.totalCents)}</strong></td></tr>)}</tbody></table></div> : <EmptyState icon={ShoppingBag} title="Nenhuma venda por aqui" text="Suas vendas recentes vão aparecer nesta lista." />}
      </div>
      <div className="panel stock-value-panel"><div className="panel-heading"><div><span className="section-kicker">SEU ESTOQUE</span><h3>Valor em produtos</h3></div><Package size={19} className="panel-icon" /></div><strong className="stock-total">{money(stockValue)}</strong><p>Valor calculado pelo preço de venda.</p><button className="text-action" type="button" onClick={() => onNavigate('inventory')}>Gerenciar produtos <ArrowRight size={15} /></button></div>
      <div className="panel outlet-panel"><div className="panel-heading"><div><span className="section-kicker">SAÍDA DE PRODUTOS</span><h3>Mais e menos vendidos</h3></div><span className="period-label">{promotionStart && promotionEnd ? `${dateShort(promotionStart)} a ${dateShort(promotionEnd)}` : `Últimos ${promotionDays} dias`}</span></div><div className="outlet-columns"><div><strong className="outlet-label">MAIS VENDIDOS</strong>{rankedProducts.slice(0, 3).map((product, index) => <div className="outlet-row" key={`top-${product.id}`}><span className="outlet-rank">0{index + 1}</span><strong>{product.name}</strong><span>{unitsSold(product.id)} un.</span></div>)}</div><div><strong className="outlet-label">BAIXA SAÍDA · SUGESTÃO DE PROMOÇÃO</strong>{slowProducts.map((product) => <div className="outlet-row slow" key={`slow-${product.id}`}><span className="outlet-rank"><TriangleAlert size={13} /></span><strong>{product.name}</strong><span>{unitsSold(product.id)} un.</span></div>)}</div></div></div>
    </section>
  </>;
}

function MetricCard({ label, value, change, icon: Icon, accent, trend, onClick }: { label: string; value: string; change: string; icon: typeof CircleDollarSign; accent: string; trend: boolean; onClick?: () => void }) {
  return <button className="metric-card" type="button" onClick={onClick}><span className="metric-top"><span>{label}</span><span className={`metric-icon ${accent}`}><Icon size={18} /></span></span><strong className="metric-value">{value}</strong><span className="metric-foot"><span className={trend ? 'metric-change positive' : 'metric-change'}>{trend ? <ArrowUpRight size={13} /> : null}{change}</span></span></button>;
}

function SalesPage({ products, allProducts, clients, cart, total, query, clientSearch, selectedClient, payment, setQuery, setClientSearch, setSelectedClient, setPayment, addToCart, adjustCart, completeSale, saveBudget, onQuickClient }: {
  products: Product[]; allProducts: Product[]; clients: Client[]; cart: { productId: number; quantity: number }[]; total: number; query: string; clientSearch: string; selectedClient: Client | null; payment: string; setQuery: (value: string) => void; setClientSearch: (value: string) => void; setSelectedClient: (client: Client | null) => void; setPayment: (value: string) => void; addToCart: (product: Product) => void; adjustCart: (productId: number, amount: number) => void; completeSale: () => void; saveBudget: () => void; onQuickClient: () => void;
}) {
  const shownProducts = query ? products : allProducts.slice(0, 5);
  const [clientOpen, setClientOpen] = useState(false);
  return <div className="sales-screen">
    <div className="sales-main-column">
      <section className="panel sale-client-panel"><div className="sale-section-heading"><span className="step-number">01</span><div><h3>Cliente</h3><p>Opcional para venda rápida</p></div></div>{selectedClient ? <div className="selected-client"><span className="client-avatar">{selectedClient.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span><strong>{selectedClient.name}</strong><small>{selectedClient.phone}</small></span><button className="icon-button small" aria-label="Remover cliente" type="button" onClick={() => setSelectedClient(null)}><X size={15} /></button></div> : <div className="client-lookup"><div className="lookup-input"><Search size={17} /><input value={clientSearch} onFocus={() => setClientOpen(true)} onChange={(event) => { setClientSearch(event.target.value); setClientOpen(true); }} placeholder="Buscar por nome, CPF ou telefone" /><kbd>F2</kbd></div><button className="button-secondary quick-add" type="button" onClick={onQuickClient}><Plus size={15} /> Cadastro rápido</button>{clientOpen && clientSearch && <div className="lookup-results">{clients.slice(0, 5).map((client) => <button key={client.id} type="button" onClick={() => { setSelectedClient(client); setClientSearch(''); setClientOpen(false); }}><span className="client-avatar mini">{client.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span><strong>{client.name}</strong><small>{client.phone}</small></span></button>)}{!clients.length && <span className="lookup-empty">Nenhum cliente encontrado.</span>}</div>}</div>}</section>
      <section className="panel sale-products-panel"><div className="sale-section-heading"><span className="step-number">02</span><div><h3>Produtos</h3><p>Busque, selecione ou use o leitor</p></div><span className="keyboard-shortcut"><kbd>F3</kbd> Buscar produto</span></div><div className="product-lookup"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nome, código ou código de barras" /><button type="button" aria-label="Leitor de código de barras" onClick={() => document.querySelector<HTMLInputElement>('.product-lookup input')?.focus()}><Smartphone size={17} /></button></div><div className="quick-products-heading"><span>{query ? 'RESULTADOS' : 'ADICIONAR RAPIDAMENTE'}</span><small>{shownProducts.length} produtos</small></div><div className="quick-product-grid">{shownProducts.map((product, index) => <button key={product.id} className="quick-product" type="button" onClick={() => addToCart(product)} disabled={product.stock === 0}><span className={`product-tile tile-${index % 5}`}><Package size={21} /><small>{product.category}</small></span><span className="quick-product-info"><strong>{product.name}</strong><small>{product.stock > 0 ? `${product.stock} disponíveis` : 'Sem estoque'}</small><b>{money(product.priceCents)}</b></span><span className="add-product"><Plus size={16} /></span></button>)}{!shownProducts.length && <div className="no-results">Nenhum produto encontrado.</div>}</div></section>
      <section className="panel cart-panel"><div className="sale-section-heading"><span className="step-number">03</span><div><h3>Itens da venda</h3><p>{cart.reduce((sum, item) => sum + item.quantity, 0)} unidades</p></div><button className="text-action compact" type="button" onClick={() => setQuery('')}>Limpar busca</button></div>{cart.length ? <div className="cart-lines">{cart.map((item) => { const product = allProducts.find((entry) => entry.id === item.productId); if (!product) return null; return <div className="cart-line" key={item.productId}><span className="cart-product-icon"><Package size={18} /></span><span className="cart-product-name"><strong>{product.name}</strong><small>{product.code} · {money(product.priceCents)} / un.</small></span><div className="quantity-control"><button type="button" aria-label="Diminuir quantidade" onClick={() => adjustCart(item.productId, -1)}><Minus size={13} /></button><strong>{item.quantity}</strong><button type="button" aria-label="Aumentar quantidade" onClick={() => adjustCart(item.productId, 1)}><Plus size={13} /></button></div><strong className="cart-line-total">{money(product.priceCents * item.quantity)}</strong></div>; })}</div> : <EmptyState icon={ShoppingCart} title="Sua venda começa aqui" text="Escolha um produto acima para adicionar à venda." />}</section>
    </div>
    <aside className="panel sale-summary"><div className="summary-heading"><span className="section-kicker">RESUMO DO PEDIDO</span><span className="live-dot"><i /> Em andamento</span></div><div className="summary-count"><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} itens</span><span>{money(total)}</span></div><div className="summary-separator" /><div className="summary-total"><span>Total a pagar</span><strong>{money(total)}</strong></div><label className="payment-label">Forma de pagamento</label><div className="payment-options">{['Pix', 'Dinheiro', 'Débito', 'Crédito'].map((option) => <button type="button" key={option} onClick={() => setPayment(option)} className={payment === option ? 'payment-option active' : 'payment-option'}>{option}</button>)}</div>{payment === 'Dinheiro' && <label className="received-field">Valor recebido<input type="number" min="0" step="0.01" placeholder="0,00" /></label>}<div className="summary-note"><Check size={15} /><span>O estoque é atualizado ao finalizar a venda.</span></div><button className="finish-sale-button" type="button" onClick={completeSale} disabled={!cart.length}>Finalizar venda <span>F9</span></button><button className="budget-button" type="button" onClick={saveBudget} disabled={!cart.length}><FileText size={15} /> Salvar orçamento e gerar PDF</button><div className="secure-note"><span className="secure-mark"><Check size={12} /></span>Orçamento fica salvo no histórico do cliente</div></aside>
  </div>;
}

function ClientsPage({ clients, onNew, onEdit, onHistory }: { clients: Client[]; onNew: () => void; onEdit: (client: Client) => void; onHistory: (client: Client) => void }) {
  return <><PageIntro eyebrow="RELACIONAMENTO" title="Seus clientes, sempre por perto." description={`${clients.length} ${clients.length === 1 ? 'cliente cadastrado' : 'clientes cadastrados'}.`} action={<button className="button-primary" type="button" onClick={onNew}><Plus size={17} /> Novo cliente</button>} /><div className="panel table-panel"><div className="table-toolbar"><div><strong>Lista de clientes</strong><span>Informações de contato e relacionamento</span></div><button className="button-secondary" type="button"><CalendarDays size={15} /> Recentes</button></div>{clients.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Cliente</th><th>WhatsApp</th><th>E-mail</th><th>Status</th><th></th></tr></thead><tbody>{clients.map((client) => <tr key={client.id}><td><div className="table-person"><span className="client-avatar mini">{client.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><strong>{client.name}</strong></div></td><td>{client.phone}</td><td>{client.email ?? '—'}</td><td><span className="tag-status"><i /> Ativo</span></td><td><div className="row-buttons-inline"><button className="row-action" title="Editar cliente" aria-label={`Editar ${client.name}`} type="button" onClick={() => onEdit(client)}><Pencil size={14} /></button><button className="row-action" title="Histórico" aria-label={`Histórico de ${client.name}`} type="button" onClick={() => onHistory(client)}><History size={14} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState icon={UsersRound} title="Nenhum cliente encontrado" text="Cadastre seu primeiro cliente para começar." />}</div></>;
}

function InventoryPage({ products, movements, onNew, onStock }: { products: Product[]; movements: StockMovement[]; onNew: () => void; onStock: (product: Product, mode: 'entry' | 'adjustment') => void }) {
  const totalUnits = products.reduce((sum, product) => sum + product.stock, 0);
  return <><PageIntro eyebrow="PRODUTOS E ESTOQUE" title="Tudo em ordem, peça por peça." description="Acompanhe seus produtos e mantenha o estoque atualizado." action={<button className="button-primary" type="button" onClick={onNew}><Plus size={17} /> Novo produto</button>} /><section className="inventory-stats"><div className="inventory-stat"><span>Produtos ativos</span><strong>{products.length}</strong></div><div className="inventory-stat"><span>Unidades em estoque</span><strong>{totalUnits}</strong></div><div className="inventory-stat"><span>Abaixo do mínimo</span><strong className={products.some((product) => product.stock <= product.minimumStock) ? 'warn-text' : ''}>{products.filter((product) => product.stock <= product.minimumStock).length}</strong></div><div className="inventory-stat"><span>Movimentações</span><strong>{movements.length}</strong></div></section><div className="panel table-panel"><div className="table-toolbar"><div><strong>Produtos</strong><span>Preço e disponibilidade atualizados</span></div><button className="button-secondary" type="button"><span className="green-dot" /> Ativos <ChevronDown size={14} /></button></div><div className="table-wrap"><table className="data-table inventory-table"><thead><tr><th>Produto</th><th>Código</th><th>Categoria</th><th>Preço</th><th>Em estoque</th><th>Mínimo</th><th>Ações</th></tr></thead><tbody>{products.map((product, index) => <tr key={product.id}><td><div className="table-product"><span className={`tiny-product-art tile-${index % 5}`}><Package size={17} /></span><strong>{product.name}</strong></div></td><td className="muted-cell">{product.code}</td><td>{product.category}</td><td><strong>{money(product.priceCents)}</strong></td><td><span className={product.stock <= product.minimumStock ? 'stock-quantity low' : 'stock-quantity'}>{product.stock} un.</span></td><td>{product.minimumStock} un.</td><td><div className="row-buttons"><button type="button" aria-label={`Entrada de ${product.name}`} onClick={() => onStock(product, 'entry')}><Plus size={15} /></button><button type="button" aria-label={`Saída de ${product.name}`} onClick={() => onStock(product, 'adjustment')}><Minus size={15} /></button></div></td></tr>)}</tbody></table></div></div></>;
}

function CatalogPage({ products, catalogs, storeName, onNew, onEdit, onDelete, onExport }: {
  products: Product[];
  catalogs: Catalog[];
  storeName: string;
  onNew: () => void;
  onEdit: (catalog: Catalog) => void;
  onDelete: (catalog: Catalog) => void;
  onExport: (catalog: Catalog | null, mode: 'share' | 'download') => void;
}) {
  const canShare = canShareFiles();
  const productById = new Map(products.map((product) => [product.id!, product]));
  const exportButtons = (catalog: Catalog | null, disabled: boolean) => <>
    {canShare && <button className="button-primary" type="button" disabled={disabled} onClick={() => onExport(catalog, 'share')}><Share2 size={14} /> Enviar</button>}
    <button className={canShare ? 'button-secondary' : 'button-primary'} type="button" disabled={disabled} onClick={() => onExport(catalog, 'download')}><Download size={14} /> Baixar PDF</button>
  </>;

  return <>
    <PageIntro eyebrow="VITRINE DIGITAL" title="Catálogos para enviar aos clientes." description="Monte catálogos com os produtos que quiser e envie o PDF por WhatsApp, e-mail ou impressão." action={<button className="button-primary" type="button" disabled={!products.length} onClick={onNew}><Plus size={16} /> Criar catálogo</button>} />
    {!products.length ? <div className="panel"><EmptyState icon={Package} title="Nenhum produto ativo" text="Cadastre produtos em “Produtos e estoque” para montar catálogos." /></div> : <>
      <div className="panel catalog-export-panel"><span className="catalog-export-icon"><FileText size={20} /></span><div><strong>Catálogo completo de {storeName}</strong><p>Todos os {products.length} produtos ativos, com foto e preço.</p></div><div className="catalog-actions">{exportButtons(null, false)}</div></div>
      <div className="catalog-section-heading"><span className="section-kicker">CATÁLOGOS SALVOS</span><span>{catalogs.length}</span></div>
      {catalogs.length ? <div className="catalog-grid">{catalogs.map((catalog) => {
        const items = catalog.productIds.map((id) => productById.get(id)).filter((product): product is Product => Boolean(product));
        return <article className="panel catalog-card" key={catalog.id}>
          <div className="catalog-card-thumbs">{items.slice(0, 4).map((product) => product.imageDataUrl ? <img key={product.id} src={product.imageDataUrl} alt="" /> : <span key={product.id}><Package size={18} /></span>)}{!items.length && <span><Package size={18} /></span>}</div>
          <div className="catalog-card-body"><strong>{catalog.name}</strong>{catalog.subtitle && <small>{catalog.subtitle}</small>}<span>{items.length} {items.length === 1 ? 'produto' : 'produtos'} · {catalog.showPrices ? 'com preços' : 'sem preços'} · {dateShort(catalog.updatedAt)}</span></div>
          <div className="catalog-actions">{exportButtons(catalog, !items.length)}<button className="row-action" type="button" title="Editar" aria-label={`Editar ${catalog.name}`} onClick={() => onEdit(catalog)}><Pencil size={14} /></button><button className="row-action danger" type="button" title="Excluir" aria-label={`Excluir ${catalog.name}`} onClick={() => onDelete(catalog)}><Trash2 size={14} /></button></div>
        </article>;
      })}</div> : <div className="panel"><EmptyState icon={Store} title="Nenhum catálogo salvo" text="Toque em “Criar catálogo” para escolher os produtos de uma coleção, promoção ou cliente." /></div>}
    </>}
  </>;
}

function CatalogEditorModal({ catalog, products, onClose, onSave }: {
  catalog: Catalog | null;
  products: Product[];
  onClose: () => void;
  onSave: (data: { name: string; subtitle: string; showPrices: boolean; productIds: number[] }) => Promise<void>;
}) {
  const [name, setName] = useState(catalog?.name ?? '');
  const [subtitle, setSubtitle] = useState(catalog?.subtitle ?? '');
  const [showPrices, setShowPrices] = useState(catalog?.showPrices ?? true);
  const [selected, setSelected] = useState<number[]>(catalog ? catalog.productIds.filter((id) => products.some((product) => product.id === id)) : []);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const term = search.trim().toLocaleLowerCase('pt-BR');
  const visible = products.filter((product) => !term || `${product.name} ${product.code} ${product.category}`.toLocaleLowerCase('pt-BR').includes(term));
  const allVisibleSelected = visible.length > 0 && visible.every((product) => selected.includes(product.id!));
  const toggle = (id: number) => setSelected((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  const toggleVisible = () => setSelected((current) => allVisibleSelected
    ? current.filter((id) => !visible.some((product) => product.id === id))
    : [...current, ...visible.map((product) => product.id!).filter((id) => !current.includes(id))]);

  return <ModalShell title={catalog ? 'Editar catálogo' : 'Novo catálogo'} onClose={onClose}>
    <form className="form-stack catalog-editor" onSubmit={(event) => { event.preventDefault(); setBusy(true); void onSave({ name, subtitle, showPrices, productIds: selected }).finally(() => setBusy(false)); }}>
      <label>Nome do catálogo<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Coleção de Natal" required autoFocus /></label>
      <label>Subtítulo (opcional)<input value={subtitle} onChange={(event) => setSubtitle(event.target.value)} placeholder="Ex.: Peças em prata 925 · válido até 31/12" /></label>
      <label className="catalog-toggle"><input type="checkbox" checked={showPrices} onChange={(event) => setShowPrices(event.target.checked)} /><span>Mostrar preços no PDF</span></label>
      <div className="catalog-picker-toolbar"><span className="catalog-picker-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produto, código ou categoria" /></span><button className="button-secondary" type="button" onClick={toggleVisible} disabled={!visible.length}>{allVisibleSelected ? 'Desmarcar' : 'Marcar'} {term ? 'resultados' : 'todos'}</button></div>
      <div className="catalog-picker" role="group" aria-label="Produtos do catálogo">{visible.length ? visible.map((product) => <label key={product.id} className={selected.includes(product.id!) ? 'catalog-pick selected' : 'catalog-pick'}><input type="checkbox" checked={selected.includes(product.id!)} onChange={() => toggle(product.id!)} />{product.imageDataUrl ? <img src={product.imageDataUrl} alt="" /> : <span className="catalog-pick-art"><Package size={16} /></span>}<span className="catalog-pick-text"><strong>{product.name}</strong><small>{product.code} · {product.category}</small></span><span className="catalog-pick-price">{money(product.priceCents)}</span></label>) : <p className="form-hint">Nenhum produto encontrado.</p>}</div>
      <button className="button-primary full-button" type="submit" disabled={busy || !selected.length || !name.trim()}>{busy ? 'Salvando...' : `Salvar catálogo (${selected.length} ${selected.length === 1 ? 'produto' : 'produtos'})`}</button>
    </form>
  </ModalShell>;
}

function canShareFiles() {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
      && navigator.canShare({ files: [new File([''], 'teste.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}

/** jsPDF's built-in fonts only cover Latin-1; replace typographic characters that would print as garbage. */
function pdfText(value: string) {
  return value.replace(/[  ]/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\xFF]/g, '');
}

function hexToRgb(hex: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [23, 76, 61];
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function buildCatalogPdf({ storeName, city, title, subtitle, products, showPrices, color }: {
  storeName: string; city?: string; title: string; subtitle?: string; products: Product[]; showPrices: boolean; color: string;
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const [r, g, b] = hexToRgb(color);
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const columns = 3;
  const gap = 6;
  const cardWidth = (pageWidth - margin * 2 - gap * (columns - 1)) / columns;
  const imageHeight = 48;
  const cardHeight = imageHeight + (showPrices ? 26 : 20);
  const footerY = pageHeight - 10;
  const generated = new Intl.DateTimeFormat('pt-BR').format(new Date());

  const drawFooter = () => {
    doc.setDrawColor(225, 230, 226);
    doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(130, 140, 134);
    doc.text(pdfText(`${storeName} · catálogo gerado em ${generated}${showPrices ? ' · preços sujeitos a alteração' : ''}`), margin, footerY);
    doc.text(`${doc.getNumberOfPages()}`, pageWidth - margin, footerY, { align: 'right' });
  };

  // Cover band
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, pageWidth, 44, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(pdfText(storeName), margin, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text(pdfText(title), margin, 28);
  doc.setFontSize(9);
  const coverDetails = [subtitle, city].filter(Boolean).join(' · ');
  if (coverDetails) doc.text(pdfText(coverDetails), margin, 36, { maxWidth: pageWidth - margin * 2 });

  let y = 54;
  let column = 0;
  products.forEach((product) => {
    if (y + cardHeight > footerY - 8) {
      drawFooter();
      doc.addPage();
      y = 16;
      column = 0;
    }
    const x = margin + column * (cardWidth + gap);
    doc.setDrawColor(228, 233, 228);
    doc.setFillColor(248, 249, 247);
    doc.roundedRect(x, y, cardWidth, cardHeight, 2.5, 2.5, 'FD');

    let drewImage = false;
    if (product.imageDataUrl) {
      try {
        const props = doc.getImageProperties(product.imageDataUrl);
        const scale = Math.min((cardWidth - 4) / props.width, (imageHeight - 4) / props.height);
        const w = props.width * scale;
        const h = props.height * scale;
        doc.setFillColor(255, 255, 255);
        doc.rect(x + 1, y + 1, cardWidth - 2, imageHeight - 1, 'F');
        doc.addImage(product.imageDataUrl, props.fileType || 'JPEG', x + (cardWidth - w) / 2, y + 2 + (imageHeight - 4 - h) / 2, w, h, undefined, 'FAST');
        drewImage = true;
      } catch {
        drewImage = false;
      }
    }
    if (!drewImage) {
      doc.setFillColor(232, 238, 233);
      doc.rect(x + 1, y + 1, cardWidth - 2, imageHeight - 1, 'F');
      doc.setTextColor(150, 165, 155);
      doc.setFontSize(9);
      doc.text('sem foto', x + cardWidth / 2, y + imageHeight / 2 + 1, { align: 'center' });
    }

    doc.setTextColor(35, 48, 41);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    const nameLines = (doc.splitTextToSize(pdfText(product.name), cardWidth - 6) as string[]).slice(0, 2);
    doc.text(nameLines, x + 3, y + imageHeight + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(125, 136, 129);
    doc.text(pdfText(`Cód. ${product.code}`), x + 3, y + imageHeight + 14);
    if (showPrices) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(r, g, b);
      doc.text(pdfText(money(product.priceCents)), x + 3, y + imageHeight + 21.5);
    }

    column += 1;
    if (column === columns) {
      column = 0;
      y += cardHeight + gap;
    }
  });
  drawFooter();
  return doc;
}

function FinancePage({ sales }: { sales: Sale[] }) {
  const gross = sales.reduce((sum, sale) => sum + sale.totalCents, 0);
  return <><PageIntro eyebrow="CONTROLE FINANCEIRO" title="Entradas e saídas, sem perder o fio." description="Resumo baseado nas vendas registradas neste dispositivo." action={<button className="button-secondary" type="button" onClick={() => window.alert('Contas a pagar serão incluídas em uma próxima fase.')}>+ Nova despesa</button>} /><div className="finance-metrics"><div className="panel finance-card"><span>Vendas registradas</span><strong>{money(gross)}</strong><small>Valor bruto das vendas</small></div><div className="panel finance-card"><span>Contas a receber</span><strong>{money(0)}</strong><small>Nenhuma parcela em aberto</small></div><div className="panel finance-card"><span>Despesas registradas</span><strong>{money(0)}</strong><small>Sem lançamentos neste período</small></div></div><div className="panel table-panel"><div className="table-toolbar"><div><strong>Recebimentos recentes</strong><span>Vendas finalizadas</span></div><button className="button-secondary" type="button"><CalendarDays size={15} /> Este mês <ChevronDown size={14} /></button></div>{sales.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Pedido</th><th>Data</th><th>Cliente</th><th>Forma</th><th className="align-right">Valor</th></tr></thead><tbody>{sales.map((sale) => <tr key={sale.id}><td><strong className="order-id">{sale.number}</strong></td><td>{dateShort(sale.createdAt)}</td><td>{sale.clientName}</td><td>{sale.payment}</td><td className="align-right"><strong>{money(sale.totalCents)}</strong></td></tr>)}</tbody></table></div> : <EmptyState icon={WalletCards} title="Ainda não há recebimentos" text="As vendas finalizadas vão aparecer aqui." />}</div></>;
}

function ReportsPage({ sales, products, clientsCount }: { sales: Sale[]; products: Product[]; clientsCount: number }) {
  const sold = sales.flatMap((sale) => sale.items).reduce((sum, item) => sum + item.quantity, 0);
  const gross = sales.reduce((sum, sale) => sum + sale.totalCents, 0);
  const best = products.slice().sort((a, b) => b.stock - a.stock)[0];
  return <><PageIntro eyebrow="ANÁLISE DA LOJA" title="Os números que ajudam a decidir." description="Indicadores do histórico registrado neste dispositivo." action={<button className="button-secondary" type="button" onClick={() => window.print()}><Download size={16} /> Imprimir resumo</button>} /><section className="report-highlights"><div className="report-highlight"><span className="report-icon teal"><CircleDollarSign size={18} /></span><small>Faturamento registrado</small><strong>{money(gross)}</strong><span>{sales.length} vendas</span></div><div className="report-highlight"><span className="report-icon orange"><ShoppingBag size={18} /></span><small>Itens vendidos</small><strong>{sold}</strong><span>Unidades totais</span></div><div className="report-highlight"><span className="report-icon blue"><UsersRound size={18} /></span><small>Clientes cadastrados</small><strong>{clientsCount}</strong><span>Veja a lista de clientes</span></div></section><div className="report-grid"><div className="panel report-panel"><span className="section-kicker">DESTAQUE DO ESTOQUE</span><h3>Produto com maior saldo</h3>{best ? <div className="report-best"><span className="product-glyph"><Package size={19} /></span><strong>{best.name}</strong><span>{best.stock} unidades</span></div> : <p>Nenhum produto cadastrado.</p>}</div><div className="panel report-panel"><span className="section-kicker">PERÍODO ATUAL</span><h3>Visão do negócio</h3><p>Relatórios por período, lucro, curva ABC e exportação estarão disponíveis nas próximas fases.</p></div></div></>;
}

function SettingsPage({ onInstall, companyName, companyCity, cloudMode, onEdit }: { onInstall: () => void; companyName: string; companyCity?: string; cloudMode: boolean; onEdit?: () => void }) {
  return <><PageIntro eyebrow="PREFERÊNCIAS" title="Ajuste a loja ao seu jeito." description="Informações básicas e opções deste dispositivo." /><div className="settings-layout"><div className="panel settings-panel"><div className="settings-heading"><span className="company-avatar large">{companyName.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><div><strong>{companyName}</strong><small>Empresa ativa</small></div>{onEdit && <button className="button-secondary" type="button" onClick={onEdit}><Pencil size={14} /> Editar</button>}</div><div className="settings-list"><div><span>Nome fantasia</span><strong>{companyName}</strong></div><div><span>Cidade / unidade</span><strong>{companyCity || 'Não informada'}</strong></div><div><span>Moeda</span><strong>Real brasileiro (BRL)</strong></div><div><span>Versão do sistema</span><strong><button className="text-action compact" type="button" onClick={openWhatsNew}>{APP_VERSION} · ver novidades</button></strong></div><div><span>Persistência dos dados</span><strong>{cloudMode ? 'Supabase PostgreSQL' : 'IndexedDB neste dispositivo'}</strong></div></div></div><div className="panel settings-install"><span className="install-illustration"><Smartphone size={25} /></span><div><strong>Leve o VendaFácil com você</strong><p>Instale o aplicativo no celular, tablet ou computador para abrir em uma janela própria.</p></div><button className="button-primary" type="button" onClick={onInstall}><Download size={16} /> Instalar aplicativo</button></div><div className="privacy-note"><Check size={16} /><span>{cloudMode ? 'Dados sincronizados com o banco da empresa. O acesso é validado no servidor por usuário e empresa.' : 'O banco de dados local não tem mensalidade e mantém os registros apenas neste navegador e dispositivo. Faça cópias de segurança antes de trocar de aparelho.'}</span></div></div></>;
}

function UserAccessSettings({ cloudMode, companies, users, memberships, currentUserId, onCreateCompany, onEditCompany, onToggleCompany, onCreateUser, onSaveUser, onUpdateStatus, onDeleteUser }: {
  cloudMode: boolean;
  companies: Company[];
  users: UserAccount[];
  memberships: CompanyMembership[];
  currentUserId: number | null;
  onCreateCompany: (name: string, city: string) => Promise<void>;
  onEditCompany: (companyId: number) => void;
  onToggleCompany: (companyId: number, active: boolean) => void;
  onCreateUser: (name: string, email: string, role: AccountRole, companyIds: number[]) => Promise<void>;
  onSaveUser: (userId: number, name: string, role: AccountRole, companyIds: number[], approve: boolean) => Promise<boolean>;
  onUpdateStatus: (userId: number, status: AccountStatus) => Promise<void>;
  onDeleteUser: (userId: number) => Promise<void>;
}) {
  const [companyName, setCompanyName] = useState('');
  const [companyCity, setCompanyCity] = useState('');
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState<AccountRole>('seller');
  const [selectedCompanies, setSelectedCompanies] = useState<number[]>([]);
  const [editing, setEditing] = useState<{ user: UserAccount; approve: boolean } | null>(null);
  const statusLabels: Record<AccountStatus, string> = { pending: 'Aguardando aprovação', active: 'Acesso permitido', disabled: 'Acesso desabilitado' };
  const userCompanyIds = (userId: number) => memberships.filter((membership) => membership.userId === userId).map((membership) => membership.companyId);
  const pendingUsers = users.filter((user) => user.status === 'pending');
  const sortedUsers = users.slice().sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || a.name.localeCompare(b.name));
  const signupLink = window.location.origin;

  return <section className="user-access-section">
    <PageIntro eyebrow="ACESSO E EQUIPE" title="Usuários e empresas" description="Cadastre empresas, aprove pessoas, escolha o perfil e as empresas que cada uma pode acessar." />
    <div className={cloudMode ? 'access-demo-notice cloud-connected' : 'access-demo-notice'}>{cloudMode ? <Check size={16} /> : <TriangleAlert size={16} />}<span>{cloudMode ? <>Para incluir alguém, envie o endereço <strong>{signupLink}</strong> e peça para tocar em “Primeiro acesso? Solicitar conta”. A pessoa aparece aqui como pendente para você aprovar.</> : 'Modo local de demonstração: estes vínculos não substituem autenticação.'}</span></div>

    {pendingUsers.length > 0 && <div className="panel pending-access-panel"><div className="panel-heading"><div><span className="section-kicker">PEDIDOS DE ACESSO</span><h3>{pendingUsers.length === 1 ? '1 pessoa aguardando aprovação' : `${pendingUsers.length} pessoas aguardando aprovação`}</h3></div><Clock3 size={18} /></div><div className="pending-access-list">{pendingUsers.map((user) => <div className="pending-access-row" key={user.id}><span><strong>{user.name}</strong><small>{user.email}</small></span><button className="button-primary" type="button" onClick={() => setEditing({ user, approve: true })}><Check size={14} /> Aprovar</button><button className="delete-user-button" type="button" onClick={() => void onUpdateStatus(user.id!, 'disabled')}>Recusar</button></div>)}</div></div>}

    <div className="panel company-management-panel"><div className="panel-heading"><div><span className="section-kicker">EMPRESAS</span><h3>Empresas cadastradas</h3></div><span className="company-count">{companies.length}</span></div>
      <div className="company-list">{companies.map((company) => { const active = company.active !== false; return <div className={active ? 'company-list-row' : 'company-list-row disabled'} key={company.id}><span className="company-menu-avatar">{company.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span><strong>{company.name}</strong><small>{company.city ?? 'Localidade não informada'} · {memberships.filter((membership) => membership.companyId === company.id).length} acessos</small></span><span className={`company-status ${active ? 'active' : 'disabled'}`}>{active ? 'Ativa' : 'Desabilitada'}</span><span className="company-row-actions"><button className="row-action" type="button" aria-label={`Editar ${company.name}`} title="Editar" onClick={() => onEditCompany(company.id!)}><Pencil size={14} /></button><button className="button-secondary" type="button" onClick={() => onToggleCompany(company.id!, !active)}>{active ? 'Desabilitar' : 'Reativar'}</button></span></div>; })}</div>
      <form className="company-create-form" onSubmit={(event) => { event.preventDefault(); void onCreateCompany(companyName, companyCity).then(() => { setCompanyName(''); setCompanyCity(''); }); }}><label>Nome da empresa<input value={companyName} onChange={(event) => setCompanyName(event.target.value)} placeholder="Ex.: Loja Centro" required /></label><label>Cidade / unidade<input value={companyCity} onChange={(event) => setCompanyCity(event.target.value)} placeholder="Ex.: Campinas, SP" /></label><button className="button-secondary" type="submit"><Plus size={15} /> Adicionar empresa</button></form>
    </div>

    {!cloudMode && <div className="panel user-management-panel"><div className="panel-heading"><div><span className="section-kicker">USUÁRIOS</span><h3>Adicionar acesso</h3></div><UsersRound size={18} /></div><form className="user-create-form" onSubmit={(event) => { event.preventDefault(); void onCreateUser(userName, userEmail, userRole, selectedCompanies).then(() => { setUserName(''); setUserEmail(''); setSelectedCompanies([]); }); }}><div className="user-create-fields"><label>Nome completo<input value={userName} onChange={(event) => setUserName(event.target.value)} placeholder="Nome da pessoa" required /></label><label>E-mail<input type="email" value={userEmail} onChange={(event) => setUserEmail(event.target.value)} placeholder="pessoa@empresa.com" required /></label><label>Perfil<select value={userRole} onChange={(event) => setUserRole(event.target.value as AccountRole)}>{Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></label></div><CompanyCheckboxes companies={companies} selected={selectedCompanies} onChange={setSelectedCompanies} /><button className="button-primary" type="submit" disabled={!companies.length}><UserPlus size={15} /> Criar como pendente</button></form></div>}

    <div className="panel table-panel access-users-table"><div className="table-toolbar"><div><strong>Pessoas com acesso</strong><span>Edite o perfil e as empresas, desabilite ou reative o acesso.</span></div></div>{users.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Usuário</th><th>Perfil</th><th>Empresas autorizadas</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{sortedUsers.map((user) => { const isSelf = user.id === currentUserId; const userCompanies = userCompanyIds(user.id!).map((id) => companies.find((company) => company.id === id)?.name).filter((name): name is string => Boolean(name)); return <tr key={user.id}><td><div className="user-cell"><strong>{user.name}{isSelf ? ' (você)' : ''}</strong><small>{user.email}</small></div></td><td>{roleLabels[user.role]}</td><td><div className="company-tags">{userCompanies.length ? userCompanies.map((name) => <span key={name}>{name}</span>) : <span className="muted-cell">Sem empresas</span>}</div></td><td><span className={`access-status ${user.status}`}><i />{statusLabels[user.status]}</span></td><td><div className="access-actions">
      {user.status === 'pending'
        ? <button className="button-primary" type="button" onClick={() => setEditing({ user, approve: true })}>Aprovar</button>
        : <button className="button-secondary" type="button" onClick={() => setEditing({ user, approve: false })}><Pencil size={12} /> Editar</button>}
      {!isSelf && user.status === 'active' && <button className="button-secondary" type="button" onClick={() => void onUpdateStatus(user.id!, 'disabled')}>Desabilitar</button>}
      {!isSelf && user.status === 'disabled' && <button className="button-primary" type="button" onClick={() => void onUpdateStatus(user.id!, 'active')}>Reativar</button>}
      {!isSelf && <button className="delete-user-button" type="button" onClick={() => void onDeleteUser(user.id!)}>Excluir</button>}
    </div></td></tr>; })}</tbody></table></div> : <EmptyState icon={UsersRound} title="Nenhum usuário cadastrado" text="As pessoas que solicitarem acesso aparecerão aqui." />}</div>

    {editing && <UserEditModal user={editing.user} approve={editing.approve} companies={companies} initialCompanyIds={userCompanyIds(editing.user.id!)} isSelf={editing.user.id === currentUserId} onClose={() => setEditing(null)} onSave={async (name, role, companyIds) => { if (await onSaveUser(editing.user.id!, name, role, companyIds, editing.approve)) setEditing(null); }} />}
  </section>;
}

function CompanyCheckboxes({ companies, selected, onChange }: { companies: Company[]; selected: number[]; onChange: (ids: number[]) => void }) {
  return <fieldset className="company-access-fieldset"><legend>Empresas que poderá acessar</legend>{companies.length ? companies.map((company) => <label key={company.id}><input type="checkbox" checked={selected.includes(company.id!)} onChange={(event) => onChange(event.target.checked ? [...selected, company.id!] : selected.filter((id) => id !== company.id))} /><span>{company.name}{company.active === false ? ' (desabilitada)' : ''}</span></label>) : <span className="form-hint">Cadastre uma empresa para continuar.</span>}</fieldset>;
}

function UserEditModal({ user, approve, companies, initialCompanyIds, isSelf, onClose, onSave }: {
  user: UserAccount; approve: boolean; companies: Company[]; initialCompanyIds: number[]; isSelf: boolean; onClose: () => void; onSave: (name: string, role: AccountRole, companyIds: number[]) => Promise<void>;
}) {
  const activeCompanies = companies.filter((company) => company.active !== false);
  const [name, setName] = useState(user.name === user.email ? '' : user.name);
  const [role, setRole] = useState<AccountRole>(approve && user.role !== 'general-admin' ? 'seller' : user.role);
  const [selected, setSelected] = useState<number[]>(initialCompanyIds.length ? initialCompanyIds : activeCompanies.length === 1 ? [activeCompanies[0].id!] : []);
  const [busy, setBusy] = useState(false);
  return <ModalShell title={approve ? 'Aprovar acesso' : 'Editar usuário'} onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => { event.preventDefault(); setBusy(true); void onSave(name || user.name, role, selected).finally(() => setBusy(false)); }}>
      <p className="form-hint">{user.email}</p>
      <label>Nome<input value={name} onChange={(event) => setName(event.target.value)} placeholder={user.name} /></label>
      <label>Perfil<select className="form-select" value={role} disabled={isSelf} onChange={(event) => setRole(event.target.value as AccountRole)}>{Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <p className="form-hint">{roleDescriptions[role]}</p>
      <CompanyCheckboxes companies={companies} selected={selected} onChange={setSelected} />
      <button className="button-primary full-button" type="submit" disabled={busy || !selected.length}>{busy ? 'Salvando...' : approve ? 'Aprovar e liberar acesso' : 'Salvar alterações'}</button>
    </form>
  </ModalShell>;
}

function CompanyEditModal({ company, onClose, onSave }: { company: Company; onClose: () => void; onSave: (name: string, city: string) => Promise<void> }) {
  const [name, setName] = useState(company.name);
  const [city, setCity] = useState(company.city ?? '');
  const [busy, setBusy] = useState(false);
  return <ModalShell title="Editar empresa" onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => { event.preventDefault(); setBusy(true); void onSave(name, city).finally(() => setBusy(false)); }}>
      <label>Nome da empresa<input value={name} onChange={(event) => setName(event.target.value)} required autoFocus /></label>
      <label>Cidade / unidade<input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Ex.: Campinas, SP" /></label>
      <p className="form-hint">O nome e a cidade aparecem no topo dos orçamentos e catálogos em PDF.</p>
      <button className="button-primary full-button" type="submit" disabled={busy}>{busy ? 'Salvando...' : 'Salvar'}</button>
    </form>
  </ModalShell>;
}

function FullScreenMessage({ title, text }: { title: string; text: string }) {
  return <main className="auth-page"><section className="auth-card"><span className="brand-mark"><ShoppingBag size={21} /></span><h1>{title}</h1><p>{text}</p><span className="loading-spinner" /></section></main>;
}

function AuthScreen({ mode, name, email, password, error, busy, canResend, setMode, setName, setEmail, setPassword, onSubmit, onResend }: {
  mode: 'signin' | 'signup'; name: string; email: string; password: string; error: string; busy: boolean; canResend: boolean;
  setMode: (mode: 'signin' | 'signup') => void; setName: (name: string) => void; setEmail: (email: string) => void; setPassword: (password: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onResend: () => void;
}) {
  return <main className="auth-page"><section className="auth-card"><span className="brand-mark"><ShoppingBag size={21} /></span><span className="section-kicker">VENDAFÁCIL</span><h1>{mode === 'signin' ? 'Entre na sua conta' : 'Solicitar acesso'}</h1><p>{mode === 'signin' ? 'Acesse as empresas vinculadas ao seu usuário.' : 'O administrador geral aprovará seu acesso.'}</p><form className="form-stack" onSubmit={onSubmit}>{mode === 'signup' && <label>Nome completo<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required /></label>}<label>E-mail<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Senha<input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required /></label>{error && <div className="auth-message" role="status">{error}</div>}<button className="button-primary full-button" type="submit" disabled={busy}>{busy ? 'Aguarde...' : mode === 'signin' ? 'Entrar' : 'Criar conta'}</button></form>{canResend && <button className="auth-mode-button" type="button" onClick={onResend} disabled={busy}>Reenviar link de confirmação</button>}<button className="auth-mode-button" type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>{mode === 'signin' ? 'Primeiro acesso? Solicitar conta' : 'Já tem conta? Entrar'}</button></section></main>;
}

function AccessGate({ status, error, onSignOut }: { status: AccountStatus | null; error: string; onSignOut: () => void }) {
  const pending = status === 'pending';
  return <main className="auth-page"><section className="auth-card"><span className={`auth-status-icon ${pending ? 'pending' : 'disabled'}`}>{pending ? <Clock3 size={22} /> : <TriangleAlert size={22} />}</span><span className="section-kicker">ACESSO À EMPRESA</span><h1>{pending ? 'Aguardando aprovação' : status === 'disabled' ? 'Acesso desabilitado' : 'Não foi possível carregar o perfil'}</h1><p>{pending ? 'Seu cadastro foi recebido. Você poderá acessar o sistema assim que o administrador geral aprovar sua conta.' : status === 'disabled' ? 'O administrador desabilitou este acesso. Entre em contato com a equipe responsável.' : 'Verifique se o administrador aplicou a migração do banco e tente novamente.'}</p>{error && <div className="auth-message">{error}</div>}<button className="button-secondary full-button" type="button" onClick={onSignOut}>Sair</button></section></main>;
}

function SalesAdvancedPanel({ products, cart, total, discountCents, discountMode, discountValue, payment, installmentCount, freightEnabled, freightCents, freightCourtesy, sales, budgets, filterSales, salesStart, salesEnd, setDiscountMode, setDiscountValue, setInstallmentCount, setFreightEnabled, setFreightCents, setFreightCourtesy, setFilterSales, setSalesStart, setSalesEnd, addGift, adjustGiftCart, saveBudget }: {
  products: Product[]; cart: CartLine[]; total: number; discountCents: number; discountMode: 'amount' | 'percent'; discountValue: string; payment: string; installmentCount: number; freightEnabled: boolean; freightCents: number; freightCourtesy: boolean; sales: Sale[]; budgets: Budget[]; filterSales: boolean; salesStart: string; salesEnd: string;
  setDiscountMode: (value: 'amount' | 'percent') => void; setDiscountValue: (value: string) => void; setInstallmentCount: (value: number) => void; setFreightEnabled: (value: boolean) => void; setFreightCents: (value: number) => void; setFreightCourtesy: (value: boolean) => void; setFilterSales: (value: boolean) => void; setSalesStart: (value: string) => void; setSalesEnd: (value: string) => void; addGift: (product: Product) => void; adjustGiftCart: (productId: number, amount: number) => void; saveBudget: () => void;
}) {
  const [giftProductId, setGiftProductId] = useState('');
  const giftItems = cart.filter((item) => item.isGift);
  const visibleSales = sales.filter((sale) => {
    if (!filterSales) return true;
    const date = sale.createdAt.slice(0, 10);
    return (!salesStart || date >= salesStart) && (!salesEnd || date <= salesEnd);
  }).slice(0, 8);
  return <section className="sales-extra-grid">
    <div className="panel sales-options-panel">
      <div className="panel-heading"><div><span className="section-kicker">OPÇÕES DA VENDA</span><h3>Brindes, entrega e parcelas</h3></div></div>
      <div className="advanced-option"><div className="advanced-option-title"><span className="option-icon credit"><CircleDollarSign size={16} /></span><div><strong>Desconto opcional</strong><small>Aplicado ao subtotal dos produtos, sem reduzir o frete.</small></div></div><div className="advanced-inline discount-control"><select aria-label="Tipo de desconto" value={discountMode} onChange={(event) => setDiscountMode(event.target.value as 'amount' | 'percent')}><option value="amount">Valor em R$</option><option value="percent">Percentual</option></select><label><input aria-label="Valor do desconto" type="number" min="0" max={discountMode === 'percent' ? 100 : undefined} step="0.01" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} placeholder={discountMode === 'percent' ? '0%' : '0,00'} />{discountMode === 'percent' ? '%' : 'R$'}</label></div>{discountCents > 0 && <div className="discount-preview">Desconto aplicado: <strong>- {money(discountCents)}</strong></div>}</div>
      <div className="advanced-option"><div className="advanced-option-title"><span className="option-icon gift"><Gift size={16} /></span><div><strong>Adicionar brinde</strong><small>O item sai do estoque e não entra no total.</small></div></div><div className="advanced-inline"><select aria-label="Produto para brinde" value={giftProductId} onChange={(event) => setGiftProductId(event.target.value)}><option value="">Escolher produto</option>{products.filter((product) => product.stock > 0).map((product) => <option key={product.id} value={product.id}>{product.name} · {product.stock} disponíveis</option>)}</select><button className="button-secondary" type="button" disabled={!giftProductId} onClick={() => { const product = products.find((entry) => entry.id === Number(giftProductId)); if (product) addGift(product); }}><Plus size={14} /> Brinde</button></div>{giftItems.length > 0 && <div className="gift-lines">{giftItems.map((item) => { const product = products.find((entry) => entry.id === item.productId); return product ? <div className="gift-line" key={item.productId}><span><Gift size={13} /> {product.name}</span><div className="quantity-control"><button type="button" aria-label="Remover unidade de brinde" onClick={() => adjustGiftCart(product.id!, -1)}><Minus size={12} /></button><strong>{item.quantity}</strong><button type="button" aria-label="Adicionar unidade de brinde" onClick={() => addGift(product)}><Plus size={12} /></button></div><strong>Grátis</strong></div> : null; })}</div>}</div>
      <div className="advanced-option"><label className="switch-row"><input type="checkbox" checked={freightEnabled} onChange={(event) => setFreightEnabled(event.target.checked)} /><span className="switch-visual" /><span className="option-icon delivery"><Truck size={16} /></span><span><strong>Adicionar frete</strong><small>Opcional · {freightCourtesy ? 'cortesia' : 'pago pelo cliente'}</small></span></label>{freightEnabled && <div className="advanced-inline freight-fields"><label>Valor do frete<input type="number" min="0" step="0.01" value={(freightCents / 100).toFixed(2)} onChange={(event) => setFreightCents(Math.round(Number(event.target.value || 0) * 100))} /></label><label>Pagamento<select value={freightCourtesy ? 'courtesy' : 'customer'} onChange={(event) => setFreightCourtesy(event.target.value === 'courtesy')}><option value="customer">Pago pelo cliente</option><option value="courtesy">Cortesia</option></select></label></div>}</div>
      {payment === 'Crédito' && <div className="advanced-option"><div className="advanced-option-title"><span className="option-icon credit"><CreditCard size={16} /></span><div><strong>Parcelamento no crédito</strong><small>As parcelas serão lançadas em Contas a receber.</small></div></div><label className="installment-field">Quantidade de parcelas<input type="number" min="1" max="12" value={installmentCount} onChange={(event) => setInstallmentCount(Math.min(12, Math.max(1, Number(event.target.value))))} /></label><div className="installment-preview">{installmentCount} {installmentCount === 1 ? 'parcela' : 'parcelas'} de aproximadamente <strong>{money(Math.ceil(total / installmentCount))}</strong></div></div>}
      <div className="advanced-total"><span>Total do pedido {freightEnabled && freightCourtesy ? '· frete cortesia' : ''}</span><strong>{money(total)}</strong></div>
      <button className="button-primary budget-download" type="button" disabled={!cart.length} onClick={saveBudget}><FileText size={16} /> Salvar orçamento e gerar PDF</button>
    </div>
    <div className="panel sales-records-panel"><div className="panel-heading"><div><span className="section-kicker">HISTÓRICO</span><h3>Vendas registradas</h3></div><button className="text-action compact" type="button" onClick={() => setFilterSales(!filterSales)}>{filterSales ? 'Limpar filtro' : 'Filtrar período'}</button></div>{filterSales && <div className="date-filter"><label>De<input type="date" value={salesStart} onChange={(event) => setSalesStart(event.target.value)} /></label><label>Até<input type="date" value={salesEnd} onChange={(event) => setSalesEnd(event.target.value)} /></label></div>}{visibleSales.length ? <div className="records-list">{visibleSales.map((sale) => <div className="record-row" key={sale.id}><span className="record-icon"><ShoppingBag size={16} /></span><span><strong>{sale.number}</strong><small>{sale.clientName} · {dateShort(sale.createdAt)} · {sale.items.reduce((sum, item) => sum + item.quantity, 0)} itens</small></span><strong>{money(sale.totalCents)}</strong></div>)}</div> : <EmptyState icon={ShoppingBag} title="Sem vendas neste período" text="Ajuste as datas ou finalize uma venda." />}{budgets.length > 0 && <div className="budget-history"><strong>Orçamentos recentes</strong>{budgets.slice(0, 3).map((budget) => <span key={budget.id}>{budget.number} · {budget.clientName} · {money(budget.totalCents)}</span>)}</div>}</div>
  </section>;
}

type OrderKind = 'sale' | 'budget';
type OrderRecord = Sale | Budget;
type PdfMode = 'share' | 'download';

const isBudget = (record: OrderRecord): record is Budget => 'validUntil' in record;

function ClientHistoryBrowser({ clients, budgets, onOpen, onDownload }: {
  clients: Client[];
  budgets: Budget[];
  onOpen: (client: Client, tab: OrderKind) => void;
  onDownload: (kind: OrderKind, record: OrderRecord, mode: PdfMode) => void;
}) {
  const [clientId, setClientId] = useState('');
  const [budgetClient, setBudgetClient] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);
  const canShare = canShareFiles();
  const selected = clients.find((entry) => entry.id === Number(clientId));
  const filteredBudgets = budgets.filter((budget) => !budgetClient || String(budget.clientId ?? '') === budgetClient || (!budget.clientId && budget.clientName === clients.find((client) => String(client.id) === budgetClient)?.name));

  return <>
    <div className="panel history-browser"><div><span className="section-kicker">PERFIL DO CLIENTE</span><h3>Histórico do cliente</h3><p>Consulte as compras e os orçamentos de cada cliente, com itens, valores e PDF.</p></div><div className="history-picker"><select aria-label="Selecionar cliente para consultar o histórico" value={clientId} onChange={(event) => setClientId(event.target.value)}><option value="">Selecione um cliente</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select><button className="button-secondary" type="button" disabled={!selected} onClick={() => selected && onOpen(selected, 'sale')}><History size={15} /> Compras</button><button className="button-secondary" type="button" disabled={!selected} onClick={() => selected && onOpen(selected, 'budget')}><FileText size={15} /> Orçamentos</button></div></div>

    <div className="panel table-panel budget-history-panel">
      <div className="table-toolbar"><div><strong>Histórico de orçamentos</strong><span>{budgets.length} {budgets.length === 1 ? 'orçamento salvo' : 'orçamentos salvos'}</span></div><select className="form-select compact" aria-label="Filtrar orçamentos por cliente" value={budgetClient} onChange={(event) => setBudgetClient(event.target.value)}><option value="">Todos os clientes</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></div>
      {filteredBudgets.length ? <div className="order-list">{filteredBudgets.map((budget) => <OrderCard key={budget.id} kind="budget" record={budget} expanded={expanded === budget.id} onToggle={() => setExpanded(expanded === budget.id ? null : budget.id!)} canShare={canShare} onDownload={onDownload} showClient />)}</div> : <EmptyState icon={FileText} title="Nenhum orçamento" text="Na tela de Vendas, monte o pedido e toque em “Salvar como orçamento”." />}
    </div>
  </>;
}

function OrderCard({ kind, record, expanded, onToggle, canShare, onDownload, showClient }: {
  kind: OrderKind; record: OrderRecord; expanded: boolean; onToggle: () => void; canShare: boolean; onDownload: (kind: OrderKind, record: OrderRecord, mode: PdfMode) => void; showClient?: boolean;
}) {
  const itemsCount = record.items.reduce((sum, item) => sum + item.quantity, 0);
  const expired = isBudget(record) && new Date(record.validUntil) < new Date();
  return <article className={expanded ? 'order-card expanded' : 'order-card'}>
    <button className="order-card-main" type="button" onClick={onToggle} aria-expanded={expanded}>
      <span className={kind === 'sale' ? 'record-icon' : 'record-icon budget'}>{kind === 'sale' ? <ShoppingBag size={16} /> : <FileText size={16} />}</span>
      <span className="order-card-title"><strong>{record.number}</strong><small>{showClient ? `${record.clientName} · ` : ''}{dateShort(record.createdAt)} · {itemsCount} {itemsCount === 1 ? 'item' : 'itens'}{isBudget(record) ? ` · ${expired ? 'vencido' : `válido até ${dateShort(record.validUntil)}`}` : ''}</small></span>
      <strong className="order-card-total">{money(record.totalCents)}</strong>
      <ChevronDown size={15} className="order-card-chevron" />
    </button>
    {expanded && <div className="order-card-details">
      <table className="order-items"><thead><tr><th>Produto</th><th>Qtd.</th><th className="align-right">Unitário</th><th className="align-right">Subtotal</th></tr></thead><tbody>{record.items.map((item, index) => <tr key={`${item.productId}-${index}`}><td>{item.name}{item.isGift ? ' (brinde)' : ''}</td><td>{item.quantity}</td><td className="align-right">{money(item.unitPriceCents)}</td><td className="align-right">{money(item.unitPriceCents * item.quantity)}</td></tr>)}</tbody></table>
      <div className="order-card-facts">
        {(record.discountCents ?? 0) > 0 && <span>Desconto: <strong>- {money(record.discountCents ?? 0)}</strong></span>}
        {(record.freightCourtesy || (record.freightCents ?? 0) > 0) && <span>Frete: <strong>{record.freightCourtesy ? 'cortesia' : money(record.freightCents ?? 0)}</strong></span>}
        {record.payment && <span>Pagamento: <strong>{record.payment}{record.installmentCount && record.installmentCount > 1 ? ` em ${record.installmentCount}x` : ''}</strong></span>}
        <span>Data: <strong>{dateLong(record.createdAt)}</strong></span>
      </div>
      <div className="catalog-actions">
        {canShare && <button className="button-primary" type="button" onClick={() => onDownload(kind, record, 'share')}><Share2 size={14} /> Enviar PDF</button>}
        <button className={canShare ? 'button-secondary' : 'button-primary'} type="button" onClick={() => onDownload(kind, record, 'download')}><Download size={14} /> Baixar PDF</button>
      </div>
    </div>}
  </article>;
}

function ClientHistory({ client, sales, budgets, tab, setTab, onDownload, onDownloadAll }: {
  client: Client; sales: Sale[]; budgets: Budget[]; tab: OrderKind; setTab: (tab: OrderKind) => void;
  onDownload: (kind: OrderKind, record: OrderRecord, mode: PdfMode) => void;
  onDownloadAll: (kind: OrderKind) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const canShare = canShareFiles();
  const records: OrderRecord[] = tab === 'sale' ? sales : budgets;
  const total = records.reduce((sum, record) => sum + record.totalCents, 0);
  const items = records.reduce((sum, record) => sum + record.items.reduce((count, item) => count + item.quantity, 0), 0);
  return <div className="client-history-content">
    <div className="history-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={tab === 'sale'} className={tab === 'sale' ? 'active' : ''} onClick={() => { setTab('sale'); setExpanded(null); }}><ShoppingBag size={14} /> Compras ({sales.length})</button>
      <button type="button" role="tab" aria-selected={tab === 'budget'} className={tab === 'budget' ? 'active' : ''} onClick={() => { setTab('budget'); setExpanded(null); }}><FileText size={14} /> Orçamentos ({budgets.length})</button>
    </div>
    <div className="client-history-summary"><div><span>{tab === 'sale' ? 'Total comprado' : 'Total orçado'}</span><strong>{money(total)}</strong></div><div><span>{tab === 'sale' ? 'Compras' : 'Orçamentos'}</span><strong>{records.length}</strong></div><div><span>Itens</span><strong>{items}</strong></div></div>
    <div className="client-contact-details"><span>{client.phone}</span>{client.email && <span>{client.email}</span>}<span>{client.cpf ? `CPF ${client.cpf}` : 'CPF não informado'}</span><span>{client.address ?? 'Endereço não informado'}</span></div>
    {records.length ? <>
      <div className="order-list">{records.map((record) => <OrderCard key={record.id} kind={tab} record={record} expanded={expanded === record.id} onToggle={() => setExpanded(expanded === record.id ? null : record.id!)} canShare={canShare} onDownload={onDownload} />)}</div>
      <button className="button-secondary full-button" type="button" onClick={() => onDownloadAll(tab)}><Download size={15} /> Baixar histórico de {tab === 'sale' ? 'compras' : 'orçamentos'} (PDF)</button>
    </> : <EmptyState icon={tab === 'sale' ? History : FileText} title={tab === 'sale' ? 'Sem compras registradas' : 'Sem orçamentos'} text={tab === 'sale' ? 'As vendas vinculadas a este cliente aparecerão aqui.' : 'Orçamentos salvos para este cliente aparecerão aqui.'} />}
  </div>;
}

async function deliverPdf(doc: jsPDF, fileName: string, title: string, mode: PdfMode) {
  if (mode === 'share') {
    const file = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return 'shared' as const;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled' as const;
    }
  }
  doc.save(fileName);
  return 'downloaded' as const;
}

function pdfHeader(doc: jsPDF, storeName: string, city: string | undefined, color: string, title: string, subtitle?: string) {
  const [r, g, b] = hexToRgb(color);
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(pdfText(storeName), 16, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(pdfText(title), 16, 24);
  doc.setFontSize(8.5);
  const right = [city, subtitle].filter(Boolean).join(' · ');
  if (right) doc.text(pdfText(right), 194, 24, { align: 'right' });
  doc.setTextColor(35, 48, 41);
}

function pdfFooter(doc: jsPDF, text: string) {
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(225, 230, 226);
    doc.line(16, 284, 194, 284);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(130, 140, 134);
    doc.text(pdfText(text), 16, 289);
    doc.text(`${page}/${pages}`, 194, 289, { align: 'right' });
  }
}

function buildOrderPdf({ storeName, city, color, kind, record }: { storeName: string; city?: string; color: string; kind: OrderKind; record: OrderRecord }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const [r, g, b] = hexToRgb(color);
  pdfHeader(doc, storeName, city, color, `${kind === 'sale' ? 'Comprovante de venda' : 'Orçamento'} ${record.number}`);

  let y = 46;
  doc.setFontSize(9);
  const facts: [string, string][] = [
    ['Cliente', record.clientName],
    ['Data', dateLong(record.createdAt)],
  ];
  if (isBudget(record)) facts.push(['Válido até', dateLong(record.validUntil)]);
  if (record.payment) facts.push(['Pagamento', `${record.payment}${record.installmentCount && record.installmentCount > 1 ? ` em ${record.installmentCount}x` : ''}`]);
  facts.forEach(([label, value], index) => {
    const x = index % 2 === 0 ? 16 : 110;
    if (index > 0 && index % 2 === 0) y += 7;
    doc.setFont('helvetica', 'normal'); doc.setTextColor(120, 132, 125); doc.text(pdfText(label), x, y);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(35, 48, 41); doc.text(pdfText(value), x + 22, y, { maxWidth: 70 });
  });

  y += 12;
  const drawTableHead = () => {
    doc.setFillColor(r, g, b);
    doc.rect(16, y - 5, 178, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Produto', 19, y);
    doc.text('Qtd.', 118, y, { align: 'right' });
    doc.text('Unitário', 152, y, { align: 'right' });
    doc.text('Subtotal', 191, y, { align: 'right' });
    y += 8;
  };
  drawTableHead();
  doc.setFont('helvetica', 'normal');
  record.items.forEach((item, index) => {
    const lines = doc.splitTextToSize(pdfText(`${item.name}${item.isGift ? ' (brinde)' : ''}`), 86) as string[];
    const rowHeight = Math.max(7, lines.length * 4.2 + 3);
    if (y + rowHeight > 270) { doc.addPage(); y = 20; drawTableHead(); doc.setFont('helvetica', 'normal'); }
    if (index % 2 === 1) { doc.setFillColor(246, 248, 246); doc.rect(16, y - 4.5, 178, rowHeight, 'F'); }
    doc.setTextColor(35, 48, 41);
    doc.setFontSize(8.5);
    doc.text(lines, 19, y);
    doc.text(String(item.quantity), 118, y, { align: 'right' });
    doc.text(pdfText(money(item.unitPriceCents)), 152, y, { align: 'right' });
    doc.text(pdfText(money(item.unitPriceCents * item.quantity)), 191, y, { align: 'right' });
    y += rowHeight;
  });

  const subtotal = record.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
  const totals: [string, string][] = [['Subtotal dos produtos', money(subtotal)]];
  if ((record.discountCents ?? 0) > 0) totals.push(['Desconto', `- ${money(record.discountCents ?? 0)}`]);
  if (record.freightCourtesy) totals.push(['Frete', 'Cortesia']);
  else if ((record.freightCents ?? 0) > 0) totals.push(['Frete', money(record.freightCents ?? 0)]);
  if (y + 12 + totals.length * 6 > 270) { doc.addPage(); y = 20; }
  y += 4;
  doc.setDrawColor(225, 230, 226);
  doc.line(110, y, 194, y);
  y += 6;
  doc.setFontSize(9);
  totals.forEach(([label, value]) => {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(95, 108, 100);
    doc.text(pdfText(label), 112, y);
    doc.text(pdfText(value), 191, y, { align: 'right' });
    y += 6;
  });
  doc.setFillColor(r, g, b);
  doc.roundedRect(110, y - 4, 84, 11, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(kind === 'sale' ? 'Total pago' : 'Total do orçamento', 113, y + 3);
  doc.text(pdfText(money(record.totalCents)), 191, y + 3, { align: 'right' });

  pdfFooter(doc, kind === 'sale'
    ? `${storeName} · obrigado pela preferência!`
    : `${storeName} · orçamento válido até ${dateShort((record as Budget).validUntil)} · não reserva estoque`);
  return doc;
}

function buildHistoryPdf({ storeName, city, color, client, kind, records }: { storeName: string; city?: string; color: string; client: Client; kind: OrderKind; records: OrderRecord[] }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const [r, g, b] = hexToRgb(color);
  pdfHeader(doc, storeName, city, color, `${kind === 'sale' ? 'Histórico de compras' : 'Histórico de orçamentos'} · ${client.name}`, `gerado em ${dateShort(new Date().toISOString())}`);
  let y = 45;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(95, 108, 100);
  doc.text(pdfText([client.phone, client.email, client.cpf ? `CPF ${client.cpf}` : '', client.address].filter(Boolean).join(' · ')), 16, y, { maxWidth: 178 });
  y += 10;
  records.forEach((record) => {
    const itemsText = record.items.map((item) => `${item.name}${item.isGift ? ' (brinde)' : ''} x${item.quantity}`).join(', ');
    const itemLines = doc.splitTextToSize(pdfText(itemsText), 170) as string[];
    const blockHeight = 9 + itemLines.length * 4 + 4;
    if (y + blockHeight > 272) { doc.addPage(); y = 20; }
    doc.setDrawColor(228, 233, 228);
    doc.setFillColor(248, 249, 247);
    doc.roundedRect(16, y - 5, 178, blockHeight, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(35, 48, 41);
    doc.text(pdfText(record.number), 19, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(110, 122, 115);
    const meta = `${dateShort(record.createdAt)}${record.payment ? ` · ${record.payment}` : ''}${isBudget(record) ? ` · válido até ${dateShort(record.validUntil)}` : ''}`;
    doc.text(pdfText(meta), 50, y);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(r, g, b);
    doc.text(pdfText(money(record.totalCents)), 191, y, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(80, 92, 86);
    doc.text(itemLines, 19, y + 6);
    y += blockHeight + 4;
  });
  const total = records.reduce((sum, record) => sum + record.totalCents, 0);
  if (y > 262) { doc.addPage(); y = 20; }
  doc.setFillColor(r, g, b);
  doc.roundedRect(110, y, 84, 11, 2, 2, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
  doc.text(pdfText(`${records.length} ${kind === 'sale' ? (records.length === 1 ? 'compra' : 'compras') : (records.length === 1 ? 'orçamento' : 'orçamentos')}`), 113, y + 7);
  doc.text(pdfText(money(total)), 191, y + 7, { align: 'right' });
  pdfFooter(doc, `${storeName} · ${client.name}`);
  return doc;
}

function ProductPricingEditor({ products, onEdit }: { products: Product[]; onEdit: (product: Product) => void }) {
  return <div className="panel pricing-editor-panel"><div className="panel-heading"><div><span className="section-kicker">CADASTRO DE PRODUTOS</span><h3>Preços e edição</h3></div></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Produto</th><th>Preço de compra</th><th>Preço de venda</th><th>Margem bruta</th><th></th></tr></thead><tbody>{products.map((product) => <tr key={product.id}><td><div className="table-product">{product.imageDataUrl ? <img className="tiny-product-art" src={product.imageDataUrl} alt="" /> : <span className="tiny-product-art"><Package size={16} /></span>}<strong>{product.name}</strong></div></td><td>{money(product.costCents ?? 0)}</td><td><strong>{money(product.priceCents)}</strong></td><td>{product.priceCents ? `${Math.round(((product.priceCents - (product.costCents ?? 0)) / product.priceCents) * 100)}%` : '—'}</td><td><button className="row-action" type="button" aria-label={`Editar ${product.name}`} onClick={() => onEdit(product)}><Pencil size={14} /></button></td></tr>)}</tbody></table></div></div>;
}

function ReceivablesPanel({ receivables }: { receivables: Receivable[] }) {
  const total = receivables.filter((entry) => entry.status === 'open').reduce((sum, entry) => sum + entry.amountCents, 0);
  return <div className="panel receivables-panel"><div className="panel-heading"><div><span className="section-kicker">CONTAS A RECEBER</span><h3>Parcelas futuras</h3></div><strong className="receivables-total">{money(total)} em aberto</strong></div>{receivables.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Pedido</th><th>Cliente</th><th>Parcela</th><th>Vencimento</th><th className="align-right">Valor</th></tr></thead><tbody>{receivables.map((entry) => <tr key={entry.id}><td><strong className="order-id">{entry.saleNumber}</strong></td><td>{entry.clientName}</td><td>{entry.installment}/{entry.installmentCount}</td><td>{dateLong(entry.dueDate)}</td><td className="align-right"><strong>{money(entry.amountCents)}</strong></td></tr>)}</tbody></table></div> : <EmptyState icon={CreditCard} title="Nenhuma parcela futura" text="Vendas parceladas aparecerão nesta lista." />}</div>;
}

function ThemePromotionSettings({ theme, setTheme, companyColor, setCompanyColor, promotionDays, setPromotionDays, promotionStart, setPromotionStart, promotionEnd, setPromotionEnd }: {
  theme: 'light' | 'dark'; setTheme: (value: 'light' | 'dark') => void; companyColor: string; setCompanyColor: (value: string) => void; promotionDays: number; setPromotionDays: (value: number) => void; promotionStart: string; setPromotionStart: (value: string) => void; promotionEnd: string; setPromotionEnd: (value: string) => void;
}) {
  return <section className="settings-feature-grid"><div className="panel theme-settings-panel"><div className="panel-heading"><div><span className="section-kicker">APARÊNCIA</span><h3>Personalize seu sistema</h3></div><Palette size={18} /></div><label className="setting-color-row"><span><strong>Cor da empresa</strong><small>Aplicada aos botões e destaques.</small></span><input aria-label="Cor principal da empresa" type="color" value={companyColor} onChange={(event) => setCompanyColor(event.target.value)} /></label><div className="setting-theme-row"><div><strong>Tema</strong><small>Alterne entre fundo claro e escuro.</small></div><div className="theme-options"><button className={theme === 'light' ? 'active' : ''} type="button" onClick={() => setTheme('light')}><Sun size={15} /> Claro</button><button className={theme === 'dark' ? 'active' : ''} type="button" onClick={() => setTheme('dark')}><Moon size={15} /> Escuro</button></div></div></div><div className="panel promotion-settings-panel"><div className="panel-heading"><div><span className="section-kicker">PROMOÇÕES</span><h3>Período para análise de saída</h3></div><CalendarDays size={18} /></div><p>Compare as vendas dentro do período e destaque itens sem saída ou com até uma unidade vendida.</p><div className="promotion-dates"><label>Início<input type="date" value={promotionStart} onChange={(event) => setPromotionStart(event.target.value)} /></label><label>Fim<input type="date" value={promotionEnd} onChange={(event) => setPromotionEnd(event.target.value)} /></label></div><label className="period-days-field">Período padrão de análise <span>(dias)</span><input type="number" min="1" max="365" value={promotionDays} onChange={(event) => setPromotionDays(Math.min(365, Math.max(1, Number(event.target.value))))} /></label></div></section>;
}

function PageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-intro"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}

function EmptyState({ icon: Icon, title, text }: { icon: typeof Package; title: string; text: string }) {
  return <div className="empty-state"><span><Icon size={21} /></span><strong>{title}</strong><p>{text}</p></div>;
}

function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-window" role="dialog" aria-modal="true" aria-label={title}><div className="modal-heading"><div><span className="section-kicker">VENDAFÁCIL</span><h2>{title}</h2></div><button className="icon-button" type="button" onClick={onClose} aria-label="Fechar"><X size={19} /></button></div>{children}</section></div>;
}

export default App;
