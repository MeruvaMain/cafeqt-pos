# cafeqt-pos – CafeQT Bán hàng

Trang BÁN HÀNG cho nhân viên chi nhánh: order, thanh toán, nguyên liệu (đặt / nhận / kiểm kê / báo hủy), thống kê, chốt ca.

Hệ thống CafeQT gồm **2 project dùng chung 1 database Supabase**:

| Project | Dành cho | Ghi chú |
|---|---|---|
| `cafeqt-pos` | Nhân viên chi nhánh | Vào thẳng, không cần mật khẩu (đăng nhập ẩn danh của Supabase) |
| `cafeqt-admin` | Chủ chuỗi | Cần tài khoản admin. Chứa thư mục `supabase/` (SQL tạo database) |

## Bảo mật
- Code không chứa mật khẩu hay khóa bí mật. Chỉ dùng **anon / publishable key** (được thiết kế để công khai).
- Quyền thật do **Row Level Security** trong database quyết định: nhân viên không xem được giá vốn, thu chi; chỉ admin vào được trang quản trị.
- **Không bao giờ** đưa `service_role key` hay file `.env.local` lên GitHub.

## Database
Dùng chung với project `cafeqt-admin`, file SQL nằm trong thư mục `supabase/` của project đó.
Cần bật Supabase → Authentication → Sign In / Providers → **Allow anonymous sign-ins**.

## Chạy trên máy
```
copy .env.example .env.local    (rồi điền URL + key)
npm install
npm run dev
```

## Chạy trên mạng (GitHub Pages)
Link: `https://<tài-khoản>.github.io/cafeqt-pos/`. Mỗi lần Push lên nhánh `main`, GitHub tự build và cập nhật (tab **Actions**).
Lần đầu: **Settings → Pages → Source: GitHub Actions**, và **Settings → Secrets and variables → Actions** thêm 2 secret
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (giống nhau cho cả 2 repo).


> Code được tạo tự động từ thư mục `demo` (bằng `tach-2-project.mjs`). Sửa ở `demo`, đừng sửa trực tiếp ở đây.
