/**
 * Website enquiry → CRM. Keeps LEAD_API_KEY off the public page.
 * Works as a Cloudflare Pages Function (functions/api/enquiry.js) — set env vars CRM_URL and LEAD_API_KEY.
 * For Netlify/Vercel/Express, the body is the same: forward JSON to `${CRM_URL}/public/leads` with x-api-key.
 */
export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }
  if (!body || !body.name || !body.phone) return json({ ok: false, error: "name and phone required" }, 422);
  if (body.website) return json({ ok: true }); // honeypot
  delete body.form_type;
  if (!body.course) delete body.course;
  const r = await fetch(`${env.CRM_URL}/public/leads`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": env.LEAD_API_KEY },
    body: JSON.stringify(body),
  });
  return json({ ok: r.ok }, r.ok ? 200 : 502);
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
