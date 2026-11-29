/**
 * /da-xuat — lịch sử đơn ĐÃ XUẤT FILE IN bên Trạm in (repo quanlyfilein).
 *
 * VÌ SAO CẦN:
 * Trạm in chạy trên nhiều máy (laptop, PC, máy mới) và nhiều profile. Lỡ nạp lại
 * file tem cũ rồi xuất lần nữa là in trùng, giao trùng. Lịch sử nằm riêng trong
 * từng trình duyệt thì máy này không biết máy kia đã xuất. Để ở đây thì máy nào
 * cũng tra được chung một chỗ.
 *
 *   GET  /da-xuat?tu=YYYY-MM-DD           các đơn đã xuất từ ngày đó (mặc định 45 ngày)
 *   POST /da-xuat { viec:"ghi", dong:[{ track, don, san, dv, file, luc, may }] }
 *   POST /da-xuat { viec:"xoa", dong:[{ ngay, k }] }   cho phép xuất lại đơn đó
 *
 * Lưu ở da-xuat/<ngày VN>/<khoá>, khoá = mã vận đơn chuẩn hoá (không có thì "D"+mã
 * đơn). Chia theo ngày để đọc "từ ngày X" chỉ một lượt gọi, khỏi kéo cả năm về.
 *
 * Dùng chung khoá TRU_TON_KHOA như /tru-ton (header X-Khoa). KHÔNG đụng tồn kho,
 * nên không xếp hàng chung khoá web_khoa.
 */

import { json, loi, chuanMa, giongKhoa, layVe, taoFb, thieuBien, themCors, gioVN } from "./truton.js";

const GHI_TOI_DA = 3000;
const NGAY_MAC_DINH = 45;
const laNgay = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
const cat = (v, n) => String(v == null ? "" : v).trim().slice(0, n);

function khoaDong(track, don) {
  const t = chuanMa(track);
  if (t) return t;
  const d = chuanMa(don);
  return d ? "D" + d : "";
}

function ngayTruoc(n) {
  return new Date(Date.now() + 7 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
}

async function docTu(env, ve, tu) {
  const goc = String(env.FIREBASE_URL).replace(/\/+$/, "") + "/" + env.FIREBASE_MA;
  const u = goc + "/da-xuat.json?orderBy=" + encodeURIComponent('"$key"') + "&startAt="
    + encodeURIComponent('"' + tu + '"') + "&access_token=" + encodeURIComponent(ve);
  const r = await fetch(u);
  if (!r.ok) throw new Error("đọc da-xuat lỗi " + r.status);
  const cay = (await r.json()) || {};
  const dong = [];
  for (const [ngay, ds] of Object.entries(cay)) {
    for (const [k, v] of Object.entries(ds || {})) dong.push({ ngay, k, ...v });
  }
  dong.sort((a, b) => String(b.luc || "") < String(a.luc || "") ? -1 : 1);
  return dong;
}

async function ghi(fb, dong) {
  const { d } = gioVN();
  const vao = {};
  const bo = [];
  for (const x of dong) {
    const track = cat(x && x.track, 60), don = cat(x && x.don, 60);
    const k = khoaDong(track, don);
    if (!k) { bo.push({ ly_do: "thieu_ma" }); continue; }
    vao[k] = {
      track, don,
      san: cat(x.san, 12), dv: cat(x.dv, 40), file: cat(x.file, 120),
      luc: cat(x.luc, 30) || new Date().toISOString(), may: cat(x.may, 40)
    };
  }
  const so = Object.keys(vao).length;
  if (so) {
    const r = await fb("da-xuat/" + d, {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(vao)
    });
    if (!r.ok) throw new Error("ghi da-xuat lỗi " + r.status);
  }
  return { ok: true, ngay: d, da_ghi: so, bo_qua: bo };
}

async function xoa(fb, dong) {
  const theoNgay = {};
  for (const x of dong) {
    const ngay = String(x && x.ngay || ""), k = chuanMa(x && x.k);
    if (!laNgay(ngay) || !k) continue;
    (theoNgay[ngay] = theoNgay[ngay] || {})[k] = null;
  }
  let so = 0;
  for (const [ngay, vao] of Object.entries(theoNgay)) {
    const r = await fb("da-xuat/" + ngay, {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(vao)
    });
    if (!r.ok) throw new Error("xoá da-xuat lỗi " + r.status);
    so += Object.keys(vao).length;
  }
  return { ok: true, da_xoa: so };
}

export async function daXuat(request, env) {
  return themCors(await daXuatLoi(request, env));
}

async function daXuatLoi(request, env) {
  if (request.method === "OPTIONS") {
    const r = new Response(null, { status: 204 });
    r.headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    r.headers.set("access-control-allow-headers", "content-type, x-khoa, X-Khoa");
    r.headers.set("access-control-max-age", "86400");
    return r;
  }
  if (request.method !== "GET" && request.method !== "POST") return loi(405, "chi_nhan_get_post");
  if (thieuBien(env).length) return loi(503, "chua_cai_dat");
  if (!(await giongKhoa(request.headers.get("X-Khoa") || "", env.TRU_TON_KHOA))) return loi(401, "khoa_sai");

  try {
    const ve = await layVe(env);
    if (request.method === "GET") {
      const tu = new URL(request.url).searchParams.get("tu");
      const tuNgay = laNgay(tu) ? tu : ngayTruoc(NGAY_MAC_DINH);
      const dong = await docTu(env, ve, tuNgay);
      return json({ ok: true, tu: tuNgay, so: dong.length, dong });
    }
    let than;
    try { than = await request.json(); } catch (e) { return loi(400, "thieu_du_lieu", "thân yêu cầu không phải JSON"); }
    const dong = than && Array.isArray(than.dong) ? than.dong : null;
    if (!dong) return loi(400, "thieu_du_lieu", 'thiếu mảng "dong"');
    if (dong.length > GHI_TOI_DA) return loi(400, "qua_nhieu", "mỗi lần tối đa " + GHI_TOI_DA + " dòng");
    const fb = taoFb(env, ve);
    if (than.viec === "xoa") return json(await xoa(fb, dong));
    if (than.viec === "ghi") return json(await ghi(fb, dong));
    return loi(400, "viec_la", 'viec phải là "ghi" hoặc "xoa"');
  } catch (e) {
    return loi(500, "loi_he_thong", String(e && e.message || e).slice(0, 200));
  }
}
