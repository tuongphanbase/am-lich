# Lịch âm dương

Trang lịch âm dương Việt Nam và bot email nhắc trước rằm, mùng một, ngày lễ, ngày giỗ.

Trang: https://tuongphanbase.github.io/am-lich/

## Trang web

Không cần máy chủ hay mạng: lịch được tính ngay trong trình duyệt bằng `amlich.js`
(thuật toán âm lịch của Hồ Ngọc Đức, giờ Việt Nam UTC+7, năm 1900 đến 2100).

- `index.html`: lịch tháng (ngày dương, ngày âm, rằm, mùng một, ngày lễ), chi tiết ngày
  (can chi, tiết khí, giờ hoàng đạo), các ngày sắp tới, đổi ngày âm dương, ngày giỗ riêng
  (lưu trong trình duyệt).
- `in.html`: tờ lịch để in, cả năm (`in.html?y=2027`) hoặc một tháng (`in.html?y=2027&m=2`).
- `kindle.html`: bản đen trắng chữ to cho trình duyệt Kindle, chuyển tháng bằng liên kết.

Mã trang viết theo ES5 để chạy được trên trình duyệt cũ của Kindle.

## Bot email

`.github/workflows/send-am-lich.yml` chạy mỗi sáng từ 6 giờ (giờ Việt Nam). Nếu sắp tới có
rằm, mùng một, ngày nghỉ lễ, ngày lớn (Tết, Giỗ tổ, Trung thu, Vu Lan, ông Táo...) hoặc ngày
giỗ trong `ngay-rieng.json`, bot gửi một email. Ngày không có gì thì không gửi.

Mặc định: báo trước 1 ngày cho mọi dịp, báo thêm trước 7 ngày cho ngày lớn và ngày giỗ.
Khoảng 40 email một năm.

### Cần thêm secrets

Settings → Secrets and variables → Actions → New repository secret:

- `GMAIL_ADDRESS`: địa chỉ Gmail gửi đi
- `GMAIL_APP_PASSWORD`: mật khẩu ứng dụng của Gmail đó
- `AM_LICH_RECIPIENT`: địa chỉ nhận (nhiều địa chỉ thì cách nhau bằng dấu phẩy)

Chưa có secrets thì bot vẫn chạy nhưng bỏ qua bước gửi và để lại cảnh báo.

### Tuỳ chọn (Repository variables)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `DAYS_BEFORE` | `1` | báo trước bao nhiêu ngày, mọi dịp (`0` là báo đúng ngày) |
| `MAJOR_DAYS_BEFORE` | `7,1` | báo trước cho ngày lớn và ngày giỗ |
| `INCLUDE_MOON` | `true` | `false` để bỏ rằm, mùng một |
| `MINOR_HOLIDAYS` | `false` | `true` để báo cả ngày lễ nhỏ (Valentine, 20/11, Noel...) |

### Ngày giỗ, ngày riêng

`ngay-rieng.json`, ngày âm lịch, lặp lại mỗi năm:

```json
[
  { "name": "Giỗ ông nội", "day": 12, "month": 3 }
]
```

Tháng thiếu thì ngày 30 tính vào ngày 29. Trang web có mục "Cho bot email" để chép sẵn đoạn này.

## Mã

- `amlich.js`: lịch âm cho trang web. `am_lich.py`: bản Python cho bot. Hai bản được kiểm với
  cùng bảng mẫu `tests/fixtures/sample.json` (tạo bằng `node tools/make-fixture.js`), nên sửa
  thuật toán thì sửa cả hai và tạo lại bảng mẫu.
- `botkit.py`: bản sao từ `tuongphanbase/emailer-dashboard`, đừng sửa ở đây. Sửa ở
  emailer-dashboard rồi chạy `python tools/sync_botkit.py .. --add am-lich`.

```
python -m unittest discover tests     # bot, am_lich.py, botkit
node --test test/*.test.js            # amlich.js, các trang
python am_lich_emailer.py preview     # xem thử email, không gửi
```
