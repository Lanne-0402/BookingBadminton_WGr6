# Hướng Dẫn Đồng Bộ & Xử Lý Xung Đột Cho TV2 (`han/court-catalog`)

> **Trạng thái hiện tại**: Nhánh **`feature/Lan-auth` (TV1)** đã được merge vào **`main`** (commit `2b0a828`).
> **Mục tiêu**: TV2 kéo `main` mới nhất về nhánh `han/court-catalog`, xử lý các xung đột Git & điểm đồng bộ dưới đây, chạy kiểm thử sạch rồi mở Pull Request vào `main`.

---

## Bước 0: Kéo `main` mới nhất về nhánh `han/court-catalog`

```bash
git checkout han/court-catalog
git fetch origin
git merge origin/main
```

Khi chạy `git merge origin/main`, Git sẽ báo xung đột ở **3 file**:
1. `backend/package-lock.json`
2. `frontend/components/courts/FavoriteButton.tsx`
3. `frontend/app/page.tsx`

Ngoài 3 file xung đột Git trên, có thêm **4 điểm đồng bộ quan trọng** (Git tự auto-merge nhưng nếu không chỉnh sẽ gây lỗi runtime hoặc lệch thương hiệu **BooBad**). Làm lần lượt từng mục bên dưới là sẽ build xanh 100%.

---

## 1. Phần Bắt Buộc Sửa Để Không Gãy Build / Runtime

### 1.1. `frontend/components/courts/FavoriteButton.tsx` *(Xung đột `add/add` — Bắt buộc)*
- **Nguyên nhân**: `main` (TV1) đã nâng cấp `useFavoriteStore` từ lưu `favoriteIds: string[]` sang lưu snapshot `favorites: FavoriteCourt[]` để trang `/favorites` hiển thị được đầy đủ thông tin sân (tên, cụm sân, quận, giá, ảnh). `FavoriteButton` của TV2 đang dùng `state.favoriteIds` (không còn tồn tại) → sẽ báo lỗi TypeScript khi build.
- **Cách xử lý**:
  1. Giữ nguyên phiên bản **`frontend/components/courts/FavoriteButton.tsx`** từ `main` (nhận prop `court: FavoriteCourt`, `showLabel?: boolean`).
  2. Cập nhật **2 chỗ gọi `<FavoriteButton />`** của TV2:

  **a) Trong `frontend/components/courts/CourtCard.tsx` (dòng 36)**:
  ```tsx
  <div className="absolute top-3 right-3">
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
  </div>
  ```

  **b) Trong `frontend/app/courts/[slug]/page.tsx` (dòng 80)**:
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

---

### 1.2. `backend/package.json` & `backend/package-lock.json` *(Xung đột dependencies — Bắt buộc)*
- **Nguyên nhân**: `main` đã nâng `express` lên `^5.1.0`, thêm `express-rate-limit` (`^7.5.0`) và script `"test"`, còn TV2 nâng `multer` lên `^2.5.0` (rất tốt, cần giữ để vá lỗ hổng Multer 1.x).
- **Cách xử lý**:
  1. Đảm bảo trong `backend/package.json` giữ **đủ cả 3**:
     - `"express": "^5.1.0"`
     - `"express-rate-limit": "^7.5.0"`
     - `"multer": "^2.5.0"`
     - `"test": "node --test src/tests/*.test.js"`
  2. Xóa xung đột ở `backend/package-lock.json` bằng cách chạy lại:
     ```bash
     cd backend
     npm install
     ```

---

### 1.3. `backend/src/seed.js` *(Lỗi runtime ngầm — Bắt buộc kiểm tra)*
- **Nguyên nhân**: `backend/src/config/db.js` trên `main` đã đổi từ default export sang named export `module.exports = { connectDB, disconnectDB }`. File `seed.js` của TV2 đang viết `const connectDB = require("./config/db");` → sẽ crash `TypeError: connectDB is not a function` khi chạy `npm run seed`.
- **Cách xử lý**:
  - Sửa dòng 4 trong `backend/src/seed.js` thành:
    ```js
    const { connectDB, disconnectDB } = require("./config/db");
    ```
  - Và ở khối `finally` dùng `await disconnectDB();` (vẫn giữ nguyên phần `getVietnamTime` và dữ liệu mẫu mà TV2 đã cải tiến).

---

### 1.4. `backend/src/swagger/swagger.js` *(Gộp đủ cả Auth & Catalog — Bắt buộc kiểm tra)*
- **Nguyên nhân**: `main` đã bổ sung các schema `User`, `AuthTokens`, `AuthResponse`, `ValidationErrorResponse` và `BACKEND_URL`; còn TV2 bổ sung `"./src/swagger/catalogWrites.yaml"` vào mảng `apis`.
- **Cách xử lý**: Giữ nguyên toàn bộ `swagger.js` của `main` và đảm bảo dòng cuối `apis` có **cả 2 đường dẫn**:
  ```js
  apis: ["./src/routes/*.js", "./src/swagger/catalogWrites.yaml"],
  ```

---

## 2. Phần Đồng Bộ Giao Diện & Thương Hiệu **BooBad**

Nhóm đã chốt thương hiệu chính thức là **`BooBad`** (không dùng `ShuttleBook`), theo phong cách **Minimalism — màu xanh lá tươi sáng chuyển nhạt sang pastel** (`green-600`/`green-500` → `green-50`/`green-100`, hỗ trợ Dark/Light Mode).

### 2.1. `frontend/app/page.tsx` *(Xung đột trang chủ)*
- **Cách xử lý khuyến nghị (kết hợp điểm mạnh của cả TV1 & TV2)**:
  1. **Giữ phần Hero Minimalism 2 cột của `BooBad`** (từ `main`, gồm `boobad-hero-gradient`, `<HeroQuickSearch />`, thẻ minh họa lịch trống hôm nay và cảnh báo `?error=forbidden`).
  2. **Ghép mục "Cụm sân nổi bật" (fetch dữ liệu thật từ Backend)** của TV2 vào ngay bên dưới Banner Hero.
  3. Giữ 3 thẻ giá trị thực tế (hoặc mục *Cách đặt sân 3 bước*) với tông màu **xanh lá tươi → pastel** (`border-green-100`, `text-green-600`, `boobad-cta-gradient`, hỗ trợ `dark:*`).

### 2.2. Đổi toàn bộ chữ `ShuttleBook` → `BooBad` trong các trang của TV2
Cần cập nhật **3 chỗ** trong Metadata SEO của TV2:
1. `frontend/app/courts/page.tsx` (dòng 12):
   - Đổi `"Tìm sân cầu lông theo khu vực, mặt sân, giá mỗi giờ và tiện ích trên ShuttleBook."` → `"...trên BooBad."`
2. `frontend/app/courts/[slug]/page.tsx` (dòng 28):
   - Đổi `"Xem địa chỉ, giờ mở cửa và tiện ích trên ShuttleBook."` → `"...trên BooBad."`
3. `frontend/app/courts/[slug]/page.tsx` (dòng 41):
   - Đổi `siteName: "ShuttleBook"` → `siteName: "BooBad"`

### 2.3. Đồng bộ màu sắc & Dark Mode *(Khuyến nghị)*
- Các trang mới của TV2 (`/courts`, `/courts/[slug]`, `/admin/facilities`, `/admin/courts`, `CourtCard`, `CourtFilters`) hiện đang dùng tông `emerald-800/900` và nền cứng `bg-[#f7f9f6] text-slate-950`.
- Khuyến nghị cập nhật nhẹ sang bảng màu chung của **BooBad** để giao diện cả website đồng nhất:
  - Màu nhấn chính: `green-600` / `green-500` và nút CTA `.boobad-cta-gradient`.
  - Viền thẻ tối giản: `border-green-100 dark:border-green-950`, nền thẻ `bg-white dark:bg-[#0f1c15]`.
  - Bỏ `bg-[#f7f9f6] text-slate-950` cố định ở wrapper ngoài cùng (để tự ăn nền `body` cho cả Light & Dark Mode).
- *Lưu ý*: `AdminLayout` trên `main` đã có sẵn kiểm tra đăng nhập + phân quyền `ADMIN` 2 lớp (`proxy.ts` + `AdminLayout`), `CatalogAdminGate` của TV2 hoàn toàn tương thích với `useAuthStore` hiện tại nên vẫn chạy bình thường (chỉ cần chỉnh thêm class `dark:*` nếu muốn đẹp ở Dark Mode).

---

## 3. Checklist Kiểm Thử Trước Khi Tạo Pull Request Vào `main`

Sau khi xử lý xong các mục trên, TV2 chạy đủ 4 lệnh sau để xác nhận 100% không lỗi:

```bash
# 1. Backend: cài lại dependencies, chạy test Auth & test Seed
cd backend
npm install
npm test
npm run seed

# 2. Frontend: kiểm tra ESLint & Build Production (Next.js 16 + TypeScript)
cd ../frontend
npm run lint
npm run build
```

- [ ] `npm test` ở `backend/` pass 3/3 (không ảnh hưởng Auth & Express 5).
- [ ] `npm run seed` chạy thành công trên MongoDB Atlas.
- [ ] Mở `http://localhost:5000/api-docs` thấy đủ cả nhóm **Auth**, **Facilities**, **Courts**.
- [ ] `npm run lint` (0 errors) và `npm run build` ở `frontend/` thành công.
- [ ] Test bấm nút trái tim trên `CourtCard` & trang `/courts/[slug]` → mở `/favorites` thấy hiện đúng thẻ sân đã lưu.
- [ ] Push lên nhánh `han/court-catalog` và mở Pull Request vào `main` để TV1 review & merge.
