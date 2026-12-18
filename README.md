# BooBad — Nền Tảng Đặt Lịch Sân Cầu Lông Trực Tuyến

> **Đề tài cuối kỳ INT1334 – Lập Trình Web (Nhóm 6)**
> **Tech Stack**: Next.js 16 (App Router + Server Actions + TypeScript + Tailwind CSS v4) · Node.js 22 + Express 5 · MongoDB Atlas (Mongoose + Transactions) · JWT Access/Refresh Rotation · SSE Realtime · TanStack Query · Zustand · React Hook Form + Zod · Cloudinary · Recharts · Swagger UI · Docker Compose

### Tính Năng Nổi Bật & Công Nghệ Đáp Ứng Yêu Cầu Học Phần
- **Rendering Strategy (3/3)**: **SSR** (`/courts` lọc/tìm kiếm không dấu realtime), **ISR** (`/` & `/courts/[slug]` `revalidate: 300` + `generateMetadata` + `/sitemap.xml`), **SSG** (`/login`, `/register`, `/favorites`, `/profile`).
- **Next.js Server Actions**: Thanh toán VietQR, hủy lịch & duyệt đơn Admin kèm tự động `revalidatePath` (`/my-bookings`, `/admin/bookings`, `/admin/stats`).
- **4 Tính Năng Nâng Cao**:
  1. **Realtime SSE (`text/event-stream`)**: Cập nhật trạng thái khung giờ trống tức thời theo `courtId` giữa nhiều người dùng.
  2. **Upload Ảnh Cloudinary**: Quản trị viên tải nhiều ảnh sân trực tiếp qua Multer v2 (kiểm tra magic bytes) + Cloudinary.
  3. **Thanh Toán Giả Lập VietQR & Chống Trùng Lặp**: Sinh mã QR chuyển khoản, tự hủy đơn `PENDING` quá hạn 15 phút và bảo vệ gửi trùng bằng `Idempotency-Key`.
  4. **Xuất Hóa Đơn PDF (A4) & Báo Cáo CSV**: In phiếu đặt sân A4 và xuất danh sách/thống kê an toàn chống CSV Formula Injection.
- **Kiểm Thử & Bảo Mật**: **79 Vitest tests** (gồm stress test 10 request đặt trùng, Idempotency-Key, Cloudinary upload & Catalog CRUD), 3 Auth tests, **4 Playwright E2E specs**, Rate Limiting, Refresh Token Rotation & Reuse Detection, và xác thực JWT HS256 bằng `jose` trong `frontend/proxy.ts`.

### Đường Dẫn Live Demo
- **Frontend (Vercel)**: https://boobad.vercel.app
- **Backend API (Railway)**: https://bookingbadmintonwgr6-production.up.railway.app (Health Check: https://bookingbadmintonwgr6-production.up.railway.app/api/health)
- **Swagger API Docs**: https://bookingbadmintonwgr6-production.up.railway.app/api-docs

### Sơ Đồ Kiến Trúc Hệ Thống

```mermaid
flowchart LR
    User["Trình duyệt (Mobile / Desktop)"] -->|HTTPS / SSR / ISR / Server Actions| FE["Frontend — Next.js 16 (Vercel)"]
    FE -->|REST API + JWT + SSE| BE["Backend — Express 5 API (Railway)"]
    BE -->|Mongoose + Transactions| DB[("MongoDB Atlas")]
    BE -->|Multer Upload| CDN["Cloudinary CDN"]
```

---

## 1. Cấu Trúc Thư Mục Monorepo

```text
BookingBadminton_WGr6/
├── README.md                        # Bản vẽ kỹ thuật, API Contract & Hướng dẫn cho nhóm
├── .gitignore
├── backend/                         # RESTful API (Node.js + Express + Mongoose)
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── index.js                 # Entry point: kết nối MongoDB & khởi chạy server
│       ├── app.js                   # Express app, CORS, Helmet, Morgan, Swagger, Routes
│       ├── seed.js                  # Script tạo dữ liệu mẫu (npm run seed)
│       ├── config/db.js             # Kết nối MongoDB Atlas
│       ├── models/                  # 5 Mongoose Schemas (User, Facility, Court, Booking, Counter)
│       ├── middlewares/             # auth.js (JWT), rateLimiter.js, idempotency.js, upload.js, errorHandler.js
│       ├── utils/priceHelper.js     # Tính giá giờ thường/cao điểm, giảm giá, phụ kiện
│       ├── swagger/swagger.js       # Cấu hình OpenAPI 3.0 (/api-docs)
│       ├── routes/                  # authRoutes, facilityRoutes, courtRoutes, bookingRoutes, statsRoutes
│       └── controllers/             # Controller tách riêng cho từng thành viên
└── frontend/                        # Web App (Next.js App Router + Tailwind CSS)
    ├── .env.example
    ├── package.json
    ├── app/                         # Các trang Public, Auth, My Bookings, Admin
    ├── components/                  # Layout, Court cards, BookingWidget
    ├── lib/api.ts                   # Axios instance + JWT Interceptor
    ├── providers/QueryProvider.tsx  # TanStack Query + react-hot-toast
    └── store/                       # Zustand stores (Auth, Favorites, Theme)
```

---

## 2. Hướng Dẫn Cài Đặt, Chạy Local & Kiểm Thử

### Bước 1: Clone repo & cấu hình biến môi trường
```bash
git clone https://github.com/Lanne-0402/BookingBadminton_WGr6.git
cd BookingBadminton_WGr6
```

- Tạo `backend/.env` từ `backend/.env.example` và điền `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, thông tin Cloudinary.
- Tạo `frontend/.env.local` từ `frontend/.env.example`. Đặt `JWT_ACCESS_SECRET` trùng với giá trị trong `backend/.env` để `frontend/proxy.ts` xác thực chữ ký JWT bằng `jose` (giữ biến này ở phía server, không dùng tiền tố `NEXT_PUBLIC_`).
- Frontend mặc định gọi `http://localhost:5000/api`. Đổi `NEXT_PUBLIC_API_URL` nếu backend chạy ở địa chỉ khác. Đặt `NEXT_PUBLIC_SITE_URL` thành URL công khai của frontend trước khi build để tạo canonical và URL chia sẻ đúng domain (nếu có `SITE_URL`, giá trị này được ưu tiên).

### Bước 2: Chạy Backend
```bash
cd backend
npm install
npm run seed   # Khởi tạo dữ liệu mẫu (4 cơ sở, 16 sân, 5 đơn đặt, 3 tài khoản)
npm run dev    # http://localhost:5000 | Swagger: http://localhost:5000/api-docs
```

> Chỉ chạy `npm run seed` với database mẫu. Script xóa dữ liệu cũ trong 4 collection trước khi tạo lại dữ liệu mẫu.

**Tài khoản demo sau khi chạy `npm run seed`**:
- **Admin**: `admin@badminton.vn` / `Admin@123`
- **User**: `an.nguyen@ptit.edu.vn` / `User@123`

### Bước 3: Chạy Frontend (mở terminal mới)
```bash
cd frontend
npm install
npm run dev    # http://localhost:3000
```

Trang chủ (`/`) và trang chi tiết sân (`/courts/[slug]`) làm mới dữ liệu sau 5 phút (ISR). Trang `/courts` lấy kết quả mới từ API cho từng truy vấn (SSR), với bộ lọc, sắp xếp và số trang trong URL.

### Cách 2: Chạy nhanh bằng Docker Compose
Đảm bảo đã tạo `backend/.env` (từ `backend/.env.example`) và `frontend/.env.local` (từ `frontend/.env.example`, có `JWT_ACCESS_SECRET` khớp với backend), sau đó chạy tại thư mục gốc:
```bash
docker compose up --build
```
- **Frontend**: `http://localhost:3000`
- **Backend API & Swagger**: `http://localhost:5000/api/health` · `http://localhost:5000/api-docs`

### Chạy Kiểm Thử Tự Động
```bash
# Backend: Typecheck + ESLint + Vitest (79 tests) + Auth tests (3 suites)
cd backend
npm run verify
npm run test:auth

# Frontend: TypeScript + ESLint + Production Build + Playwright E2E
cd ../frontend
npx tsc --noEmit && npm run lint && npm run build
npm run test:e2e
```

---

## 3. Sơ Đồ Quan Hệ Dữ Liệu (ERD)

```mermaid
erDiagram
    User ||--o{ Booking : "dat lich"
    Facility ||--o{ Court : "gom cac san"
    Facility ||--o{ Booking : "thong ke theo co so"
    Court ||--o{ Booking : "duoc dat"

    User {
        ObjectId _id PK
        string name
        string email UK
        string password
        string phone
        string role "USER | ADMIN"
    }

    Facility {
        ObjectId _id PK
        string name UK
        string slug UK
        string district
        string address
        string openTime "05:00"
        string closeTime "23:00"
        string[] amenities
        string coverImage
        boolean isActive
    }

    Court {
        ObjectId _id PK
        ObjectId facilityId FK
        string name
        string slug UK
        string surfaceType "THAM_PVC | SAN_GO | TIEU_CHUAN"
        number pricePerHour
        number peakPricePerHour
        string[] images
        string status "ACTIVE | MAINTENANCE"
        boolean isActive
    }

    Booking {
        ObjectId _id PK
        string bookingCode UK "BDM-20261205-0001"
        ObjectId userId FK
        ObjectId courtId FK
        ObjectId facilityId FK
        string date "YYYY-MM-DD"
        string startTime "HH:00"
        string endTime "HH:00"
        number durationHours
        number courtPrice
        number discountAmount
        number totalPrice
        string status "PENDING | CONFIRMED | COMPLETED | CANCELLED"
    }
```

> **Quy ước thời gian**: `date` lưu chuỗi `"YYYY-MM-DD"`, `startTime`/`endTime` lưu chuỗi `"HH:00"` (bước nhảy 1 tiếng tròn) để so sánh trùng lịch trực tiếp trong MongoDB mà không bị lệch múi giờ UTC.

---

## 4. Phân Công Nhiệm Vụ Nhóm

Mỗi thành viên phụ trách **trọn gói cả Backend + Frontend** của phân hệ mình để code song song, tránh merge conflict và hiểu sâu toàn bộ luồng khi bảo vệ.

| Khu vực | Thành viên 1 (Auth, Layout & DevOps) | Thành viên 2 (Cơ sở, Sân & SEO) | Thành viên 3 (Đặt lịch, Báo giá & Thống kê) |
| :--- | :--- | :--- | :--- |
| **Backend** | `authController.js`, `authRoutes.js`, `middlewares/auth.js`, cấu hình chung & Swagger | `facilityController.js`, `courtController.js`, upload Cloudinary, `seed.js` | `bookingController.js`, `statsController.js`, `priceHelper.js` |
| **Frontend (User)** | `Navbar`, `Footer`, `lib/api.ts`, `store/`, `/login`, `/register`, `/profile`, `/favorites` | `/` (Home SSG/ISR), `/courts` (SSR filter/pagination), `/courts/[slug]` (ISR + Dynamic SEO) | `components/booking/BookingWidget.tsx`, `/my-bookings` (Optimistic Update) |
| **Frontend (Admin)** | `admin/layout.tsx`, bảo vệ route Admin | `/admin/facilities`, `/admin/courts` (CRUD + upload ảnh) | `/admin/bookings` (duyệt đơn), `/admin/stats` (Dashboard thống kê) |
| **Nhánh Git mẫu** | `feature/tv1-auth-api`, `feature/tv1-auth-ui` | `feature/tv2-court-api`, `feature/tv2-court-pages` | `feature/tv3-booking-api`, `feature/tv3-booking-ui` |

---

## 5. Quy Ước Chung API (API Contract)

- **Base URL**: `http://localhost:5000/api`
- **Authorization Header**: `Authorization: Bearer <accessToken>`
- **Xử lý lỗi chuẩn (Express 5 + `AppError`)**: Trong `async` controller, chỉ cần `throw new AppError("Mô tả lỗi", 409)` — không cần bọc `try/catch` lặp lại.
- **Payload `req.user`** *(sau middleware `authenticate`)*:
  ```js
  req.user = { id: "66f1...", email: "an.nguyen@ptit.edu.vn", role: "USER" };
  ```

### Format JSON chuẩn
- **Thành công (1 đối tượng)**: `{ "success": true, "message": "...", "data": { ... } }`
- **Thành công (Danh sách phân trang)**:
  ```json
  {
    "success": true,
    "data": [],
    "pagination": { "page": 1, "limit": 9, "total": 18, "totalPages": 2 }
  }
  ```
- **Lỗi chung (`400`, `401`, `403`, `404`, `409`, `500`)**: `{ "success": false, "message": "Mô tả lỗi" }`
- **Lỗi Validation (`422`)**:
  ```json
  {
    "success": false,
    "message": "Dữ liệu không hợp lệ",
    "errors": [{ "field": "customerPhone", "message": "Số điện thoại VN không hợp lệ" }]
  }
  ```

---

## 6. Danh Sách Endpoints Chi Tiết

### Nhóm A: Xác thực JWT & Tài khoản (`/api/auth`) — *TV1*

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Đăng ký (`name`, `email`, `password`, `phone` bắt buộc chuẩn VN) → `201` (trùng email → `409`, rate-limit) |
| `POST` | `/api/auth/login` | Public | Đăng nhập (`email`, `password`) → trả `{ user, accessToken, refreshToken }` (rate-limit) |
| `POST` | `/api/auth/refresh` | Public | Cấp lại cặp `accessToken` + `refreshToken` mới (Token Rotation + hash SHA-256 trong DB) |
| `POST` | `/api/auth/logout` | User | Xóa `refreshToken` khỏi DB |
| `GET` | `/api/auth/me` | User | Lấy thông tin tài khoản hiện tại |
| `PUT` | `/api/auth/me` | User | Cập nhật `name`, `phone`, `avatar` (whitelist chống Mass Assignment) |
| `PATCH` | `/api/auth/change-password` | User | Đổi mật khẩu (`currentPassword`, `newPassword`) & xoay vòng token mới |

### Nhóm B: Cơ sở & Sân cầu lông (`/api/facilities`, `/api/courts`) — *TV2*

| Method | Endpoint | Quyền | Mô tả & Ràng buộc |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/facilities` | Public | Danh sách cụm sân (lọc `?district=...&q=...`) kèm số lượng sân con |
| `GET` | `/api/facilities/:slug` | Public | Chi tiết cụm sân + danh sách sân trực thuộc |
| `POST` | `/api/facilities` | Admin | Tạo cơ sở mới → `201` (trùng tên/slug → `409`) |
| `PUT` | `/api/facilities/:id` | Admin | Cập nhật thông tin cơ sở |
| `DELETE` | `/api/facilities/:id` | Admin | Ẩn cơ sở. Trả `409` nếu còn sân chưa ẩn, kể cả sân bảo trì |
| `GET` | `/api/courts` | Public | Lọc theo `q`, `facilityId`, `district`, `surfaceType`, `minPrice`, `maxPrice`, `amenities`, `sortBy`, `order`, `page`, `limit` |
| `GET` | `/api/courts/:slug` | Public | Chi tiết sân (populate `facilityId`) |
| `POST` | `/api/courts` | Admin | Thêm sân mới → `201` |
| `PUT` | `/api/courts/:id` | Admin | Cập nhật sân / đổi trạng thái (`ACTIVE` / `MAINTENANCE`) |
| `POST` | `/api/courts/:id/images` | Admin | Upload ảnh sân lên Cloudinary (`multipart/form-data`, field `images`) |
| `DELETE` | `/api/courts/:id` | Admin | Ẩn sân. Trả `409` nếu còn đơn `PENDING` hoặc `CONFIRMED` chưa tới giờ kết thúc |

**Quy ước API đọc cơ sở và sân**

- Mặc định chỉ trả cơ sở và sân có `isActive: true`. Sân thuộc cơ sở đã ẩn cũng bị ẩn. Sân bảo trì vẫn xuất hiện nếu chưa bị ẩn.
- Admin có thể thêm `includeInactive=true` vào cả bốn API đọc để lấy thêm bản ghi đã ẩn. Khi đó `courtCount` đếm cả sân đã ẩn.
- `GET /api/courts` chấp nhận `facility` làm tên tương đương cho `facilityId`. Nếu gửi cả hai, dùng cùng một ID.
- `q` tìm theo một phần tên, không phân biệt hoa thường. `district` dùng đúng giá trị trong dữ liệu cơ sở.
- Danh sách cơ sở trả `data[].courtCount` tính theo số sân công khai. Chi tiết cơ sở trả `data.courts`. Danh sách và chi tiết sân đều trả dữ liệu cơ sở trong `facilityId`.
- `minPrice` và `maxPrice` so sánh với giá giờ thường `pricePerHour`. Để lọc cơ sở có đủ nhiều tiện ích, lặp tham số `amenities`, ví dụ `?amenities=Wifi&amenities=C%C4%83n%20tin`.
- Dùng `sortBy=price|name`, `order=asc|desc`, mặc định `sortBy=name&order=asc&page=1&limit=9`. `limit` nhận từ 1 đến 50. Tham số sai trả `422`, slug không tìm thấy trả `404`.

**Quản lý danh mục và ảnh sân**

- Khi tạo, có thể bỏ `slug` để hệ thống sinh từ tên cơ sở hoặc từ slug cơ sở và tên sân. Đổi tên giữ nguyên slug hiện tại. `PUT` cập nhật các trường gửi lên. `isActive` được cập nhật qua thao tác `DELETE`.
- Thao tác ẩn và chuyển cơ sở của sân kiểm tra đơn `PENDING` và `CONFIRMED` theo giờ Việt Nam. Đơn trong tương lai hoặc chưa tới giờ kết thúc chặn thao tác với `409`. Bản ghi đã ẩn vẫn được giữ để lịch sử đặt sân tham chiếu được.
- Cấu hình `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` ở backend. Gửi từ 1 đến 5 ảnh JPEG, PNG hoặc WebP, mỗi ảnh dưới 5 MiB, bằng trường multipart `images`. API thêm các URL HTTPS vào cuối `data.images` sau khi tải xong cả lô.

#### Chạy Postman Collection của TV2

Collection gồm bốn API đọc, CRUD Admin, upload ảnh và hai ca `409`. Chạy từ đầu để tự lưu ID và slug giữa các request. Collection dùng tên riêng cho mỗi lượt chạy và ẩn sân, cơ sở kiểm thử ở cuối lượt.

1. Chạy `npm run seed` trên database mẫu rồi khởi động backend theo mục Cài đặt. Ca xóa sân dùng đơn `CONFIRMED` của sân `thu-duc-san-01-tham-pvc` trong seed. Nếu đơn mẫu đã qua giờ kết thúc, chạy lại seed trên database mẫu.
2. Đặt `baseUrl` là URL backend kèm `/api`, mặc định `http://127.0.0.1:5000/api`. Điền access token của tài khoản Admin vào giá trị local của `adminToken` hoặc vào environment riêng trong Postman.
3. Cấu hình Cloudinary trên backend trước khi chạy toàn bộ. Trong Postman Desktop, dùng **Import** với [Collection TV2](postman/tv2-catalog.postman_collection.json), đặt thư mục làm việc là thư mục gốc repo hoặc chọn lại [ảnh mẫu](postman/fixtures/court.png) ở trường `images` của request upload, rồi dùng **Run collection** theo thứ tự mặc định. Trường hợp dùng Cloudinary thật, ảnh thử nghiệm vẫn còn trên Cloudinary sau khi sân bị ẩn.

Đăng nhập bằng tài khoản Admin từ seed để lấy access token. Chạy các lệnh sau trong cùng cửa sổ PowerShell, từ thư mục gốc repo. Đổi `$baseUrl` nếu backend chạy ở cổng khác.

```powershell
$baseUrl = 'http://127.0.0.1:5000/api'
$credentials = @{ email = 'admin@badminton.vn'; password = 'Admin@123' } | ConvertTo-Json
$login = Invoke-RestMethod -Uri "$baseUrl/auth/login" -Method Post -ContentType 'application/json' -Body $credentials
$adminToken = $login.data.accessToken
npx --yes newman@6.2.2 run postman/tv2-catalog.postman_collection.json --env-var "baseUrl=$baseUrl" --env-var "adminToken=$adminToken"
```

Newman báo `409` là đạt khi xóa cơ sở còn sân chưa ẩn hoặc xóa sân còn đơn chưa đến giờ kết thúc. Các request cuối kiểm tra Admin vẫn đọc được bản ghi đã ẩn và URL ảnh, còn API công khai trả `404`.

**Kết quả kiểm thử với Cloudinary thật sau khi đồng bộ `main` — 10/12/2026**

- Newman 6.2.2 chạy bộ 18 request trên MongoDB mẫu riêng bằng token lấy từ API đăng nhập Admin. **18/18 kiểm tra đạt**, gồm cả hai trường hợp xóa trả `409`.
- `POST /api/courts/:id/images` trả `200 OK`. URL HTTPS trong `data.images` khớp với URL đọc lại từ trường `images` trong MongoDB.
- Truy cập URL đã lưu trả `200 OK` và `Content-Type: image/png`. Ảnh giải mã được ở kích thước 32 × 32 px và khớp với ảnh mẫu trong Collection.

### Nhóm C: Đặt lịch, Báo giá & Thống kê (`/api/bookings`, `/api/stats`) — *TV3*

| Method | Endpoint | Quyền | Mô tả & Ràng buộc |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/courts/:courtId/slots?date=YYYY-MM-DD` | Public | Trả về danh sách khung giờ (`openTime` → `closeTime`) kèm trạng thái `available` / `booked` / `past` |
| `POST` | `/api/bookings/quote` | Public | Tính báo giá tự động trên Backend (giờ thường/cao điểm, giảm 10% nếu ≥ 2h, cộng thuê vợt/ống cầu) |
| `POST` | `/api/bookings` | User | Tạo đơn đặt → `201`. Kiểm tra sân `ACTIVE`, chặn quá khứ (`400`), **chống trùng giờ (`409`)**, tự tính lại tiền trên server |
| `GET` | `/api/bookings/me` | User | Lịch sử đặt sân của tôi (lọc `?status=...&page=1&limit=10`) |
| `GET` | `/api/bookings/:id` | User/Admin | Chi tiết đơn đặt (User chỉ xem đơn của mình, sai → `403`) |
| `PATCH` | `/api/bookings/:id/cancel` | User | Hủy đơn — **chặn hủy (`409`) nếu đã `COMPLETED`/`CANCELLED` hoặc còn < 2 tiếng trước giờ chơi** |
| `GET` | `/api/admin/bookings` | Admin | Toàn bộ đơn đặt (tìm `?q=BDM-...`, lọc `status`, `date`, `facilityId`, phân trang) |
| `PATCH` | `/api/admin/bookings/:id/status` | Admin | Admin duyệt/chuyển trạng thái (`PENDING → CONFIRMED → COMPLETED / CANCELLED`) |
| `GET` | `/api/stats/overview` | Admin | Doanh thu, số đơn theo trạng thái, tỷ lệ lấp đầy hôm nay, top 5 sân, doanh thu 7 ngày gần nhất |

**Quy tắc tính giá (đã viết sẵn tại `backend/src/utils/priceHelper.js`)**:
- **Giờ cao điểm**: `17:00` – `21:00` tính theo `peakPricePerHour`; giờ khác tính `pricePerHour`.
- **Giảm giá**: Đặt liên tiếp `>= 2` giờ được giảm **10%** tiền sân.
- **Phụ kiện**: Thuê vợt `25.000đ/chiếc`, Ống cầu `220.000đ/ống`.

**Query kiểm tra trùng khung giờ (MongoDB)**:
```js
const conflict = await Booking.findOne({
  courtId,
  date,
  status: { $in: ["PENDING", "CONFIRMED"] },
  startTime: { $lt: endTime },
  endTime: { $gt: startTime },
});
```

---

## 7. Hợp Đồng Ghép UI Giữa Các Thành Viên

1. **TV1 → TV2 (`FavoriteButton`)**: TV2 import `FavoriteButton` từ `@/components/courts/FavoriteButton` và truyền `court` (`FavoriteCourt`) vào thẻ sân hoặc trang chi tiết `/courts/[slug]` — nút tim tự đồng bộ Zustand `useFavoriteStore` và badge trên Navbar.
2. **Bảo vệ route Next.js 16 (`frontend/proxy.ts`)**: TV1 cấu hình `proxy.ts` (thay thế `middleware.ts` từ Next.js 16) xác thực chữ ký HS256 bằng `jose`, chặn tự động `/my-bookings`, `/profile` và `/admin/*`, kết hợp `AdminLayout` và Axios auto-refresh token tại `frontend/lib/api.ts`.
3. **TV2 ↔ TV3 (`BookingWidget`)**: Tại trang chi tiết sân `frontend/app/courts/[slug]/page.tsx` (TV2), nhúng component `<BookingWidget />` (TV3) với bộ props chuẩn tại `frontend/components/booking/BookingWidget.tsx`:

```tsx
export interface BookingWidgetProps {
  courtId: string;
  courtName: string;
  pricePerHour: number;
  peakPricePerHour: number;
  openTime?: string;
  closeTime?: string;
  status?: "ACTIVE" | "MAINTENANCE";
}
```

---

## 8. Quy Trình Làm Việc GitHub

1. **Không commit trực tiếp vào `main`** sau commit khởi tạo ban đầu.
2. Luôn tạo nhánh mới từ `main`:
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feature/tv1-auth-api
   ```
3. Commit message theo chuẩn Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
4. Mở **Pull Request** vào `main` và review chéo giữa các thành viên trước khi Merge (chọn **Create a merge commit**, không squash để giữ lịch sử commit từng thành viên).

---

## 9. Hướng Dẫn Triển Khai Production (MongoDB Atlas + Railway + Vercel)

### 9.1. Database — MongoDB Atlas
1. Tạo Cluster miễn phí (M0 Replica Set) và database `badminton_booking`.
2. Vào **Network Access** → thêm IP `0.0.0.0/0` để dịch vụ Backend trên Railway kết nối được.
3. Chạy `cd backend && npm run seed` một lần với `MONGODB_URI` production để khởi tạo dữ liệu mẫu.

### 9.2. Backend — Railway
1. Tạo **New Project → Deploy from GitHub Repo** (`BookingBadminton_WGr6`).
2. Vào **Settings → Source → Root Directory** đặt thành `backend` (Railway tự nhận `backend/Dockerfile` hoặc `npm start`).
3. Vào **Settings → Deploy → Healthcheck Path** đặt thành `/api/health`.
4. Cấu hình **Variables**:
   - `NODE_ENV=production`
   - `PORT=5000`
   - `BACKEND_URL=https://<ten-service>.up.railway.app`
   - `MONGODB_URI=<chuỗi kết nối Atlas>`
   - `JWT_ACCESS_SECRET=<chuỗi ngẫu nhiên >= 32 ký tự>`
   - `JWT_REFRESH_SECRET=<chuỗi ngẫu nhiên >= 32 ký tự>`
   - `ALLOWED_ORIGINS=https://<ten-app>.vercel.app,http://localhost:3000`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `SLOT_HOLD_ENABLED=true`
   - `ENABLE_BOOKING_TRANSACTION=true`
   - `REDIS_URL` *(tùy chọn — Upstash Redis TLS; để trống hệ thống tự fail-open sang in-memory)*
5. Bật **Public Networking → Generate Domain** (Port `5000`) và kiểm tra `GET https://<ten-service>.up.railway.app/api/health`.

### 9.3. Frontend — Vercel
1. Vào [vercel.com](https://vercel.com) → **Add New Project → Import Git Repository** (`BookingBadminton_WGr6`).
2. Đặt **Root Directory** là `frontend`, Framework Preset: **Next.js**.
3. Cấu hình **Environment Variables**:
   - `NEXT_PUBLIC_API_URL=https://<ten-service>.up.railway.app/api`
   - `NEXT_PUBLIC_SITE_URL=https://<ten-app>.vercel.app`
   - `JWT_ACCESS_SECRET=<trùng chính xác với JWT_ACCESS_SECRET trên Railway>` (để `proxy.ts` xác thực chữ ký JWT bằng `jose`)
4. Nhấn **Deploy** — mỗi lần merge vào `main`, Vercel và Railway tự động triển khai bản mới.
