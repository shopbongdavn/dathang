/**
 * Worker phục vụ trang tĩnh trong web/, kèm hai đường phụ:
 *
 *   /config.json  — địa chỉ Firebase (và Apps Script nếu còn dùng), lấy từ biến
 *                   môi trường (Settings -> Variables and Secrets). Không nằm
 *                   trong kho code, nên mở địa chỉ nào cũng nối sẵn mà không
 *                   phải nhập tay trên từng máy.
 *   /tru-ton      — bên shopbongda gọi vào để trừ / hoàn tồn khi có đơn web.
 *                   Xem src/truton.js và TRU-TON-WEB.md.
 *   /tra-ve       — bên quét mã gọi vào khi quét đơn trả về: tra ra mã đơn,
 *                   mã vận chuyển, SKU; và cộng lại tồn khi được xác nhận.
 *                   Xem src/trave.js và TRA-VE-KHO.md.
 *   /noi-ma       — bảng nối "mã vận đơn trả hàng" -> "mã đơn hàng", chủ shop
 *                   nạp từ file/trang của sàn. Không có nó thì đơn trả hàng
 *                   hoàn tiền quét không ra. Xem src/noima.js.
 *   /da-xuat     — lịch sử đơn đã xuất file in bên Trạm in (quanlyfilein), để
 *                   máy nào cũng chặn được xuất trùng. Xem src/daxuat.js.
 *   /hen         — ghi chú hẹn của Trạm in, nhập máy nào in máy nào cũng thấy. Xem src/hen.js.
 *   /img?u=...    — tải hộ ảnh sản phẩm. Ảnh trên CDN của sàn thường hết hạn
 *                   hoặc chặn nhúng từ trang khác, nên trang không tải thẳng được.
 *                   Lấy qua đây rồi lưu hẳn ảnh lại thì về sau không mất nữa.
 */

import { truTon } from "./truton.js";
import { traVe } from "./trave.js";
import { noiMa } from "./noima.js";
import { daXuat } from "./daxuat.js";
import { hen } from "./hen.js";

const ANH_TOI_DA = 8 * 1024 * 1024; // 8 MB, ảnh sản phẩm không bao giờ to hơn thế

/** Nhận ra ảnh theo mấy byte đầu, phòng khi CDN gắn nhãn sai (octet-stream…).
    Trả về content-type đúng, hoặc "" nếu không phải ảnh. */
function kieuAnh(b, nhan) {
  const chu = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && chu(1, 3) === "PNG") return "image/png";
  if (chu(0, 3) === "GIF") return "image/gif";
  if (chu(0, 4) === "RIFF" && chu(8, 4) === "WEBP") return "image/webp";
  if (chu(4, 4) === "ftyp") {
    const loai = chu(8, 4);
    if (/^avi[fs]$/.test(loai)) return "image/avif";
    if (/^(heic|heix|hevc|mif1|msf1)$/.test(loai)) return "image/heic";
  }
  return /^image\//i.test(nhan) ? nhan : "";
}

async function taiAnh(request) {
  const u = new URL(request.url).searchParams.get("u") || "";
  let dich;
  try {
    dich = new URL(u);
  } catch (e) {
    return new Response("địa chỉ ảnh không hợp lệ", { status: 400 });
  }
  if (dich.protocol !== "http:" && dich.protocol !== "https:") {
    return new Response("chỉ nhận http hoặc https", { status: 400 });
  }

  /* Mỗi CDN chặn kiểu khác nhau: có nơi đòi Referer đúng tên miền, có nơi
     (ảnh TikTok Shop) lại chặn đúng cái Referer lạ đó. Thử lần lượt, cái nào
     ra ảnh thì lấy. */
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36";
  const cachThu = [dich.origin + "/", "", "https://www.tiktok.com/", "https://shop.tiktok.com/"];
  let r = null, kieu = "", buf = null, loiCuoi = "";
  for (const ref of cachThu) {
    const h = { "user-agent": UA, "accept": "image/avif,image/webp,image/jpeg,image/png,*/*" };
    if (ref) h.referer = ref;
    try {
      r = await fetch(dich.toString(), { headers: h, cf: { cacheTtl: 300, cacheEverything: true } });
    } catch (e) { loiCuoi = "không tải được ảnh: " + e; continue; }
    if (!r.ok) { loiCuoi = "nguồn ảnh trả về " + r.status; continue; }
    const co = Number(r.headers.get("content-length") || 0);
    if (co > ANH_TOI_DA) return new Response("ảnh quá lớn", { status: 413 });
    buf = await r.arrayBuffer();
    if (buf.byteLength > ANH_TOI_DA) return new Response("ảnh quá lớn", { status: 413 });
    kieu = kieuAnh(new Uint8Array(buf.slice(0, 16)), r.headers.get("content-type") || "");
    if (kieu) break;
    loiCuoi = "địa chỉ này không phải ảnh (" + (r.headers.get("content-type") || "?") + ")";
    buf = null;
  }
  if (!buf) return new Response(loiCuoi || "không tải được ảnh", { status: loiCuoi.includes("không phải ảnh") ? 415 : 502 });
  r = { body: buf };
  return new Response(r.body, {
    headers: {
      "content-type": kieu,
      "cache-control": "public, max-age=300",
      "access-control-allow-origin": "*"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/config.json") {
      return new Response(JSON.stringify({
        // Firebase Realtime Database — cách đồng bộ chính
        fu: env.FIREBASE_URL || "",
        fm: env.FIREBASE_MA || "",
        // Khoá web của dự án Firebase. Khoá này vốn công khai, để lộ không sao —
        // thứ chặn người lạ là Rules bên Realtime Database, không phải khoá này.
        fk: env.FIREBASE_KEY || "",
        // Google Sheets — cách cũ, chỉ dùng khi chưa đặt Firebase
        u: env.SHEETS_URL || "",
        t: env.SHEETS_TOKEN || ""
      }), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          // không lưu đệm, để đổi mã bảo vệ là có hiệu lực ngay
          "cache-control": "no-store"
        }
      });
    }

    if (url.pathname === "/img") return taiAnh(request);
    if (url.pathname === "/tru-ton") return truTon(request, env);
    if (url.pathname === "/tra-ve") return traVe(request, env);
    if (url.pathname === "/noi-ma") return noiMa(request, env);
    if (url.pathname === "/da-xuat") return daXuat(request, env);
    if (url.pathname === "/hen") return hen(request, env);

    return env.ASSETS.fetch(request);
  }
};
