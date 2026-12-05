# Daily Note — Ứng dụng Ghi Chú & Theo Dõi Công Việc Hằng Ngày

Ứng dụng web quản lý ghi chú, sự kiện và công việc hằng ngày, triển khai trực tiếp trên **Cloudflare Workers (Static Assets)** và lưu trữ dữ liệu trên **Cloudflare D1 (SQLite)**.

## Tính năng chính

- **Nhập thông tin**: Tạo đầu mục công việc, sự kiện hoặc ghi chú kèm ngày tháng, giờ, ghi chú chi tiết và đánh dấu **Ưu tiên**.
- **Danh sách theo dõi**: Kiểm tra tiến độ hằng ngày, đánh dấu hoàn thành, lọc theo ngày, trạng thái, phân loại, tìm kiếm và chỉnh sửa/xóa.
- **Tổng quan tháng (Tab riêng ở Sidebar trái)**: Thống kê tổng số công việc, đã hoàn thành, còn lại, tiến độ tháng và danh sách các đầu mục **Ưu tiên hiển thị màu đỏ in đậm**. Hỗ trợ chọn tháng tiến tới / lùi.
- **Lịch tháng**: Biểu đồ lịch theo tháng với nút **Lùi / Tiến** và bộ chọn tháng/năm; hiển thị trực tiếp các đầu mục trong từng ngày (ưu tiên màu đỏ in đậm) và bảng chi tiết công việc khi bấm vào từng ngày.

## Cấu trúc thư mục

```text
├── migrations/
│   └── 0001_init.sql      # Schema bảng tasks cho Cloudflare D1
├── public/
│   ├── index.html         # Giao diện chính (4 tab + sidebar trái)
│   ├── styles.css         # Giao diện responsive & highlight ưu tiên đỏ đậm
│   └── app.js             # Logic frontend kết nối API Worker & fallback localStorage khi xem thử
├── src/
│   └── worker.js          # Cloudflare Worker API (/api/tasks, /api/tasks/summary) + Static Assets
├── package.json
├── wrangler.toml          # Cấu hình Cloudflare Worker + D1 binding
└── README.md
```

---

## Hướng dẫn đẩy lên GitHub & triển khai lên Cloudflare + D1

### Bước 1: Đẩy code lên GitHub

Tạo một repository mới trên GitHub (ví dụ `daily-note-tracker`), sau đó chạy trong thư mục dự án:

```bash
git init
git add .
git commit -m "Initial commit: Daily note and task tracker with Cloudflare D1"
git branch -M main
git remote add origin https://github.com/<TEN_GITHUB_CUA_BAN>/daily-note-tracker.git
git push -u origin main
```

### Bước 2: Tạo Database Cloudflare D1

Bạn có thể tạo bằng **Cloudflare Dashboard** hoặc **Wrangler CLI**:

**Cách A — Qua Cloudflare Dashboard (Không cần cài Node.js):**
1. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com/) → vào **Storage & Databases** → **D1 SQL Database** → **Create**.
2. Đặt tên database là `daily-notes-db`.
3. Copy **Database ID** vừa tạo và dán vào file `wrangler.toml` thay cho `YOUR_D1_DATABASE_ID` (sau đó commit & push lên GitHub).
4. Trong tab **Console** của `daily-notes-db`, copy nội dung file `migrations/0001_init.sql` và bấm **Execute** để tạo bảng `tasks`.

**Cách B — Qua Wrangler CLI (Nếu máy đã cài Node.js):**
```bash
npm install
npx wrangler login
npx wrangler d1 create daily-notes-db
# Cập nhật database_id vào wrangler.toml
npm run db:migrate:remote
```

### Bước 3: Triển khai từ GitHub lên Cloudflare

1. Trên Cloudflare Dashboard → **Compute (Workers & Pages)** → **Create** → **Workers** → **Import a repository** (Connect to Git).
2. Chọn repository GitHub `daily-note-tracker`.
3. Ở phần cấu hình Build/Deploy:
   - **Build command**: để trống (dự án không cần bước build phức tạp).
   - **Deploy command**: `npx wrangler deploy`
4. Sau khi deploy xong, vào **Settings** của Worker → **Bindings** → kiểm tra hoặc thêm binding D1:
   - **Variable name**: `DB`
   - **D1 database**: `daily-notes-db`
5. Mở URL `*.workers.dev` được cấp để sử dụng ứng dụng với dữ liệu lưu trên Cloudflare D1.
"# daily-note-tracker" 
