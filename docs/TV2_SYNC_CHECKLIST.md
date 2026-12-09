# Hướng Dẫn Đồng Bộ & Hoàn Thiện Đồ Án Cho TV2 (`han/court-catalog`)

> **Trạng thái `main` hiện tại (`e093571`)**: Đã merge hoàn chỉnh **TV1** (Auth BE/FE + giao diện BooBad) **và TV3** (Booking, SSE Realtime, VietQR Server Action, PDF/CSV, Admin Stats, 56 Vitest tests).  
> **Mục tiêu của TV2**: Kéo `origin/main` mới nhất về nhánh `han/court-catalog`, xử lý 5 file xung đột + các hạng mục đồng bộ bên dưới theo **từng commit nhỏ có ý nghĩa**, test xanh 100% rồi mở Pull Request vào `main`.

---

## Lưu Ý Khẩn Về Tiêu Chí Chấm Điểm INT1334 (DE3 – GitHub History)

> **Cảnh báo quan trọng từ đề cương đồ án cuối kỳ (`DoanCuoiKy_INT1334_LapTrinhWeb.pdf`)**:
> - Quy định bắt buộc: **Mỗi thành viên phải có `≥ 20` commit có ý nghĩa trên GitHub** (không có lịch sử commit bị **trừ 3.0 điểm/SV**).
> - Hiện tại nhánh `han/court-catalog` mới chỉ có **1 commit gộp duy nhất** (`2f0372d`), trong khi TV3 đã có 27 commits và TV1 đang hoàn thiện vượt mốc 20 commits.
> - **Cách khắc phục đúng chuẩn (tuyệt đối KHÔNG tạo commit rỗng/giả mạo)**:
>   1. Chia từng đầu việc đồng bộ, sửa lỗi, loading skeleton, Dark Mode, Cloudinary, Postman, SEO bên dưới thành **các commit nguyên tử riêng biệt** (mỗi commit 1 mục tiêu rõ ràng theo chuẩn Conventional Commits: `fix(tv2): ...`, `feat(tv2): ...`, `style(tv2): ...`, `test(tv2): ...`, `docs(tv2): ...`).
>   2. Khi mở Pull Request vào `main`, **KHÔNG chọn Squash and merge** — hãy chọn **Create a merge commit** sau khi có review comment từ TV1/TV3 để giữ đầy đủ lịch sử commit của bạn trên `main`.

---

## Bước 0: Kéo `main` (đã gồm TV1 + TV3) về nhánh `han/court-catalog`

```bash
git checkout han/court-catalog
git fetch origin
git merge origin/main
```

Git sẽ báo xung đột ở **5 file** (tăng thêm 2 file so với lần trước do TV3 đã merge vào `main`):
1. `backend/src/routes/courtRoutes.js`
2. `frontend/components/booking/BookingWidget.tsx`
3. `frontend/components/courts/FavoriteButton.tsx`
4. `frontend/app/page.tsx`
5. `backend/package-lock.json`

---

## 1. Xử Lý 5 File Xung Đột Git (Bắt Buộc)

### 1.1. `backend/src/routes/courtRoutes.js` *(Gộp TV2 Catalog + TV3 Slots/SSE)*
- **Nguyên nhân**: TV2 bổ sung validation, tìm kiếm/lọc, CRUD và upload ảnh Cloudinary; TV3 bổ sung 2 endpoint xem khung giờ & SSE realtime.
- **Cách xử lý**:
  1. Giữ **toàn bộ middleware, validation, CRUD và route upload ảnh của TV2**.
  2. Giữ nguyên **2 route của TV3** (import thêm `optionalAuthenticate` từ `../middlewares/optionalAuth` và `validateSlotsQuery`, `validateSlotStreamQuery` từ `../validators/bookingValidator`):
     ```js
     router.get(
       "/:courtId/slots",
       optionalAuthenticate,
       validateSlotsQuery,
       bookingController.getAvailableSlots
     );
     router.get(
       "/:courtId/slots/stream",
       validateSlotStreamQuery,
       bookingController.streamCourtSlots
     );
     ```
  3. **Bắt buộc đặt 2 route `/:courtId/slots` và `/:courtId/slots/stream` TRƯỚC `router.get("/:slug", ...)`** để Express không bắt nhầm đường dẫn slots thành `:slug`.

### 1.2. `frontend/components/booking/BookingWidget.tsx` *(Giữ 100% bản TV3)*
- **Tin vui**: Props mà TV2 đang truyền trong `frontend/app/courts/[slug]/page.tsx` (`courtId`, `courtName`, `pricePerHour`, `peakPricePerHour`, `openTime`, `closeTime`, `status`) **khớp 100%** với `BookingWidgetProps` thật của TV3!
- **Cách xử lý**: Chấp nhận toàn bộ phiên bản từ `origin/main` (TV3) để trang chi tiết sân có ngay đặt lịch thật + giữ chỗ 5 phút + SSE realtime + VietQR:
  ```bash
  git checkout --theirs frontend/components/booking/BookingWidget.tsx
  ```

### 1.3. `frontend/components/courts/FavoriteButton.tsx` *(Giữ bản TV1 + cập nhật 2 chỗ gọi)*
- **Nguyên nhân**: `useFavoriteStore` trên `main` lưu `favorites: FavoriteCourt[]` (không còn `favoriteIds: string[]`).
- **Cách xử lý**:
  1. Giữ phiên bản `main`:
     ```bash
     git checkout --theirs frontend/components/courts/FavoriteButton.tsx
     ```
  2. Cập nhật **2 chỗ gọi `<FavoriteButton />`** của TV2:
     - **`frontend/components/courts/CourtCard.tsx`**:
       ```tsx
       <FavoriteButton
         court={{
           _id: court._id,
           slug: court.slug,
           name: court.name,
           facilityName: facility.name,
           district: facility.district,
           surfaceType: court.surfaceType,
           pricePerHour: court.pricePerHour,
           peakPricePerHour: court.peakPricePerHour,
           image: court.images[0] || facility.coverImage || "",
         }}
       />
       ```
     - **`frontend/app/courts/[slug]/page.tsx`**:
       ```tsx
       <FavoriteButton
         showLabel
         court={{
           _id: court._id,
           slug: court.slug,
           name: court.name,
           facilityName: facility.name,
           district: facility.district,
           surfaceType: court.surfaceType,
           pricePerHour: court.pricePerHour,
           peakPricePerHour: court.peakPricePerHour,
           image: photos[0] || "",
         }}
       />
       ```

### 1.4. `frontend/app/page.tsx` *(Giữ Hero BooBad + Ghép Sân Nổi Bật thật)*
- Giữ phần **Hero Minimalism 2 cột của BooBad** (`boobad-hero-gradient`, `<HeroQuickSearch />`, cảnh báo `?error=forbidden`) từ `main`.
- Ghép phần fetch **Sân / Cụm sân nổi bật từ Backend (`getCourts()` / `getFacilities()`)** của TV2 vào ngay bên dưới Hero, giữ tông xanh lá tươi → pastel + hỗ trợ `dark:*`.

### 1.5. `backend/package.json` & `backend/package-lock.json`
- Giữ toàn bộ dependencies & scripts từ `main` (`express@^5.1.0`, `express-rate-limit@^7.5.0`, `ioredis`, `vitest`, `npm run verify`, `npm run test:auth`), đồng thời **giữ nâng cấp `"multer": "^2.5.0"` của TV2** (vá lỗ hổng bảo mật Multer 1.x).
- Tạo lại lockfile sạch (không sửa tay):
  ```bash
  cd backend && npm install
  ```

---

## 2. Đồng Bộ Runtime, Swagger & Giao Diện **BooBad** (Nên tách thành các commit riêng)

1. **Sửa `backend/src/seed.js` (`fix(tv2): update seed script to use named connectDB export`)**:
   - Đổi `const connectDB = require("./config/db");` → `const { connectDB, disconnectDB } = require("./config/db");` và gọi `await disconnectDB();` trong `finally`.
2. **Hợp nhất `backend/src/swagger/swagger.js` (`docs(tv2): register catalogWrites.yaml in swagger spec`)**:
   - Giữ toàn bộ `swagger.js` trên `main` và thêm `"./src/swagger/catalogWrites.yaml"` vào mảng `apis`:
     ```js
     apis: ["./src/routes/*.js", "./src/swagger/catalogWrites.yaml"],
     ```
3. **Đổi toàn bộ chữ `ShuttleBook` → `BooBad` (`fix(tv2): rebrand court catalog metadata to BooBad`)**:
   - `frontend/app/courts/page.tsx` (metadata description)
   - `frontend/app/courts/[slug]/page.tsx` (metadata description & `siteName: "BooBad"`)
4. **Đồng bộ Dark Mode & bảng màu xanh lá pastel (`style(tv2): align catalog and admin pages with BooBad dark mode`)**:
   - Bỏ nền cứng `bg-[#f7f9f6] text-slate-950` ở wrapper ngoài cùng của `/courts`, `/courts/[slug]`, `/admin/facilities`, `/admin/courts`.
   - Bổ sung `dark:*` (`border-green-100 dark:border-green-950`, `bg-white dark:bg-[#0f1c15]`, màu nhấn `green-600/500`) cho `CourtCard`, `CourtFilters`, `CourtGallery`, `FacilityEditor`, `CourtEditor`.
5. **Bổ sung App Router Loading Boundaries cho tiêu chí FE2 (`feat(tv2): add loading skeletons for /courts and /courts/[slug]`)**:
   - Tạo `frontend/app/courts/loading.tsx` (skeleton lưới thẻ sân + bộ lọc).
   - Tạo `frontend/app/courts/[slug]/loading.tsx` (skeleton gallery ảnh + khung đặt lịch).
6. **Gỡ nhãn `(TV2)` ở sidebar Admin (`refactor(tv2): remove TV2 placeholder labels in admin sidebar`)**:
   - Khi `/admin/facilities` và `/admin/courts` đã chạy thật, cập nhật nhãn ở `frontend/app/admin/layout.tsx` bỏ hậu tố `(TV2)`.
7. **Kiểm tra Upload Ảnh Cloudinary & Postman (`test(tv2): verify Cloudinary upload and Postman collection`)**:
   - Test thực tế `POST /api/courts/:id/images` với tài khoản Cloudinary của nhóm.
   - Chạy lại `postman/tv2-catalog.postman_collection.json` đảm bảo pass 100%.

---

## 3. Checklist Kiểm Thử Bắt Buộc Trước Khi Tạo Pull Request Vào `main`

```bash
# 1. Backend: toàn bộ kiểm tra TV1 + TV2 + TV3
cd backend
npm install
npm run verify      # typecheck + eslint + 56 vitest tests
npm run test:auth   # 3 test suites Auth của TV1
npm run seed        # kiểm tra seed không lỗi trên MongoDB Atlas

# 2. Frontend: TypeScript + ESLint + Production Build
cd ../frontend
npm install
npx tsc --noEmit
npm run lint
npm run build
```

- [ ] `backend`: `npm run verify` (56/56 PASS), `npm run test:auth` (3/3 PASS), `npm run seed` PASS.
- [ ] `http://localhost:5000/api-docs` hiển thị đủ **Auth**, **Facilities**, **Courts**, **Bookings**, **Stats**.
- [ ] `frontend`: `tsc`, `eslint` (0 lỗi), `next build` PASS.
- [ ] Mở `/courts` (SSR), bấm vào chi tiết `/courts/[slug]` (ISR) thấy **BookingWidget thật của TV3** hiển thị khung giờ trống & nút tim lưu sang `/favorites`.
- [ ] Push lên nhánh `han/court-catalog` và tạo Pull Request vào `main` (có review từ TV1/TV3, **Merge thường — không squash**).
