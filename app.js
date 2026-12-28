/* app.js: giao diện trang lịch (ES5). Phần tính toán nằm trong amlich.js. */
(function () {
  'use strict';
  var A = window.AmLich;
  var KEY = 'am-lich-ngay-rieng';
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function nowVN() {
    // Ngày hôm nay theo giờ Việt Nam, dù máy đặt múi giờ nào.
    var t = new Date(Date.now() + 7 * 3600 * 1000);
    return [t.getUTCDate(), t.getUTCMonth() + 1, t.getUTCFullYear()];
  }

  function loadPersonal() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Object.prototype.toString.call(v) === '[object Array]' ? v.filter(function (p) {
        return p && typeof p.name === 'string' && p.day >= 1 && p.day <= 30 && p.month >= 1 && p.month <= 12;
      }) : [];
    } catch (e) { return []; }
  }
  function savePersonal(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* trình duyệt không cho lưu */ }
  }

  var today = nowVN();
  var state = { m: today[1], y: today[2], sel: today.slice(), personal: loadPersonal() };

  function readHash() {
    var m = /^#(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(window.location.hash || '');
    if (!m) return;
    var y = +m[1], mo = +m[2];
    if (y < 1900 || y > 2100 || mo < 1 || mo > 12) return;
    state.y = y; state.m = mo;
    var d = m[3] ? +m[3] : 1;
    if (d >= 1 && d <= A.daysInMonth(mo, y)) state.sel = [d, mo, y];
  }

  function writeHash() {
    var h = '#' + state.y + '-' + pad(state.m);
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', h);
  }

  function eventClass(ev) {
    var c = [];
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.kind === 'moon') c.push('moon');
      else if (e.kind === 'personal') c.push('personal');
      else c.push('holiday');
      if (e.off) c.push('off');
    }
    return c.join(' ');
  }

  function renderToday() {
    var info = A.dayInfo(today[0], today[1], today[2], state.personal);
    var tet = A.nextTet(today[0], today[1], today[2]);
    $('today').innerHTML = esc(info.weekday + ', ' + today[0] + '/' + today[1] + '/' + today[2]) +
      ' · <strong>' + esc(info.lunarText) + '</strong>' +
      ' · còn ' + tet.inDays + ' ngày đến Tết ' + esc(tet.canChi);
  }

  function renderGrid() {
    var weeks = A.monthGrid(state.m, state.y, state.personal);
    var head = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    var html = '<thead><tr>';
    for (var h = 0; h < 7; h++) html += '<th' + (h === 6 ? ' class="sun"' : '') + '>' + head[h] + '</th>';
    html += '</tr></thead><tbody>';
    for (var w = 0; w < weeks.length; w++) {
      html += '<tr>';
      for (var i = 0; i < 7; i++) {
        var c = weeks[w][i];
        if (!c) { html += '<td class="empty"></td>'; continue; }
        var l = c.lunar;
        var cls = ['day', eventClass(c.events)];
        if (c.weekday === 0) cls.push('sun');
        if (c.day === today[0] && state.m === today[1] && state.y === today[2]) cls.push('today');
        if (c.day === state.sel[0] && state.m === state.sel[1] && state.y === state.sel[2]) cls.push('sel');
        var lunarLabel = l.day === 1 ? '1/' + l.month + (l.leap ? 'N' : '') : String(l.day);
        var named = '';
        for (var k = 0; k < c.events.length; k++) {
          if (!c.events[k].quiet && c.events[k].kind !== 'moon') { named = c.events[k].name; break; }
        }
        html += '<td class="' + cls.join(' ') + '" data-day="' + c.day + '" tabindex="0">' +
          '<span class="s">' + c.day + '</span><span class="l">' + lunarLabel + '</span>' +
          (named ? '<span class="e">' + esc(named) + '</span>' : '') + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody>';
    $('grid').innerHTML = html;

    var first = A.solarToLunar(1, state.m, state.y);
    var last = A.solarToLunar(A.daysInMonth(state.m, state.y), state.m, state.y);
    var txt = 'Âm lịch: ' + A.monthName(first.month, first.leap) + ' năm ' + A.canChiYear(first.year);
    if (last.month !== first.month || last.leap !== first.leap) {
      txt += ' đến ' + A.monthName(last.month, last.leap) + (last.year !== first.year ? ' năm ' + A.canChiYear(last.year) : '');
    }
    $('monthLunar').textContent = txt;
    $('month').value = String(state.m);
    $('year').value = String(state.y);
  }

  function renderDetail() {
    var s = state.sel;
    var info = A.dayInfo(s[0], s[1], s[2], state.personal);
    var gio = info.gioHoangDao.map(function (g) { return g.chi + ' (' + g.from + '-' + g.to + 'h)'; }).join(', ');
    var ev = info.events.map(function (e) {
      return '<li class="' + eventClass([e]) + '">' + esc(e.name) + (e.off ? ' <small>nghỉ lễ</small>' : '') + '</li>';
    }).join('');
    $('detail').innerHTML =
      '<h2>' + esc(info.weekday) + ', ' + s[0] + '/' + s[1] + '/' + s[2] + '</h2>' +
      '<p class="big">' + esc(info.lunarText) + '</p>' +
      (ev ? '<ul class="list">' + ev + '</ul>' : '') +
      '<dl>' +
      '<dt>Ngày</dt><dd>' + esc(info.canChi.day) + '</dd>' +
      '<dt>Tháng</dt><dd>' + esc(info.canChi.month) + '</dd>' +
      '<dt>Năm</dt><dd>' + esc(info.canChi.year) + '</dd>' +
      '<dt>Tiết khí</dt><dd>' + esc(info.tietKhi) + (info.tietKhiStart ? ' (bắt đầu hôm nay)' : '') + '</dd>' +
      '<dt>Giờ hoàng đạo</dt><dd>' + esc(gio) + '</dd>' +
      '</dl>';
  }

  function renderUpcoming() {
    var list = A.upcoming(today[0], today[1], today[2], 60, state.personal);
    var html = '';
    for (var i = 0; i < list.length && i < 12; i++) {
      var u = list[i];
      var names = u.events.filter(function (e) { return !e.quiet; }).map(function (e) { return esc(e.name); }).join(', ');
      var when = u.inDays === 0 ? 'hôm nay' : (u.inDays === 1 ? 'ngày mai' : 'còn ' + u.inDays + ' ngày');
      html += '<li class="' + eventClass(u.events) + '"><b>' + u.solar[0] + '/' + u.solar[1] + '</b> ' + names +
        ' <small>(' + A.dayName(u.lunar.day) + '/' + u.lunar.month + (u.lunar.leap ? ' nhuận' : '') + ' âm, ' + when + ')</small></li>';
    }
    $('upcoming').innerHTML = html || '<li>Không có ngày nào trong 60 ngày tới.</li>';
  }

  function renderPersonal() {
    var html = '';
    for (var i = 0; i < state.personal.length; i++) {
      var p = state.personal[i];
      var next = nextSolarOf(p);
      html += '<li class="personal">' + esc(p.name) + ' <small>(' + p.day + '/' + p.month + ' âm' +
        (next ? ', năm nay rơi vào ' + next[0] + '/' + next[1] + '/' + next[2] : '') + ')</small> ' +
        '<button type="button" class="del" data-i="' + i + '" aria-label="Xoá">×</button></li>';
    }
    $('personalList').innerHTML = html;
    $('personalJson').textContent = JSON.stringify(state.personal.map(function (p) {
      return { name: p.name, day: p.day, month: p.month };
    }), null, 2);
  }

  // Lần tới (từ hôm nay) của một ngày âm lịch hằng năm.
  function nextSolarOf(p) {
    var l = A.solarToLunar(today[0], today[1], today[2]);
    var t = A.jdFromDate(today[0], today[1], today[2]);
    for (var y = l.year; y <= l.year + 1; y++) {
      var first = A.lunarToSolar(1, p.month, y, false);
      if (!first) continue;
      var info = A.solarToLunar(first[0], first[1], first[2]);
      var s = A.lunarToSolar(Math.min(p.day, info.monthDays), p.month, y, false);
      if (s && A.jdFromDate(s[0], s[1], s[2]) >= t) return s;
    }
    return null;
  }

  function renderAll() {
    renderGrid();
    renderDetail();
    renderUpcoming();
    renderPersonal();
    renderToday();
  }

  function shift(n) {
    state.m += n;
    if (state.m < 1) { state.m = 12; state.y--; }
    if (state.m > 12) { state.m = 1; state.y++; }
    if (state.y < 1900) { state.y = 1900; state.m = 1; }
    if (state.y > 2100) { state.y = 2100; state.m = 12; }
    writeHash();
    renderGrid();
  }

  function init() {
    var opts = '';
    for (var m = 1; m <= 12; m++) opts += '<option value="' + m + '">Tháng ' + m + '</option>';
    $('month').innerHTML = opts;
    readHash();

    $('prev').addEventListener('click', function () { shift(-1); });
    $('next').addEventListener('click', function () { shift(1); });
    $('goToday').addEventListener('click', function () {
      state.m = today[1]; state.y = today[2]; state.sel = today.slice();
      writeHash(); renderGrid(); renderDetail();
    });
    $('month').addEventListener('change', function () { state.m = +$('month').value; writeHash(); renderGrid(); });
    $('year').addEventListener('change', function () {
      var y = +$('year').value;
      if (y >= 1900 && y <= 2100) { state.y = y; writeHash(); }
      renderGrid();
    });
    function pick(e) {
      var t = e.target;
      while (t && t !== this && !(t.getAttribute && t.getAttribute('data-day'))) t = t.parentNode;
      if (!t || !t.getAttribute || !t.getAttribute('data-day')) return;
      state.sel = [+t.getAttribute('data-day'), state.m, state.y];
      renderGrid(); renderDetail();
    }
    $('grid').addEventListener('click', pick);
    $('grid').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') pick.call(this, e); });

    $('solarInput').value = today[2] + '-' + pad(today[1]) + '-' + pad(today[0]);
    $('toLunar').addEventListener('submit', function (e) {
      e.preventDefault();
      var p = $('solarInput').value.split('-');
      if (p.length !== 3) return;
      var y = +p[0], m = +p[1], d = +p[2];
      if (y < 1900 || y > 2100) { $('toLunarOut').textContent = 'Chỉ tính được năm 1900 đến 2100.'; return; }
      var info = A.dayInfo(d, m, y, state.personal);
      $('toLunarOut').textContent = info.weekday + ', ' + d + '/' + m + '/' + y + ' là ' + info.lunarText +
        ' (ngày ' + info.canChi.day + ').';
    });
    $('toSolar').addEventListener('submit', function (e) {
      e.preventDefault();
      var d = +$('lDay').value, m = +$('lMonth').value, y = +$('lYear').value, leap = $('lLeap').checked;
      if (y < 1900 || y > 2100) { $('toSolarOut').textContent = 'Chỉ tính được năm 1900 đến 2100.'; return; }
      var first = A.lunarToSolar(1, m, y, leap);
      if (!first) { $('toSolarOut').textContent = 'Năm ' + y + ' không có ' + A.monthName(m, true) + '.'; return; }
      var len = A.solarToLunar(first[0], first[1], first[2]).monthDays;
      if (d > len) { $('toSolarOut').textContent = A.monthName(m, leap) + ' năm ' + y + ' chỉ có ' + len + ' ngày.'; return; }
      var s = A.lunarToSolar(d, m, y, leap);
      var jd = A.jdFromDate(s[0], s[1], s[2]);
      $('toSolarOut').textContent = A.dayName(d) + ' ' + A.monthName(m, leap) + ' năm ' + A.canChiYear(y) + ' là ' +
        A.THU[A.weekday(jd)].toLowerCase() + ', ' + s[0] + '/' + s[1] + '/' + s[2] + '.';
    });

    $('personalForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('pName').value.replace(/^\s+|\s+$/g, ''), d = +$('pDay').value, m = +$('pMonth').value;
      if (!name || d < 1 || d > 30 || m < 1 || m > 12) return;
      state.personal.push({ name: name.slice(0, 60), day: d, month: m });
      savePersonal(state.personal);
      $('pName').value = ''; $('pDay').value = ''; $('pMonth').value = '';
      renderAll();
    });
    $('personalList').addEventListener('click', function (e) {
      var i = e.target && e.target.getAttribute && e.target.getAttribute('data-i');
      if (i === null || i === undefined || i === '') return;
      state.personal.splice(+i, 1);
      savePersonal(state.personal);
      renderAll();
    });

    window.addEventListener('hashchange', function () { readHash(); renderGrid(); renderDetail(); });
    renderAll();
  }

  init();
}());
