/* Stash 第三方服务检测磁贴
 * 一个脚本服务全部磁贴，通过 argument 的 name 区分：ip / dns / browser / ai / social / media
 * 结果只是"间接信号"（可达性、地区限制、Cloudflare 挑战、IP 画像），不等于真实登录或风控结果。
 */

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const COLOR = { ok: '#2E7D32', warn: '#E65100', bad: '#B71C1C', info: '#37474F' };
const MARK = { ok: '✓', warn: '⚠', bad: '✗' };
const RANK = { ok: 0, warn: 1, bad: 2 };

// 可按需修改：Netflix 测试片 ID（一部非自制、一部自制）
const NETFLIX_IDS = ['81280792', '70143836'];

// ───────── 服务清单（可自行增删）─────────
const AI = [
  { n: 'ChatGPT', u: 'https://chatgpt.com/' },
  { n: 'Codex/API', u: 'https://api.openai.com/v1/models', okStatus: [401], block: /unsupported_country_region_territory/i },
  { n: 'Claude', u: 'https://claude.ai/', block: /app-unavailable-in-region/i },
  { n: 'Gemini', u: 'https://gemini.google.com/app', block: /isn['’]t (currently )?supported in your country|not (currently )?available in your (country|region)/i },
  { n: 'Grok', u: 'https://grok.com/' },
  { n: 'Copilot', u: 'https://copilot.microsoft.com/' },
  { n: 'Meta AI', u: 'https://www.meta.ai/' },
  { n: 'MUSE', u: 'https://muse.ai/' },
];
const SOCIAL = [
  { n: 'Google 账号', u: 'https://accounts.google.com/signin/v2/identifier?hl=en' },
  { n: 'Google Voice', u: 'https://voice.google.com/', block: /isn['’]t available in your (country|region)|not available in your (country|region)/i },
  { n: 'TikTok', u: 'https://www.tiktok.com/' },
  { n: 'Facebook', u: 'https://www.facebook.com/' },
  { n: 'Instagram', u: 'https://www.instagram.com/' },
  { n: 'WhatsApp', u: 'https://web.whatsapp.com/' },
  { n: 'Threads', u: 'https://www.threads.net/' },
];
const MEDIA = [
  { n: 'YouTube', u: 'https://www.youtube.com/premium', block: /Premium is not available in your country/i, region: /"GL":"([A-Z]{2})"/ },
  { n: 'Netflix', special: 'netflix' },
  { n: 'Disney+', u: 'https://www.disneyplus.com/', blockLoc: /unavailable/i },
  { n: 'Spotify', u: 'https://open.spotify.com/' },
];

// ───────── 工具函数 ─────────
function readArg() {
  try { return JSON.parse(typeof $argument !== 'undefined' ? $argument : '{}'); } catch (e) { return {}; }
}

function get(url, o) {
  o = o || {};
  return new Promise(function (resolve) {
    const t0 = Date.now();
    $httpClient.get({ url: url, headers: Object.assign({ 'User-Agent': UA }, o.headers || {}), timeout: o.timeout || 8 }, function (err, resp, body) {
      const h = {};
      if (resp && resp.headers) Object.keys(resp.headers).forEach(function (k) { h[k.toLowerCase()] = String(resp.headers[k]); });
      resolve({ err: err, status: resp ? resp.status : 0, headers: h, body: typeof body === 'string' ? body : '', ms: Date.now() - t0 });
    });
  });
}

async function getJSON(url, o) {
  const r = await get(url, o);
  let j = null;
  try { j = JSON.parse(r.body); } catch (e) {}
  return { r: r, j: j || {} };
}

function isCF(r) {
  if ((r.headers['cf-mitigated'] || '').toLowerCase() === 'challenge') return true;
  return [403, 429, 503].indexOf(r.status) >= 0 && /just a moment|challenge-platform|cf-chl/i.test(r.body);
}

function judge(r, s) {
  const loc = r.headers.location || '';
  if (r.err || !r.status) return ['bad', '无法连接'];
  if (isCF(r)) return ['warn', 'Cloudflare 挑战'];
  if (/google\.com\/sorry/i.test(loc) || /google\.com\/sorry/i.test(r.body.slice(0, 3000))) return ['warn', '触发验证码(风控)'];
  if (s.block && (s.block.test(loc) || s.block.test(r.body))) return ['bad', '地区不支持'];
  if (s.blockLoc && s.blockLoc.test(loc)) return ['bad', '地区不支持'];
  if (r.status === 451) return ['bad', '地区封锁(451)'];
  if (r.status === 403) return ['bad', '403 拒绝'];
  if (r.status === 429) return ['warn', '被限流(429)'];
  if (s.okStatus && s.okStatus.indexOf(r.status) >= 0) return ['ok', '可达'];
  if (r.status >= 200 && r.status < 400) return ['ok', '可用'];
  return ['warn', 'HTTP ' + r.status];
}

async function checkOne(s) {
  if (s.special === 'netflix') return netflix(s);
  const r = await get(s.u);
  const j = judge(r, s);
  let extra = '';
  if (s.region) { const m = r.body.match(s.region); if (m) extra = ' ' + m[1]; }
  return { n: s.n, lv: j[0], t: j[1] + extra + ' ' + r.ms + 'ms' };
}

async function netflix(s) {
  const rs = await Promise.all(NETFLIX_IDS.map(function (id) { return get('https://www.netflix.com/title/' + id); }));
  if (rs.every(function (r) { return r.err || !r.status; })) return { n: s.n, lv: 'bad', t: '无法连接' };
  if (rs.some(isCF)) return { n: s.n, lv: 'warn', t: 'Cloudflare 挑战' };
  const okc = rs.filter(function (r) { return r.status === 200; }).length;
  let region = '';
  for (let i = 0; i < rs.length; i++) {
    const m = rs[i].body.match(/"requestCountry":\{"id":"([A-Z]{2})"/);
    if (m) { region = ' ' + m[1]; break; }
  }
  if (okc === rs.length) return { n: s.n, lv: 'ok', t: '完整解锁' + region };
  if (okc > 0) return { n: s.n, lv: 'warn', t: '部分解锁(可能仅自制剧)' + region };
  return { n: s.n, lv: 'bad', t: '不可用或被封锁' };
}

async function listTile(cfg) {
  const rows = await Promise.all(cfg.list.map(checkOne));
  let worst = 'ok';
  rows.forEach(function (x) { if (RANK[x.lv] > RANK[worst]) worst = x.lv; });
  return {
    title: cfg.title,
    content: rows.map(function (x) { return MARK[x.lv] + ' ' + x.n + '：' + x.t; }).join('\n'),
    icon: cfg.icon,
    backgroundColor: COLOR[worst],
  };
}

// ───────── 出口 IP 磁贴（多源一致性 + IP 变化提醒）─────────
async function ipTile() {
  const res = await Promise.all([
    getJSON('https://my.ippure.com/v1/info'),
    getJSON('http://ip-api.com/json/?lang=zh-CN&fields=status,country,countryCode,regionName,city,isp,as,proxy,hosting,mobile,query'),
    getJSON('https://ipinfo.io/json'),
    getJSON('https://api.ipapi.is/'),
    get('https://api.ipify.org'),
    get('https://api6.ipify.org'),
  ]);
  const pure = res[0].j, ipapi = res[1].j, info = res[2].j, apis = res[3].j;
  const v4t = res[4].body.trim(), v6t = res[5].body.trim();
  const ip4 = /^\d+\.\d+\.\d+\.\d+$/.test(v4t) ? v4t : '';
  const ip6 = !res[5].err && /:/.test(v6t) && v6t.length < 50 ? v6t : '';
  if (!ip4 && !ip6 && !pure.ip && !ipapi.query) {
    return { title: '出口 IP', content: '所有来源均无法连接', icon: 'network', backgroundColor: COLOR.bad };
  }

  // 一致性
  const cc = [pure.countryCode, ipapi.countryCode, info.country, apis.location && apis.location.country_code].filter(Boolean);
  const ccSame = cc.length > 0 && cc.every(function (c) { return c === cc[0]; });
  const ips = [pure.ip, ipapi.query, info.ip, apis.ip].filter(Boolean);
  const known = [ip4, ip6].filter(Boolean);
  const ipSame = known.length === 0 || ips.every(function (x) { return known.indexOf(x) >= 0; });

  // 画像
  const fraud = typeof pure.fraudScore === 'number' ? pure.fraudScore : null;
  const resi = pure.isResidential;
  const hosting = !!(ipapi.hosting || apis.is_datacenter);
  const flags = [];
  if (ipapi.proxy || apis.is_proxy) flags.push('代理');
  if (apis.is_vpn) flags.push('VPN');
  if (apis.is_tor) flags.push('Tor');
  if (hosting) flags.push('机房');
  if (apis.is_abuser) flags.push('滥用记录');

  let lv = 'ok';
  if (fraud !== null && fraud >= 40) lv = 'warn';
  if (flags.length || !ccSame || !ipSame || resi === false) lv = 'warn';
  if ((fraud !== null && fraud >= 75) || apis.is_tor) lv = 'bad';

  // IP 变化提醒
  if (ip4) {
    const cur = ip4 + '|' + ip6;
    const last = $persistentStore.read('stash_tiles_last_ip');
    if (last && last !== cur) $notification.post('出口 IP 已变化', last.replace('|', ' / '), '→ ' + cur.replace('|', ' / '));
    $persistentStore.write(cur, 'stash_tiles_last_ip');
  }

  const place = [pure.country || ipapi.country || info.country, pure.city || ipapi.city || info.city].filter(Boolean).join(' · ');
  const asn = pure.asn ? 'AS' + pure.asn + ' ' + (pure.asOrganization || '') : (ipapi.as || info.org || '');
  const lines = [
    'IPv4 ' + (ip4 || '无'),
    'IPv6 ' + (ip6 || '无'),
    place + (asn ? ' · ' + asn : ''),
    '类型 ' + (resi === true ? '家宽' : resi === false ? '非家宽' : '未知') + ' · IPPure 风险 ' + (fraud === null ? '—' : fraud),
    '标记 ' + (flags.length ? flags.join('/') : '无'),
    '一致性 国家' + (ccSame ? '✓' : '✗') + ' IP' + (ipSame ? '✓' : '✗') + ' (' + cc.length + ' 源)',
  ];
  return { title: '出口 IP', content: lines.join('\n'), icon: 'network', backgroundColor: COLOR[lv] };
}

// ───────── DNS 与 IPv6 磁贴 ─────────
async function dnsTile() {
  const idr = await get('https://bash.ws/id');
  const id = idr.body.trim();
  const v6r = await get('https://api6.ipify.org');
  const ip6 = !v6r.err && /:/.test(v6r.body) ? v6r.body.trim() : '';
  const lines = [];
  let lv = 'ok';

  if (/^[A-Za-z0-9]{6,40}$/.test(id)) {
    const reqs = [];
    for (let i = 1; i <= 8; i++) reqs.push(get('http://' + i + '.' + id + '.bash.ws', { timeout: 4 }));
    await Promise.all(reqs);
    const res = await getJSON('https://bash.ws/dnsleak/test/' + id + '?json');
    const arr = Array.isArray(res.j) ? res.j : [];
    const dns = arr.filter(function (x) { return x.type === 'dns'; });
    const me = arr.find(function (x) { return x.type === 'ip'; });
    if (dns.length === 0) {
      lines.push('DNS 无法判定（接口无返回）');
      lv = 'warn';
    } else {
      const exit = me && me.country_name;
      const seen = {};
      dns.forEach(function (d) { seen[d.ip] = (d.country_name || '?') + ' · ' + (d.asn || d.isp || ''); });
      const leak = exit && dns.some(function (d) { return d.country_name !== exit; });
      lines.push('DNS ' + (leak ? '⚠ 解析器与出口国家不一致' : '✓ 与出口国家一致') + (exit ? '（出口 ' + exit + '）' : ''));
      Object.keys(seen).slice(0, 4).forEach(function (k) { lines.push(' · ' + seen[k]); });
      if (leak) lv = 'warn';
    }
  } else {
    lines.push('DNS 测试接口不可用');
    lv = 'warn';
  }

  if (ip6) {
    const g = await getJSON('http://ip-api.com/json/' + ip6 + '?fields=status,countryCode');
    const v4 = await getJSON('http://ip-api.com/json/?fields=status,countryCode');
    const same = g.j.countryCode && v4.j.countryCode && g.j.countryCode === v4.j.countryCode;
    lines.push('IPv6 ✓ 可用 ' + (g.j.countryCode || '?') + (same ? '（与 IPv4 国家一致）' : '（⚠ 与 IPv4 国家不一致）'));
    if (!same) lv = 'warn';
  } else {
    lines.push('IPv6 无出口（仅 IPv4）');
  }
  lines.push('WebRTC 请点此用 Safari 检测');
  return { title: 'DNS 与 IPv6', content: lines.join('\n'), icon: 'lock.shield', backgroundColor: COLOR[lv] };
}

function browserTile() {
  return {
    title: '浏览器级检测',
    content: 'WebRTC 泄漏 · 指纹 · 完整 IP 画像\n点击用 Safari 打开 BrowserScan',
    icon: 'safari',
    backgroundColor: COLOR.info,
  };
}

// ───────── 入口 ─────────
(async function () {
  const name = readArg().name || 'ip';
  let out;
  try {
    if (name === 'ip') out = await ipTile();
    else if (name === 'dns') out = await dnsTile();
    else if (name === 'browser') out = browserTile();
    else if (name === 'ai') out = await listTile({ title: 'AI 服务', icon: 'sparkles', list: AI });
    else if (name === 'social') out = await listTile({ title: '账号与社交', icon: 'person.crop.circle.badge.checkmark', list: SOCIAL });
    else if (name === 'media') out = await listTile({ title: '流媒体', icon: 'play.tv', list: MEDIA });
    else out = { title: '未知磁贴', content: 'argument.name = ' + name };
  } catch (e) {
    out = { title: '检测失败', content: String(e), backgroundColor: COLOR.bad };
  }
  $done(out);
})();
