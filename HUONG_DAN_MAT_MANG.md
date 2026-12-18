# Báo mất mạng + tự nhận mạng lại + làm mới (F5) nhanh

File mới: `js/netwatch.js` (dùng chung MUSIC, KARAOKE, STUBE, STIVI). Chỉ là js/html nên **tự cập nhật qua GitHub**, không cần cài lại bằng Tizen Studio.
Nhớ đưa lên GitHub: `js/netwatch.js` (mới), `app.html`, `yt/index.html`, `stivi/index.html`, `js/updatebox.js`, `js/ui.js`, `yt/js/app.js`, `stivi/js/app.js`.

## Khi mất mạng
Hộp ĐỎ to giữa màn hình, nói rõ bị gì + đếm thời gian mất mạng, tự kiểm tra lại mỗi 3 giây:
- **TV CHƯA KẾT NỐI WI-FI / DÂY MẠNG** – TV không nối mạng nào.
- **TV VÀO WI-FI NHƯNG KHÔNG THẤY MODEM** – Wi-Fi yếu hoặc modem đang khởi động lại.
- **WI-FI CÓ NHƯNG KHÔNG RA ĐƯỢC INTERNET** – modem mất mạng / nhà mạng sự cố.
- **INTERNET VẪN CÓ NHƯNG KHÔNG VÀO ĐƯỢC YOUTUBE** – chỉ báo ở MUSIC/KARAOKE/STUBE, sau ~20 giây lỗi liên tục.
Mạng chập chờn 1 nhịp thì không báo (phải lỗi 2 lần liên tiếp, trừ khi TV tự báo "không có mạng").
Nút: **THỬ LẠI NGAY** (OK) và **THU NHỎ** (Back, còn dải đỏ mỏng trên cùng).

## Khi có mạng lại (cùng Wi-Fi hoặc đổi Wi-Fi khác)
Hộp XANH "ĐÃ CÓ MẠNG TRỞ LẠI" (ghi rõ đã kết nối lại hay đã chuyển sang Wi-Fi nào), **tự làm mới app sau 5 giây**.
OK = làm mới ngay · Back = giữ nguyên (không làm mới).

## Làm mới (F5) nhanh ở mọi lúc
1. Bấm **Back** → hộp "THOÁT ỨNG DỤNG?" → **LÀM MỚI** (MUSIC, KARAOKE, STUBE).
2. **Cài đặt → Làm mới app (F5)** (MUSIC, KARAOKE, STUBE); STIVI: giữ OK mở menu → **Làm mới app (F5)**.
3. Khi đang hiện hộp mất mạng / có mạng lại: bấm **nút Đỏ** trên remote = làm mới ngay.
4. Bàn phím gắn vào TV / test trên PC: phím **F5**.
Làm mới giữ nguyên chế độ đang dùng và dữ liệu đã lưu (yêu thích, ghim, lịch sử...). Video đang phát sẽ bị ngắt.
Cài đặt còn có **Kiểm tra kết nối mạng** để thử ngay.
