/**
 * /hen — "Ghi chú hẹn" của Trạm in (repo quanlyfilein), lưu chung mọi máy.
 *
 * VÌ SAO: khách dặn qua chat (thường trả lời trên điện thoại) — chủ shop nhập ghi chú trên điện
 * thoại, nhưng tem in ở máy tính. Lưu trong trình duyệt thì máy in không biết. Để ở đây thì máy nào
 * mở Trạm in cũng thấy, nạp tem có đơn đó là ghi chú tự in lên tem.
 *
 *   GET  /hen                                      danh sách (tự bỏ dòng quá 45 ngày)
 *   POST /hen { viec:"ghi", dong:[{id, ma, text, luc, daIn}] }   thêm / sửa theo id
 *   POST /hen { viec:"xoa", id:[...] }                            xoá
 *
 * Firebase hen/<id>. Cùng khoá X-Khoa như /tru-ton. Không đụng tồn kho.
 */
import { json, loi, giongKhoa, layVe, taoFb, doc, thieuBien, themCors } from "./truton.js";

const GIU_NGAY = 45;
const cat = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const laId = v => /^[A-Za-z0-9_-]{4,40}$/.test(String(v || ""));

export async function hen(request, env) { return themCors(await henLoi(request, env)); }

async function henLoi(request, env) {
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
    const fb = taoFb(env, await layVe(env));
    if (request.method === "GET") {
      const tat = (await doc(fb, "hen")) || {};
      const han = Date.now() - GIU_NGAY * 864e5, cu = {};
      const dong = [];
      for (const [id, v] of Object.entries(tat)) {
        if (!v || Date.parse(v.luc || 0) < han) { cu[id] = null; continue; }
        dong.push({ id, ...v });
      }
      if (Object.keys(cu).length) await fb("hen", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(cu) });
      return json({ ok: true, dong });
    }
    let than;
    try { than = await request.json(); } catch (e) { return loi(400, "thieu_du_lieu", "thân yêu cầu không phải JSON"); }
    const vao = {};
    if (than && than.viec === "ghi" && Array.isArray(than.dong)) {
      for (const d of than.dong.slice(0, 500)) {
        if (!d || !laId(d.id) || !cat(d.ma, 40)) continue;
        vao[d.id] = { ma: cat(d.ma, 40), text: cat(d.text, 300), luc: cat(d.luc, 30) || new Date().toISOString(),
                      daIn: cat(d.daIn, 30) };
      }
    } else if (than && than.viec === "xoa" && Array.isArray(than.id)) {
      for (const id of than.id.slice(0, 500)) if (laId(id)) vao[id] = null;
    } else return loi(400, "viec_la", 'viec phải là "ghi" (kèm dong) hoặc "xoa" (kèm id)');
    if (Object.keys(vao).length) {
      const r = await fb("hen", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(vao) });
      if (!r.ok) throw new Error("ghi hen lỗi " + r.status);
    }
    return json({ ok: true, so: Object.keys(vao).length });
  } catch (e) {
    return loi(500, "loi_he_thong", String(e && e.message || e).slice(0, 200));
  }
}
