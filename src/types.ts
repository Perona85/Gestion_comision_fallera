export interface FamilyMember {
  id: string;
  name: string;
  birth_date: string;
  dni?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  relationship: 'child' | 'spouse' | 'other';
  linked_user_id?: number | null;
  honorary_title?: string | null;
  rejection_note?: string | null;
  avatar?: string | null;
}

export interface User {
  id: number;
  username: string;
  full_name: string | null;
  dni: string | null;
  phone: string | null;
  email: string | null;
  role_name: string;
  status: string;
  must_change_password: number;
  can_manage_expenses?: number;
  can_manage_charges?: number;
  can_verify_quotas?: number;
  can_view_census?: number;
  family_members?: FamilyMember[];
  avatar?: string | null;
  birth_date?: string | null;
  registration_date?: string; // fecha de alta
  withdrawal_date?: string | null; // fecha de baja
  honorary_title?: string | null;
  password?: string; // for updates
}

export interface Role {
  id: number;
  name: string;
  permissions: string; // JSON string
  can_manage_expenses: number;
  can_manage_charges: number;
  can_verify_quotas: number;
  can_view_census: number;
}

export interface FallaInfo {
  id: number;
  name: string;
  address: string;
  cif: string;
  foundation_year: number;
  logo: string | null;
  login_bg?: string | null;
  login_bg_type?: 'image' | 'video' | null;
  adult_quota: number;
  child_quota: number;
  local_cost_type: 'rent' | 'mortgage';
  local_cost_amount: number;
  mortgage_end_date: string | null;
  child_age_limit: number;
  exercise_start_date: string;
  exercise_end_date: string;
}

export interface Transaction {
  id: number;
  type: 'income' | 'expense';
  category_name: string;
  amount: number;
  date: string;
  description: string;
  receipt_path: string | null;
  user_id?: number | null;
  full_name?: string | null;
  username?: string | null;
}

export interface Stats {
  totalFalleros: number;
  totalCensus: number;
  adultCount: number;
  childCount: number;
  totalIncome: number;
  totalExpense: number;
  balance: number;
  categories: { name: string; value: number }[];
  projectedQuotaIncome: number;
}

export interface UserBalance {
  user_id: number;
  total_paid: number;
  total_charges: number;
}

export interface CensusMember {
  id: string;
  name: string;
  birth_date: string | null;
  age: number | null;
  isAdult: boolean;
  isRegistered: boolean;
  relationship: string;
  honorary_title?: string | null;
  avatar?: string | null;
}

export interface CensusFamily {
  userId: number;
  headName: string;
  headAvatar?: string | null;
  members: CensusMember[];
}

export interface UserCharge {
  id: number;
  user_id: number;
  concept: string;
  amount: number;
  status: 'pending' | 'approved';
  created_at: string;
  full_name?: string; // added during join
}

export interface AuditLog {
  id: number;
  user_id: number;
  userName: string;
  action: string;
  entity_type: string;
  entity_id: number;
  old_value: string;
  new_value: string;
  created_at: string;
}

export interface Representative {
  id?: number | string;
  user_id?: number | null;
  family_member_id?: string | null;
  name: string;
  title: string;
  avatar: string | null;
  exercise_year: number;
}

export interface ProductExtra {
  name: string;
  price: number;
  requiresDescription?: boolean;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  sizes: string[];
  extras?: ProductExtra[];
  image: string | null;
  images?: string[];
  stock: number | null;
  start_date: string | null;
  end_date: string | null;
  status: 'active' | 'inactive';
}

export interface OrderItem {
  product: Product;
  quantity: number;
  size?: string;
  selectedExtras: (ProductExtra & { value?: string })[];
  comment?: string;
}

export interface Order {
  id: number;
  user_id: number;
  user_name?: string;
  items: OrderItem[];
  total_amount: number;
  status: 'pending' | 'approved' | 'rejected';
  notes?: string;
  created_at: string;
  verified_at?: string;
  verified_by?: number;
}
