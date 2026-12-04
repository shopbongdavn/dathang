# Trừ tồn khi có đơn web — trả lời bên shopbongda

Trả lời tài liệu *"Trừ tồn khi có đơn: shopbongda → Ijomi"*. Đã làm đúng theo
đề nghị bên đó, kèm vài chi tiết nói rõ dưới đây.

---

## Bốn thứ bên shopbongda cần

| # | Thứ | Trả lời |
|---|---|---|
| 1 | Đường dẫn đầy đủ | `https://<địa chỉ phần mềm kho>/tru-ton` — chủ shop chép đúng từ **Cài đặt → Đơn từ web** |
| 2 | Khoá `X-Khoa` | chủ shop gửi riêng, **không** nằm trong tài liệu này |
| 3 | Chống trùng theo `ma_don` | **Có.** Khoá là `ma_don` + `viec`, trừ và ghi dấu trong cùng một lần ghi |
| 4 | Tồn không đủ | **Trừ đủ, cho xuống âm**, trả kèm `canh_bao` |

---

## Gọi thế nào

Y hệt tài liệu bên đó đề nghị:

```
POST https://<địa chỉ phần mềm kho>/tru-ton
Content-Type: application/json
X-Khoa: <khoá>

{ "ma_don": "LP41736744", "viec": "tru",
  "hang": [ { "sku": "ij-alpha3-xn", "size": "40", "so_luong": 1 } ] }
```

`viec` là `"tru"`, `"hoan"` hoặc `"tay"`. `so_luong` luôn là số nguyên dương.

**Gộp nhiều đơn vào một lệnh.** Mỗi dòng hàng nhận thêm hai trường **không bắt
buộc** để Nhật ký hiện đúng đơn nào:

```json
{ "sku": "ij-cc-h", "size": "39", "so_luong": 2,
  "track": "862544773800", "don": "586374493940778691" }
```

`track` là mã vận đơn, `don` là mã đơn — mỗi cái tối đa 40 ký tự. Hai dòng cùng
mã cùng size thì cộng dồn số lượng và **gộp cả hai danh sách mã**. Không gửi thì
Nhật ký dùng `ma_don` chung như trước. Hai trường này chỉ để hiển thị, không
ảnh hưởng việc trừ hay chống trùng — chống trùng vẫn theo `ma_don`.

**`viec: "tay"` — ghi nhắc "cần trừ tay", không đụng tồn.** Bên gọi gặp mã kho
chưa khai hoặc size kho không có thì `tru` trả `409`; thay vì để chủ shop không
biết, gọi lại cùng những dòng đó với `viec: "tay"`:

```json
{ "ma_don": "Tiktok 02-10 tay a1b2", "viec": "tay",
  "hang": [ { "sku": "neo3-tx", "size": "42", "so_luong": 1,
              "track": "862111222333", "don": "586374493940778691",
              "ly": "kho chưa khai mã này" } ] }
```

Mỗi dòng ghi vào `tay/<id>` và hiện thành **băng đỏ ngay trên Nhật ký** trong
phần mềm kho, kèm số đỏ ⚠ trên tab: mã gì, size nào, mấy đôi, vì sao, đơn nào,
mã vận đơn nào. Trừ tay xong bấm **Đã trừ** là mất. `ly` không bắt buộc, tối đa
80 ký tự. **Không** đổi tồn, **không** tạo lượt xuất, nên mã chưa khai trong kho
cũng ghi được. Chống trùng vẫn theo `ma_don` + `viec`, nên dùng `ma_don` khác
với lệnh `tru` của cùng mẻ đó.

**Gọi thẳng từ trình duyệt được.** `/tru-ton` trả kèm
`access-control-allow-origin: *` cho cả `GET`, `POST` và `OPTIONS` (preflight),
nên trang bên shopbongda gọi trực tiếp từ trình duyệt của chủ shop cũng chạy.
Chặn cửa vẫn là khoá `X-Khoa` — mở CORS không làm yếu chỗ đó, và vì dùng `*`
nên trình duyệt không bao giờ gửi kèm cookie.

Muốn biết đường đã bật chưa thì `GET` cùng địa chỉ, không cần khoá:

```json
{ "ok": true, "san_sang": true, "thieu": [] }
```

`san_sang: false` nghĩa là bên kho chưa cài xong — `thieu` liệt kê tên biến còn
thiếu (chỉ tên, không bao giờ có giá trị).

---

## Trả về

**Trừ / hoàn xong**

```json
{ "ok": true, "ma_don": "LP41736744", "da_lam": true,
  "ton_moi": { "ij-alpha3-xn": { "40": 4 } } }
```

`ton_moi` là số sau khi làm, luôn là **số** — kể cả khi ô đang khoá `"N12"` thì
vẫn trả `11`, còn trong kho vẫn giữ nguyên chữ N (`"N11"`).

**Gọi lại đơn đã làm** — vẫn `200`, không làm lần nữa:

```json
{ "ok": true, "ma_don": "LP41736744", "da_lam": false,
  "ly_do": "da_lam_truoc_do", "luc": "2026-09-26T03:12:09.114Z",
  "ton_moi": { "ij-alpha3-xn": { "40": 4 } } }
```

`ton_moi` ở đây là số lúc làm lần đầu, không phải số hiện tại.

**Tồn không đủ** — vẫn trừ, xuống âm:

```json
{ "ok": true, "ma_don": "LP80000000", "da_lam": true,
  "ton_moi": { "ij-alpha3-xn": { "42": -2 } },
  "canh_bao": [ { "sku": "ij-alpha3-xn", "size": "42", "truoc": 1, "mua": 3 } ] }
```

---

## Lỗi

Sai một dòng là không trừ dòng nào.

| Tình huống | HTTP | `loi` | Gọi lại? |
|---|---|---|---|
| Thiếu / sai `X-Khoa` | 401 | `khoa_sai` | không — sửa khoá |
| Thân không phải JSON, thiếu `ma_don`, `hang` rỗng, `so_luong` không phải số nguyên dương, `viec` không phải `tru`/`hoan`/`tay` | 400 | `thieu_du_lieu` | không — sửa dữ liệu |
| `sku` không có bên kho | 409 | `sku_khong_co` | không — báo chủ shop |
| `size` ngoài dải của mã đó | 409 | `size_khong_co` | không — báo chủ shop |
| Hoàn đơn chưa từng trừ | 409 | `chua_tru` | không |
| Bên kho chưa cài xong | 503 | `chua_cai_dat` | có, lượt sau |
| Đang xử lý đơn khác quá 6 giây | 503 | `dang_ban` | có, lượt sau |
| Lỗi bên trong | 500 | `loi_he_thong` | có, lượt sau |

`chi_tiet` đi kèm khi có, ví dụ `"ij-alpha3-zz / 42"`.

Gọn lại: **4xx thì đừng gọi lại** (gọi bao nhiêu lần cũng thế), **5xx thì gọi
lại lượt sau** (phần chống trùng lo việc gọi lặp).

---

## Mấy chỗ nói thêm

**Mã SKU và size.** Không phân biệt hoa thường, bỏ khoảng trắng hai đầu. Mã phụ
(mã cũ) đã khai trong kho cũng nhận, tự quy về mã chính. Hai dòng cùng mã cùng
size trong một đơn thì cộng dồn.

**Hàng không có size** (phụ kiện: tất, túi…): gửi `size` để trống hoặc bỏ hẳn
trường đó. Gửi kèm size gì cũng được, bên kho bỏ qua và trừ vào ô duy nhất
`"SL"`. Mã giày mà thiếu size thì vẫn trả `409 size_khong_co`.

**Mã phối** (vd `x-gtnxanhhong`): trừ y như khi chủ shop xuất tay — dùng đôi phối
có sẵn trước, thiếu thì tách một đôi mỗi màu ra ghép. `ton_moi` khi đó có cả
hai mã màu.

**Hoàn** theo đúng các dòng lúc trừ, không theo `hang` gửi kèm lệnh hoàn. Nếu
`hang` khác lúc trừ thì vẫn hoàn theo lúc trừ và báo
`canh_bao: [{ "ly_do": "hang_khac_luc_tru", "luc_tru": [...] }]`. Trả hàng một
phần chưa hỗ trợ — một đơn hoàn một lần.

**Chủ shop đã huỷ tay** đơn đó trong phần mềm kho rồi thì lệnh hoàn không cộng
lần hai: trả `200`, `da_lam: true`, kèm
`canh_bao: [{ "ly_do": "da_huy_trong_phan_mem", ... }]`.

**Trả lời nhanh.** Thường dưới 1 giây. Hai lượt gọi đến cùng lúc thì xếp hàng
(tối đa 6 giây), quá thì `503 dang_ban`.

**Đơn web hiện trong phần mềm kho** như mọi đơn khác: vào Nhật ký với nhãn
*Web* và mã `LP…`, được tính vào Bán chạy, huỷ được ở tab Huỷ đơn bằng mã `LP…`.

## `/da-xuat` — lịch sử đơn đã xuất file in (Trạm in)

Trạm in (`quanlyfilein`) ghi lại mỗi đơn đã xuất file in, để máy nào nạp lại tem cũ
cũng bị chặn xuất trùng. Cùng khoá `X-Khoa`, không đụng tồn kho.

| Gọi | Làm gì |
|---|---|
| `GET /da-xuat?tu=YYYY-MM-DD` | các đơn đã xuất từ ngày đó (bỏ trống = 45 ngày gần nhất) |
| `POST /da-xuat {"viec":"ghi","dong":[{track,don,san,dv,file,luc,may}]}` | ghi các đơn vừa xuất |
| `POST /da-xuat {"viec":"xoa","dong":[{ngay,k}]}` | bỏ khỏi lịch sử để cho xuất lại |

Lưu ở Firebase `da-xuat/<ngày giờ VN>/<khoá>`, khoá = mã vận đơn chỉ còn chữ + số
(không có mã vận đơn thì `D` + mã đơn).

## `/hen` — ghi chú hẹn của Trạm in, dùng chung mọi máy

Chủ shop nhập "khách dặn" (theo mã đơn / mã vận đơn) ở máy nào, máy in tem cũng thấy. Cùng khoá `X-Khoa`.

| Gọi | Làm gì |
|---|---|
| `GET /hen` | danh sách (tự dọn dòng quá 45 ngày) |
| `POST /hen {"viec":"ghi","dong":[{id,ma,text,luc,daIn}]}` | thêm / sửa theo `id` |
| `POST /hen {"viec":"xoa","id":[...]}` | xoá |

Firebase `hen/<id>`.
