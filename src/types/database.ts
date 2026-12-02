export type UserRole = "RESTAURANT" | "SUPPLIER" | "ADMIN";

export interface Profile {
  id: string;
  role: UserRole;
  company_name: string;
  business_number: string | null;
  address: string | null;
  delivery_regions: string[];
  is_admin_managed: boolean;
  trust_score: number;
  created_at: string;
  updated_at: string;
}

export type ItemCategory = "육류" | "해산물" | "유제품" | "채소/과일" | "소스/공산품";
export type BaseUnit = "kg" | "L" | "ea";

export interface StandardItem {
  id: string;
  category: ItemCategory;
  item_name: string;
  spec: string;
  base_unit: BaseUnit;
  created_at?: string;
  updated_at?: string;
}

export interface SupplierCatalog {
  id: string;
  supplier_id: string;
  standard_item_id: string;
  package_weight: number;
  package_price: number;
  created_at: string;
  updated_at: string;
  standard_item?: StandardItem;
}

export type RfqStatus = "OPEN" | "CLOSED" | "CONTRACTED";
export type PaymentTerms = "선결제" | "월말정산" | "카드결제";

export interface Rfq {
  id: string;
  restaurant_id: string;
  title: string;
  region: string;
  contract_months: 1 | 3 | 6;
  delivery_days: string[];
  payment_terms: PaymentTerms;
  deadline: string;
  status: RfqStatus;
  created_at: string;
  updated_at: string;
  items?: RfqItem[];
  restaurant?: Profile;
}

export interface RfqItem {
  id: string;
  rfq_id: string;
  standard_item_id: string;
  monthly_qty: number;
  current_unit_price: number | null;
  created_at: string;
  standard_item?: StandardItem;
}

export type BidStatus = "SUBMITTED" | "WON" | "LOST";
export type PriceLockType = "FIXED" | "INDEXED";

export interface Bid {
  id: string;
  rfq_id: string;
  supplier_id: string;
  moq_amount: number;
  price_lock_type: PriceLockType;
  status: BidStatus;
  created_at: string;
  updated_at: string;
  bid_items?: BidItem[];
  supplier?: Profile;
}

export interface BidItem {
  id: string;
  bid_id: string;
  rfq_item_id: string;
  package_weight: number;
  package_price: number;
  normalized_unit_price: number;
  created_at: string;
  rfq_item?: RfqItem;
}

export interface ContractItem {
  item_name: string;
  normalized_unit_price: number;
  base_unit: string;
  package_weight?: number;
  package_price?: number;
}

export interface Contract {
  id: string;
  rfq_id: string;
  supplier_id: string;
  contract_items: ContractItem[];
  start_date: string;
  end_date: string;
  created_at: string;
  supplier?: Profile;
  rfq?: Rfq;
}

export interface ParsedInvoiceItem {
  item_name: string;
  invoiced_unit_price: number;
  contract_unit_price: number;
  qty: number;
  is_violation: boolean;
  diff: number;
}

export interface InvoiceAudit {
  id: string;
  contract_id: string;
  image_url: string | null;
  parsed_items: ParsedInvoiceItem[];
  violation_count: number;
  total_overcharge: number;
  created_at: string;
  contract?: Contract;
}

export type MemberStatus = "ACTIVE" | "PENDING" | "SUSPENDED";

export type RevenueTier =
  | "5억 미만"
  | "5억 ~ 10억"
  | "10억 ~ 15억"
  | "15억 ~ 20억"
  | "20억 이상";

export type TaxType = "일반과세자" | "간이과세자" | "법인사업자";

export interface BuyerBadgeExposure {
  operating_years: boolean;
  active_store: boolean;
  revenue_tier: boolean;
  safe_pay: boolean;
}

export interface MemberRecord {
  id: string;
  role: UserRole;
  email: string;
  company_name: string;
  representative: string;
  business_number: string;
  phone: string;
  address: string;
  region: string;

  // 구매자(외식업 매장 사장님) 전용 기본 필드
  cuisine_category?: string;
  monthly_spend?: string;
  payment_terms?: string;

  // 구매자 신뢰 배지 & 검증 백데이터 필드
  tax_type?: TaxType;
  business_verified?: boolean;
  business_doc_name?: string;
  account_verified?: boolean;
  bank_name?: string;
  opening_date?: string; // YYYY-MM-DD
  operating_years?: number; // 영업 X년차
  naver_place_url?: string;
  naver_review_count?: number; // 3,000개 이상 시 활성화 매장 배지
  is_active_store_badge?: boolean;
  last_year_revenue_tier?: RevenueTier; // 5억 단위 구간
  revenue_doc_name?: string;
  safe_pay_opt_in?: boolean; // 신규 바이어 안심결제(첫 3회) 신청 여부
  safe_pay_tx_count?: number; // 안심결제 완료 거래 횟수 (3회 이상 인증)
  is_safe_pay_certified?: boolean;
  badge_exposure?: BuyerBadgeExposure;
  earned_badges?: string[];

  // 공급사(납품 유통업체) 전용 필드
  supply_categories?: string[];
  delivery_regions?: string[];
  refrigerated_trucks?: number;
  moq_amount?: number;
  trust_score?: number;
  is_haccp?: boolean;

  status: MemberStatus;
  created_at: string;
  updated_at?: string;
}
