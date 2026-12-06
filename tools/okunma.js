#!/usr/bin/env node
/*
 * Okunma sayıları: Cloudflare Web Analytics'ten sayfa başına görüntülenme sayısını çeker, okunma.json'a ekler.
 * Sayfalardaki assets/okunma.js bu dosyayı okuyup "1.234 okunma" yazar.
 * Her gün GitHub Actions (.github/workflows/okunma.yml) çalıştırır.
 *
 * Sayılar birikir: her çalışmada yalnızca henüz sayılmamış, bitmiş günler (son_gun'den sonrası, dün dahil)
 * Cloudflare'den alınıp toplamın üstüne eklenir. Cloudflare eski günlerin verisini silse de (ücretsiz planda
 * birkaç ay tutar) okunma.json'daki toplam azalmaz; aynı gün iki kez de sayılmaz.
 *
 *   CF_API_TOKEN=… CF_ACCOUNT_ID=… node tools/okunma.js
 *
 * CF_API_TOKEN: Cloudflare → My Profile → API Tokens → Create Token → Custom token,
 *   izin: Account · Account Analytics · Read. Anahtar asla depoya yazılmaz; GitHub'da "secret" olarak durur.
 * CF_ACCOUNT_ID: Cloudflare panelinde hesabın kimliği (sağ kenarda "Account ID").
 * CF_SITE_TAG (isteğe bağlı): Web Analytics sitesinin etiketi; verilmezse sayfalardaki beacon anahtarı kullanılır.
 */
const fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'okunma.json');
const START = '2026-11-01'; // ilk sayılan gün
const NOTE = 'Kasım 2026’dan beri'; // sayfalarda sayının yanında görünen açıklama
const SITE_TAG = process.env.CF_SITE_TAG || 'acab01d6baa64c2a827dc674fcab7c85';
const { CF_API_TOKEN: TOKEN, CF_ACCOUNT_ID: ACCOUNT } = process.env;

const QUERY = `query ($account: string!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
  viewer { accounts(filter: { accountTag: $account }) {
    rumPageloadEventsAdaptiveGroups(limit: 5000, filter: $filter) { count dimensions { requestPath } }
  } }
}`;

/** "/enigma-1.html", "/enigma-1/", "/enigma-1?x" → "enigma-1"; ana sayfa → "" */
function slugOf(p) {
  return String(p || '/').split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').replace(/\.html$/i, '').replace(/^index$/, '');
}

async function query(from, to) {
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { account: ACCOUNT,
      filter: { AND: [{ date_geq: from }, { date_leq: to }, { siteTag: SITE_TAG }, { bot: 0 }] } } })
  });
  const j = await res.json();
  if (!res.ok || j.errors) throw new Error('Cloudflare: ' + JSON.stringify(j.errors || res.status));
  return j.data.viewer.accounts[0] ? j.data.viewer.accounts[0].rumPageloadEventsAdaptiveGroups : [];
}

const day = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => day(new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5));

(async () => {
  if (!TOKEN || !ACCOUNT) {
    console.log('CF_API_TOKEN / CF_ACCOUNT_ID tanımlı değil; okunma sayıları güncellenmedi.');
    return;
  }
  let data = { baslangic: START, aciklama: NOTE, son_gun: addDays(START, -1), toplam: 0, sayfalar: {} };
  if (fs.existsSync(OUT)) data = Object.assign(data, JSON.parse(fs.readFileSync(OUT, 'utf8')));
  data.aciklama = NOTE;

  const yesterday = addDays(day(new Date()), -1); // bugün bitmedi: dahil değil
  const first = addDays(data.son_gun, 1);
  if (first > yesterday) { console.log('Sayılacak yeni gün yok (son gün ' + data.son_gun + ').'); return; }

  // Cloudflare tek sorguda uzun aralık vermiyor: haftalık parçalarla
  const add = {};
  for (let from = first; from <= yesterday; from = addDays(from, 7)) {
    const to = addDays(from, 6) < yesterday ? addDays(from, 6) : yesterday;
    for (const g of await query(from, to)) {
      const s = slugOf(g.dimensions.requestPath);
      add[s] = (add[s] || 0) + g.count;
    }
  }
  const added = Object.values(add).reduce((a, b) => a + b, 0);
  if (!added && !data.toplam) throw new Error('Cloudflare hiç görüntülenme döndürmedi (site etiketi doğru mu?); okunma.json değiştirilmedi.');

  Object.keys(add).forEach(k => { data.sayfalar[k] = (data.sayfalar[k] || 0) + add[k]; });
  data.toplam = Object.values(data.sayfalar).reduce((a, b) => a + b, 0);
  data.son_gun = yesterday;
  const sorted = {};
  Object.keys(data.sayfalar).sort((a, b) => data.sayfalar[b] - data.sayfalar[a]).forEach(k => { sorted[k] = data.sayfalar[k]; });
  data.sayfalar = sorted;
  fs.writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n');
  console.log('okunma.json: ' + first + ' – ' + yesterday + ' arası +' + added + ', toplam ' + data.toplam);
})().catch(e => { console.error(e.message); process.exit(1); });
