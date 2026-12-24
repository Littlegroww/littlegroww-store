const encoder = new TextEncoder();
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const bytesToHex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
const randomHex = (length = 32) => { const b = new Uint8Array(length); crypto.getRandomValues(b); return bytesToHex(b); };
async function digest(value) { return bytesToHex(await crypto.subtle.digest("SHA-256", encoder.encode(value))); }
async function passwordHash(password, salt) { const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]); const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: encoder.encode(salt), iterations: 310000, hash: "SHA-256" }, key, 256); return bytesToHex(bits); }
function safeEqual(a, b) { if (a.length !== b.length) return false; let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0; }
function cookie(request, name) { const raw = request.headers.get("Cookie") || ""; const found = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "=")); return found ? decodeURIComponent(found.slice(name.length + 1)) : ""; }
function sessionCookie(value, maxAge) { return `lg_session=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`; }
async function body(request) { try { return await request.json(); } catch { return null; } }
async function admin(request, env) { const token = cookie(request, "lg_session"); if (!token) return null; const tokenHash = await digest(token); const row = await env.DB.prepare("SELECT admins.email FROM sessions JOIN admins ON admins.id = sessions.admin_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?").bind(tokenHash, Date.now()).first(); return row || null; }
async function handleApi(request, env) {
  const url = new URL(request.url); const path = url.pathname; const method = request.method;
  if (!env.DB) return json({ error: "Database binding DB is not configured." }, 503);
  const adminCount = await env.DB.prepare("SELECT COUNT(*) AS count FROM admins").first();
  if (path === "/api/session" && method === "GET") { const who = await admin(request, env); return json({ setupComplete: Number(adminCount.count) > 0, authenticated: !!who, email: who?.email || null }); }
  if (path === "/api/setup" && method === "POST") {
    if (Number(adminCount.count) > 0) return json({ error: "Admin setup has already been completed." }, 409);
    const data = await body(request); if (!data || !data.email || !data.password || !data.setupToken) return json({ error: "Email, password, and setup token are required." }, 400);
    if (!env.ADMIN_SETUP_TOKEN || !safeEqual(String(data.setupToken), env.ADMIN_SETUP_TOKEN)) return json({ error: "The setup token is incorrect." }, 403);
    const email = String(data.email).trim().toLowerCase(); const password = String(data.password);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
    if (password.length < 12 || password.length > 200) return json({ error: "Use a password between 12 and 200 characters." }, 400);
    const salt = randomHex(16); const hash = await passwordHash(password, salt); await env.DB.prepare("INSERT INTO admins (email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?)").bind(email, hash, salt, Date.now()).run();
    return json({ ok: true });
  }
  if (path === "/api/login" && method === "POST") {
    const data = await body(request); if (!data?.email || !data?.password) return json({ error: "Email and password are required." }, 400);
    const email = String(data.email).trim().toLowerCase(); const row = await env.DB.prepare("SELECT id, email, password_hash, password_salt FROM admins WHERE email = ?").bind(email).first();
    const candidate = row ? await passwordHash(String(data.password), row.password_salt) : await passwordHash(String(data.password), "invalid-user-salt");
    if (!row || !safeEqual(candidate, row.password_hash)) return json({ error: "Email or password is incorrect." }, 401);
    const token = randomHex(32); await env.DB.prepare("INSERT INTO sessions (admin_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)").bind(row.id, await digest(token), Date.now() + 7 * 24 * 60 * 60 * 1000, Date.now()).run();
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(token, 604800) });
  }
  if (path === "/api/logout" && method === "POST") { const token = cookie(request, "lg_session"); if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await digest(token)).run(); return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) }); }
  const who = await admin(request, env); if (!who) return json({ error: "Please sign in to continue." }, 401);
  if (path === "/api/products" && method === "GET") { const { results } = await env.DB.prepare("SELECT id, name, price, description, image_url AS imageUrl, active FROM products ORDER BY created_at DESC").all(); return json({ products: results }); }
  if (path === "/api/products" && method === "POST") { const d = await body(request); if (!d || !String(d.name || "").trim() || !Number.isFinite(Number(d.price)) || Number(d.price) < 0) return json({ error: "A product name and valid non-negative price are required." }, 400); const id = randomHex(12); await env.DB.prepare("INSERT INTO products (id,name,price,description,image_url,active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)").bind(id,String(d.name).trim(),Number(d.price),String(d.description||""),String(d.imageUrl||""),d.active === false ? 0 : 1,Date.now(),Date.now()).run(); return json({ ok:true,id },201); }
  const match = path.match(/^\/api\/products\/([a-f0-9]+)$/);
  if (match && method === "PUT") { const d = await body(request); if (!d || !String(d.name||"").trim() || !Number.isFinite(Number(d.price)) || Number(d.price)<0) return json({error:"A product name and valid non-negative price are required."},400); const result = await env.DB.prepare("UPDATE products SET name=?,price=?,description=?,image_url=?,active=?,updated_at=? WHERE id=?").bind(String(d.name).trim(),Number(d.price),String(d.description||""),String(d.imageUrl||""),d.active===false?0:1,Date.now(),match[1]).run(); return result.meta.changes ? json({ok:true}) : json({error:"Product not found."},404); }
  if (match && method === "DELETE") { const result = await env.DB.prepare("DELETE FROM products WHERE id=?").bind(match[1]).run(); return result.meta.changes ? json({ok:true}) : json({error:"Product not found."},404); }
  return json({ error: "Not found." }, 404);
}
export default { async fetch(request, env) { const url = new URL(request.url); if (url.pathname.startsWith("/api/")) { if (request.method === "OPTIONS") return new Response(null,{status:204,headers:{ "access-control-allow-origin":url.origin,"access-control-allow-methods":"GET,POST,PUT,DELETE,OPTIONS","access-control-allow-headers":"content-type","access-control-allow-credentials":"true" }}); return handleApi(request,env); } if (!env.ASSETS) return new Response("Static assets binding is not configured.",{status:503}); return env.ASSETS.fetch(request); } };