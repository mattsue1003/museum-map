// 大廳：歡迎畫面 → 拱門展廳 → 進入地圖。地圖本身在 app.js，這裡只負責入口與切換。
(function () {
  'use strict';
  var lobby = document.getElementById('lobby');
  if (!lobby) return;
  var ALL = window.MUSEUMS || [];
  var body = document.body;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var HALLS = [
    { pick: '有易讀本', keys: ['easy'], glyph: '讀', name: '易讀本展廳', en: 'Easy Read', desc: '短句、大字、圖片，自己就能看懂', h: '#ffa46b' },
    { pick: '社會處方箋', keys: ['social'], glyph: '箋', name: '處方箋展廳', en: 'Social Prescribing', desc: '醫師開的不只是藥，也可以是一趟博物館', h: '#c0aaff' },
    { pick: '失智友善', keys: ['dementia'], glyph: '憶', name: '失智友善展廳', en: 'Dementia Friendly', desc: '有為失智者和照顧者準備的活動、教具或免費入館', h: '#8fd8ff' },
    { pick: '輪椅好走', keys: ['ramp', 'wc'], glyph: '輪', name: '輪椅好走展廳', en: 'Step-free', desc: '有坡道或平順動線，也有無障礙廁所', h: '#62e0b8' },
    { pick: '帶孩子去', keys: ['kids'], glyph: '童', name: '親子展廳', en: 'With Kids', desc: '有兒童或親子區，帶孩子一起逛', h: '#ffd56b' },
    { pick: '雨天開車去', keys: ['park'], glyph: '雨', name: '雨天展廳', en: 'Rainy Day', desc: '有停車場，下雨天也能出門', h: '#74a9ff' },
    { pick: null, keys: [], glyph: '全', name: '全部館所', en: 'All Museums', desc: '不篩選，整張地圖慢慢看', h: '#f6e7c4' }
  ];
  HALLS.forEach(function (x) {
    x.n = ALL.filter(function (m) { return x.keys.every(function (k) { return m._f && m._f[k]; }); }).length;
  });

  // ── 文字與拱門 ──
  var title = lobby.querySelector('.w-title');
  title.innerHTML = title.textContent.trim().split('').map(function (c, i) {
    return '<span style="--i:' + i + '">' + c + '</span>';
  }).join('');
  var cities = {}; ALL.forEach(function (m) { if (m.city) cities[m.city] = 1; });
  lobby.querySelector('#lbStat').textContent = ALL.length + ' 間館所 · ' + Object.keys(cities).length + ' 縣市';

  var rail = lobby.querySelector('#rail'), dots = lobby.querySelector('#dots');
  rail.innerHTML = HALLS.map(function (x, i) {
    return '<button type="button" class="arch" data-i="' + i + '" style="--h:' + x.h + '" aria-label="' + x.name + '，' + x.n + ' 間，' + x.desc + '">' +
      '<span class="arch-cap"><b>' + x.name + '</b><small class="mono">' + x.en + '</small></span>' +
      '<span class="door"><i class="glyph" aria-hidden="true">' + x.glyph + '</i><span class="num">' + x.n + '<small>間</small></span></span>' +
      '<span class="arch-desc">' + x.desc + '</span></button>';
  }).join('');
  dots.innerHTML = HALLS.map(function (x, i) {
    return '<button type="button" class="dot" data-i="' + i + '" tabindex="-1" aria-hidden="true">' + x.name.replace('展廳', '') + '</button>';
  }).join('');
  var arches = [].slice.call(rail.children), dotEls = [].slice.call(dots.children);
  var prev = lobby.querySelector('.prev'), next = lobby.querySelector('.next');
  var active = 0;

  function layout() {
    var mid = rail.scrollLeft + rail.clientWidth / 2, best = 0, bd = 1e9;
    arches.forEach(function (a, i) {
      var d = (a.offsetLeft + a.offsetWidth / 2 - mid) / rail.clientWidth;
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = i; }
      if (!reduce && !a.classList.contains('go')) {
        a.style.transform = 'translateZ(' + (-Math.min(Math.abs(d), 1.2) * 260) + 'px) rotateY(' + (-d * 38) + 'deg)';
        a.style.opacity = Math.max(.35, 1 - Math.abs(d) * .9);
      }
    });
    active = best;
    arches.forEach(function (a, i) { a.classList.toggle('on', i === best); });
    dotEls.forEach(function (d, i) { d.classList.toggle('on', i === best); });
    prev.disabled = best === 0; next.disabled = best === arches.length - 1;
  }
  function goTo(i) {
    i = Math.max(0, Math.min(arches.length - 1, i));
    var a = arches[i];
    rail.scrollTo({ left: a.offsetLeft + a.offsetWidth / 2 - rail.clientWidth / 2, behavior: reduce ? 'auto' : 'smooth' });
  }
  rail.addEventListener('scroll', function () { requestAnimationFrame(layout); }, { passive: true });
  rail.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { rail.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  prev.addEventListener('click', function () { goTo(active - 1); });
  next.addEventListener('click', function () { goTo(active + 1); });
  dots.addEventListener('click', function (e) { var d = e.target.closest('.dot'); if (d) goTo(+d.dataset.i); });
  rail.addEventListener('focusin', function (e) { var a = e.target.closest('.arch'); if (a) goTo(+a.dataset.i); });
  rail.addEventListener('click', function (e) {
    var a = e.target.closest('.arch'); if (a) enterHall(+a.dataset.i);
  });

  // ── 場景切換 ──
  var scene = 0, sceneT = 0;       // sceneT：0＝歡迎，1＝展廳（畫布用來淡出大門）
  function toHalls() {
    if (scene === 1) return;
    scene = 1; lobby.classList.add('s2');
    setTimeout(function () { layout(); arches[0].focus({ preventScroll: true }); }, 60);
  }
  function applyFilter(x) {
    var clear = document.getElementById('clearBtn');
    if (clear && !clear.hidden) clear.click();
    if (!x || !x.pick) return;
    [].some.call(document.querySelectorAll('#picks .pick'), function (b) {
      if (b.textContent.trim() === x.pick) { if (!b.classList.contains('on')) b.click(); return true; }
    });
  }
  function close(x, arch) {
    try { localStorage.setItem('museum-map-lobby', '1'); } catch (e) {}
    applyFilter(x);
    var wait = reduce ? 0 : (arch ? 620 : 0);
    if (arch && !reduce) { arch.style.opacity = 1; arch.style.transform = 'translateZ(60px)'; arch.classList.add('go'); }
    setTimeout(function () {
      lobby.classList.add('leaving');
      body.classList.remove('in-lobby'); lobby.style.display = 'block';
      window.dispatchEvent(new Event('resize'));
      setTimeout(function () {
        lobby.style.display = ''; lobby.classList.remove('leaving', 's2');
        arches.forEach(function (a) { a.classList.remove('go'); });
        running = false; scene = 0; sceneT = 0;
        document.dispatchEvent(new Event('lobby:closed'));
        var q = document.getElementById('q'); if (q && window.innerWidth >= 900) q.focus({ preventScroll: true });
      }, reduce ? 0 : 720);
    }, wait);
  }
  function enterHall(i) { close(HALLS[i], arches[i]); }
  function open() {
    body.classList.add('in-lobby'); scene = 0; sceneT = 0; lobby.classList.remove('s2');
    rail.scrollLeft = 0; start();
    lobby.querySelector('#enterBtn').focus({ preventScroll: true });
  }
  lobby.querySelector('#enterBtn').addEventListener('click', toHalls);
  lobby.querySelector('#skipMap').addEventListener('click', function () { close(null, null); });
  lobby.querySelector('#lbMap').addEventListener('click', function () { close(null, null); });
  lobby.querySelector('#lbFont').addEventListener('click', function () {
    var f = document.getElementById('fontBtn'); if (f) f.click();
    this.setAttribute('aria-pressed', document.documentElement.classList.contains('big'));
    setTimeout(layout, 50);
  });
  lobby.addEventListener('wheel', function (e) { if (scene === 0 && e.deltaY > 12) toHalls(); }, { passive: true });
  var ty = null;
  lobby.addEventListener('touchstart', function (e) { ty = e.touches[0].clientY; }, { passive: true });
  lobby.addEventListener('touchend', function (e) {
    if (scene === 0 && ty !== null && ty - e.changedTouches[0].clientY > 50) toHalls(); ty = null;
  }, { passive: true });
  document.addEventListener('keydown', function (e) {
    if (!body.classList.contains('in-lobby')) return;
    if (scene === 1 && e.key === 'ArrowRight') { goTo(active + 1); arches[Math.min(arches.length - 1, active + 1)].focus({ preventScroll: true }); }
    else if (scene === 1 && e.key === 'ArrowLeft') { goTo(active - 1); arches[Math.max(0, active - 1)].focus({ preventScroll: true }); }
    else if (e.key === 'Escape') close(null, null);
  });
  var seal = document.querySelector('.top .seal');
  if (seal) {
    seal.setAttribute('role', 'button'); seal.setAttribute('tabindex', '0'); seal.removeAttribute('aria-hidden');
    seal.setAttribute('aria-label', '回到大廳'); seal.title = '回到大廳';
    seal.addEventListener('click', open);
    seal.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }

  // ── 畫布：夜裡的展廳、發光的大門、水面般的地板、浮塵 ──
  var cv = lobby.querySelector('canvas'), ctx = cv.getContext('2d');
  var W = 0, H = 0, dpr = 1, mx = 0, my = 0, tmx = 0, tmy = 0, running = false;
  var motes = [];
  for (var i = 0; i < 110; i++) motes.push({ x: Math.random(), y: Math.random(), r: .4 + Math.random() * 1.5, v: .006 + Math.random() * .02, p: Math.random() * 6.3, w: Math.random() < .28 });
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = lobby.clientWidth; H = lobby.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
  }
  function archPath(x, base, w, h) {
    var r = w / 2;
    ctx.beginPath(); ctx.moveTo(x - r, base); ctx.lineTo(x - r, base - h + r);
    ctx.arc(x, base - h + r, r, Math.PI, 0); ctx.lineTo(x + r, base); ctx.closePath();
  }
  function draw(ts) {
    if (!running) return;
    var t = ts / 1000;
    sceneT += ((scene ? 1 : 0) - sceneT) * .05;
    mx += (tmx - mx) * .05; my += (tmy - my) * .05;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#02050f'); g.addColorStop(.62, '#081632'); g.addColorStop(1, '#020611');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    var hz = H * (W < 900 ? .44 : .47), a = Math.max(0, 1 - sceneT * 1.05);
    var aw = Math.min(W * (W < 900 ? .34 : .15), 220), ah = Math.min(aw * 1.9, hz * .78);
    var ax = W / 2 + mx * 22, breath = 1 + Math.sin(t * .8) * .04;

    // 光暈
    var halo = ctx.createRadialGradient(ax, hz - ah * .45, 0, ax, hz - ah * .45, aw * 4.2);
    halo.addColorStop(0, 'rgba(90,165,255,' + (.42 * a * breath) + ')'); halo.addColorStop(.45, 'rgba(40,100,230,' + (.14 * a) + ')'); halo.addColorStop(1, 'rgba(10,30,90,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);

    // 兩側列柱（朝門的那一面受光）
    [[.1, .05, .55], [.24, .038, .8], [.76, .038, .8], [.9, .05, .55]].forEach(function (c) {
      var cx = W * c[0] - mx * 40 * c[2], cw = W * c[1], left = c[0] < .5;
      var cg = ctx.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
      var lit = 'rgba(70,130,235,' + (.5 * c[2] * (.35 + a * .65)) + ')', dark = 'rgba(3,8,22,.96)';
      cg.addColorStop(0, left ? dark : lit); cg.addColorStop(left ? .7 : .3, 'rgba(8,20,50,.95)'); cg.addColorStop(1, left ? lit : dark);
      ctx.fillStyle = cg; ctx.fillRect(cx - cw / 2, 0, cw, hz);
      ctx.fillStyle = 'rgba(3,8,22,.9)'; ctx.fillRect(cx - cw * .7, hz - 10, cw * 1.4, 10);
    });

    // 大門
    ctx.save(); ctx.globalAlpha = a;
    ctx.shadowColor = 'rgba(70,150,255,.95)'; ctx.shadowBlur = 70 * breath;
    var dg = ctx.createLinearGradient(0, hz - ah, 0, hz);
    dg.addColorStop(0, '#fff6dc'); dg.addColorStop(.45, '#ffdf9e'); dg.addColorStop(.82, '#9ccdff'); dg.addColorStop(1, '#4aa3ff');
    ctx.fillStyle = dg; archPath(ax, hz, aw, ah); ctx.fill();
    ctx.shadowBlur = 0; ctx.globalAlpha = a * .55;
    ctx.fillStyle = '#ffffff'; archPath(ax, hz, aw * .62, ah * .86); ctx.fill();
    ctx.restore();

    // 地板：倒影與光道
    ctx.save(); ctx.beginPath(); ctx.rect(0, hz, W, H - hz); ctx.clip();
    ctx.globalAlpha = .5 * a;
    ctx.translate(0, hz * 2); ctx.scale(1, -1);
    ctx.fillStyle = dg; archPath(ax, hz, aw, ah * .9); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.globalAlpha = a;
    var beam = ctx.createLinearGradient(0, hz, 0, H);
    beam.addColorStop(0, 'rgba(150,200,255,.34)'); beam.addColorStop(1, 'rgba(60,120,255,0)');
    ctx.fillStyle = beam; ctx.beginPath();
    ctx.moveTo(ax - aw / 2, hz); ctx.lineTo(ax + aw / 2, hz); ctx.lineTo(ax + aw * 2.6, H); ctx.lineTo(ax - aw * 2.6, H); ctx.closePath(); ctx.fill();
    ctx.restore();
    for (var y = hz; y < H; y += 5) {
      var k = (y - hz) / (H - hz);
      ctx.fillStyle = 'rgba(2,6,17,' + (.28 + .3 * Math.sin(y * .45 + t * 1.6 + Math.sin(y * .07 + t) * 2) + k * .25) + ')';
      ctx.fillRect(0, y, W, 2 + k * 2);
    }
    var fl = ctx.createLinearGradient(0, hz, 0, H);
    fl.addColorStop(0, 'rgba(2,6,17,0)'); fl.addColorStop(1, 'rgba(2,6,17,.85)');
    ctx.fillStyle = fl; ctx.fillRect(0, hz, W, H - hz);
    ctx.fillStyle = 'rgba(150,200,255,' + (.35 * (.4 + a * .6)) + ')'; ctx.fillRect(0, hz - .5, W, 1);

    // 浮塵
    motes.forEach(function (m) {
      m.y -= m.v * .016; if (m.y < -.02) { m.y = 1.02; m.x = Math.random(); }
      var px = (m.x + Math.sin(t * .3 + m.p) * .01) * W + mx * 30 * m.r, py = m.y * H + my * 14 * m.r;
      var tw = .35 + .65 * Math.abs(Math.sin(t * .9 + m.p));
      ctx.fillStyle = (m.w ? 'rgba(255,226,170,' : 'rgba(150,200,255,') + (tw * .75) + ')';
      ctx.beginPath(); ctx.arc(px, py, m.r, 0, 6.3); ctx.fill();
    });

    // 儀表框線（切角）
    var p = W < 900 ? 9 : 20, c = W < 900 ? 12 : 22;
    ctx.strokeStyle = 'rgba(160,190,240,.26)'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(p + c, p); ctx.lineTo(W - p - c, p); ctx.lineTo(W - p, p + c); ctx.lineTo(W - p, H - p - c);
    ctx.lineTo(W - p - c, H - p); ctx.lineTo(p + c, H - p); ctx.lineTo(p, H - p - c); ctx.lineTo(p, p + c); ctx.closePath(); ctx.stroke();

    if (reduce) { running = false; return; }
    requestAnimationFrame(draw);
  }
  function start() { size(); if (!running) { running = true; requestAnimationFrame(draw); } }
  window.addEventListener('resize', function () {
    if (!body.classList.contains('in-lobby')) return;
    size(); layout(); if (reduce) { running = true; requestAnimationFrame(draw); }
  });
  lobby.addEventListener('pointermove', function (e) { tmx = e.clientX / W - .5; tmy = e.clientY / H - .5; });

  if (body.classList.contains('in-lobby')) { start(); layout(); }
})();
