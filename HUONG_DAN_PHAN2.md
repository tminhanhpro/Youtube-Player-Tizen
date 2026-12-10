# Phần 2 – Điều khiển bằng điện thoại (relay Vercel + Upstash)

TV Samsung không mở được server, nên điện thoại gửi lệnh qua một relay nhỏ trên Vercel; TV hỏi relay liên tục rồi thực hiện lệnh.

## A. Tạo Upstash Redis (miễn phí)
1. Vào upstash.com → Create Database (Redis) → chọn vùng gần bạn (Singapore).
2. Ở tab **REST API** lấy `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN`.

## B. Đưa relay lên Vercel
1. Giải nén thư mục `relay/`, đưa lên một repo GitHub riêng (hoặc dùng `vercel` CLI trong thư mục này).
2. Vercel → Add New Project → chọn repo. Framework: **Other**. Output Directory: `public`.
3. Settings → Environment Variables: thêm 2 biến Upstash ở trên → Deploy.
4. Bạn có địa chỉ dạng `https://ten-du-an.vercel.app`.
5. (Gợi ý) cũng dùng luôn Vercel này để chứa `player.html` của Phần 1: chép `hosted/player.html` vào `relay/public/player.html` và nhập `https://ten-du-an.vercel.app/player.html` ở Cài đặt → Trang phát.

## C. Cấu hình trên TV
1. Cài đặt (bánh răng) → **Máy chủ remote điện thoại** → nhập `https://ten-du-an.vercel.app`.
2. Bấm nút **QR** ở góc trên: hiện mã QR và trạng thái "Relay đã kết nối".
3. Điện thoại quét QR → mở giao diện remote (giống bản Android). Thêm vào màn hình chính nếu muốn.
4. Muốn ngắt mọi điện thoại: Cài đặt → Đặt lại ghép nối (mã QR đổi).

## Lưu ý
- Ghép nối bằng token trong mã QR (22 ký tự); khoá Redis lưu dạng băm SHA-256. Ai có mã QR là điều khiển được TV.
- Độ trễ lệnh khoảng 0,3–1 giây. Lệnh đầu tiên sau lúc TV rảnh có thể chậm hơn chút.
- Lượng lệnh Upstash: TV rảnh ~12 lệnh/phút; đang dùng nhiều ~3 lệnh/giây. Gói miễn phí đủ cho dùng gia đình.
- Điện thoại cần mạng, không cần cùng Wi‑Fi với TV.
