export type UserRole = "USER" | "ADMIN";
export type SurfaceType = "THAM_PVC" | "SAN_GO" | "TIEU_CHUAN";
export type CourtStatus = "ACTIVE" | "MAINTENANCE";
export type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  avatar?: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthPayload extends AuthTokens {
  user: User;
}

export interface Facility {
  _id: string;
  name: string;
  slug: string;
  district: string;
  address: string;
  description: string;
  openTime: string;
  closeTime: string;
  amenities: string[];
  coverImage: string;
  isActive: boolean;
}

export interface Court {
  _id: string;
  name: string;
  slug: string;
  facilityId: string | Facility;
  surfaceType: SurfaceType;
  pricePerHour: number;
  peakPricePerHour: number;
  description: string;
  images: string[];
  status: CourtStatus;
  isActive: boolean;
}

/**
 * Snapshot tóm tắt của sân lưu trong Zustand useFavoriteStore.
 * TV2 chỉ cần truyền đối tượng này vào <FavoriteButton court={...} />.
 */
export interface FavoriteCourt {
  _id: string;
  slug: string;
  name: string;
  facilityName: string;
  district: string;
  surfaceType: SurfaceType;
  pricePerHour: number;
  peakPricePerHour: number;
  image?: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  price: number;
  isPeak: boolean;
  status: "available" | "booked" | "past" | "held";
  heldByMe?: boolean;
  holdExpiresAt?: string;
}

export interface BookingQuote {
  durationHours: number;
  breakdown: {
    normalHours: number;
    peakHours: number;
  };
  courtPrice: number;
  discountPercent: number;
  discountAmount: number;
  extrasTotal: number;
  totalPrice: number;
}

export type PaymentStatus = "UNPAID" | "PAID" | "REFUNDED";
export type PaymentMethod = "VIETQR" | "CASH";

export interface Booking {
  _id: string;
  bookingCode: string;
  userId: string | User;
  courtId: string | Court;
  facilityId: string | Facility;
  customerName: string;
  customerPhone: string;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  extras: {
    racketCount: number;
    shuttlecockTubes: number;
    extrasTotal: number;
  };
  courtPrice: number;
  discountAmount: number;
  totalPrice: number;
  status: BookingStatus;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paidAt?: string | null;
  paymentRef?: string;
  note?: string;
  cancelReason?: string;
  createdAt: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  success: false;
  message: string;
  errors?: ApiFieldError[];
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SlotsResponse {
  courtId: string;
  date: string;
  courtStatus: CourtStatus;
  holdEnabled: boolean;
  openTime: string;
  closeTime: string;
  slots: TimeSlot[];
}

export interface BookingHold {
  holdId: string;
  userId: string;
  courtId: string;
  date: string;
  startTime: string;
  endTime: string;
  slots: string[];
  expiresAt: string;
  ttlSeconds: number;
}

export interface CreateSlotHoldPayload {
  courtId: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface ReleaseSlotHoldResponse {
  holdId: string;
  released: boolean;
}

export interface BookingQuotePayload {
  courtId: string;
  startTime: string;
  endTime: string;
  racketCount?: number;
  shuttlecockTubes?: number;
}

export interface CreateBookingPayload {
  courtId: string;
  date: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string;
  racketCount?: number;
  shuttlecockTubes?: number;
  note?: string;
  holdId?: string;
}

export interface MyBookingsQuery {
  status?: BookingStatus;
  page?: number;
  limit?: number;
}

export interface AdminBookingsQuery {
  q?: string;
  status?: BookingStatus;
  date?: string;
  facilityId?: string;
  page?: number;
  limit?: number;
}

export interface UpdateBookingStatusPayload {
  status: BookingStatus;
  cancelReason?: string;
}

export interface TopCourtStat {
  courtId: string;
  courtName: string;
  facilityName: string;
  revenue: number;
  bookingCount: number;
}

export interface DailyRevenueStat {
  date: string;
  revenue: number;
  bookingCount: number;
}

export interface PaymentSummaryStat {
  paidRevenue: number;
  unpaidRevenue: number;
  refundedAmount: number;
  paidCount: number;
  unpaidCount: number;
  refundedCount: number;
}

export interface StatsOverview {
  totalRevenue: number;
  totalBookings: number;
  bookingsByStatus: Record<BookingStatus, number>;
  paymentSummary?: PaymentSummaryStat;
  today: {
    date: string;
    bookedHours: number;
    totalAvailableHours: number;
    occupancyRate: number;
  };
  topCourts: TopCourtStat[];
  revenueLast7Days: DailyRevenueStat[];
}

export interface AiChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AiParsedIntent {
  action:
    | "search"
    | "quote"
    | "book_draft"
    | "my_bookings"
    | "help"
    | "compare"
    | "explain_availability"
    | "faq";
  date: string;
  dateExplicit: boolean;
  startTime: string;
  endTime: string;
  durationHours: number;
  timeExplicit: boolean;
  durationExplicit?: boolean;
  surfaceType: SurfaceType | null;
  amenities?: string[];
  maxPrice: number | null;
  sortByPrice: boolean;
  racketCount: number;
  shuttlecockTubes: number;
  keyword: string;
  relativeShift?: "earlier" | "later" | "cheaper" | null;
}

export interface AiRecommendation {
  courtId: string;
  courtName: string;
  courtSlug: string;
  surfaceType: SurfaceType;
  facilityName: string;
  district: string;
  amenities?: string[];
  openTime?: string;
  closeTime?: string;
  pricePerHour: number;
  peakPricePerHour: number;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  requestedMatched: boolean;
  availableCount: number;
  maxContiguousHours?: number;
  holdEnabled: boolean;
  extras: {
    racketCount: number;
    shuttlecockTubes: number;
  };
  quote: BookingQuote;
}

export interface AiBookingSummary {
  _id: string;
  bookingCode: string;
  courtName: string;
  facilityName: string;
  date: string;
  startTime: string;
  endTime: string;
  totalPrice: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
}

export interface AiAssistantResponse {
  reply: string;
  mode: "llm" | "smart-local" | "guard-blocked";
  blockedReason?: string;
  intent: AiParsedIntent | null;
  recommendations: AiRecommendation[];
  myBookings: AiBookingSummary[];
  quickReplies: string[];
}

export type AiIntentContext = Partial<
  Pick<
    AiParsedIntent,
    | "date"
    | "startTime"
    | "durationHours"
    | "keyword"
    | "surfaceType"
    | "amenities"
    | "maxPrice"
    | "racketCount"
    | "shuttlecockTubes"
  >
>;

export interface AiRecommendationRef {
  courtId: string;
  date?: string;
  startTime?: string;
  endTime?: string;
}

export interface AiChatPayload {
  message: string;
  history?: AiChatTurn[];
  context?: {
    courtId?: string;
    date?: string;
    lastIntent?: AiIntentContext;
    lastRecommendations?: AiRecommendationRef[];
  };
}
