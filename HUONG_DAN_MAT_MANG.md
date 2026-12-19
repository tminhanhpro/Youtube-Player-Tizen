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

## v53 – Mất mạng vẫn hát hết bài (tải sẵn phần chưa phát)
File mới: `js/offcache.js`. Nhớ đưa lên GitHub: `js/offcache.js` (mới), `js/netwatch.js`, `js/player.js`, `js/controller.js`, `js/updatebox.js`, `yt/js/play.js`, `app.html`, `yt/index.html`.
- Bài đang phát (MUSIC, KARAOKE, STUBE) được **tải trọn vào bộ nhớ TV ở chế độ nền** ngay khi bắt đầu hát (file tạm trong thư mục YoutubePlayer, tự xoá khi đổi bài / dừng / mở app lần sau). Chỉ giữ 1 bài.
- Mất mạng giữa bài: nếu đã tải xong thì app **tự chuyển sang bản đã tải và hát tiếp đúng chỗ đang dở** (không nhảy sang IFrame, không bỏ bài). Chưa tải xong thì chờ, có mạng lại tải/phát tiếp.
- Đang hát mà mất mạng: chỉ hiện **dải đỏ mỏng trên cùng** (kèm ghi "bài này đã tải sẵn, vẫn hát hết bài"), không che màn hình.
- Còn ≤ 25 giây hết bài mà vẫn chưa có mạng: hiện hộp cam **"SẮP HẾT BÀI — TV ĐANG MẤT MẠNG, bài kế tiếp sẽ tự phát ngay khi có mạng lại"**.
- Hết bài mà chưa có mạng: app **đứng chờ**, không bỏ qua bài trong hàng đợi; có mạng lại thì tự phát tiếp bình thường.
- Có mạng lại khi đang hát / đang chờ: hiện hộp xanh nhỏ "ĐÃ CÓ MẠNG TRỞ LẠI", **không tự làm mới (F5)** nữa. Chỉ khi app đang rảnh mới tự làm mới như cũ.
- Giới hạn: không tải trước được luồng HLS, chế độ YouTube nhúng (IFrame), video dài trên ~400 MB (ví dụ liên khúc vài tiếng). Những bài đó mất mạng thì chờ có mạng rồi phát tiếp từ chỗ cũ.
- Hộp "THOÁT ỨNG DỤNG?" và hộp mất mạng: 3 nút giãn cách rộng hơn, không dính nhau.

- v54: hộp thoát / hộp mất mạng: bỏ hẳn `gap` của flexbox (Chromium 56 trên TV Tizen 5.0 không hỗ trợ) và dùng margin để 3 nút luôn rời nhau.

- v55: STIVI: Back 2 lần mở hộp đỏ "THOÁT ỨNG DỤNG?" với 4 nút: Ở LẠI (chọn sẵn, Back = ở lại) · MUSIC · STUBE · ĐÓNG. Chọn MUSIC / STUBE thì chuyển thẳng chế độ đó (nhớ cho lần mở sau). Nút cách nhau bằng margin như các hộp khác (hộp cập nhật 2 nút cũng dùng chung kiểu này).
  Đưa lên GitHub: `js/updatebox.js`, `stivi/js/app.js`, `stivi/index.html`.

- v56: hộp "THOÁT ỨNG DỤNG?" của MUSIC, KARAOKE và STUBE thêm 2 nút chuyển chế độ: ở MUSIC/KARAOKE là STUBE · STIVI, ở STUBE là MUSIC · STIVI. Thứ tự nút: Ở LẠI · LÀM MỚI · (2 chế độ) · ĐÓNG. Chỉ sửa `js/updatebox.js`.

- v57: sửa hộp thoát ở STUBE hiện sai (STUBE + STIVI): app vỏ nạp cả 3 giao diện qua cùng một địa chỉ nên không đoán chế độ theo địa chỉ được. Nay mỗi giao diện tự ghi `window.YP_MODE` (js/main.js, yt/js/app.js, stivi/js/app.js). Cả 3 chế độ dùng CHUNG một hộp: Ở LẠI · LÀM MỚI · 2 chế độ còn lại · THOÁT (đổi tên từ ĐÓNG). STIVI bấm Back 2 lần mới hiện; MUSIC/STUBE bấm Back ở trang chủ.
  Đưa lên GitHub: `js/updatebox.js`, `js/main.js`, `yt/js/app.js`, `stivi/js/app.js`.

- v58: hộp thoát MỘT kiểu chung cho cả 3 chế độ (js/updatebox.js): logo · "THOÁT HAY ĐỔI CHẾ ĐỘ?" · "Đang ở chế độ: ..." · [Ở LẠI][LÀM MỚI (F5)] · "CHUYỂN SANG CHẾ ĐỘ KHÁC" [2 nút xanh] · [THOÁT APP]. Nút bo tròn như viên thuốc, nút đang chọn màu vàng. Phím ◀ ▶ đổi nút, ▲ ▼ đổi hàng, OK chọn, Back = ở lại. Chỉ sửa `js/updatebox.js`.
