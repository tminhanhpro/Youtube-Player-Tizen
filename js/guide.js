/* Noi dung "Huong Dan Su Dung" (Cai dat -> nut xanh la o tren cung). Dung chung cho chế độ MUSIC/KARAOKE (js/ui.js) và YOUTUBE (yt/js/app.js).
 * Cau truc: K.GUIDE = [ { id, title, intro, blocks: [ { h: 'TIEU DE NHOM', rows: [ ['Ten nut', 'Tac dung'], ... ] },
 *                                                    { h: 'KICH BAN', steps: [ 'Buoc 1', ... ] } ] } ]
 * Sua chu o day la du: ca hai che do tu cap nhat qua GitHub, khong can cai lai bang Tizen Studio. */
(function () {
  'use strict';
  var K = window.K = window.K || {};

  /* ---- Bieu tuong that dung truoc moi dong huong dan ----
   * Spec: ['s','ten-svg','mau-nen'] = icon SVG (js/icons.js, chi MUSIC) · ['g','ky-tu','mau-nen'] = ky tu (chế độ YOUTUBE dung ky tu) ·
   *       ['t','chu','mau-nen'] = chu tren nut · ['k','','mau-nen'] = bieu tuong Karaoke · ['i','logo'] = logo SPLAYER.
   * Khoa: 'id-che-do|Ten dong' (khop dung Ten nut trong K.GUIDE). Dong khong co trong bang nay thi khong co bieu tuong. */
  var BG = { home: '#3949AB', fav: '#D81B60', q: '#6A1B9A', hist: '#EF6C00', fs: '#00695C', kara: '#8E24AA', off: '#455A64', usb: '#2E7D32', dl: '#00897B', qr: '#0277BD', gear: '#6D4C41', theme: '#AD1457', mode: '#1565C0', dark: '#2a2a38', red: '#FF1744' };
  K.GUIDE_ICONS = {
    'music|Logo SPLAYER': [['i', 'logo']],
    'music|Nút bàn phím (xanh dương)': [['s', 'keyboard', BG.mode]],
    'music|Ô tìm kiếm': [['s', 'search', BG.dark]],
    'music|XOÁ': [['t', 'XOÁ', BG.dark]],
    'music|TÌM': [['t', 'TÌM', BG.red]],
    'music|Danh Mục': [['s', 'folder', BG.dark]],
    'music|Chế độ': [['s', 'mode', BG.dark]],
    'music|Biểu tượng mạng': [['s', 'wifi', BG.dark]],
    'music|Profile (tên bạn)': [['g', '👤', '#546E7A']],
    'music|Nhà (xanh dương)': [['s', 'home', BG.home]],
    'music|Tim (hồng)': [['s', 'heart', BG.fav]],
    'music|Hàng đợi (tím)': [['s', 'queue', BG.q]],
    'music|Đã phát (cam)': [['s', 'history', BG.hist]],
    'music|Số giây (xanh lá đậm)': [['t', '15', BG.fs]],
    'music|Karaoke (tím)': [['k', '', BG.kara]],
    'music|Nguồn (xám)': [['s', 'power', BG.off]],
    'music|Thư mục (xanh lá)': [['s', 'folder', BG.usb]],
    'music|Tải xuống (xanh ngọc)': [['s', 'download', BG.dl]],
    'music|QR (xanh dương)': [['s', 'qr', BG.qr]],
    'music|Bánh răng (nâu)': [['s', 'gear', BG.gear]],
    'music|Nửa tròn (hồng đậm)': [['s', 'contrast', BG.theme]],
    'music|Khung video + nút phóng to': [['s', 'fullscreen', BG.dark]],
    'music|Lùi 10 giây / Tiến 10 giây': [['s', 'rew', BG.dark], ['s', 'ff', BG.dark]],
    'music|Phát / Tạm dừng (đỏ)': [['s', 'pause', BG.red]],
    'music|Bài kế tiếp': [['s', 'next', BG.dark]],
    'music|Tim nhỏ': [['s', 'heart', BG.dark]],
    'music|Phát lại': [['s', 'replay', BG.dark]],
    'music|Ngẫu nhiên': [['s', 'shuffle', BG.dark]],
    'music|Lặp lại': [['s', 'repeat', BG.dark]],
    'music|Bài giống': [['s', 'note', BG.dark]],
    'music|Loa − / Loa +, thanh âm lượng': [['s', 'vdown', BG.dark], ['s', 'vup', BG.dark]],
    'music|Mix của tôi (xanh ngọc)': [['s', 'play', BG.dl]],
    'music|Gợi ý cho bạn': [['s', 'note', BG.dark]],
    'music|Tìm nhanh (các chip) và dấu +': [['s', 'search', BG.dark], ['s', 'plus', BG.dark]],
    'music|Lưu': [['t', 'Lưu', BG.dark]],
    'music|Dán Link': [['t', 'Dán Link', BG.dark]],
    'karaoke|Nút Karaoke tím (hàng nút tròn, bảng Đang phát)': [['k', '', BG.kara]],
    'karaoke|Dòng Karaoke ở đầu menu Danh Mục': [['k', '', BG.kara]],
    'karaoke|Nút Karaoke trong bảng nút nhanh (CH+ / CH−)': [['k', '', BG.kara]],
    'karaoke|Hàng đợi': [['s', 'queue', BG.q]],
    'karaoke|Lặp lại / Phát lại': [['s', 'repeat', BG.dark], ['s', 'replay', BG.dark]],
    'karaoke|Tua 10 giây, thanh âm lượng': [['s', 'rew', BG.dark], ['s', 'ff', BG.dark]],
    'karaoke|Yêu thích': [['s', 'heart', BG.fav]],
    'karaoke|Điện thoại làm remote (QR)': [['s', 'qr', BG.qr]],
    'youtube|Ô tìm kiếm': [['g', '⌕', BG.dark]],
    'youtube|Trang chủ / Tìm kiếm': [['g', '⌂', BG.home], ['g', '⌕', BG.qr]],
    'youtube|Shorts': [['g', '▮', BG.dark]],
    'youtube|Đăng ký': [['g', '★', BG.hist]],
    'youtube|Thư viện': [['g', '☰', BG.q]],
    'youtube|Tài khoản': [['g', '☺', BG.dark]],
    'youtube|Cài đặt': [['g', '⚙', BG.gear]],
    'youtube|Tìm kiếm (giữa)': [['g', '⌕', BG.qr]],
    'youtube|Trang chủ, Yêu thích, Đăng ký, Thư viện, Cài đặt': [['g', '⌂', BG.home], ['g', '♥', BG.fav], ['g', '★', BG.hist], ['g', '☰', BG.q], ['g', '⚙', BG.gear]],
    'youtube|Chế độ': [['g', '⇄', BG.mode]]
  };
  /** HTML cac bieu tuong cua mot dong (chuoi rong neu dong khong co). svg = true neu icons.js da nap (MUSIC). */
  K.guideIcons = function (modeId, label) {
    var L = K.GUIDE_ICONS[modeId + '|' + label]; if (!L) return '';
    var out = '';
    L.forEach(function (x) {
      var bg = x[2] ? ' style="background:' + x[2] + '"' : '';
      if (x[0] === 's') { if (!K.icon) return; out += '<span class="gico"' + bg + '>' + K.icon(x[1]) + '</span>'; }
      else if (x[0] === 'k') out += '<span class="gico"' + bg + '><span class="kico"></span></span>';
      else if (x[0] === 'i') out += '<span class="gico gimg"><img src="' + ((K.BRAND && K.BRAND.logo) || '') + '" alt=""></span>';
      else out += '<span class="gico gtxt' + (x[0] === 'g' ? ' gglyph' : '') + '"' + bg + '>' + String(x[1]).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>';
    });
    return out ? '<span class="gicos">' + out + '</span>' : '';
  };

  K.GUIDE = [

    /* ==================================================== MUSIC ==================================================== */
    {
      id: 'music', title: 'MUSIC',
      intro: 'Nghe nhạc, MV, video từ YouTube trên TV. Mũi tên để di chuyển, OK để chọn, giữ OK trên một bài để mở menu bài hát, BACK để quay lại.',
      blocks: [
        {
          h: 'THANH TRÊN CÙNG', rows: [
            ['Logo SPLAYER', 'Bấm để về Trang chủ.'],
            ['Nút bàn phím (xanh dương)', 'Mở bàn phím gõ tìm kiếm. Vừa mở hiện các cụm đã tìm gần đây; gõ từ 2 chữ hiện thêm gợi ý của YouTube; gõ chữ cái đầu (ví dụ “lt”) ra ngay bài đã Yêu thích hoặc đã nghe.'],
            ['Ô tìm kiếm', 'OK để gõ. Gõ xong, bấm mũi tên xuống để vào danh sách gợi ý rồi OK để chọn.'],
            ['XOÁ', 'Xoá chữ đang có trong ô tìm kiếm.'],
            ['TÌM', 'Tìm theo chữ trong ô (cũng có thể bấm OK trên bàn phím).'],
            ['Danh Mục', 'Xổ xuống danh sách thể loại (Nhạc vàng, Bolero, Remix…). OK trên thể loại để tìm ngay. Trên cùng có công tắc Karaoke và “Tạo Thể Loại Mới”. Bấm mũi tên PHẢI ở một thể loại để hiện nút xoá. Bấm LÊN ở dòng trên cùng để thoát bảng.'],
            ['Chế độ', 'Chuyển giữa MUSIC, KARAOKE và YOUTUBE. Bài đang hát được giữ lại, quay về là hát tiếp đúng chỗ đó.'],
            ['Biểu tượng mạng', 'Cho biết TV đang có mạng hay không.'],
            ['Profile (tên bạn)', 'Chọn / tạo tài khoản. Mỗi tài khoản có Yêu thích, Kênh đăng ký, Danh sách phát, Lịch sử riêng. Trong menu còn có: Đăng nhập hồ sơ khác, Mã khôi phục & đồng bộ, Đổi mật khẩu, Sửa tên / biểu tượng / xoá.'],
            ['Đồng hồ', 'Giờ hiện tại.']
          ]
        },
        {
          h: 'HÀNG NÚT TRÒN (dưới thanh trên và dưới bảng Đang phát)', rows: [
            ['Nhà (xanh dương)', 'Về Trang chủ.'],
            ['Tim (hồng)', 'Mở Yêu thích: các tab video, kênh, danh sách phát; có Backup Center, Sao lưu, Khôi phục và Dán link playlist.'],
            ['Hàng đợi (tím)', 'Ẩn / hiện bảng “Hàng đợi tiếp theo” để cột video rộng hơn.'],
            ['Đã phát (cam)', 'Danh sách bài đã phát, mới nhất ở trên. OK = thêm vào hàng đợi (hàng đợi trống thì phát luôn), giữ OK = phát ngay.'],
            ['Số giây (xanh lá đậm)', 'Sau chừng này giây không bấm gì thì video tự phóng to toàn màn hình. Mỗi lần bấm đổi 3 → 5 → 10 → 15 → 30 → 60 giây → TẮT.'],
            ['Karaoke (tím)', 'Bật / tắt chế độ Karaoke (xem tab KARAOKE). Sáng đỏ khi đang bật.'],
            ['Nguồn (xám)', 'Tắt hình trên màn hình (nhạc vẫn phát). Bấm nút bất kỳ để bật lại.'],
            ['Thư mục (xanh lá)', 'Nhạc / video trong USB cắm vào TV và các bài đã tải về máy. OK = thêm hàng đợi, giữ OK = phát ngay, có “Thêm tất cả”.'],
            ['Tải xuống (xanh ngọc)', 'Hàng chờ tải về máy và tiến độ; số trên nút là số bài đang tải.'],
            ['QR (xanh dương)', 'Hiện mã QR để quét bằng điện thoại, biến điện thoại thành remote. Nút sáng khi có điện thoại kết nối.'],
            ['Bánh răng (nâu)', 'Mở Cài đặt (kèm Hướng Dẫn Sử Dụng này).'],
            ['Nửa tròn (hồng đậm)', 'Đổi giao diện sáng / tối.']
          ]
        },
        {
          h: 'BẢNG ĐANG PHÁT', rows: [
            ['Khung video + nút phóng to', 'Bấm nút ở góc để phóng to toàn màn hình; bấm phím bất kỳ để thu nhỏ. Ở 20 giây cuối bài, góc phải dưới hiện ô “Bài tiếp theo”.'],
            ['Thanh tua', 'Chọn thanh rồi bấm trái / phải để tua, OK để nhảy tới đó.'],
            ['Lùi 10 giây / Tiến 10 giây', 'Tua lùi hoặc tới 10 giây.'],
            ['Phát / Tạm dừng (đỏ)', 'Dừng hoặc phát tiếp bài đang hát.'],
            ['Bài kế tiếp', 'Bỏ bài hiện tại, sang bài kế trong hàng đợi.'],
            ['Tim nhỏ', 'Thêm / bỏ bài đang phát khỏi Yêu thích.'],
            ['Phát lại', 'Hát lại bài đang phát từ đầu.'],
            ['Ngẫu nhiên', 'Bật: hết bài thì phát 1 bài BẤT KỲ trong hàng đợi (không theo thứ tự). Bấm lần nữa để tắt. Nút sáng đỏ khi đang bật; cũng có trong bảng nút nhanh CH+ / CH−.'],
            ['Lặp lại', 'Đổi qua 3 kiểu: Tắt → Lặp 1 BÀI → Lặp CẢ HÀNG ĐỢI.'],
            ['Bài giống', 'Hiện các bài giống bài đang phát, kèm chip Cùng ca sĩ, Đăng ký kênh và gợi ý từ khoá. Khi radio đang chạy nút đổi thành “Radio: BẬT”.'],
            ['Loa − / Loa +, thanh âm lượng', 'Chỉnh âm lượng.']
          ]
        },
        {
          h: 'TRANG CHỦ VÀ KẾT QUẢ TÌM KIẾM', rows: [
            ['Mix của tôi (xanh ngọc)', 'Phát ngẫu nhiên tới 40 bài từ lịch sử nghe và Yêu thích, thay hàng đợi hiện tại.'],
            ['Gợi ý cho bạn', 'Nhảy xuống mục bài gợi ý theo thói quen nghe.'],
            ['Tìm nhanh (các chip) và dấu +', 'Chọn chip để tìm ngay không cần gõ; dấu + để thêm chip của riêng bạn.'],
            ['Nghe gần đây / Nghe nhiều nhất / Bài mới từ kênh bạn thích', 'Trang chủ tự học từ những bài bạn nghe trên TV, không cần đăng nhập YouTube.'],
            ['Ca sĩ / kênh bạn hay nghe (Trang chủ)', 'OK xem tất cả video của kênh; giữ OK: Phát radio ca sĩ này (tự nối bài giống), ghim.'],
            ['Chip lọc dưới ô tìm kiếm', 'Khi đã có kết quả: Cùng ca sĩ, Đăng ký kênh, các gợi ý từ khoá, và công tắc live, lyrics, remix, hay nhất để thêm / bớt chữ trong câu tìm.'],
            ['OK trên một bài', 'Thêm vào hàng đợi; hàng đợi đang trống thì phát luôn.'],
            ['Giữ OK trên một bài', 'Menu bài hát: Phát ngay, Thêm vào hàng đợi, Yêu thích, Đăng ký kênh này, Tải về máy (xem offline), Xoá khỏi lịch sử nghe…'],
            ['Cuộn xuống cuối', 'Tự tải thêm kết quả.']
          ]
        },
        {
          h: 'HÀNG ĐỢI TIẾP THEO', rows: [
            ['Lưu', 'Lưu cả hàng đợi (kèm bài đang phát) thành một danh sách trong Yêu thích → Danh sách phát.'],
            ['Dán Link', 'Dán link video hoặc playlist YouTube để thêm vào hàng đợi.'],
            ['Nút trên mỗi bài trong hàng đợi', 'Phát bài này ngay · Yêu thích · Đưa lên · Đưa xuống · Đưa lên đầu (từ bài thứ 3 trở đi, thành bài phát kế tiếp) · Xoá. Giữ OK ở nút Phát hoặc Xoá = “Dừng gợi ý bài kiểu này”.']
          ]
        },
        {
          h: 'PHÍM TRÊN REMOTE', rows: [
            ['CH+ / CH− hoặc phím Đỏ', 'Mở bảng nút nhanh hình tròn quanh ô đang chọn: giữa là Tìm kiếm; xung quanh là Trang chủ, Yêu thích, Đã phát, Hàng đợi, Cài đặt, Karaoke, Chế độ, Ngẫu nhiên (xáo trộn hàng đợi), Tắt màn hình. Tự đóng sau 10 giây.'],
            ['Phím Play / Pause / Tua', 'Điều khiển phát ngay cả khi đang ở chỗ khác.'],
            ['Info hoặc phím Vàng', 'Phóng to video đang phát.'],
            ['Phím Xanh dương', 'Mở hàng chờ Tải xuống.'],
            ['Phím Menu / Tools (hoặc giữ OK)', 'Menu của ô đang chọn: bài hát, kênh, playlist; đứng trên một bài trong hàng đợi thì xoá bài đó; ở chỗ khác mở Cài đặt.'],
            ['BACK', 'Thoát danh sách / bảng đang mở; từ kết quả tìm kiếm về Trang chủ; ở Trang chủ bấm BACK hỏi thoát app.']
          ]
        },
        {
          h: 'CÀI ĐẶT (bánh răng) – từng dòng', rows: [
            ['Hướng Dẫn Sử Dụng (xanh lá)', 'Chính là bảng bạn đang đọc.'],
            ['Trang phát (để tránh lỗi 153)', 'Dán địa chỉ https của player.html nếu video nhúng báo lỗi 153. Để trống = dùng bản tích hợp sẵn.'],
            ['Máy chủ relay mặc định', 'Đặt lại thứ tự 3 máy chủ relay (tự đổi khi một máy hết lượt).'],
            ['Ghi chú cập nhật', 'Giải thích khi nào chỉ cần GitHub, khi nào phải cài lại bằng Tizen Studio.'],
            ['Kiểm tra cập nhật ngay', 'Hỏi GitHub có bản mới không; có thì tải về, rồi bấm “Khởi động lại” để dùng.'],
            ['Khởi động lại để dùng bản mới', 'Chỉ hiện khi đã tải xong bản mới.'],
            ['Tự cập nhật từ GitHub', 'BẬT: mở app tự kiểm tra bản mới. TẮT: dùng bản đã có.'],
            ['Trình phát video', 'Tự động / Trực tiếp (video) / Trực tiếp (AVPlay của Samsung) / YouTube nhúng. Áp dụng từ bài tiếp theo.'],
            ['Độ phân giải tối đa', '360p, 480p, 720p hoặc 1080p. Thấp hơn = ít giật khi mạng yếu.'],
            ['Tự phát bài gợi ý khi hàng đợi trống', 'BẬT: hết hàng đợi vẫn tự phát bài giống. TẮT: dừng.'],
            ['Số bài mỗi hàng kết quả', '1 đến 4 thẻ mỗi hàng. Ít thẻ = chữ to hơn.'],
            ['Tự phóng lớn video sau', 'Cùng công tắc với nút số giây ở hàng nút tròn.'],
            ['Che phụ đề / chữ cứng', 'Cắt phần đáy video (TẮT / 8% / 14%) để che phụ đề dính trong hình.'],
            ['Khôi phục 5 thể loại mặc định', 'Thêm lại các thể loại gốc đã xoá nhầm.'],
            ['Máy chủ remote điện thoại', 'Địa chỉ máy chủ để điện thoại điều khiển TV.'],
            ['Đặt lại ghép nối', 'Ngắt mọi điện thoại đã kết nối; quét QR lại để nối.'],
            ['Ghi nhớ bài đã nghe', 'BẬT: Trang chủ tự học từ bài bạn nghe (nghe từ 20 giây mới tính).'],
            ['Xoá lịch sử nghe', 'Xoá mục Nghe gần đây / Nghe nhiều nhất cho tới khi nghe lại.'],
            ['Bài / kênh đã chặn khỏi gợi ý', 'Xem và bỏ chặn những bài, kênh bạn đã chọn “Dừng gợi ý”.'],
            ['Xoá lịch sử tìm kiếm', 'Xoá các cụm đã tìm.'],
            ['Tự động đồng bộ tài khoản mỗi', 'Chu kỳ tự đồng bộ Yêu thích, lịch sử… lên đám mây.'],
            ['Xong', 'Đóng Cài đặt.']
          ]
        },
        {
          h: 'KỊCH BẢN DÙNG ĐỦ TÍNH NĂNG', steps: [
            'Mở app, bấm Profile để chọn (hoặc tạo) tài khoản của bạn.',
            'Ở Trang chủ bấm “Mix của tôi” để có nhạc ngay, hoặc bấm nút bàn phím, gõ “nhạc vàng” rồi TÌM.',
            'Giữ OK trên bài thích: chọn Yêu thích. Bấm OK trên vài bài khác để xếp vào Hàng đợi.',
            'Vào Hàng đợi: đưa bài quan trọng lên đầu, xoá bài không cần, rồi bấm “Lưu” để giữ danh sách.',
            'Bật Lặp lại cả hàng đợi, kéo thanh âm lượng cho vừa tai, bấm nút số giây để video tự phóng to khi ngồi nghe.',
            'Bấm “Bài giống” để xem bài cùng kiểu, hoặc giữ OK ở một ca sĩ trên Trang chủ rồi chọn “Phát radio ca sĩ này” để nhạc tự nối tiếp.',
            'Bấm QR, quét bằng điện thoại để chọn bài và chỉnh nhạc từ xa. Hết buổi bấm nút Nguồn tắt hình nhưng vẫn nghe tiếp.',
            'Mở Cài đặt chỉnh độ phân giải hợp với mạng, Kiểm tra cập nhật khi cần.'
          ]
        }
      ]
    },

    /* =================================================== KARAOKE =================================================== */
    {
      id: 'karaoke', title: 'KARAOKE',
      intro: 'Karaoke dùng chung giao diện với MUSIC; chỉ cần bật công tắc Karaoke là mọi thứ chuyển sang tìm bài hát có lời chạy chữ và bài beat.',
      blocks: [
        {
          h: 'CÁCH BẬT / TẮT KARAOKE', rows: [
            ['Nút Karaoke tím (hàng nút tròn, bảng Đang phát)', 'Bấm để bật / tắt. Khi bật, nút sáng đỏ. Đang có chữ trong ô tìm kiếm thì tìm lại ngay theo chế độ mới.'],
            ['Dòng Karaoke ở đầu menu Danh Mục', 'Công tắc BẬT / TẮT; menu vẫn mở, chọn thể loại ngay sau đó sẽ tìm kèm chữ karaoke.'],
            ['Nút Karaoke trong bảng nút nhanh (CH+ / CH−)', 'Bật / tắt nhanh mà không cần di chuyển con trỏ.'],
            ['Bật Karaoke', 'Mọi lần tìm kiếm tự thêm chữ “karaoke” (trừ khi câu tìm đã có chữ karaoke hoặc beat).'],
            ['Tắt Karaoke', 'Tìm kiếm trở lại bình thường; bảng chip karaoke tự đóng và về lại chip mặc định.']
          ]
        },
        {
          h: 'BẢNG CHIP KARAOKE (hiện khi Karaoke BẬT và con trỏ vào ô tìm kiếm)', rows: [
            ['Tất cả', 'Tìm chỉ bằng chữ đang gõ + karaoke, không thêm thể loại.'],
            ['Đã hát', 'Mở danh sách bài đã phát để hát lại: OK = thêm hàng đợi, giữ OK = phát ngay.'],
            ['Tone Nam / Tone Nữ / Song ca', 'Tìm bản karaoke đúng giọng nam, giọng nữ, hoặc song ca.'],
            ['Bolero, Remix, Nhạc trẻ, Tiền chiến, Dân ca, Thánh ca, Mùa xuân, Nhạc vàng, Trữ tình, Quê hương, Nhạc Trịnh, Nhạc đỏ, Cải lương, Nhạc Hoa, Thiếu nhi, Giáng sinh', 'Mỗi chip là một thể loại. OK để tìm.'],
            ['Beat chuẩn', 'Tìm bản beat chuẩn (nhạc nền không lời, dùng để hát).'],
            ['Ghép chip với chữ đang gõ', 'Gõ “Lạc trôi” rồi chọn chip “Tone Nữ” sẽ tìm “Lạc trôi tone nữ”. Bấm chip khác để đổi thể loại, chữ gốc được giữ.'],
            ['Di chuyển', 'Mũi tên chọn chip, OK để tìm, LÊN về ô tìm kiếm, XUỐNG vào danh sách gợi ý.']
          ]
        },
        {
          h: 'CÁC NÚT HAY DÙNG KHI HÁT (xem chi tiết ở tab MUSIC)', rows: [
            ['Hàng đợi', 'Xếp thứ tự người hát: đưa bài lên / xuống, “lên đầu” để hát kế tiếp, xoá bài đã hát. “Lưu” để giữ danh sách hát cho lần sau.'],
            ['Ô “Bài tiếp theo”', '20 giây cuối bài, góc phải dưới video hiện bài kế để người sau chuẩn bị.'],
            ['Lặp lại / Phát lại', 'Hát lại cùng bài hoặc từ đầu.'],
            ['Tua 10 giây, thanh âm lượng', 'Bỏ đoạn dạo đầu, chỉnh tiếng nhạc nền cho hợp giọng hát.'],
            ['Yêu thích', 'Lưu những bài hay hát để tìm lại nhanh.'],
            ['Điện thoại làm remote (QR)', 'Người ngồi xa chọn bài, thêm vào hàng đợi trên điện thoại mà không cần tới gần TV.']
          ]
        },
        {
          h: 'KỊCH BẢN DÙNG ĐỦ TÍNH NĂNG', steps: [
            'Bấm nút Karaoke tím cho sáng đỏ (đang BẬT).',
            'Đưa con trỏ vào ô tìm kiếm: hiện bảng chip. Chọn “Nhạc vàng” để xem ngay bài karaoke nhạc vàng.',
            'Muốn tìm bài cụ thể: gõ tên bài, rồi chọn chip “Tone Nam” hoặc “Song ca” cho đúng giọng.',
            'OK trên các bài được chọn để xếp hàng đợi; vào Hàng đợi đưa bài của người sắp hát lên đầu.',
            'Trong lúc hát: tua 10 giây bỏ đoạn dạo, chỉnh âm lượng, bật Lặp lại 1 bài nếu muốn hát lại.',
            'Chọn chip “Đã hát” để xem lại những bài vừa hát và thêm lại vào hàng đợi.',
            'Cuối buổi bấm “Lưu” để giữ danh sách bài đã hát; bấm Karaoke lần nữa để tắt, chip trở về mặc định.'
          ]
        }
      ]
    },

    /* =================================================== YOUTUBE =================================================== */
    {
      id: 'youtube', title: 'YOUTUBE',
      intro: 'Giao diện xem YouTube bằng remote. Mũi tên di chuyển, OK mở video, BACK quay lại. Dùng chung tài khoản, Yêu thích, Kênh đăng ký và lịch sử với chế độ MUSIC.',
      blocks: [
        {
          h: 'THANH TRÊN CÙNG VÀ HÀNG THẺ', rows: [
            ['Logo SPLAYER / dòng “Chế độ YouTube”', 'Cho biết đang ở chế độ YouTube.'],
            ['Ô tìm kiếm', 'OK để gõ tên video, kênh hoặc dán link YouTube (dán link video thì phát ngay, link kênh / playlist thì mở trang đó).'],
            ['Dòng gợi ý phím', 'OK: phát video · CH+ / CH−: nút nhanh · BACK: quay lại.'],
            ['Trang chủ', 'Video đề xuất theo vùng nội dung.'],
            ['Thịnh hành', 'Video đang được xem nhiều.'],
            ['Dành cho bạn', 'Gợi ý theo lịch sử xem và kênh đã đăng ký.'],
            ['Yêu thích', 'Video bạn đã lưu tim.'],
            ['Âm nhạc, Hoạt hình, Trò chơi, Tin tức, Công nghệ, Trực tiếp, Học tập', 'Các chủ đề cho sẵn, OK để xem.'],
            ['Đăng ký', 'Các kênh đã đăng ký (OK để vào kênh) và Video mới nhất của họ.'],
            ['Thư viện', 'Có 4 tab: video xem gần đây, xem nhiều nhất, yêu thích, xem sau.'],
            ['Cài đặt', 'Xem phần cài đặt bên dưới.']
          ]
        },
        {
          h: 'MENU BÊN TRÁI', rows: [
            ['Trang chủ / Tìm kiếm', 'Về trang chủ hoặc mở trang tìm kiếm với các chip lọc: Tất cả, Video, Kênh, Playlist, Trực tiếp; thêm chip “+ …” để ghép từ khoá.'],
            ['Shorts', 'Xem video ngắn. LÊN = video trước, XUỐNG = video kế.'],
            ['Đăng ký', 'Danh sách kênh đã đăng ký và video mới nhất của họ.'],
            ['Thư viện', 'Lịch sử, xem nhiều nhất, yêu thích, xem sau.'],
            ['Tài khoản', 'Đăng nhập, mã khôi phục, đồng bộ, đổi mật khẩu; dùng chung với MUSIC.'],
            ['Cài đặt', 'Các lựa chọn của chế độ YouTube.']
          ]
        },
        {
          h: 'BẢNG NÚT NHANH (CH+ / CH− hoặc phím Đỏ)', rows: [
            ['Tìm kiếm (giữa)', 'Mở trang tìm kiếm và đưa con trỏ vào ô gõ.'],
            ['Trang chủ, Yêu thích, Đăng ký, Thư viện, Cài đặt', 'Nhảy thẳng tới các trang đó.'],
            ['Chế độ', 'Mở menu chuyển sang MUSIC, KARAOKE.']
          ]
        },
        {
          h: 'KHI ĐANG XEM VIDEO', rows: [
            ['Trái / Phải', 'Tua lùi / tới 10 giây (giữ phím = 30 giây).'],
            ['Lên', 'Hiện thanh và vào hàng nút dưới thanh thời gian; bấm Lên lần nữa để thoát khỏi hàng nút. (Trong Shorts: video trước.)'],
            ['Xuống', 'Hiện thanh và vào hàng nút dưới thanh thời gian (Chất lượng, Tốc độ, Thông tin…): Trái / Phải chọn nút, OK để mở. Bấm Xuống khi đang ở hàng nút để mở bảng thông tin. (Trong Shorts: video kế.)'],
            ['OK', 'Tạm dừng / phát tiếp.'],
            ['CH+ / CH−', 'Video kế / video trước.'],
            ['Phím Xanh lá / Vàng / Xanh dương', 'Tốc độ phát / Chất lượng / Thông tin.'],
            ['Thanh nút: ⏮ ⏪10s ⏯ 10s⏩ ⏭', 'Video trước, lùi 10 giây, phát / dừng, tiến 10 giây, video kế.'],
            ['Chất lượng', 'Tự động (tối đa 1080p) hoặc chọn 1080p, 720p, 480p, 360p.'],
            ['Tốc độ', '0.5x, 0.75x, 1x, 1.25x, 1.5x, 1.75x, 2x.'],
            ['Thông tin', 'Tiêu đề, lượt xem, thích / không thích; nút Mở kênh, Đăng ký, Yêu thích, Xem sau; mô tả, chương video, tải bình luận.'],
            ['Ô “Bài tiếp theo”', '20 giây cuối video, góc phải dưới hiện video kế tiếp.'],
            ['BACK', 'Đóng video, quay lại danh sách.']
          ]
        },
        {
          h: 'CÀI ĐẶT YOUTUBE – từng dòng', rows: [
            ['Hướng Dẫn Sử Dụng (xanh lá)', 'Chính là bảng bạn đang đọc.'],
            ['Vùng nội dung', 'Việt Nam hoặc Hoa Kỳ: quyết định video đề xuất / thịnh hành.'],
            ['Chất lượng mặc định', 'Tự động hoặc cố định 2160 / 1440 / 1080 / 720 / 480 / 360p.'],
            ['Tốc độ mặc định', 'Tốc độ phát khi mở video (1x, 1.25x, 1.5x, 2x, 0.75x, 0.5x).'],
            ['Tự phát video tiếp theo', 'BẬT: hết video tự sang video kế.'],
            ['Trình phát video', 'Tự động / Trực tiếp (video) / Trực tiếp (AVPlay) / YouTube nhúng. Áp dụng từ video kế tiếp.'],
            ['Trang phát (player.html)', 'Địa chỉ https của trang phát khi dùng YouTube nhúng. Để trống = mặc định.'],
            ['Máy chủ relay mặc định', 'Đặt lại thứ tự các máy chủ relay.'],
            ['Cập nhật ứng dụng', 'Ghi chú cập nhật, kiểm tra cập nhật ngay, khởi động lại để dùng bản mới, bật / tắt tự cập nhật từ GitHub.'],
            ['SponsorBlock', 'BẬT: tự bỏ qua đoạn quảng cáo, tự giới thiệu trong video.'],
            ['DeArrow – tiêu đề trung thực / ảnh bìa trung thực', 'BẬT: thay tiêu đề giật gân và ảnh bìa câu view bằng bản trung thực do cộng đồng đặt.'],
            ['Return YouTube Dislike', 'BẬT: hiện số lượt không thích và điểm đánh giá trong bảng thông tin.'],
            ['Ẩn Shorts trong danh sách', 'BẬT: danh sách không còn video ngắn.'],
            ['Lưu lịch sử xem', 'BẬT: ghi lại video đã xem (dùng chung với MUSIC) để gợi ý “Dành cho bạn”.'],
            ['Xoá lịch sử xem / Xoá lịch sử tìm kiếm', 'Xoá sạch mục tương ứng.']
          ]
        },
        {
          h: 'KỊCH BẢN DÙNG ĐỦ TÍNH NĂNG', steps: [
            'Vào Chế độ → YOUTUBE. Mở Tài khoản và đăng nhập (cùng tài khoản với MUSIC).',
            'Bấm vào ô tìm kiếm, gõ tên video; chọn chip “Video” hoặc “Kênh” cho đúng cái cần tìm.',
            'OK mở một video; bấm LÊN để hiện thanh nút, chọn “Chất lượng” 720p và “Tốc độ” 1.25x.',
            'Bấm XUỐNG mở Thông tin: bấm Yêu thích, + Xem sau, và Đăng ký kênh.',
            'BACK về danh sách, vào Đăng ký xem video mới của các kênh, vào Thư viện xem lại Yêu thích và Xem sau.',
            'Thử Shorts: LÊN / XUỐNG để đổi video.',
            'Vào Cài đặt bật SponsorBlock, DeArrow, Return YouTube Dislike; đặt Chất lượng mặc định phù hợp mạng.',
            'Bấm CH+ hoặc phím Đỏ để nhảy nhanh giữa các trang, hoặc Chế độ để quay về MUSIC.'
          ]
        }
      ]
    },

    /* =================================================== STIVI =================================================== */
    {
      id: 'stivi', title: 'STIVI',
      intro: 'Chế độ thứ 3: xem truyền hình trực tuyến bằng remote. Mở bằng Chế độ → STIVI; màn khởi động là hình nền chung của SPLAYER. Lần mở sau app vào thẳng STIVI cho đến khi bạn đổi chế độ.',
      blocks: [
        {
          h: 'ĐIỀU KHIỂN KHI XEM KÊNH', rows: [
            ['Phím số', 'Nhập số kênh để chuyển ngay.'],
            ['Lên / Xuống', 'Chuyển kênh kế tiếp / trước đó.'],
            ['Trái', 'Mở danh sách kênh.'],
            ['Giữ OK', 'Mở menu: đổi chế độ (MUSIC, KARAOKE / YOUTUBE / STIVI), tải lại danh sách, chất lượng, bộ phát, tỷ lệ hình, hẹn giờ tắt, thông tin máy / nhật ký lỗi.'],
            ['BACK', 'Đóng bảng đang mở; ở màn xem kênh thì thoát theo cách app hỏi.']
          ]
        },
        {
          h: 'ĐỔI CHẾ ĐỘ', steps: [
            'Trong MUSIC hoặc YOUTUBE: bấm nút Chế độ, chọn STIVI.',
            'Trong STIVI: giữ OK, chọn MUSIC, KARAOKE hoặc YOUTUBE ở đầu menu.'
          ]
        }
      ]
    }
  ];
})();
