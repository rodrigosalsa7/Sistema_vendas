import Dexie, { type Table } from 'dexie';

export interface Product {
  id?: number;
  companyId: number;
  code: string;
  name: string;
  category: string;
  priceCents: number;
  costCents?: number;
  stock: number;
  minimumStock: number;
  active: boolean;
  imageDataUrl?: string;
  createdAt?: string;
}

export interface Client {
  id?: number;
  companyId: number;
  name: string;
  phone: string;
  email?: string;
  cpf?: string;
  address?: string;
  active: boolean;
}

export interface SaleLine {
  productId: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
  isGift?: boolean;
}

export interface Sale {
  id?: number;
  companyId: number;
  number: string;
  createdAt: string;
  clientName: string;
  clientId?: number;
  payment: string;
  items: SaleLine[];
  totalCents: number;
  discountCents?: number;
  freightCents?: number;
  freightCourtesy?: boolean;
  installmentCount?: number;
}

export interface Receivable {
  id?: number;
  companyId: number;
  saleId: number;
  saleNumber: string;
  clientId?: number;
  clientName: string;
  installment: number;
  installmentCount: number;
  amountCents: number;
  dueDate: string;
  status: 'open' | 'paid';
}

export interface Budget {
  id?: number;
  companyId: number;
  number: string;
  createdAt: string;
  validUntil: string;
  clientName: string;
  items: SaleLine[];
  freightCents: number;
  freightCourtesy: boolean;
  totalCents: number;
  discountCents?: number;
  clientId?: number;
  payment?: string;
  installmentCount?: number;
}

export interface StockMovement {
  id?: number;
  companyId: number;
  productId: number;
  createdAt: string;
  kind: 'initial' | 'sale' | 'entry' | 'adjustment';
  quantity: number;
  reason: string;
}

export interface Catalog {
  id?: number;
  companyId: number;
  name: string;
  subtitle?: string;
  productIds: number[];
  showPrices: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Company {
  id?: number;
  remoteId?: string;
  name: string;
  city?: string;
  active?: boolean;
  createdAt: string;
}

export type AccountRole = 'general-admin' | 'company-admin' | 'manager' | 'seller' | 'stock' | 'finance';
export type AccountStatus = 'pending' | 'active' | 'disabled';

export interface UserAccount {
  id?: number;
  remoteId?: string;
  name: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
  createdAt: string;
}

export interface CompanyMembership {
  userId: number;
  remoteUserId?: string;
  companyId: number;
}

class SalesDatabase extends Dexie {
  products!: Table<Product, number>;
  clients!: Table<Client, number>;
  sales!: Table<Sale, number>;
  movements!: Table<StockMovement, number>;
  receivables!: Table<Receivable, number>;
  budgets!: Table<Budget, number>;
  catalogs!: Table<Catalog, number>;
  companies!: Table<Company, number>;
  userAccounts!: Table<UserAccount, number>;
  memberships!: Table<CompanyMembership, [number, number]>;

  constructor() {
    super('venda-facil-local');
    this.version(1).stores({
      products: '++id, code, name, category, active',
      clients: '++id, name, phone, active',
      sales: '++id, number, createdAt',
      movements: '++id, productId, createdAt, kind',
    });
    this.version(2).stores({
      products: '++id, code, name, category, active',
      clients: '++id, name, phone, active',
      sales: '++id, number, createdAt, clientId',
      movements: '++id, productId, createdAt, kind',
      receivables: '++id, saleId, dueDate, status',
      budgets: '++id, number, createdAt, validUntil',
    });
    this.version(3).stores({
      products: '++id, companyId, code, name, category, active, [companyId+code]',
      clients: '++id, companyId, name, phone, active',
      sales: '++id, companyId, number, createdAt, clientId',
      movements: '++id, companyId, productId, createdAt, kind',
      receivables: '++id, companyId, saleId, dueDate, status',
      budgets: '++id, companyId, number, createdAt, validUntil',
      companies: '++id, name',
      userAccounts: '++id, email, role, status',
      memberships: '&[userId+companyId], userId, companyId',
    }).upgrade(async (transaction) => {
      const companyId = await transaction.table('companies').add({
        name: 'Ateliê Terra',
        city: 'São Paulo, SP',
        createdAt: new Date().toISOString(),
      });
      for (const tableName of ['products', 'clients', 'sales', 'movements', 'receivables', 'budgets']) {
        await transaction.table(tableName).toCollection().modify((record: { companyId?: number }) => {
          record.companyId = companyId as number;
        });
      }
    });
    this.version(4).stores({
      products: '++id, companyId, code, name, category, active, [companyId+code]',
      clients: '++id, companyId, name, phone, active',
      sales: '++id, companyId, number, createdAt, clientId',
      movements: '++id, companyId, productId, createdAt, kind',
      receivables: '++id, companyId, saleId, dueDate, status',
      budgets: '++id, companyId, number, createdAt, validUntil',
      companies: '++id, remoteId, name',
      userAccounts: '++id, remoteId, email, role, status',
      memberships: '&[userId+companyId], userId, companyId, remoteUserId',
    });
    this.version(5).stores({
      catalogs: '++id, companyId, name',
    });
  }
}

export const db = new SalesDatabase();

const sampleProducts: Omit<Product, 'id' | 'companyId'>[] = [
  { code: '0001', name: 'Camiseta essencial', category: 'Roupas', priceCents: 8990, costCents: 4200, stock: 18, minimumStock: 5, active: true },
  { code: '0002', name: 'Calça jeans reta', category: 'Roupas', priceCents: 18990, costCents: 9500, stock: 7, minimumStock: 4, active: true },
  { code: '0003', name: 'Bolsa tiracolo', category: 'Acessórios', priceCents: 15990, costCents: 7800, stock: 3, minimumStock: 5, active: true },
  { code: '0004', name: 'Cinto de couro', category: 'Acessórios', priceCents: 6990, costCents: 3200, stock: 12, minimumStock: 4, active: true },
  { code: '0005', name: 'Vestido Aurora', category: 'Roupas', priceCents: 22990, costCents: 11800, stock: 0, minimumStock: 3, active: true },
  { code: '0006', name: 'Brinco Flora', category: 'Acessórios', priceCents: 4990, costCents: 1900, stock: 9, minimumStock: 3, active: true },
];

const sampleClients: Omit<Client, 'id' | 'companyId'>[] = [
  { name: 'Marina Costa', phone: '(11) 99912-3456', email: 'marina@email.com', active: true },
  { name: 'João Pedro Lima', phone: '(11) 99876-5432', email: 'joao@email.com', active: true },
  { name: 'Fernanda Alves', phone: '(11) 99765-4321', active: true },
  { name: 'Paula Nascimento', phone: '(11) 99654-3210', email: 'paula@email.com', active: true },
];

let seedTask: Promise<{ companyId: number; adminId: number | null }> | undefined;

export function seedDatabase() {
  if (!seedTask) {
    seedTask = initializeDatabase().catch((error: unknown) => {
      seedTask = undefined;
      throw error;
    });
  }
  return seedTask;
}

async function initializeDatabase() {
  const company = await db.transaction('rw', db.companies, async () => {
    let existing = await db.companies.orderBy('id').first();
    if (!existing) {
      const companyId = await db.companies.add({ name: 'Ateliê Terra', city: 'São Paulo, SP', createdAt: new Date().toISOString() });
      existing = await db.companies.get(companyId);
    }
    return existing;
  });
  if (!company?.id) throw new Error('Não foi possível carregar a empresa inicial.');
  const companyId = company.id;

  await db.transaction('rw', db.products, db.clients, db.movements, async () => {
    if (!(await db.products.where('companyId').equals(companyId).count())) {
      for (const product of sampleProducts) {
        const productId = await db.products.add({ ...product, companyId });
        if (product.stock > 0) {
          await db.movements.add({
            companyId,
            productId,
            createdAt: new Date().toISOString(),
            kind: 'initial',
            quantity: product.stock,
            reason: 'Saldo inicial de demonstração',
          });
        }
      }
    }
    if (!(await db.clients.where('companyId').equals(companyId).count())) {
      await db.clients.bulkAdd(sampleClients.map((client) => ({ ...client, companyId })));
    }
  });

  const admin = await db.transaction('rw', db.userAccounts, db.memberships, async () => {
    let existing = await db.userAccounts.where('email').equals('rodrigo@atelieterra.com').first();
    if (!existing) {
      const userId = await db.userAccounts.add({
        name: 'Rodrigo Salsa',
        email: 'rodrigo@atelieterra.com',
        role: 'general-admin',
        status: 'active',
        createdAt: new Date().toISOString(),
      });
      existing = await db.userAccounts.get(userId);
    }
    if (existing?.id) await db.memberships.put({ userId: existing.id, companyId });
    return existing;
  });
  return { companyId, adminId: admin?.id ?? null };
}
