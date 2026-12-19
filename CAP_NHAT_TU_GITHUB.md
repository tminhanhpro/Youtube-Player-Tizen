# Tự cập nhật từ GitHub + 3 relay tự đổi

## 1. Cài một lần bằng Tizen Studio (như bạn vẫn làm)
Import thư mục `1-APP-TV` vào Tizen Studio, build và cài lên TV như trước. **`config.xml` không đổi.**
Từ đây app có "vỏ" (`index.html` + `shell.js`): mỗi lần mở app, vỏ hỏi GitHub xem có bản mới không, có thì tự tải về và chạy. Không cần cài lại cho mỗi lần sửa code.

## 2. Đưa code lên GitHub
Repo: https://github.com/tminhanhpro/Youtube-Player-Tizen (nhánh `main`, repo phải để **Public**).
Các file nằm **ngay ở gốc** repo, giống thư mục `1-APP-TV`: `index.html`, `shell.js`, `app.html`, `js/`, `css/`, `yt/`, `img/`, `data/`, `config.xml`...
- `index.html` bây giờ là **app vỏ**, trang MUSIC/KARAOKE cũ đổi tên thành **`app.html`**. Phải có cả hai, và `yt/index.html`.
- Cách đưa lên: vào repo → **Add file → Upload files** → kéo cả thư mục đã giải nén vào → **Commit changes**. (Nhớ cả file mới: `index.html`, `shell.js`, `app.html`, `js/relays.js`.)

## 3. Mỗi lần sửa code
1. Sửa file, đưa lên GitHub (Commit).
2. Cả 3 chế độ (MUSIC, KARAOKE, STUBE) đều tự hỏi GitHub **khoảng 5 giây sau khi mở app và cứ 10 phút một lần**. Có bản mới thì app tải sẵn rồi hiện hộp **đỏ to giữa màn hình**: nút **CẬP NHẬT** (bên trái) và **BỎ QUA** (bên phải).
   - CẬP NHẬT: khởi động lại và dùng bản mới ngay. BỎ QUA (hoặc nút Back): không nhắc lại trong lần chạy này; **lần mở app sau hộp đỏ hiện lại** (bản mới đã tải sẵn nên không phải tải lại, chỉ chuyển sang dùng khi bấm CẬP NHẬT).
3. Muốn kiểm tra ngay: **Cài đặt → Kiểm tra cập nhật ngay**.
4. Bấm Back để thoát app: hộp đỏ to **THOÁT ỨNG DỤNG?** với **Ở LẠI** (bên trái, chọn sẵn) và **ĐÓNG** (bên phải), ở cả 3 chế độ.
5. **Lưu ý:** `shell.js` đổi ở bản này (mở app vào thẳng bản đã lưu, không chờ kiểm tra) nên phải **cài lại bằng Tizen Studio một lần**. Chưa cài lại thì hộp thông báo vẫn hiện (nằm trong `updatebox.js`) nhưng lúc mở app bản mới vẫn có thể được áp dụng im lặng.

## 4. Cái gì tự cập nhật, cái gì không
- Tự cập nhật: toàn bộ **js, css, html** (`app.html`, `yt/index.html`, `js/*.js`, `yt/js/*.js`, `css/*.css`, danh sách relay...).
- **Không** tự cập nhật (phải cài lại bằng Tizen Studio): `config.xml`, `icon.png`, ảnh trong `img/`, `data/seed.json`, `player.html` trong gói, `shell.js` và `index.html` (app vỏ).

## 5. An toàn
- Mất mạng / GitHub lỗi → chạy bản đã tải trước đó; chưa có thì chạy bản trong gói cài đặt.
- Bản mới bị lỗi ngay lúc khởi động → tự bỏ, quay về bản trong gói và không tải lại bản lỗi đó cho đến khi có bản mới hơn.
- Muốn ép chạy bản trong gói: **Cài đặt → Tự cập nhật từ GitHub → TẮT**.
- Giới hạn của GitHub (không đăng nhập): 60 lượt hỏi/giờ cho mỗi mạng nhà. App chỉ hỏi tối đa 15 phút một lần nên không lo.

## 6. Ba relay mặc định tự đổi qua lại
Danh sách nằm ở đầu file `js/relays.js`:
`relay1-xi.vercel.app`, `2-relay-vercel.vercel.app`, `3-relay-vercel.vercel.app`.
Mỗi relay là một dự án Vercel giống nhau (thư mục `2-RELAY-VERCEL`: `player.html`, `player2.html`, `api/yt`).
- Relay nào hết lượt, bị tạm dừng (lỗi 402/429), lỗi mạng hoặc lỗi 5xx → tự chuyển sang relay kế tiếp.
- Relay lỗi được cho nghỉ 10 phút, nếu vẫn lỗi thì 1 giờ, rồi 6 giờ, sau đó tự thử lại; chạy tốt trở lại thì xoá nghỉ.
- Mỗi TV bắt đầu ở một relay ngẫu nhiên nên lượt dùng được chia đều cho 3 relay.
- Chỉ áp dụng cho relay mặc định. Nếu bạn tự nhập "Trang phát" riêng ở Cài đặt thì app giữ đúng địa chỉ đó, không tự đổi.
- Muốn thêm/bớt relay: sửa danh sách `HOSTS` trong `js/relays.js` rồi đưa lên GitHub, các TV tự cập nhật.
- "Máy chủ remote điện thoại" (QR ghép nối điện thoại) vẫn là một địa chỉ cố định do bạn nhập, không tự đổi.

## 7. Bản `popup-dongbo` (đổi shell.js)
`shell.js` đã đổi: bản mới tải về được cất ở chỗ chờ, chỉ thay bản đang chạy khi bấm CẬP NHẬT. **Phải cài lại bằng Tizen Studio một lần.** Chưa cài lại thì BỎ QUA vẫn làm bản mới được áp dụng im lặng ở lần mở sau (kiểu cũ). Các phần khác (ô bài kế tiếp, viền/nền, chip karaoke) tự cập nhật qua GitHub.

## 8. Bản v59 – sửa lỗi "báo cập nhật hoài mà không lên bản mới"
**Phải cài lại bằng Tizen Studio một lần** (vì `shell.js` đổi). Lần mở đầu sau khi cài chạy bản trong gói, từ lần mở thứ hai app tự tải bản mới từ GitHub như cũ.
- Bấm CẬP NHẬT giờ ghi bản mới vào bộ nhớ TV trong **một bước duy nhất**, đọc lại để chắc đã lưu, rồi mở lại app bằng địa chỉ mới (không còn bị bỏ qua vì trùng địa chỉ cũ). Không lưu được thì báo ngay trên màn hình.
- Chống lặp: đã bấm CẬP NHẬT 2 lần cho cùng một bản mà vẫn không lên thì **thôi nhắc** và hiện bảng chẩn đoán một lần.
- Mới: **Cài đặt → Nhật ký cập nhật** cho biết bản đang chạy, bản đã lưu, bản đang chờ, bản bị đánh dấu lỗi và lý do. Gặp lỗi thì chụp màn hình bảng này gửi lại.

## 9. Bản v60 – "Không kiểm tra được, hãy kiểm tra mạng"
Kiểm tra cập nhật gọi thẳng `api.github.com` (khác với phát nhạc đi qua relay), nên có TV bị chặn / hết lượt (lỗi 403) / mạng chậm là báo lỗi dù nhạc vẫn phát. Bản này: chờ lâu hơn (15 giây); nếu API lỗi thì tự dùng đường dự phòng `github.com/…/commits/main.atom`; thông báo lỗi nay ghi rõ nguyên nhân (vd. `HTTP 403 api.github.com`); **Cài đặt → Nhật ký dòng đầu "Kiểm tra mạng GitHub"** hiện lỗi gần nhất. `shell.js` đổi nên cần cài lại bằng Tizen Studio.
