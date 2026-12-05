export type UserRole = 'SuperAdmin' | 'Admin' | 'Editor' | 'Commenter' | 'Collaborator';

export const DEPARTMENT_PRESETS = {
  CONSULTANT: { role: 'SuperAdmin' as UserRole, label: 'Hotqube Consultant' },
  MANAGEMENT: { role: 'Admin' as UserRole, label: 'Hotel General Manager' },
  IT_OPS:     { role: 'Admin' as UserRole, label: 'IT Operations & Infrastructure' },
  BANQUET_SALES: { role: 'Editor' as UserRole, label: 'Banquet Sales & Catering Revenue' },
  FRONT_OFFICE:     { role: 'Commenter' as UserRole, label: 'Front Office & Guest Relations' },
  STORES:           { role: 'Commenter' as UserRole, label: 'Stores, Inventory & Procurement' },
  ACCOUNTS:         { role: 'Commenter' as UserRole, label: 'Finance (Bank Reconciliation & Accounts)' },
  SECURITY_PARKING: { role: 'Commenter' as UserRole, label: 'Security & Valet Parking Operations' },
  KITCHEN_PRODUCTION: { role: 'Collaborator' as UserRole, label: 'Kitchen & Culinary Production' },
  FB_SERVICE:         { role: 'Collaborator' as UserRole, label: 'F&B Banquet Service Team' },
  HOUSEKEEPING:       { role: 'Collaborator' as UserRole, label: 'Housekeeping (Flowers, Laundry & Cleaning)' },
  ENGINEERING:        { role: 'Collaborator' as UserRole, label: 'Engineering (AV & Climate Control)' }
} as const;

export type DepartmentKey = keyof typeof DEPARTMENT_PRESETS;

export type PropertyModuleKey = 'engineering' | 'housekeeping' | 'hrm' | 'finance';

export interface UserAccessRights {
  canApproveRates: boolean;
  canOverrideNightAudit: boolean;
  canViewFinancials: boolean;
  canPublishFP: boolean;
  canVoidTaxInvoice?: boolean;
  canReinstateBooking?: boolean;
}

export type StaffShiftType = 'General' | 'Morning' | 'Evening' | 'Night' | 'Rotational';

export interface RolePresetTemplate {
  id: string;
  code: string; // e.g. 'GM', 'ACCOUNTS_MGR', 'SALES_MGR'
  name: string; // e.g. 'General Manager (Unit Head)'
  description?: string;
  baseRole: Exclude<UserRole, 'SuperAdmin'>;
  department: DepartmentKey;
  rights: UserAccessRights;
  isManagerLevel?: boolean;
  defaultModules?: PropertyModuleKey[];
  isSystemDefault?: boolean;
  isActive: boolean;
  createdBy?: string;
  updatedAt?: string;
}

export interface HotelUnit {
  code: string; // 2 letters + 2 digits, e.g. "IN00", "TN01", "SM00", "KA01"
  name: string; // e.g. "VenuQ Corporate HQ", "Grand Horizon Hotel"
  subtitle: string; // e.g. "Luxury Banquets & Convention Centre"
  address: string;
  city?: string;
  gstin?: string;
  phone: string;
  email: string;
  website?: string;
  logoUrl?: string;
  // Property-level default commercial & remittance settings (auto-synced to Proforma Master)
  defaultProformaPrefix?: string;
  defaultBankName?: string;
  defaultAccountNumber?: string;
  defaultIfscCode?: string;
  defaultBranch?: string;
  defaultUpiVpa?: string;
  defaultPaymentTerms?: string;
  defaultLegalClauses?: string;
  isSampleUnit?: boolean; // true for "SM00" sales pitch unit
  enabledModules?: PropertyModuleKey[]; // Per-property selectable SaaS modules
  status: 'Active' | 'Inactive';
  deactivatedAt?: string;
  deactivatedBy?: string;
  ownerUid?: string;
  createdAt: string;
}

export interface UserAccount {
  id: string;
  uid?: string;
  username: string;
  password?: string; // Input-only transient field; never persisted in plaintext
  passwordHash?: string; // Salted SHA-256 digest
  pin?: string;     // Deprecated legacy field (Zero-PIN policy enforced)
  role: UserRole;
  name: string;
  designation?: string;
  department?: DepartmentKey;
  email?: string;
  phone?: string;
  employeeCode?: string;
  shift?: StaffShiftType;
  isActive?: boolean; // Defaults to true; false = Suspended login (history preserved)
  suspendedAt?: string;
  suspendedReason?: string;
  avatarUrl?: string; // Base64 data URL or external image URL
  bio?: string;
  assignedUnitCode: string; // Primary property code (e.g. 'IN00' for SuperAdmin, 'TN01', 'KA01')
  authorizedUnits?: string[]; // Multiple properties permitted for View access (Admins)
  editableUnits?: string[];   // Subset of properties permitted for Edit access (Admins)
  roleTemplateId?: string;
  roleTemplateName?: string;
  isTierOverridden?: boolean;
  isManagerLevel?: boolean; // Explicit HOD / Manager-level authority for FP Re-Acknowledgment & SLA alerts
  assignedModules?: PropertyModuleKey[]; // Multi-hat operational modules assigned to this staff member
  rights?: UserAccessRights;
  mustChangePassword?: boolean;
  inviteId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  username: string;
  name: string;
  role: UserRole;
  department: DepartmentKey;
  assignedUnitCode: string;
  authorizedUnits?: string[];
  editableUnits?: string[];
  roleTemplateId?: string;
  roleTemplateName?: string;
  isTierOverridden?: boolean;
  isManagerLevel?: boolean;
  assignedModules?: PropertyModuleKey[];
  designation?: string;
  rights?: UserAccessRights;
  createdAt?: string;
  createdBy?: string;
}

export interface ChatMessage {
  id: string;
  unitCode: string;
  channel: string; // e.g. '#all-banquet-ops', '#kitchen-service', '#sales-frontoffice'
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderDept?: DepartmentKey;
  senderAvatar?: string;
  text: string;
  timestamp: string; // ISO format
  managerOnly?: boolean; // Visible strictly to Manager / HOD-level user IDs
  alertCategory?: 'FP_REACK' | 'SLA_ESCALATION' | 'SLA_REMINDER';
  enquiryId?: string;
  enquiryRefNo?: string;
  targetDepartments?: DepartmentKey[];
}

export type BusinessSource =
  | 'Dir - Ops'
  | 'Sales Team'
  | 'TRT Banquets'
  | 'Ex Client Ref'
  | 'Walkin'
  | string;

export type SessionSlot =
  | '07:00-12:00'
  | '09:00-18:00'
  | '13:00-19:00'
  | '17:00-23:00'
  | '08:00-23:00'
  | string; // Open Choice custom range (e.g. "10:30-16:30")

export type MenuCategory = 'Veg' | 'Non-Veg' | 'Mixed' | 'Mixed Nonveg' | 'Jain(Hall Rent Only)' | string;

export type RateBillingType = 'Hall Rental' | 'F&B Fullstack' | 'Hall Rent only' | 'Venue with Meal' | string;

export type DietaryTag = 'Veg' | 'Non-Veg';

export interface BanquetMenuDishItem {
  id: string;
  name: string;
  dietary: DietaryTag;
}

export interface BanquetMenuCategorySpec {
  id: string;
  categoryName: string;
  items: BanquetMenuDishItem[];
}

export interface BanquetMenuSpecification {
  presetId?: string;
  presetName?: string;
  categories: BanquetMenuCategorySpec[];
  lockedAtPublish?: boolean;
  publishedSnapshotAt?: string;
}

export interface MenuMasterDish {
  id: string;
  name: string;
  dietary: DietaryTag;
  isActive: boolean;
}

export interface MenuCourseCategoryMaster {
  id: string;
  name: string;
  order: number;
  isActive: boolean;
  dishes: MenuMasterDish[];
}

export type SeatingArrangement =
  | 'Theatre'
  | 'Cluster'
  | 'ClassRoom'
  | 'Casual'
  | 'Boardroom'
  | 'U-shaped'
  | 'Banana Leaf Service'
  | string;

export type PipelineStage =
  | 'Portfolio Created'
  | 'Portfolio Creation'
  | 'Quote Shared'
  | 'Negotiation'
  | 'Confirmed'
  | 'Postponed'
  | 'Cancelled'
  | 'Advance Paid (EXCLUSIVE LOCK)'
  | 'Balance Paid'
  | 'Function Completed'
  | 'Function Completed and Gift Sent';

export type FinalStatus =
  | 'Tentative'
  | 'Exclusive Lock'
  | 'Confirmed'
  | 'Published'
  | 'Completed'
  | 'Closed'
  | 'Archived'
  | 'Postponed'
  | 'Cancelled';

export interface RateItem {
  id: string;
  description: string;
  amount: number;
  taxRate: number; // 5.0% to 23.9%
  taxAmount: number;
  totalWithTax: number;
  isInclusive?: boolean; // When true, user entered tax-inclusive negotiated net tariff
  inclusiveAmount?: number; // Tax-inclusive negotiated net tariff
}

export type FollowUpChannel = 'Phone Call' | 'WhatsApp' | 'Email' | 'Site Visit';

export interface FollowUpItem {
  id: string;
  index: number;
  date: string; // Logged date (YYYY-MM-DD) or legacy scheduled date
  remark: string;
  channel?: FollowUpChannel;
  clientResponse?: string;
  nextFollowUpDate?: string; // Next scheduled follow-up date (YYYY-MM-DD)
  loggedAt?: string; // ISO timestamp when entry was recorded
  loggedBy?: string; // Staff display name
  loggedByRole?: string;
  isLocked?: boolean; // Immutable once logged
}

export interface Enquiry {
  id: string;
  unitCode?: string; // Hotel Unit code e.g. 'TN01' or 'SM00'
  refNo: string; // Auto-generated e.g. 26080001 (YYMMXXXX)
  enquiryDate: string; // YYYY-MM-DD
  guestName: string;
  companyName: string;
  billingAddress?: string;
  gstin?: string;
  businessSource: BusinessSource;
  firstContactPerson?: string; // Legacy fallback
  keyAccountManager?: string; // Key Account Manager (KAM)
  keyAccountManagerId?: string;
  keyAccountManagerDepartment?: string;
  keyAccountManagerMobile?: string;
  keyAccountManagerEmail?: string;
  accountHandler: string; // Account Handler / Key Account Manager
  accountHandlerId?: string;
  accountHandlerMobile?: string;
  accountHandlerEmail?: string;
  eventDate: string; // YYYY-MM-DD
  eventType: string; // 46 categories
  functionBanner?: string; // Legacy fallback, unified into boardToRead
  boardToRead: string; // Welcome Board Display (unified lobby and banquet board)
  hallId: string;
  hallName: string;
  seatingArrangement: SeatingArrangement;
  gPax: number; // Guaranteed Pax
  expPax?: number; // User-entered Expected Pax (blank by default; dynamic +10% hint never auto-saved)
  session: SessionSlot;
  menu: MenuCategory;
  menuCategory?: string;
  rateBillingType: RateBillingType;
  banquetMenuSpec?: BanquetMenuSpecification;
  hallRent?: number;
  inclusions: string[];
  detailedInclusions?: EnquiryInclusionItem[]; // Inclusions with individual rates and FOC flags
  totalFocSavings?: number; // Total value of complimentary amenities
  status: PipelineStage;
  finalStatus: FinalStatus;

  // Sensitive fields tagged SS (Redacted for Collaborator)
  guestMobileMain?: string;
  guestMobileBackup?: string;
  email?: string;
  quotedBaseRate?: number;
  isAllInclusiveRate?: boolean; // True if rate was entered as all-inclusive net
  allInclusiveRate?: number; // Net all-inclusive spoken rate
  taxRatePercent?: number;
  taxAmount?: number;
  rateItems?: RateItem[];
  finalBillValue?: number;
  remarks?: string;
  remarks1?: string;
  remarks2?: string;
  remarks3?: string;
  followUps?: FollowUpItem[];
  nextFollowUpDate?: string; // Active scheduled next follow-up date (YYYY-MM-DD)
  followUp1Date?: string;
  followUp2Date?: string;
  followUp3Date?: string;
  noFollowUpRequired?: boolean;

  // Additional operational parameters
  postponedDate?: string | 'Indefinitely';
  mgOverrideReason?: string;
  lostReason?: string;
  waitlistedReason?: string;
  cancellationReason?: string;
  cancelledReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  reinstatedAt?: string;
  reinstatedBy?: string;
  reinstatedReason?: string;
  advanceAmount?: number;
  advancePaidDate?: string;
  balanceAmount?: number;
  balancePaidDate?: string;
  giftDeliveredDate?: string;
  isWaitlisted?: boolean;
  // Quotation & Multi-channel Dispatch History
  quotationSendHistory?: QuotationSendRecord[];
  
  // Enterprise Banquet Extensions
  hallBookings?: BookedHallSpec[];
  secondaryHalls?: SecondaryHallBooking[];
  additionalSessions?: AdditionalMealSession[];
  proformaRevisions?: ProformaRevisionSnapshot[];
  communicationsLog?: CommunicationLogEntry[];
  showcaseOptions?: EnquiryShowcaseOptions;
  beoDetails?: BEODetails;
  beoSendHistory?: BEOSendRecord[];
  fpDetails?: FunctionProspectusDetails;
  fpSendHistory?: FPSendRecord[];
  paymentReceipts?: PaymentReceipt[];
  invoices?: TaxInvoice[];
  advancePaidAmount?: number;
  balanceDueAmount?: number;
  isMuhurthamDate?: boolean;
  muhurthamNotes?: string;
  followUpPriority?: 'High' | 'Normal' | 'Low';
  tentativeHoldExpiresAt?: string; // YYYY-MM-DD or ISO timestamp
  focInclusions?: string[]; // Inclusions marked Free of Charge (FOC)
  inclusionsDiscountTotal?: number; // Total discount from FOC inclusions
  
  // BTC & Lifecycle Authorization Extensions
  btcAuthorized?: boolean;
  btcAuthorizedBy?: string;
  btcAuthorizedAt?: string;
  btcAuthorizationNotes?: string;
  fpReleased?: boolean;
  fpReleasedAt?: string;
  fpReleasedBy?: string;
  isFpPublished?: boolean;
  fpPublishedAt?: string;
  fpPublishedBy?: string;
  changeRequest?: FPChangeRequest;
  hasRevisionAmendment?: boolean;
  reAckRequired?: boolean; // Legacy metadata; no longer used as an approval gate
  revisionCount?: number;
  lastRevisionAt?: string;
  lastRevisionBy?: string;
  revisionSummary?: string;
  invoicePrintedCount?: number;
  invoiceFirstPrintedAt?: string;
  invoiceLastPrintedAt?: string;

  // Sequential 5-Stage Lifecycle & Two-Step Advance Verification Governance
  proformaSentAt?: string;
  proformaSentBy?: string;
  advanceVerificationStatus?: 'None' | 'Pending Accounts Verification' | 'Verified';
  advanceVerifiedAt?: string;
  advanceVerifiedBy?: string;
  advanceVerificationNotes?: string;
  finalInvoiceGeneratedAt?: string;
  finalInvoiceGeneratedBy?: string;
  actualPaxServed?: number;
  extraPlatesServed?: number;
  barConsumptionAmount?: number;
  turnaroundBlockActive?: boolean;
  turnaroundBlockMinutes?: number;

  // Tier 4 Live Operational Registers & Tier 5 Floor Execution Status
  operationalLogs?: OperationalLogEntry[];
  executionStatus?: BookingExecutionStatus;
  
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export type OperationalLogCategory =
  | 'GUEST_ARRIVAL'
  | 'INVENTORY_CHECKIN'
  | 'BILLING_INPUT'
  | 'MOVEMENT_VALET';

export interface OperationalLogEntry {
  id: string;
  category: OperationalLogCategory;
  title: string;
  metricLabel?: string;
  metricValue?: string;
  quantity?: number;
  status: 'Logged' | 'Verified' | 'Completed' | 'Flagged';
  notes?: string;
  loggedBy: string;
  loggedByRole: UserRole;
  loggedByDept?: DepartmentKey;
  timestamp: string;
}

export type ExecutionStageStatus = 'Pending' | 'In Progress' | 'Completed';

export interface DepartmentExecutionItem {
  status: ExecutionStageStatus;
  notes?: string;
  updatedBy?: string;
  updatedByRole?: UserRole;
  updatedAt?: string;
}

export interface BookingExecutionStatus {
  hallSetup?: DepartmentExecutionItem;
  roomCleaning?: DepartmentExecutionItem;
  kitchenProduction?: DepartmentExecutionItem;
  fbService?: DepartmentExecutionItem;
  engineeringAv?: DepartmentExecutionItem;
}

export interface FPChangeRequest {
  id: string;
  requestedAt: string;
  requestedBy: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  approvedBy?: string;
  approvedAt?: string;
  decisionNotes?: string;
}

export interface SeatingLayoutConfig {
  capacityMin: number;
  capacityMax: number;
  mg: number;
}

export interface VenueHall {
  id: string;
  unitCode?: string;
  name: string;
  areaSqFt: number;
  dimensions?: string;
  ceilingHeight?: string;
  preFunctionArea?: string;
  maxCapacity?: number;
  baseRental?: number;
  spaceCategory?: 'Banquet Hall' | 'Breakout / Auxiliary Space' | 'Outdoor / Lawn';
  auxiliaryFlatRent?: number;
  allowAsAuxiliary?: boolean;
  floor?: string;
  description?: string;
  amenities?: string[];
  parentHallId?: string; // If this is a divisible sub-hall, points to its Combined Parent Ballroom
  childHallIds?: string[]; // If this is a Combined Parent Ballroom, lists linked divisible Sub-Halls
  updatedAt?: string;
  status: 'Active' | 'Inactive' | 'Maintenance';
  defaultMg: number;
  layouts: {
    Theatre?: SeatingLayoutConfig;
    Cluster?: SeatingLayoutConfig;
    ClassRoom?: SeatingLayoutConfig;
    Casual?: SeatingLayoutConfig;
    Boardroom?: SeatingLayoutConfig;
    'U-shaped'?: SeatingLayoutConfig;
    'Banana Leaf Service'?: SeatingLayoutConfig;
    [key: string]: SeatingLayoutConfig | undefined;
  };
}

export type BookingStatusTier = 'CONFIRMED' | 'TENTATIVE';

export type HallAllocationKind =
  | 'PRIMARY'
  | 'ADDITIONAL'
  | 'ADDITIONAL_SESSION'
  | 'LINKED_PARENT'
  | 'LINKED_CHILD';

export interface HallConflictDetail {
  id: string;
  blockingEnquiryId: string;
  blockingRefNo: string;
  blockingGuestName: string;
  blockingStatus: PipelineStage | string;
  blockingTier: BookingStatusTier;
  conflictingDate?: string;
  conflictingHallId: string;
  conflictingHallName: string;
  candidateAllocationKind: HallAllocationKind;
  existingAllocationKind: HallAllocationKind;
  isTurnaroundOnlyOverlap: boolean;
  isHardBlock: boolean;
  relationshipReason: string;
  existingStartMinutes: number;
  existingEndMinutes: number;
  existingTurnaroundEndMinutes: number;
  occupiedWindowLabel: string;
  message: string;
}

export interface HallConflictCheckResult {
  hasHardConflict: boolean;
  hasExclusiveLock: boolean;
  hasTentativeOverlap: boolean;
  shouldWaitlistTentative: boolean;
  lockedBy?: Enquiry;
  tentativeHolds: Enquiry[];
  hardConflicts: HallConflictDetail[];
  tentativeAdvisories: HallConflictDetail[];
  allConflicts: HallConflictDetail[];
  primaryErrorMessage?: string;
}

export interface MenuPackageMaster {
  id: string;
  name: string;
  category: MenuCategory;
  baseRatePerPax: number;
  minimumPax?: number; // Deprecated: MG is governed strictly by Venues & Halls
  courseDetails: string;
  description?: string;
  status: 'Active' | 'Inactive';
}

export interface InclusionMaster {
  id: string;
  name: string;
  category: 'AV & Sound' | 'Decor & Stage' | 'Amenities' | 'F&B Counters' | 'Meeting Support' | 'Other' | string;
  pricingType: 'Complimentary' | 'Chargeable';
  defaultRate: number;
  allowDiscount?: boolean;
  maxDiscountPercent?: number;
  taxRatePercent?: number;
  sacCode?: string;
  description?: string;
  status: 'Active' | 'Inactive';
}

export interface EventTypeMaster {
  id: string;
  name: string;
  category: 'Social' | 'Corporate' | 'MICE' | 'Ceremony' | 'Other' | string;
  defaultLayout?: SeatingArrangement;
  estimatedAvgPax?: number;
  description?: string;
  status: 'Active' | 'Inactive';
}

export interface CorporateClientMaster {
  id: string;
  companyName: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  gstin: string;
  billingAddress: string;
  clientTier: 'Platinum' | 'Gold' | 'Standard';
  creditDays: number;
  notes?: string;
  status: 'Active' | 'Inactive';
}

export interface LeadSourceMaster {
  id: string;
  name: string;
  channelType: 'Direct' | 'Internal' | 'Referral' | 'Online' | 'Partner' | string;
  description?: string;
  status: 'Active' | 'Inactive';
}

export interface KeyAccountManagerMaster {
  id: string;
  name: string;
  departmentRole: string; // e.g. "Senior Banquet Sales Specialist", "Corporate Key Accounts", "Weddings & Social Events"
  role?: string; // alias of departmentRole for compatibility
  designation?: string; // alias of departmentRole for compatibility
  mobile: string;
  phone?: string; // alias of mobile
  email: string;
  status: 'Active' | 'Inactive';
}

export type AccountHandlerMaster = KeyAccountManagerMaster;

export interface EnquiryInclusionItem {
  id: string;
  name: string;
  standardRate: number;
  isFOC: boolean;
  pricingType?: 'Complimentary' | 'Chargeable';
  quantity?: number;
  discountPercent?: number;
  discountAmount?: number;
  netAmount?: number;
  taxRatePercent?: number;
  sacCode?: string;
  allowDiscount?: boolean;
  maxDiscountPercent?: number;
  notes?: string;
}

export interface AuditLogEntry {
  id: string;
  unitCode?: string;
  systemTimestamp: string;
  refNo: string;
  userId: string;
  fieldModified: string;
  previousValue: string;
  newValue: string;
  actionType: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOCK_ACQUIRED' | 'STATUS_CHANGE' | 'SYNC' | 'RESTORE';
}

export type QuotationChannel = 'WhatsApp' | 'Gmail' | 'Telegram' | 'PDF Download';

export interface QuotationSendRecord {
  id: string;
  timestamp: string;
  channel: QuotationChannel;
  recipient: string;
  sentBy: string;
  status: 'Sent' | 'Downloaded';
  notes?: string;
}

export interface QuotationSectionConfig {
  id: string;
  title: string;
  contentHtml: string;
  order: number;
  isEnabled: boolean;
  isDeletable?: boolean;
}

export interface QuotationSettingsConfig {
  hotelName: string;
  hotelSubtitle: string;
  hotelAddress: string;
  hotelPhone: string;
  hotelEmail: string;
  hotelWebsite?: string;
  hotelGstin: string;
  hotelFssai?: string;
  logoUrl?: string; // Data URL or external link
  accentColor: string;
  sections: QuotationSectionConfig[]; // 5+ configurable sections
}

// Self-Contained Stacked Banquet Hall Configuration (Isolated Tariff, Meal Sessions, Auxiliary Rooms & AV/Inclusions)
export interface BookedHallSpec {
  id: string;
  hallId: string;
  hallName: string;
  eventDate: string; // YYYY-MM-DD
  session: SessionSlot;
  seatingArrangement: SeatingArrangement;
  gPax: number;
  expPax?: number;
  rateBillingType: RateBillingType;
  menu: MenuCategory;
  taxRatePercent: number;
  publishedRate: number;
  discountPercent: number;
  quotedBaseRate: number; // Negotiated pre-tax net rate (per plate or flat hall tariff)
  isAllInclusiveRate?: boolean;
  allInclusiveRate?: number;
  banquetMenuSpec?: BanquetMenuSpecification;
  additionalSessions?: AdditionalMealSession[];
  secondaryHalls?: SecondaryHallBooking[];
  inclusions?: string[];
  detailedInclusions?: EnquiryInclusionItem[];
  totalFocSavings?: number;
}

// Additional Hall Requirement Specification (Flexible Timing & Individualistic GST)
export interface SecondaryHallBooking {
  id?: string;
  hallId: string;
  hallName: string;
  eventDate?: string; // Multi-day YYYY-MM-DD (defaults to primary eventDate)
  timingType?: 'preset' | 'custom';
  session?: SessionSlot;
  startTime?: string; // e.g. "11:30"
  endTime?: string;   // e.g. "16:00"
  customTiming?: string; // Display string e.g. "11:30 - 16:00"
  allocatedPax?: number;
  paxCount?: number;
  billingType?: 'Per Plate' | 'Hall Rent Only';
  publishedRate?: number; // Baseline master rent before concession
  discountPercent?: number; // Concession percentage applied to publishedRate
  rate?: number; // Negotiated rate per plate or Hall Rent lump sum
  taxRatePercent?: number; // 5, 12, 18
  taxAmount?: number;
  totalAmount?: number;
  purpose?: 'Dining' | 'Main Function' | 'Pre-Function / Registration' | 'Mandapam / Ceremony' | 'Bride/Groom Suite' | string;
  serviceNotes?: string;
}

// Admin Master Template for Additional Meal Sessions (Configured in Masters Hub)
export interface MealSessionTemplateMaster {
  id: string;
  name: string; // e.g. "Morning Hi-Tea", "Working Buffet Lunch", "Gala Dinner"
  defaultStartTime: string; // HH:mm e.g. "10:30"
  defaultEndTime: string; // HH:mm e.g. "11:30"
  defaultMenuCategory: MenuCategory;
  defaultPresetId?: string; // Optional BanquetMenuBuilder preset ID or MenuPackageMaster ID
  defaultRatePerPlate: number;
  defaultTaxRatePercent: number;
  defaultBillingMode: 'Per Plate' | 'Flat';
  description?: string;
  isActive: boolean;
  order?: number;
}

// Booking-level Additional Meal Session (Multi-day date, time window, hall reservation, pax, discount & full dish menu)
export interface AdditionalMealSession {
  id: string;
  templateId?: string;
  sessionName: string;
  eventDate: string; // YYYY-MM-DD (supports multi-day events)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  hallId: string; // Property hall from Venue Master (blocks Hall Availability Calendar)
  hallName: string;
  paxCount: number;
  menuCategory: MenuCategory;
  billingMode: 'Per Plate' | 'Flat';
  publishedRate: number;
  discountPercent: number;
  discountAmount?: number;
  negotiatedRate: number; // Pre-tax net rate (per plate or flat)
  isAllInclusiveRate?: boolean;
  allInclusiveRate?: number;
  taxRatePercent: number;
  subtotal?: number;
  taxAmount?: number;
  totalWithTax?: number;
  menuSpec?: BanquetMenuSpecification;
  serviceNotes?: string;
}

// Banquet Event Order (BEO) & Kitchen Function Sheet Details
export interface BEODetails {
  // Service Sequence & Timelines
  hallAccessTime?: string;
  guestArrivalTime?: string;
  starterServiceTime?: string;
  buffetOpeningTime?: string;
  dessertClearanceTime?: string;
  liquorServiceStartTime?: string;
  liquorServiceEndTime?: string;

  // Kitchen & F&B Specifications
  banquetMenuSpec?: BanquetMenuSpecification;
  menuItemsSelected?: string[];
  liveCounters?: string[];
  welcomeDrinks?: string[];
  dessertsSpecial?: string[];
  chefNotes?: string;
  specialDietary?: string; // e.g., "15 Jain meals, 5 Gluten-Free"
  spicinessLevel?: 'Mild' | 'Medium' | 'Authentic Chettinad/Spicy';

  // Hall & Setup Checklist
  stageDimensions?: string;
  podiumRequired?: boolean;
  registrationDesk?: boolean;
  tableClothColor?: string;
  airConditionPreCoolTime?: string;

  // Audio-Visual & Technical Checklist
  cordlessMicsCount?: number;
  collarMicsCount?: number;
  projectorScreensCount?: number;
  laptopAudioPatch?: boolean;
  djMusicArrangement?: 'Hotel Playlist' | 'Client DJ' | 'Live Band' | 'None';
  specialLightingNotes?: string;

  // Department Sign-Offs & Acknowledgements
  banquetManagerSign?: string;
  executiveChefSign?: string;
  beverageManagerSign?: string;
  engineeringAvSign?: string;
  guestSignDate?: string;

  // 48-Hour Threshold & Revision Tracking
  revisionNumber?: number;
  lastRevisedAt?: string;
  lastRevisedBy?: string;
  revisionNotes?: string;
  departmentAcknowledgements?: DepartmentAcknowledgementsMap;
}

export type FPDeptAckKey = 'engineering' | 'housekeeping' | 'service' | 'kitchen' | 'frontOffice';

export interface DepartmentAckRecord {
  acknowledged: boolean;
  at?: string;
  by?: string;
  byRole?: UserRole;
  approvedAsManager?: boolean;
}

export type DepartmentAcknowledgementsMap = Partial<Record<FPDeptAckKey, DepartmentAckRecord>>;

export type BEODepartment = 'Kitchen' | 'Banquet Service' | 'Engineering & AV' | 'All Departments';

export interface BEOSendRecord {
  id: string;
  timestamp: string;
  department: BEODepartment;
  channel: QuotationChannel;
  recipient: string;
  sentBy: string;
  status: 'Sent' | 'Downloaded';
  notes?: string;
}

// Function Prospectus (FP) - Evolution of BEO
export type FunctionProspectusDetails = BEODetails;
export type FPDepartment = BEODepartment;
export type FPSendRecord = BEOSendRecord;

// Payment & Settlement Modes
export type SettlementMode =
  | 'Cash'
  | 'Credit Card'
  | 'Debit Card'
  | 'UPI / QR'
  | 'Direct Bank Transfer (NEFT/RTGS)'
  | 'Bill to Company (BTC)'
  | string;

export interface PaymentReceipt {
  id: string;
  unitCode?: string;
  receiptNo: string;
  enquiryId: string;
  enquiryRefNo: string;
  guestName: string;
  companyName?: string;
  paymentType: 'Advance' | 'Part Payment' | 'Final Settlement' | 'Security Deposit' | string;
  amount: number;
  settlementMode: SettlementMode;
  date?: string; // YYYY-MM-DD
  transactionRef?: string;
  receivedBy: string;
  timestamp: string;
  notes?: string;
  verificationStatus?: 'Pending Accounts Verification' | 'Verified';
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface TaxInvoiceLineItem {
  id: string;
  description: string;
  sacCode: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface TaxInvoice {
  id: string;
  unitCode?: string;
  invoiceNo: string;
  invoiceType: 'Proforma' | 'Tax Invoice';
  enquiryId: string;
  enquiryRefNo: string;
  guestName: string;
  companyName?: string;
  billingAddress: string;
  gstin?: string;
  invoiceDate: string;
  dueDate: string;
  lineItems: TaxInvoiceLineItem[];
  subtotal: number;
  cgstRate: number; // 9%
  cgstAmount: number;
  sgstRate: number; // 9%
  sgstAmount: number;
  totalAmount: number;
  advanceAdjusted: number;
  netPayable: number;
  status: 'Draft' | 'Issued' | 'Settled' | 'Void';
  generatedBy: string;
  settledAt?: string;
  printCount?: number;
  firstPrintedAt?: string;
  lastPrintedAt?: string;
  lastPrintedBy?: string;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
}

export interface CashierTallyEntry {
  id: string;
  unitCode?: string;
  tallyNo: string;
  cashierName: string;
  date: string;
  shift: 'Morning' | 'Evening' | 'Full Day' | string;
  counterNo: string;
  totalCash: number;
  totalCards: number;
  totalUPI: number;
  totalBank: number;
  totalBTC: number;
  totalCollection: number;
  receiptCount: number;
  reconciled: boolean;
  notes?: string;
  timestamp: string;
}

export interface SettlementModeMaster {
  id: string;
  name: SettlementMode;
  glCode: string;
  chargePercentage?: number;
  isActive: boolean;
  notes?: string;
}

export interface CashierInvoiceSeriesMaster {
  id: string;
  seriesPrefix: string;
  currentSequence: number;
  financialYear: string;
  cashierCounter: string;
  isActive: boolean;
  notes?: string;
}

export interface ProformaInvoiceSettings {
  seriesPrefix: string;
  defaultPaymentTerms: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branch: string;
  upiVpa: string;
  legalClauses: string;
  validityDays: number;
}

export type NightAuditExecutionMode = 'AUTO_MIDNIGHT' | 'AUTO_CATCHUP' | 'MANUAL';

export interface PendingAuditInvoiceItem {
  enquiryId: string;
  refNo: string;
  guestName: string;
  hallName: string;
  estimatedTotal: number;
}

export interface MidnightRolloverEvent {
  id: string;
  sealedDates: string[];
  newBusinessDate: string;
  unitsRolledCount: number;
  totalPendingInvoicesFlagged: number;
  mode: 'AUTO_MIDNIGHT' | 'AUTO_CATCHUP';
  occurredAt: string;
}

export interface NightAuditRecord {
  id: string;
  unitCode?: string;
  date: string; // YYYY-MM-DD
  auditedAt: string;
  auditedBy: string;
  auditedByName: string;
  executionMode?: NightAuditExecutionMode;
  totalCollections: number;
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  bankTotal: number;
  btcTotal: number;
  eventsCount: number;
  receiptsCount: number;
  pendingInvoiceCount?: number;
  pendingInvoiceItems?: PendingAuditInvoiceItem[];
  generatedNextBusinessDate?: string;
  notes?: string;
}

// ─── Comprehensive Editable Masters (Per Hotel Unit) ──────────────────────────

export interface SessionSlotMaster {
  id: string;
  label: string; // e.g. '07:00-12:00'
  displayName: string; // e.g. 'Morning Conference & Breakfast'
  startTime: string; // '07:00'
  endTime: string; // '12:00'
  isActive: boolean;
}

export interface SessionSlotsMasterConfig {
  slots: SessionSlotMaster[];
  defaultSessionSlot: string;
  nonOperationalStartHour: number; // e.g. 1 (01:00)
  nonOperationalEndHour: number; // e.g. 3 (03:00)
  sameDayLeadMinutes: number; // e.g. 10
}

export interface MenuCategoryMaster {
  id: string;
  name: string;
  defaultRatePerPlate: number;
  defaultHallRentOnly?: number;
  isHallRentOnly: boolean;
  isActive: boolean;
}

export interface SeatingStyleMaster {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
}

export interface SimpleMasterOption {
  id: string;
  label: string;
  description?: string;
  ownerDepartment?: string;
  defaultTaxTreatment?: 'Standard GST' | 'Exempt' | 'Complimentary';
  billingBehavior?: 'Per-Plate F&B + Optional Hall Rent' | 'Flat Hall Rental Only' | 'Hybrid Package';
  sacCode?: string;
  defaultChargeBasis?: 'Hall Rent Only' | 'Complimentary';
  operationalNote?: string;
  isActive: boolean;
}

export interface DropdownClassificationsMasterConfig {
  menuCategories: MenuCategoryMaster[];
  seatingStyles: SeatingStyleMaster[];
  secondaryPurposes: SimpleMasterOption[];
  retractionReasons: SimpleMasterOption[];
  cashierShifts: SimpleMasterOption[];
  cashierCounters: SimpleMasterOption[];
  inclusionCategories: SimpleMasterOption[];
  eventCategories: SimpleMasterOption[];
  rateBillingTypes: SimpleMasterOption[];
}

export interface TaxSlabMaster {
  id: string;
  label: string; // e.g. 'GST 18% Standard'
  ratePercent: number;
  sacCode: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface BillingTariffRulesMasterConfig {
  defaultTaxPercent: number;
  taxMinPercent: number;
  taxMaxPercent: number;
  taxSlabs: TaxSlabMaster[];
  isAllInclusiveDefault: boolean;
  hallRentalSplitPercent: number; // e.g. 40
  cateringSplitPercent: number; // e.g. 60
  defaultHallSacCode: string; // e.g. '997212'
  defaultCateringSacCode: string; // e.g. '996331'
  defaultIncidentalRate: number; // e.g. 1500
  expPaxBufferPercent: number; // e.g. 10
  depositPresetsPercent: number[]; // e.g. [30, 50]
  beoFreezeHoursPrior: number; // e.g. 48
  tentativeHoldWarningDays: number; // e.g. 3
  followUpIntervalDays: number; // e.g. 2
  overdueFollowUpCutoffDays: number; // e.g. 2
  requirePinForDiscounts: boolean;
  whatsappFollowUpSignature: string;
}

export interface BeoPresetsMasterConfig {
  defaultHallAccessTime: string;
  defaultAcPreCoolTime: string;
  defaultStageDimensions: string;
  defaultTableClothColor: string;
  tableClothColorOptions: string[];
  spicinessLevels: string[];
  djMusicOptions: string[];
  defaultCordlessMicsCount: number;
  defaultCollarMicsCount: number;
  defaultProjectorScreensCount: number;
  defaultPodiumRequired: boolean;
  defaultRegistrationDesk: boolean;
  defaultLaptopAudioPatch: boolean;
  liveCounterSuggestions: string[];
  dietaryTagSuggestions: string[];
  defaultBanquetManagerSign: string;
  defaultExecutiveChefSign: string;
  defaultBeverageManagerSign: string;
  defaultEngineeringAvSign: string;
  beoFooterDisclaimer: string;
}

export interface MuhurthamMasterDay {
  id: string;
  date: string; // YYYY-MM-DD
  tamilMonth: string;
  nakshatra: string;
  thithi: string;
  auspiciousTiming: string;
  peakYieldLevel: 'Very High (Premium)' | 'High' | 'Normal';
  recommendedMinPax: number;
  notes: string;
  isActive: boolean;
}

export interface CostCenterMaster {
  id: string;
  code: string;
  name: string;
  glPrefix: string;
  sacCode: string;
  isActive: boolean;
}

export interface DesignationRatioMaster {
  id: string;
  designation: string;
  department: string;
  guestsPerStaffRatio: number;
  standardShiftHours: number;
  isActive: boolean;
}

export interface StoreParItemMaster {
  id: string;
  itemName: string;
  department: string;
  unitOfMeasure: string;
  parLevelPer100Pax: number;
  isActive: boolean;
}

export interface ChecklistMasterItem {
  id: string;
  taskName: string;
  category: 'HVAC & Cooling' | 'AV & Sound' | 'Power & Backup' | 'Fire & Safety' | string;
  leadMinutesBeforeEvent: number;
  isMandatory: boolean;
  isActive: boolean;
}

export interface ErpMastersConfig {
  vendorCategories: SimpleMasterOption[];
  vendorGatePassHoursPrior: number;
  financeCostCenters: CostCenterMaster[];
  creditAgingBuckets: string[];
  hrmDesignations: DesignationRatioMaster[];
  materialDepartments: SimpleMasterOption[];
  materialParItems: StoreParItemMaster[];
  engineeringChecklistItems: ChecklistMasterItem[];
  housekeepingChecklistItems?: ChecklistMasterItem[];
}

export type SheetTabName =
  | 'MonthlyRegistry'
  | 'Enquiries'
  | 'PaymentReceipts'
  | 'TaxInvoices'
  | 'CashierTallies'
  | 'NightAudit'
  | 'AuditLogs'
  | 'InternalChat'
  | 'Venues'
  | 'MenuMasters'
  | 'OperationalMasters'
  | 'CommercialMasters'
  | 'UnitStaff';

export interface MonthlySheetEntry {
  yearMonth: string; // Format: YYYY-MM
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  createdAt: string;
  createdBy: string;
  status: 'Active' | 'Archived';
  carriedForwardEnquiries?: number;
}

export type PropertyStorageMode = 'GOOGLE_SHEET_TRIAL' | 'FIREBASE_PRIMARY';

export interface PropertySheetConfig {
  unitCode: string;
  storageMode?: PropertyStorageMode;
  trialStartDate?: string; // Format: YYYY-MM-DD
  yearlySheetName?: string; // Format: <Property Name> DD.MM.YYYY
  sheetYearStartDate?: string; // Format: YYYY-MM-DD
  firebaseReminderDismissedAt?: string;
  migratedToFirebaseAt?: string;
  backupSyncEnabled?: boolean;
  localRevision?: number;
  lastSyncedRevision?: number;
  lastModifiedAt?: string;
  activeYearMonth: string; // Legacy compatibility (YYYY-MM)
  activeSpreadsheetId: string;
  activeSpreadsheetUrl: string;
  activeSpreadsheetTitle: string;
  autoRolloverOnFirst: boolean;
  assignedBy: string;
  assignedAt: string;
  lastSyncedAt?: string;
  lastPulledAt?: string;
  monthlyArchive: MonthlySheetEntry[];
}

export interface TrialStatusEvaluation {
  trialStartDate: string; // YYYY-MM-DD
  daysElapsed: number;
  daysRemaining: number;
  isTrialComplete: boolean;
  firebaseReminderDue: boolean;
  yearlySheetName: string;
  sheetExpiresOn: string; // YYYY-MM-DD
  isYearExpired: boolean;
  message: string;
}

export interface StorageBridgeStatus {
  configured: boolean;
  source: 'env' | 'runtime' | 'unconfigured';
  syncIntervalMs: number;
  maskedUrl?: string;
  lastHealthCheckAt?: string | null;
  lastHealthOk?: boolean;
}

export interface MonthlyRolloverEvaluation {
  status: 'NOT_ASSIGNED' | 'CURRENT' | 'PRE_ROLLOVER_WINDOW' | 'ROLLOVER_DUE';
  currentYearMonth: string;
  activeYearMonth?: string;
  targetYearMonth: string;
  daysUntilFirst: number;
  message: string;
}

// ─── Structured Venue Brochure & Showcase Kit Master ─────────────────────────

export interface BrochureImageItem {
  id: string;
  url: string;
  caption: string;
  isCover?: boolean;
}

export type BrochureLinkKind = 'maps' | 'tour' | 'floorplan' | 'website' | 'menu' | 'other';

export interface BrochureLinkItem {
  id: string;
  label: string;
  url: string;
  kind: BrochureLinkKind;
}

export interface BrochureSection {
  id: string;
  header: string; // Section kicker / category header e.g. "THE VENUE"
  heading: string; // Main section heading e.g. "Grand Showcase Ballroom"
  bodyText: string; // Editorial overview / highlights
  highlights?: string[];
  images: BrochureImageItem[];
  links: BrochureLinkItem[];
  isActive: boolean;
  order: number;
}

export interface VenueBrochureMasterConfig {
  propertyDefaultSections: BrochureSection[];
  hallSections: Record<string, BrochureSection[]>;
  defaultSiteVisitInvite: string;
  defaultIncludeIndicativeBallpark: boolean;
  whatsappIntroTemplate: string;
  emailSubjectTemplate: string;
}

export interface SiteVisitContactPerson {
  userId?: string;
  name: string;
  designation?: string;
  phone?: string;
  email?: string;
}

export interface EnquiryShowcaseOptions {
  includeIndicativeBallpark?: boolean;
  siteVisitScheduledAt?: string;
  siteVisitDate?: string;
  siteVisitTime?: string;
  siteVisitContact?: SiteVisitContactPerson;
  lastSharedAt?: string;
  lastSharedChannel?: 'WhatsApp' | 'Email' | 'PDF';
}

export interface ProformaRevisionSessionLine {
  id: string;
  sessionName: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  hallName: string;
  menuCategory: string;
  billingMode: 'Per Plate' | 'Flat';
  paxCount: number;
  publishedRate: number;
  discountPercent: number;
  discountAmount: number;
  negotiatedRate: number;
  netSubtotal: number;
  taxRatePercent: number;
  taxAmount: number;
}

export interface ProformaRevisionSnapshot {
  version: number;
  proformaNo: string;
  issuedAt: string;
  issuedBy: string;
  channel?: 'WhatsApp' | 'Email' | 'PDF' | 'Portal';
  revisionReason?: string;
  fingerprint: string;
  deltaFromPrevious?: number;
  gPax: number;
  hallName: string;
  eventDate: string;
  session: string;
  rateBillingType: RateBillingType;
  menuLabel: string;
  netRate: number;
  baseSubtotal: number;
  additionalHallsSubtotal: number;
  additionalSessionsSubtotal: number;
  inclusionsSubtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  finalBillValue: number;
  additionalSessionsSummary: ProformaRevisionSessionLine[];
}

export type CommunicationLogKind =
  | 'CALL'
  | 'WALK_IN'
  | 'SITE_VISIT'
  | 'SHOWCASE_SHARED'
  | 'PROFORMA_SENT'
  | 'PROFORMA_REVISED'
  | 'NOTE';

export interface CommunicationLogEntry {
  id: string;
  kind: CommunicationLogKind;
  channel?: 'WhatsApp' | 'Email' | 'PDF' | 'Phone Call' | 'Site Visit' | 'In-Person';
  title: string;
  summary: string;
  timestamp: string;
  actorName: string;
  proformaVersion?: number;
  deltaAmount?: number;
  mediaSnapshot?: {
    images: BrochureImageItem[];
    links: BrochureLinkItem[];
  };
}

// ============================================================================
// SuperAdmin Property Licensing, Per-Module Access, Invoice Ledger & Internal Audits
// ============================================================================

export type LicensedWorkspaceModuleKey =
  | 'analytics'
  | 'availability'
  | 'reports'
  | 'engineering'
  | 'housekeeping'
  | 'hrm'
  | 'finance';

export type LicenseAccessStatus =
  | 'perpetual'
  | 'active'
  | 'warning_72h'
  | 'grace_period'
  | 'locked';

export interface ModuleUsageLicense {
  enabled: boolean;
  mode: 'inherit' | 'custom';
  expiresAt?: string; // ISO timestamp when mode === 'custom'
  graceHours?: number; // Default 48h, extensible by SuperAdmin
  manualLock?: boolean;
}

export type PropertyBillingPaymentMode =
  | 'UPI'
  | 'NEFT/RTGS'
  | 'Bank Transfer'
  | 'Card'
  | 'Cheque'
  | 'Cash';

export type PropertyBillingInvoiceStatus = 'Paid' | 'Partial' | 'Pending' | 'Overdue';

export interface PropertyBillingInvoice {
  id: string;
  invoiceNo: string;
  billingPeriodLabel: string;
  modulesCovered: LicensedWorkspaceModuleKey[];
  invoiceDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  amountInvoiced: number;
  amountPaid: number;
  paymentDate?: string; // YYYY-MM-DD
  paymentMode?: PropertyBillingPaymentMode;
  transactionRef?: string;
  status: PropertyBillingInvoiceStatus;
  remarks?: string;
  createdBy: string;
  updatedAt: string;
}

/**
 * STRICTLY SUPERADMIN-ONLY: Never exposed to Property Admins or Tiers 2–5.
 */
export interface PropertyInternalAuditNote {
  id: string;
  auditDate: string; // YYYY-MM-DD
  notes: string;
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GraceExtensionLogEntry {
  id: string;
  hoursAdded: number;
  reason?: string;
  extendedBy: string;
  extendedAt: string;
}

export interface PropertySubscriptionRecord {
  unitCode: string;
  isPerpetual?: boolean;
  startDate: string; // ISO timestamp
  expiresAt: string; // ISO timestamp
  graceHours: number; // Default 48 hours; extensible by SuperAdmin
  graceExtensionHistory: GraceExtensionLogEntry[];
  manualLock: boolean;
  manualLockReason?: string;
  lastReopenedAt?: string;
  lastReopenedBy?: string;
  modules: Record<LicensedWorkspaceModuleKey, ModuleUsageLicense>;
  invoices: PropertyBillingInvoice[];
  internalAudits: PropertyInternalAuditNote[];
  updatedAt: string;
}
