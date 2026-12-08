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
  status: "available" | "booked" | "past";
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
