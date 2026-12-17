# Youtube Player cho Samsung TV (Tizen) – Phần 1

Hỗ trợ: UA55RU7300K (Tizen 5.0) và QA65Q80TAK (Tizen 5.5).

## 1. Chuẩn bị
1. Cài **Tizen Studio** + gói *TV Extensions* (Package Manager → Extension SDK).
2. Trên TV: mở **Apps**, bấm `1 2 3 4 5` → bật **Developer mode = ON**, nhập **IP máy tính** → khởi động lại TV.
3. Tizen Studio → Device Manager → Remote Device Manager → **+** → nhập IP TV (cổng 26101) → bật Connection.
4. Tạo **Samsung certificate** (Tools → Certificate Manager → + → Samsung → đăng nhập tài khoản Samsung). Chọn đúng thiết bị TV để DUID được ghi vào chứng chỉ. Với 2 TV: thêm DUID của cả hai.

## 2. Cài app
**Cách A (dễ nhất):**
1. File → New → Tizen Project → Template → **TV → Web Application → Basic Project**, đặt tên `YoutubePlayer`.
2. Xoá nội dung mặc định, chép **toàn bộ** file trong thư mục này (config.xml, index.html, player.html, css, js, img, data, icon.png) vào dự án (ghi đè config.xml).
3. Chuột phải dự án → **Run As → Tizen Web Application**, chọn TV.

**Cách B (dòng lệnh):**
```
tizen build-web -- .
tizen package -t wgt -s <TênChứngChỉ> -- .buildResult
tizen install -n YoutubePlayer.wgt -t <TênTV>
tizen run -p YtbPlayr01.YoutubePlayer -t <TênTV>
```

## 3. Lỗi 153 khi phát (khuyến nghị làm)
YouTube từ chối nhúng khi trang không có địa chỉ https. Hãy đưa `hosted/player.html` lên một hosting https miễn phí (GitHub Pages, Netlify, Vercel), rồi trên TV: **Cài đặt (bánh răng) → Trang phát** → dán địa chỉ đó.

## 4. Điều khiển bằng remote
- Mũi tên: di chuyển. **OK**: chọn / thêm vào hàng đợi. **Giữ OK** (hoặc phím Menu/Tools): menu bài hát.
- BACK: thoát playlist/yêu thích, hoặc hỏi thoát app. Info / Vàng / CH+: phóng to video.
- Phím Play/Pause/Next/FF/Rew điều khiển phát. Sau N giây không bấm (mặc định 5) video tự phóng to; bấm phím bất kỳ để thu nhỏ.

## 4b. Phát trực tiếp & tìm kiếm (cập nhật)
- **Phát trực tiếp**: app lấy luồng từ YouTube (client IOS → ANDROID_VR → nhúng), chọn độ phân giải ≤ mức đặt trong Cài đặt, phát bằng **AVPlay** của Samsung (ưu tiên trên TV) hoặc thẻ `<video>`. Lỗi → tự chuyển sang YouTube nhúng (IFrame), nên vẫn cần `player.html` trên https nếu muốn phương án dự phòng chạy tốt.
- Đổi cách phát: Cài đặt → **Trình phát video** (Tự động / Trực tiếp video / AVPlay / YouTube nhúng). Áp dụng từ bài tiếp theo. Góc video hiện độ phân giải thực tế.
- **Tìm kiếm**: danh sách giống youtube.com (ảnh bìa, tiêu đề, lượt xem · thời gian đăng, kênh + avatar, mô tả, nhãn 4K/TRỰC TIẾP, kết quả kênh). Cuộn xuống là tự tải thêm; hết trang thì nối sang các kiểu sắp xếp khác (lượt xem, mới nhất, đánh giá) nên gần như không hết. Cài đặt → "Số bài mỗi hàng" = 1 là kiểu youtube.com, 2–4 là kiểu lưới.

## 4c. Nhạc/video trong USB và Tải về máy (Phần 3)
- Nút **thư mục xanh lá**: quét USB cắm vào TV (mp3, m4a, flac, wav, mp4, mkv, webm...; tối đa 3000 tệp, sâu 5 cấp) + danh sách bài đã tải. OK = thêm vào hàng đợi, giữ OK = phát ngay, "Thêm tất cả".
- **Tải về máy**: chọn bài YouTube, giữ OK → "Tải về máy (xem offline)". Nút **tải xuống xanh ngọc** (hoặc phím xanh dương) mở hàng chờ tải và tiến độ. File lưu ở thư mục `YoutubePlayer` trong Downloads của TV. Bài đã tải sẽ tự phát từ file (không cần mạng); file hỏng thì tự quay lại phát trực tuyến.
- Tải về chỉ hỗ trợ video có link MP4 có tiếng (≤720p). Video chỉ có luồng HLS sẽ báo lỗi.
- Cần quyền `filesystem.read/write` (đã khai trong config.xml). Nếu Tizen Studio báo thiếu quyền khi cài, hãy ký lại bằng chứng chỉ Samsung.

## 5. Chưa làm 100% (nói thẳng)
- **Phát trực tiếp chưa kiểm tra với YouTube thật** (môi trường làm việc không ra được mạng): YouTube đổi cách chặn client thường xuyên nên có thể phải cập nhật `js/direct.js`. Luồng chỉ có tới 1080p nếu YouTube trả HLS; không dùng DASH tách tiếng/hình.
- **Tìm kiếm giọng nói**: web app Tizen không dùng được micro.
- **Điều khiển bằng điện thoại, mã QR**: xem HUONG_DAN_PHAN2.md (đã có).
- **USB và tải về** đã làm nhưng chỉ thử với bộ nhớ giả lập, chưa thử trên TV thật; chưa có xoá file đã tải từ trong app (xoá bằng trình quản lý file của TV).


## 4d. Trang chủ tự học (giảm gõ phím trên TV)
- App **không đăng nhập YouTube** nên không đọc được lịch sử xem trên tài khoản. Thay vào đó app tự nhớ những bài **nghe trên TV** (nghe từ 20 giây mới tính 1 lần; tua không tính; bài tự gợi ý khi hàng đợi trống và file USB không ghi).
- Mở app là vào **Trang chủ** (nút nhà màu xanh ở thanh trên, hoặc bấm logo; BACK từ kết quả tìm kiếm cũng về Trang chủ, BACK lần nữa mới hỏi thoát). Máy mới chưa có gì thì vẫn mở thể loại đầu tiên như trước.
- Trang chủ gồm: nút **Yêu thích** + các **thể loại** (chọn thẳng, không gõ) · **Nghe gần đây** · **Nghe nhiều nhất** (từ 2 lần) · **Bài mới từ kênh bạn thích** (kênh trong Yêu thích + kênh bạn hay nghe, tự học) · **Gợi ý cho bạn** (bài liên quan tới bài bạn hay nghe). Hai mục cuối lưu tạm vài giờ nên mở app là có ngay; mất mạng thì vẫn thấy bản cũ.
- Giữ OK trên bài ở Trang chủ → menu bài hát, có thêm **Xoá khỏi lịch sử nghe**.
- Cài đặt: **Ghi nhớ bài đã nghe** (BẬT/TẮT) và **Xoá lịch sử nghe**. Lịch sử lưu cùng chỗ với Yêu thích nên không mất khi cập nhật app (chưa nằm trong Backup Center).
- **Mix của tôi** (nút xanh ngọc đầu Trang chủ): 1 bấm phát ngẫu nhiên tới 40 bài từ lịch sử nghe + Yêu thích (bài nghe nhiều dễ ra hơn), thay hàng đợi (có hỏi nếu hàng đợi chưa lưu).

- **Phát ngẫu nhiên (nút xúc xắc xanh lơ)**: có ở hàng nút dưới ô tìm kiếm, hàng nút cuối khung Đang phát và bảng vòng tròn (phím CH+/CH-). 1 bấm trộn bài hay nghe + Yêu thích và phát ngay, giống nút ngẫu nhiên của STUBE Old: **không tạo hàng đợi** (hàng đợi của bạn giữ nguyên, bài trong hàng đợi được phát trước), hết bài thì tự trộn thêm. Mọi bài đã phát vẫn được lưu vào nút **Đã phát** và lịch sử nghe. Nếu kho bài của bạn còn ít (dưới 40 bài) thì app tự tải thêm bài MỚI tương tự thói quen nghe (giống mục Gợi ý cho bạn) và phát xen vào, không lặp bài đã phát. Nút đỏ = đang bật.

## 4e. Gợi ý khi gõ + lịch sử tìm kiếm (Phần 2)
- Bấm OK vào ô tìm kiếm để mở bàn phím: ngay khi mở (chưa gõ gì) hiện các cụm **đã tìm gần đây**. Gõ 2 chữ trở lên là hiện thêm **gợi ý của YouTube**.
- Gõ **chữ cái đầu** cũng được: ví dụ `lt` ra "Lạc Trôi - …" nếu bài đó trong Yêu thích hoặc đã nghe. Các bài khớp hiện trên cùng (nhãn Yêu thích / Đã nghe), OK = phát/thêm vào hàng đợi ngay.
- Đóng bàn phím (Back/Xong) rồi bấm **mũi tên xuống** để vào danh sách gợi ý, chọn bằng OK. Back lần nữa để đóng danh sách.
- Cài đặt → **Xoá lịch sử tìm kiếm**.


---
## PROFILE (HỒ SƠ) VÀ ĐỒNG BỘ GIỮA TV SAMSUNG + ANDROID

Chi tiết từng bước cho người lớn tuổi: xem file **HUONG_DAN_SUPABASE_NGUOI_LON_TUOI.html** (mở bằng trình duyệt, in ra giấy được).

- Nút **Profile** nằm ngay bên phải biểu tượng wifi. Chưa có profile: bấm để tạo (tên + mật khẩu + chọn 1 trong 10 biểu tượng). Đã có: xổ xuống danh sách để chọn, dưới cùng có nút **＋ Tạo profile mới**, **Đăng nhập hồ sơ khác**, **Mã khôi phục & đồng bộ**, **Sửa / xoá**.
- Mỗi profile có riêng: Yêu thích, Kênh đăng ký, Danh sách phát, Lịch sử nghe, Đã phát, gợi ý tìm kiếm, thể loại, chip Tìm nhanh, mục chặn gợi ý và mã khôi phục. Cài đặt chung của TV (giao diện, chất lượng, mạng) không đổi theo profile.
- Profile đầu tiên nhận luôn dữ liệu đang có trên TV (không mất gì). Đổi profile trên cùng TV không hỏi mật khẩu.
- TV mới: **Đăng nhập** bằng tên + mật khẩu, hoặc **Nhập mã khôi phục** (tự vào hồ sơ, không cần tên + mật khẩu). Tên profile không được trùng với ai khác; mật khẩu chỉ để tránh trùng hồ sơ nên không cần phức tạp.
- Cài đặt Supabase: chạy file `supabase_sync.sql` (1 file dùng chung cho cả app TV và app Android; chạy lại trên bản cũ của app nào cũng an toàn, tự nâng cấp dữ liệu đổi mã cũ), điền URL + ANON KEY (đã điền sẵn trong bản này): Tizen ở `js/syncconfig.js`, Android ở `SyncConfig.kt` (cả hai app phải điền giống nhau).
- Đồng bộ tự chạy khi mở app, sau mỗi thay đổi (vài giây) và 3 phút/lần. Chưa đồng bộ: cài đặt chung của TV, hàng đợi đang phát.
- Đổi profile trên TV Samsung sẽ nạp lại app (nhạc đang phát sẽ dừng); trên Android TV nhạc vẫn tiếp tục.


## Chế độ STUBE dùng chung tài khoản
Chế độ STUBE (Stream Tube) dùng chung tài khoản, Yêu thích, Kênh đăng ký, Lịch sử, mã khôi phục và đồng bộ với chế độ MUSIC, KARAOKE, giống app Android. Vào menu trái → **Tài khoản** để đăng nhập, nhập mã khôi phục, tuỳ chỉnh mã, đồng bộ. Chi tiết xem `yt/README_VI.md`.


## Tự cập nhật từ GitHub + 3 relay tự đổi (bản có app vỏ)
`index.html` giờ là **app vỏ** (khởi động, tự tải code mới từ GitHub), trang MUSIC/KARAOKE cũ là **`app.html`**. Cài một lần bằng Tizen Studio như cũ (`config.xml` không đổi); sau đó chỉ cần đưa file mới lên GitHub là TV tự cập nhật. Relay mặc định có 3 máy chủ Vercel tự đổi khi một máy hết lượt. Chi tiết: xem `CAP_NHAT_TU_GITHUB.md`.


## 4f. Ô bài kế tiếp, chip karaoke, viền kết quả
- Còn khoảng 20 giây cuối bài: ngoài dòng chữ chạy ở đầu màn hình, góc phải dưới video hiện ô thumbnail + tên bài kế tiếp (cả MUSIC/KARAOKE và STUBE).
- Bật Karaoke rồi di chuyển tới ô tìm kiếm: hiện hàng chip thể loại (Tất cả, Đã hát, Tone Nam, Tone Nữ, Song ca, Bolero...). Mũi tên để chọn, OK để tìm; chip ghép với chữ đang gõ. Sửa danh sách ở `KARA_CHIPS` trong `js/ui.js`.
- Thẻ kết quả tìm kiếm có viền đầy đủ + nền tím; khung ĐANG PHÁT (MUSIC/KARAOKE) có viền đầy đủ.
