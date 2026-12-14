/* 全台博物館友善地圖：篩選＋地圖＋館所介紹。資料來自 data.js（build.py 產生）。 */
(function () {
  'use strict';
  var ALL = window.MUSEUMS || [];
  var META = window.META || {};
  var $ = function (id) { return document.getElementById(id); };

  // ── 篩選項目 ─────────────────────────────────────────
  var GROUPS = [
    { title: '認知與陪伴', hint: '本站查證，附出處', keys: ['easy', 'social', 'dementia', 'senior'] },
    { title: '行動無障礙', keys: ['ramp', 'lift', 'wc', 'aid', 'charge'] },
    { title: '視覺與聽覺', keys: ['visual', 'hearing', 'guide'] },
    { title: '親子', keys: ['kids', 'nursing', 'stroller'] },
    { title: '出門方便', keys: ['park', 'accpark', 'free', 'food'] }
  ];
  var FLAG = {
    easy: '易讀本', social: '社會處方箋', dementia: '失智友善', senior: '樂齡方案',
    ramp: '輪椅好走', lift: '無障礙電梯', wc: '無障礙廁所', aid: '輔具借用', charge: '電動輪椅充電',
    visual: '視障服務', hearing: '聽障服務', guide: '友善導覽',
    kids: '兒童／親子區', nursing: '哺集乳室', stroller: '嬰兒車借用',
    park: '停車場', accpark: '無障礙車位', free: '免費參觀', food: '餐飲區'
  };
  var FLAG_NOTE = {
    ramp: '無障礙坡道，或整體動線便於輪椅、手推車通行',
    aid: '可借用輪椅等輔具',
    guide: '提供身心障礙者或高齡者的友善導覽',
    visual: '口述影像、觸摸導覽、點字或有聲導覽',
    hearing: '手語導覽、手語影片或聽覺輔助',
    free: '所有人都免費入館'
  };
  var PICKS = [
    { label: '有易讀本', keys: ['easy'], cls: 'p-easy' },
    { label: '社會處方箋', keys: ['social'], cls: 'p-social' },
    { label: '失智友善', keys: ['dementia'], cls: 'p-social' },
    { label: '輪椅好走', keys: ['ramp', 'wc'], cls: '' },
    { label: '帶孩子去', keys: ['kids'], cls: '' },
    { label: '雨天開車去', keys: ['park'], cls: '' }
  ];
  var THEME_COLOR = {
    '歷史與人文': '#a4572c', '藝術與工藝': '#b8336a', '自然與科學': '#1f7a4d',
    '綜合與其他': '#33608f', '生活與休閒': '#b07a0c'
  };
  var CITY_ORDER = ['基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣',
    '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];

  var state = { q: '', city: '', theme: '', flags: {}, near: null, shown: 40, open: null };
  var byId = {};
  ALL.forEach(function (m) {
    byId[m.id] = m;
    m._f = {};
    (m.f || []).forEach(function (k) { m._f[k] = 1; });
    m._text = [m.n, m.addr, m.city, m.theme, m.intro, (m.sub || []).join(' ')].join(' ').toLowerCase();
    // 排序用：查證過的特色優先，其次是設施多的館
    m._score = (m._f.easy ? 40 : 0) + (m._f.social ? 30 : 0) + (m._f.dementia ? 15 : 0) + (m._f.senior ? 8 : 0) + (m.f || []).length;
  });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  function km(a, b) {
    var R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
    var x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function fmtKm(d) { return d < 1 ? Math.round(d * 1000) + ' 公尺' : (d < 10 ? d.toFixed(1) : Math.round(d)) + ' 公里'; }
  function activeFlags() { return Object.keys(state.flags).filter(function (k) { return state.flags[k]; }); }

  // ── 篩選 ─────────────────────────────────────────────
  function filtered() {
    var flags = activeFlags(), words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    var out = ALL.filter(function (m) {
      if (state.city && m.city !== state.city) return false;
      if (state.theme && m.theme !== state.theme) return false;
      for (var i = 0; i < flags.length; i++) if (!m._f[flags[i]]) return false;
      for (var j = 0; j < words.length; j++) if (m._text.indexOf(words[j]) < 0) return false;
      return true;
    });
    if (state.near) {
      out.forEach(function (m) { m._d = m.lat ? km(state.near, m) : 9999; });
      out.sort(function (a, b) { return a._d - b._d; });
    } else {
      // 搜尋時館名有關鍵字的排前面
      var hit = function (m) { return words.length && words.every(function (w) { return m.n.toLowerCase().indexOf(w) >= 0; }) ? 1 : 0; };
      out.sort(function (a, b) { return hit(b) - hit(a) || b._score - a._score || a.n.localeCompare(b.n, 'zh-Hant'); });
    }
    return out;
  }

  // ── 地圖 ─────────────────────────────────────────────
  // 兩種底圖共用同一組介面 MAP：draw / highlight / focus / me / resize。
  // config.js 填了 Google 金鑰就用 Google 地圖，否則用 OpenStreetMap（Leaflet）。
  var CFG = window.MAP_CONFIG || {};
  var qs = new URLSearchParams(location.search);
  // 金鑰限定只有正式網域能用，本機預覽直接用 OpenStreetMap，不必先被 Google 拒絕一次
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var USE_GOOGLE = qs.get('map') === 'google' || (!!CFG.googleKey && qs.get('map') !== 'osm' && !LOCAL);
  var CENTER = { lat: 23.7, lng: 120.95 };
  var MAP = { draw: function () {}, highlight: function () {}, focus: function () {}, me: function () {}, resize: function () {} };
  var located = ALL.filter(function (m) { return m.lat; });
  function colorOf(m) { return THEME_COLOR[m.theme] || '#5c6b6a'; }

  // Google 地圖的夜間配色，配合整站的深夜藍
  var NIGHT = [
    { elementType: 'geometry', stylers: [{ color: '#0b1a36' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#9fb4d8' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#06101f' }] },
    { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#2a4577' }] },
    { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#d5e2f7' }] },
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', stylers: [{ visibility: 'on' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#0e2a3a' }] },
    { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#0c1f3d' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1c3260' }] },
    { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#2c4c8c' }] },
    { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#c2d3f0' }] },
    { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#162a52' }] },
    { featureType: 'transit.station', elementType: 'labels.text.fill', stylers: [{ color: '#f2c879' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#040b1c' }] },
    { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#4f6ea3' }] }
  ];

  function leafletMap() {
    var map = L.map('map', { zoomControl: false, minZoom: 6, maxZoom: 18, maxBounds: [[20.5, 116.5], [27.5, 124]] })
      .setView([CENTER.lat, CENTER.lng], 8);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 貢獻者'
    }).addTo(map);
    var cluster = L.markerClusterGroup({
      showCoverageOnHover: false, maxClusterRadius: 46, spiderfyOnMaxZoom: true,
      iconCreateFunction: function (c) {
        var n = c.getChildCount(), s = n < 10 ? 36 : n < 50 ? 44 : 52;
        return L.divIcon({ html: '<span>' + n + '</span>', className: 'cl', iconSize: [s, s] });
      }
    });
    map.addLayer(cluster);
    var markers = {}, meMarker = null;
    function icon(m, on) {
      var cls = 'pin' + (m._f.easy ? ' has-easy' : '') + (m._f.social ? ' has-social' : '') + (on ? ' on' : '');
      return L.divIcon({
        className: '', iconSize: [30, 38], iconAnchor: [15, 36],
        html: '<span class="' + cls + '" style="--c:' + colorOf(m) + '"><i></i></span>'
      });
    }
    located.forEach(function (m) {
      var mk = L.marker([m.lat, m.lng], { icon: icon(m), title: m.n, alt: m.n, keyboard: true });
      mk.on('click', function () { openDetail(m.id, false); });
      markers[m.id] = mk;
    });
    return {
      draw: function (list, fit) {
        cluster.clearLayers();
        var layers = [];
        list.forEach(function (m) { if (markers[m.id]) layers.push(markers[m.id]); });
        cluster.addLayers(layers);
        if (!fit || !layers.length) return;
        if (state.near) {
          var pts = layers.slice(0, 8).map(function (l) { return l.getLatLng(); });
          pts.push(L.latLng(state.near.lat, state.near.lng));
          map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 14 });
        } else if (layers.length === located.length) {
          map.setView([CENTER.lat, CENTER.lng], window.innerWidth < 900 ? 7 : 8);
        } else {
          map.fitBounds(L.featureGroup(layers).getBounds(), { padding: [50, 50], maxZoom: 15 });
        }
      },
      highlight: function (id, on) { if (markers[id]) markers[id].setIcon(icon(byId[id], on)); },
      focus: function (m) {
        if (!markers[m.id]) return;
        cluster.zoomToShowLayer(markers[m.id], function () {});
        map.setView([m.lat, m.lng], Math.max(map.getZoom(), 15));
      },
      me: function (p) {
        if (meMarker) { map.removeLayer(meMarker); meMarker = null; }
        if (p) meMarker = L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#1668e3', fillOpacity: 1 })
          .addTo(map).bindTooltip('你的位置');
      },
      resize: function () { map.invalidateSize(); }
    };
  }

  function googleMap() {
    var G = google.maps;
    var map = new G.Map($('map'), {
      center: CENTER, zoom: window.innerWidth < 900 ? 7 : 8, minZoom: 6, maxZoom: 19,
      restriction: { latLngBounds: { north: 27.5, south: 20.5, west: 116.5, east: 124 }, strictBounds: false },
      styles: NIGHT, backgroundColor: '#06101f',
      mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false,
      gestureHandling: 'greedy', zoomControlOptions: { position: G.ControlPosition.RIGHT_BOTTOM }
    });
    function icon(m, on) {
      var c = colorOf(m), inner = m._f.easy ? '#e2a52b' : m._f.social ? '#e3d2fb' : '#fff';
      var ring = on ? '#1c2a29' : m._f.easy ? '#c2410c' : '#fff', rw = on ? 4 : m._f.easy ? 3.5 : 2.5;
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="46" viewBox="0 0 36 46">' +
        '<path d="M18 43 C8 30 4 24 4 17 A14 14 0 1 1 32 17 C32 24 28 30 18 43Z" fill="' + c + '" stroke="' + ring + '" stroke-width="' + rw + '"/>' +
        '<circle cx="18" cy="17" r="6.5" fill="' + inner + '"/></svg>';
      var k = on ? 1.35 : 1;
      return {
        url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
        scaledSize: new G.Size(36 * k, 46 * k), anchor: new G.Point(18 * k, 43 * k)
      };
    }
    var markers = {}, meMarker = null;
    located.forEach(function (m) {
      var mk = new G.Marker({ position: { lat: m.lat, lng: m.lng }, icon: icon(m), title: m.n });
      mk.addListener('click', function () { openDetail(m.id, false); });
      markers[m.id] = mk;
    });
    var cluster = new markerClusterer.MarkerClusterer({
      map: map, markers: [],
      algorithm: new markerClusterer.SuperClusterAlgorithm({ radius: 70, maxZoom: 14 }),
      renderer: {
        render: function (c) {
          var n = c.count, s = n < 10 ? 36 : n < 50 ? 44 : 52;
          var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '"><circle cx="' + s / 2 + '" cy="' + s / 2 +
            '" r="' + (s / 2 - 2) + '" fill="#083f3a" stroke="#fff" stroke-width="3"/></svg>';
          return new G.Marker({
            position: c.position, zIndex: 1000 + n,
            icon: { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg), scaledSize: new G.Size(s, s), anchor: new G.Point(s / 2, s / 2) },
            label: { text: String(n), color: '#fff', fontSize: '14px', fontWeight: '800' }
          });
        }
      }
    });
    return {
      draw: function (list, fit) {
        cluster.clearMarkers();
        var ms = [];
        list.forEach(function (m) { if (markers[m.id]) ms.push(markers[m.id]); });
        cluster.addMarkers(ms);
        if (!fit || !ms.length) return;
        if (!state.near && ms.length === located.length) {
          map.setCenter(CENTER); map.setZoom(window.innerWidth < 900 ? 7 : 8); return;
        }
        var b = new G.LatLngBounds();
        (state.near ? ms.slice(0, 8) : ms).forEach(function (mk) { b.extend(mk.getPosition()); });
        if (state.near) b.extend(state.near);
        map.fitBounds(b, 50);
        var cap = state.near ? 14 : 15;
        G.event.addListenerOnce(map, 'idle', function () { if (map.getZoom() > cap) map.setZoom(cap); });
      },
      highlight: function (id, on) {
        if (!markers[id]) return;
        markers[id].setIcon(icon(byId[id], on)); markers[id].setZIndex(on ? 5000 : null);
      },
      // 不用 panTo：平移動畫還沒跑完就改縮放，地圖會停在半路上
      focus: function (m) { map.moveCamera({ center: { lat: m.lat, lng: m.lng }, zoom: Math.max(map.getZoom(), 15) }); },
      me: function (p) {
        if (meMarker) { meMarker.setMap(null); meMarker = null; }
        if (p) meMarker = new G.Marker({
          map: map, position: p, title: '你的位置', zIndex: 6000,
          icon: { path: G.SymbolPath.CIRCLE, scale: 9, fillColor: '#1668e3', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 }
        });
      },
      resize: function () { G.event.trigger(map, 'resize'); }
    };
  }

  function loadScript(src, ok, fail) {
    var el = document.createElement('script'); el.src = src; el.async = true;
    el.onload = ok; el.onerror = fail; document.head.appendChild(el);
  }
  function mapReady(m) {
    MAP = m; render();
    if (state.open) { MAP.highlight(state.open, true); MAP.focus(byId[state.open]); }
    if (state.near) MAP.me(state.near);
  }
  function fallbackToOsm() {
    // Google 地圖載入失敗（金鑰無效、被擋）時退回 OpenStreetMap
    if (qs.get('map') === 'osm') return;
    qs.set('map', 'osm'); location.replace(location.pathname + '?' + qs.toString() + location.hash);
  }
  function startMap() {
    if (!USE_GOOGLE) { mapReady(leafletMap()); return; }
    window.gm_authFailure = fallbackToOsm;
    // 配額用完（OverQuotaMapError）等錯誤不會觸發 gm_authFailure，Google 只會在主控台報錯並蓋上警告視窗，
    // 所以另外攔截主控台錯誤訊息、並監看警告視窗是否出現，一有就退回 OpenStreetMap。
    var origErr = console.error;
    console.error = function () {
      origErr.apply(console, arguments);
      try { if (/Google Maps JavaScript API error/.test(String(arguments[0]))) fallbackToOsm(); } catch (e) {}
    };
    new MutationObserver(function () {
      if (document.querySelector('#map .dismissButton, #map .gm-err-container')) fallbackToOsm();
    }).observe($('map'), { childList: true, subtree: true });
    window.__gmapsReady = function () {
      loadScript('https://unpkg.com/@googlemaps/markerclusterer@2.5.3/dist/index.min.js', function () {
        document.body.classList.add('gmap'); mapReady(googleMap());
      }, fallbackToOsm);
    };
    loadScript('https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(CFG.googleKey || '') +
      '&language=zh-TW&region=TW&loading=async&callback=__gmapsReady', null, fallbackToOsm);
  }

  // ── 清單 ─────────────────────────────────────────────
  var BADGE_ORDER = ['easy', 'social', 'dementia', 'senior', 'ramp', 'kids', 'park', 'visual', 'hearing', 'free'];
  function badges(m, max) {
    var act = state.flags, keys = BADGE_ORDER.filter(function (k) { return m._f[k]; });
    // 使用者正在篩的項目排前面
    Object.keys(act).forEach(function (k) { if (act[k] && m._f[k] && keys.indexOf(k) < 0) keys.unshift(k); });
    var html = keys.slice(0, max).map(function (k) { return '<span class="b b-' + k + '">' + FLAG[k] + '</span>'; }).join('');
    if (keys.length > max) html += '<span class="b b-more">+' + (keys.length - max) + '</span>';
    return html;
  }
  function card(m) {
    var c = THEME_COLOR[m.theme] || '#5c6b6a';
    return '<li><button type="button" class="card" data-id="' + m.id + '">' +
      '<span class="card-top"><span class="theme" style="--c:' + c + '">' + esc(m.theme || '館所') + '</span>' +
      '<span class="where">' + esc(m.city) + (state.near && m._d < 9999 ? '・' + fmtKm(m._d) : '') + '</span></span>' +
      '<span class="name">' + esc(m.n) + '</span>' +
      '<span class="badges">' + badges(m, 5) + '</span></button></li>';
  }
  var current = [];
  function render(fit) {
    current = filtered();
    var n = current.length, list = $('list');
    $('count').innerHTML = n ? '符合條件 <b>' + n + '</b> 間' + (n === ALL.length ? '（全部）' : '') + (state.near ? '，由近到遠' : '')
      : '沒有符合的館所';
    list.innerHTML = n ? current.slice(0, state.shown).map(card).join('')
      : '<li class="empty"><p>目前的條件太嚴格了，找不到館所。</p><p>試著少選一兩個條件，或換一個縣市看看。</p></li>';
    $('moreBtn').hidden = n <= state.shown;
    $('moreBtn').textContent = '顯示更多館所（還有 ' + (n - state.shown) + ' 間）';
    var dirty = !!(state.q || state.city || state.theme || activeFlags().length || state.near);
    $('clearBtn').hidden = !dirty;
    var nf = activeFlags().length;
    $('moreCount').textContent = nf ? '（已選 ' + nf + ' 項）' : '';
    syncButtons();
    MAP.draw(current, fit !== false);
  }
  function syncButtons() {
    document.querySelectorAll('.chip').forEach(function (b) {
      var on = !!state.flags[b.dataset.k];
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    document.querySelectorAll('.pick').forEach(function (b) {
      var p = PICKS[+b.dataset.i], on = p.keys.every(function (k) { return state.flags[k]; });
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    $('nearBtn').classList.toggle('on', !!state.near);
    $('nearBtn').setAttribute('aria-pressed', !!state.near);
  }

  // ── 館所介紹 ──────────────────────────────────────────
  function feeHtml(m) {
    if (m.free) return '<p class="free-tag">免費參觀</p>';
    if (!m.fee || !m.fee.length) return '<p class="muted">票價請見官方網站</p>';
    return '<table class="fee"><tbody>' + m.fee.map(function (r) {
      return '<tr><th>' + esc(r[0]) + '</th><td class="price">' + esc(/^\d+$/.test(r[1]) ? (+r[1] ? r[1] + ' 元' : '免費') : r[1]) + '</td><td>' + esc(r[2] || '') + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  function srcLink(u, label) {
    u = safeUrl(u);
    return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + (label || '查看出處') + '</a>' : '';
  }
  function openDetail(id, pan) {
    var m = byId[id]; if (!m) return;
    var prev = state.open; state.open = id;
    if (prev) MAP.highlight(prev, false);
    MAP.highlight(id, true);
    var c = THEME_COLOR[m.theme] || '#5c6b6a', h = [];
    h.push('<div class="d-head"><button type="button" class="back" id="backBtn">← 回到清單</button>' +
      '<button type="button" class="ghost sm" id="shareBtn">複製連結</button></div>');
    h.push('<p class="d-kicker"><span class="theme" style="--c:' + c + '">' + esc(m.theme || '館所') + '</span>' +
      esc(m.city) + (m.her && m.her.length ? '・' + esc(m.her.join('、')) : '') + '</p>');
    h.push('<h2 tabindex="-1" id="dTitle">' + esc(m.n) + '</h2>');

    if (m.easy) {
      h.push('<section class="spot spot-easy"><h3>有易讀本 <button type="button" class="q terms-open" data-t="easy">這是什麼？</button></h3><p>' + esc(m.easy.t) + '</p><p class="spot-links">' +
        srcLink(m.easy.url, '開啟易讀本') + srcLink(m.easy.src) + '</p></section>');
    }
    if (m.soc) {
      var tags = [m._f.social ? '社會處方箋' : '', m._f.dementia ? '失智友善' : '', m._f.senior ? '樂齡方案' : ''].filter(Boolean).join('・');
      h.push('<section class="spot spot-social"><h3>' + tags + ' <button type="button" class="q terms-open" data-t="' + (m._f.social ? 'social' : 'dementia') + '">這是什麼？</button>' +
        (m._f.social && m._f.dementia ? ' <button type="button" class="q terms-open" data-t="dementia">失智友善的意思</button>' : '') + '</h3><p>' + esc(m.soc.t) + '</p><p class="spot-links">' +
        srcLink(m.soc.src) + '</p></section>');
    }

    var acts = [];
    if (m.lat) acts.push('<a class="btn primary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' +
      (m.approx && m.addr ? encodeURIComponent(m.addr) : m.lat + ',' + m.lng) + '">開啟導航</a>');
    if (safeUrl(m.web)) acts.push('<a class="btn" target="_blank" rel="noopener" href="' + esc(m.web) + '">官方網站</a>');
    if (m.tel) acts.push('<a class="btn" href="tel:' + esc(m.tel.replace(/[^\d+#,]/g, '')) + '">撥打電話</a>');
    h.push('<p class="acts">' + acts.join('') + '</p>');

    h.push('<h3 class="sec">友善設施與服務</h3>');
    var any = false;
    GROUPS.forEach(function (g) {
      var ks = g.keys.filter(function (k) { return m._f[k]; });
      if (!ks.length) return; any = true;
      h.push('<div class="fgroup"><span class="fg-title">' + g.title + '</span><span class="fg-items">' +
        ks.map(function (k) { return '<span class="b b-' + k + '"' + (FLAG_NOTE[k] ? ' title="' + FLAG_NOTE[k] + '"' : '') + '>' + FLAG[k] + '</span>'; }).join('') +
        '</span></div>');
    });
    if (!any) h.push('<p class="muted">這間館尚未填報無障礙設施資料，建議出發前先打電話詢問。</p>');
    if (m.acc && m.acc.t) h.push('<p class="note">' + esc(m.acc.t) + ' ' + srcLink(m.acc.src) + '</p>');
    if (m.other && m.other.length) h.push('<p class="muted sm">其他設施：' + esc(m.other.join('、')) + '</p>');

    h.push('<h3 class="sec">參觀資訊</h3><dl class="info">');
    if (m.hours) h.push('<dt>開放時間</dt><dd>' + esc(m.hours).replace(/\n/g, '<br>') + '</dd>');
    h.push('<dt>票價</dt><dd>' + feeHtml(m) + '</dd>');
    if (m.addr) h.push('<dt>地址</dt><dd>' + esc(m.addr) + (m.approx ? '<br><span class="muted sm">地圖上的位置為概略，請以地址為準。</span>' : '') + '</dd>');
    if (m.tel) h.push('<dt>電話</dt><dd>' + esc(m.tel) + '</dd>');
    h.push('</dl>');
    if (m.intro) h.push('<h3 class="sec">簡介</h3><p class="intro">' + esc(m.intro) + '</p>');
    h.push('<p class="d-foot">基本資料與設施來源：' + srcLink(m.moc, '文化部博物之島') +
      (safeUrl(m.fb) ? '・' + srcLink(m.fb, '館方 Facebook') : '') + '<br>服務可能調整，出發前請再向館方確認。</p>');

    var d = $('detail');
    d.innerHTML = h.join(''); d.hidden = false; d.scrollTop = 0;
    document.body.classList.add('detail-open');
    $('backBtn').onclick = closeDetail;
    $('shareBtn').onclick = function () {
      var url = location.href.split('#')[0] + '#' + id, btn = this;
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () {
        btn.textContent = '已複製';
      }, function () { window.prompt('複製這個連結：', url); });
    };
    history.replaceState(null, '', '#' + id);
    document.title = m.n + '｜全台博物館友善地圖';
    if (pan !== false && m.lat) MAP.focus(m);
    $('dTitle').focus({ preventScroll: true });
  }
  function closeDetail() {
    var id = state.open; state.open = null;
    if (id) MAP.highlight(id, false);
    $('detail').hidden = true;
    document.body.classList.remove('detail-open');
    history.replaceState(null, '', location.pathname + location.search);
    document.title = '全台博物館友善地圖｜易讀本・無障礙・社會處方箋';
    var b = id && document.querySelector('.card[data-id="' + id + '"]');
    if (b) b.focus({ preventScroll: true });
  }

  // ── 控制項 ────────────────────────────────────────────
  function count(k) { return ALL.filter(function (m) { return m._f[k]; }).length; }
  $('picks').innerHTML = PICKS.map(function (p, i) {
    return '<button type="button" class="pick ' + p.cls + '" data-i="' + i + '" aria-pressed="false">' + p.label + '</button>';
  }).join('');
  $('groups').innerHTML = GROUPS.map(function (g) {
    return '<fieldset><legend>' + g.title + (g.hint ? '<small>' + g.hint + '</small>' : '') + '</legend>' + g.keys.map(function (k) {
      var n = count(k);
      return '<button type="button" class="chip" data-k="' + k + '" aria-pressed="false"' + (n ? '' : ' disabled') + '>' + FLAG[k] + '<small>' + n + '</small></button>';
    }).join('') + '</fieldset>';
  }).join('');
  var cities = {}, themes = {};
  ALL.forEach(function (m) { if (m.city) cities[m.city] = (cities[m.city] || 0) + 1; if (m.theme) themes[m.theme] = (themes[m.theme] || 0) + 1; });
  Object.keys(cities).sort(function (a, b) {
    var i = CITY_ORDER.indexOf(a), j = CITY_ORDER.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j);
  }).forEach(function (c) { $('city').add(new Option(c + '（' + cities[c] + '）', c)); });
  Object.keys(themes).sort(function (a, b) { return themes[b] - themes[a]; })
    .forEach(function (t) { $('theme').add(new Option(t + '（' + themes[t] + '）', t)); });
  $('legend').innerHTML = Object.keys(themes).sort(function (a, b) { return themes[b] - themes[a]; }).map(function (t) {
    return '<span><i style="background:' + (THEME_COLOR[t] || '#5c6b6a') + '"></i>' + t + '</span>';
  }).join('') + '<span><i class="ring-easy"></i>有易讀本</span>';
  if (META.updated) $('updated').textContent = '資料整理日期：' + META.updated + '。';

  function reset() { state.shown = 40; }
  var qTimer;
  $('q').addEventListener('input', function () {
    clearTimeout(qTimer); var v = this.value;
    qTimer = setTimeout(function () { state.q = v.trim(); reset(); render(); }, 180);
  });
  $('city').addEventListener('change', function () { state.city = this.value; reset(); render(); });
  $('theme').addEventListener('change', function () { state.theme = this.value; reset(); render(); });
  $('groups').addEventListener('click', function (e) {
    var b = e.target.closest('.chip'); if (!b) return;
    state.flags[b.dataset.k] = !state.flags[b.dataset.k]; reset(); render();
  });
  $('picks').addEventListener('click', function (e) {
    var b = e.target.closest('.pick'); if (!b) return;
    var p = PICKS[+b.dataset.i], on = p.keys.every(function (k) { return state.flags[k]; });
    p.keys.forEach(function (k) { state.flags[k] = !on; }); reset(); render();
  });
  $('clearBtn').addEventListener('click', function () {
    state.q = ''; state.city = ''; state.theme = ''; state.flags = {}; state.near = null;
    $('q').value = ''; $('city').value = ''; $('theme').value = '';
    MAP.me(null);
    $('nearBtn').textContent = '離我最近';
    reset(); render();
  });
  $('moreBtn').addEventListener('click', function () { state.shown += 40; render(false); });
  $('list').addEventListener('click', function (e) {
    var b = e.target.closest('.card'); if (!b) return;
    openDetail(b.dataset.id, true);
    if (window.innerWidth < 900) setView('map');
  });
  $('nearBtn').addEventListener('click', function () {
    var btn = this;
    if (state.near) {
      state.near = null; btn.textContent = '離我最近';
      MAP.me(null);
      reset(); render(); return;
    }
    if (!navigator.geolocation) { alert('這個瀏覽器不支援定位，請改用縣市篩選。'); return; }
    btn.textContent = '定位中…'; btn.disabled = true;
    navigator.geolocation.getCurrentPosition(function (pos) {
      btn.disabled = false; btn.textContent = '取消定位排序';
      state.near = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      MAP.me(state.near);
      reset(); render();
    }, function () {
      btn.disabled = false; btn.textContent = '離我最近';
      alert('無法取得你的位置。請確認已允許定位，或改用縣市篩選。');
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });

  // 手機：地圖／清單切換
  function setView(v) {
    document.body.dataset.view = v;
    document.querySelectorAll('.tabs button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.view === v); });
    if (v === 'map') setTimeout(function () { MAP.resize(); }, 60);
  }
  document.querySelector('.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.view === 'list' && state.open) closeDetail();
    setView(b.dataset.view);
  });

  // 大字、關於
  function setBig(on) {
    document.documentElement.classList.toggle('big', on);
    $('fontBtn').setAttribute('aria-pressed', on);
    $('fontBtn').textContent = on ? '標準字' : '大字';
    try { localStorage.setItem('museum-map-big', on ? '1' : ''); } catch (e) {}
    setTimeout(function () { MAP.resize(); }, 60);
  }
  $('fontBtn').addEventListener('click', function () { setBig(!document.documentElement.classList.contains('big')); });
  try { if (localStorage.getItem('museum-map-big')) setBig(true); } catch (e) {}
  var about = $('about');
  $('aboutBtn').addEventListener('click', function () { about.showModal(); });
  about.addEventListener('click', function (e) { if (e.target === about) about.close(); });
  // 名詞白話說明
  var terms = $('terms');
  function openTerms(which) {
    if (about.open) about.close();
    if (crit.open) crit.close();
    terms.showModal();
    var el = which && $('term-' + which);
    terms.scrollTop = el ? el.offsetTop - 12 : 0;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.terms-open');
    if (b) { openTerms(b.dataset.t); return; }
    var g = e.target.closest('.term-go');
    if (g) {
      terms.close();
      state.flags = {}; state.flags[g.dataset.k] = true; reset(); render();
      if (window.innerWidth < 900) setView('list');
    }
  });
  terms.addEventListener('click', function (e) { if (e.target === terms) terms.close(); });
  // 認定標準
  var crit = $('criteria');
  document.querySelectorAll('.crit-open').forEach(function (b) {
    b.addEventListener('click', function () { if (about.open) about.close(); crit.showModal(); crit.scrollTop = 0; });
  });
  crit.addEventListener('click', function (e) { if (e.target === crit) crit.close(); });
  crit.querySelectorAll('[data-n]').forEach(function (el) {
    var ks = el.dataset.n.split('+');
    var n = ALL.filter(function (m) { return ks.every(function (k) { return m._f[k]; }); }).length;
    el.textContent = (ks.length > 1 ? '（符合 ' : '') + n + ' 間' + (ks.length > 1 ? '）' : '');
  });
  if (META.updated) $('critDate').textContent = '資料整理日期：' + META.updated + '。';
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.open && !about.open && !crit.open && !terms.open) closeDetail(); });

  render();
  startMap();
  var hash = decodeURIComponent(location.hash.slice(1));
  if (hash && byId[hash]) openDetail(hash, true);
  else {
    // 第一次來：等離開大廳後再跳出說明
    var first = function () {
      try {
        if (!localStorage.getItem('museum-map-seen')) { about.showModal(); localStorage.setItem('museum-map-seen', '1'); }
      } catch (e) {}
    };
    if (document.body.classList.contains('in-lobby')) document.addEventListener('lobby:closed', first, { once: true });
    else first();
  }
  window.addEventListener('resize', function () { MAP.resize(); });
  window.addEventListener('hashchange', function () {
    var id = decodeURIComponent(location.hash.slice(1));
    if (id && byId[id] && id !== state.open) openDetail(id, true);
  });

  // 回報按鈕縮成角落小圓鈕（桌機放在地圖左下，手機放在分頁列上方）
  window.addEventListener('load', function () {
    (function shrink(n) {
      var host = document.querySelector('[data-oth-report]');
      if (!host || !host.shadowRoot) { if (n < 20) setTimeout(function () { shrink(n + 1); }, 300); return; }
      var s = document.createElement('style');
      s.textContent = '.fab{left:calc(var(--panel-w,440px) + 14px)!important;right:auto!important;bottom:40px!important;width:34px!important;height:34px!important;' +
        'min-width:0!important;padding:0!important;gap:0!important;justify-content:center!important;border-radius:50%!important;overflow:hidden!important;' +
        'font-size:0!important;white-space:nowrap!important;opacity:.8}.fab svg{width:16px!important;height:16px!important;flex:none;margin:0!important}' +
        '@media (hover:hover){.fab:hover{width:auto!important;padding:0 14px!important;gap:6px!important;font-size:13px!important;border-radius:99px!important;opacity:1}}' +
        '@media (max-width:899px){.fab{left:12px!important;bottom:96px!important}}';
      host.shadowRoot.appendChild(s);
    })(0);
  });
})();
