// 維護工具：把 src/ 的 App 原始檔加密打包成 app.enc，或反向解開。
// 存取密碼只從環境變數讀取，不寫入任何檔案。
//
//   WC_PASS=存取密碼 node tools/pack.mjs pack            重新打包（沿用原資料金鑰，已啟用的裝置不受影響）
//   WC_PASS=存取密碼 node tools/pack.mjs pack --rotate   換新資料金鑰：所有裝置都要重新輸入存取密碼
//   WC_PASS=存取密碼 node tools/pack.mjs unpack          把 app.enc 解回 src/ 以便修改
//   WC_PASS=舊密碼 WC_NEWPASS=新密碼 node tools/pack.mjs passwd   只改存取密碼（已啟用的裝置不受影響）
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENC = join(ROOT, 'app.enc'), SRC = join(ROOT, 'src');
const FILES = ['app.html', 'rules.js'];
const ITER = 600000, { subtle } = globalThis.crypto;
const b64 = u => Buffer.from(u).toString('base64'), ub = s => new Uint8Array(Buffer.from(s, 'base64'));
const rnd = n => globalThis.crypto.getRandomValues(new Uint8Array(n));

async function pwKey(pw, salt, iter) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const enc = async (key, data) => { const iv = rnd(12); return { iv: b64(iv), ct: b64(new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, data))) }; };
const dec = async (key, iv, ct) => new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: ub(iv) }, key, ub(ct)));
const dkKey = raw => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

function need(name) {
  const v = process.env[name];
  if (!v) { console.error(`請以環境變數 ${name} 提供密碼`); process.exit(1); }
  if (name !== 'WC_PASS' || process.argv[2] !== 'unpack') if (v.length < 10) console.warn('提醒：存取密碼建議至少 10 個字元');
  return v;
}
async function openPkg(pw) {
  const p = JSON.parse(readFileSync(ENC, 'utf8'));
  let raw;
  try { raw = await dec(await pwKey(pw, ub(p.salt), p.iter), p.wiv, p.wk); }
  catch { console.error('存取密碼錯誤'); process.exit(1); }
  return { p, raw };
}
async function wrap(pw, raw) {
  const salt = rnd(16), w = await enc(await pwKey(pw, salt, ITER), raw);
  return { iter: ITER, salt: b64(salt), wiv: w.iv, wk: w.ct };
}

const cmd = process.argv[2], rotate = process.argv.includes('--rotate');
if (cmd === 'pack') {
  const pw = need('WC_PASS');
  const files = {};
  for (const f of FILES) files[f] = readFileSync(join(SRC, f), 'utf8');
  const fresh = rotate || !existsSync(ENC), raw = fresh ? rnd(32) : (await openPkg(pw)).raw;
  const body = await enc(await dkKey(raw), new TextEncoder().encode(JSON.stringify({ v: 1, files })));
  const out = { v: 1, ...(await wrap(pw, raw)), iv: body.iv, ct: body.ct };
  writeFileSync(ENC, JSON.stringify(out));
  console.log(`已打包 app.enc（${(JSON.stringify(out).length / 1024).toFixed(0)} KB）${fresh ? '，使用新資料金鑰（所有裝置須重新輸入存取密碼）' : ''}`);
} else if (cmd === 'unpack') {
  const { p, raw } = await openPkg(need('WC_PASS'));
  const { files } = JSON.parse(new TextDecoder().decode(await dec(await dkKey(raw), p.iv, p.ct)));
  mkdirSync(SRC, { recursive: true });
  for (const [f, t] of Object.entries(files)) writeFileSync(join(SRC, f), t);
  console.log('已解開到 src/：' + readdirSync(SRC).join('、'));
} else if (cmd === 'passwd') {
  const { p, raw } = await openPkg(need('WC_PASS'));
  const np = need('WC_NEWPASS');
  writeFileSync(ENC, JSON.stringify({ ...p, ...(await wrap(np, raw)) }));
  console.log('存取密碼已更換；已啟用的裝置不受影響，新裝置要用新密碼');
} else {
  console.log('用法：node tools/pack.mjs pack [--rotate] | unpack | passwd');
}
