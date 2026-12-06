/*
 * Okunma sayıları (okunma.json, her gün tools/okunma.js ile Cloudflare Web Analytics'ten güncellenir).
 *  - yazı sayfası: <span data-okunma="enigma-1" hidden> → "· 1.234 okunma"
 *  - ana sayfa: arşiv satırlarının tarihinin altına sayı; <span data-okunma-toplam hidden> → toplam
 * Dosya yoksa ya da okunamazsa hiçbir şey göstermez.
 */
(function () {
  var slugOf = function (href) {
    return String(href || '').split(/[?#]/)[0].replace(/^(https?:\/\/[^/]+)?\/*/, '').replace(/\/+$/, '').replace(/\.html$/i, '');
  };
  var fmt = function (n) { return Number(n).toLocaleString('tr-TR'); };
  if (!window.fetch) return;
  fetch('okunma.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.sayfalar) return;
    var note = d.aciklama || ''; // ör. "Kasım 2026’dan beri"
    document.querySelectorAll('[data-okunma]').forEach(function (el) {
      var n = d.sayfalar[el.getAttribute('data-okunma')];
      if (!n) return;
      el.textContent = '· ' + fmt(n) + ' okunma';
      if (note) el.title = note;
      el.hidden = false;
    });
    document.querySelectorAll('.arch-row').forEach(function (row) {
      var a = row.querySelector('h4 a'), date = row.querySelector('.date');
      var n = a && d.sayfalar[slugOf(a.getAttribute('href'))];
      if (!n || !date || date.querySelector('.okunma-n')) return;
      var s = document.createElement('div');
      s.className = 'okunma-n';
      s.textContent = fmt(n) + ' okunma';
      if (note) s.title = note;
      s.style.cssText = 'margin-top: 4px; font-size: 11px; white-space: nowrap; letter-spacing: 0;';
      date.appendChild(s);
    });
    document.querySelectorAll('[data-okunma-toplam]').forEach(function (el) {
      if (!d.toplam) return;
      el.textContent = (note ? note + ' ' : '') + fmt(d.toplam) + ' okunma';
      el.hidden = false;
    });
  }).catch(function () {});
})();
