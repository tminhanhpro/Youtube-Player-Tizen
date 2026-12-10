# Stream Tube TV (Samsung Tizen 5.0+)

Bản chuyển thể web-app của **Stream Tube Desktop 1.0.2** cho TV Samsung (Tizen OS 5.0 trở lên, đời TV 2018+).

## Cài lên TV bằng Tizen Studio
1. Cài **Tizen Studio** + gói *TV Extensions*. Bật TV: *Cài đặt → Hỗ trợ → Chế độ nhà phát triển* → nhập IP máy tính, bật.
2. Tizen Studio: *File → Import → Tizen → Tizen Project* → chọn thư mục `StreamTubeTV`.
3. *Device Manager* → *Remote Device Manager* → thêm TV theo IP.
4. Tạo **Samsung certificate** (Certificate Manager) bằng tài khoản Samsung và thêm DUID của TV.
5. Chuột phải project → *Run As → Tizen Web Application*.

Hoặc dùng dòng lệnh: `tizen build-web` → `tizen package -t wgt -s <profile>` → `tizen install -n StreamTubeTV.wgt -t <TV>`.

## Phím điều khiển
- Mũi tên: di chuyển • OK: chọn • Back: quay lại
- Khi xem: ◀ ▶ tua 10s (giữ = 30s) • OK/Play/Pause • ▲ hiện thanh nút • ▼ mở Thông tin / Video liên quan / Bình luận • CH▲▼ video tiếp/trước
- Phím màu: Đỏ = phụ đề • Xanh lá = tốc độ • Vàng = chất lượng • Xanh dương = thông tin
- Shorts: ▲ ▼ chuyển video

## Phần phát (v1.0.3) – lấy từ youtube-player-final29
- Phát trực tiếp bằng AVPlay (Samsung) hoặc `<video>`; lỗi / bị YouTube chặn 403 thì tự chuyển sang YouTube nhúng (IFrame) qua `player.html` đặt trên https.
- Mặc định dùng `https://relay1-xi.vercel.app/player.html` (như final29). Đổi ở **Cài đặt → Trang phát**. Nên đưa `player.html` (file trong thư mục này) lên Vercel của bạn để có lệnh đổi tốc độ trong chế độ nhúng.
- **Cài đặt → Trình phát video**: Tự động / Video / AVPlay / YouTube nhúng.
- Đã bỏ phụ đề (final29 cũng tắt phụ đề).

## v1.0.4
Danh sách video (trang chủ, tìm kiếm, video liên quan) đi qua relay dựng sẵn `https://relay1-xi.vercel.app/api/yt` vì TV bị YouTube chặn POST trực tiếp (403). Không cần nhập relay.


## v1.0.5 – Dùng chung tài khoản với chế độ MUSIC, KARAOKE
- Chế độ YOUTUBE giờ dùng **cùng tài khoản (profile), cùng Yêu thích / Kênh đăng ký / Lịch sử, cùng mã khôi phục và đồng bộ** với chế độ MUSIC, KARAOKE (giống app Android). Đổi tài khoản hay đồng bộ ở chế độ nào thì chế độ kia thấy ngay.
- Menu trái có nút **Tài khoản** (hiện biểu tượng + tên tài khoản đang dùng): xem mã khôi phục, Đồng bộ ngay, Tuỳ chỉnh mã, Đổi mật khẩu, Sửa tên/biểu tượng, chuyển tài khoản, Tạo tài khoản, Đăng nhập (tên + mật khẩu), Nhập mã khôi phục.
- TV khác đổi mã khôi phục thì TV này tự chuyển theo ở lần đồng bộ kế tiếp và hiện mã mới.
- Lần đầu mở bản này, dữ liệu cũ của chế độ YouTube (yêu thích, đăng ký, lịch sử, xem sau, tìm kiếm) được gộp vào tài khoản đang dùng, không mất gì.
- Lịch sử xem tính như chế độ MUSIC (xem đủ khoảng 20 giây mới tính là đã nghe). “Xem sau” và vị trí xem dở lưu riêng theo từng tài khoản trên TV này (chưa đồng bộ lên đám mây).
- Cần chạy file `supabase_sync.sql` ở thư mục ngoài cùng (1 file dùng chung cho cả 2 chế độ và app Android).


## v1.0.6 – App vỏ tự cập nhật + 3 relay
- Chế độ YOUTUBE chạy qua app vỏ ở thư mục cha (`../index.html`): code (js, css, html) tự cập nhật từ GitHub, mất mạng thì dùng bản trong gói.
- Relay mặc định có 3 máy chủ (`../js/relays.js`): trang phát và `/api/yt` tự đổi sang máy kế tiếp khi một máy hết lượt hoặc lỗi.
- Cài đặt có thêm: Máy chủ relay đang dùng, Kiểm tra cập nhật ngay, Khởi động lại để dùng bản mới, Tự cập nhật từ GitHub.
