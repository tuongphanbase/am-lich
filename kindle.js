/* kindle.js: lịch tháng đen trắng cho trình duyệt Kindle (ES5, không localStorage).
 * Chuyển tháng bằng liên kết ?y=2027&m=2, mỗi lần bấm là tải lại trang. */
(function () {
  'use strict';
  var A = window.AmLich;
  var $ = function (id) { return document.getElementById(id); };
  function q(name) { var m = new RegExp('[?&]' + name + '=(\\d+)').exec(window.location.search); return m ? +m[1] : null; }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  var t = new Date(new Date().getTime() + 7 * 3600 * 1000);
  var today = [t.getUTCDate(), t.getUTCMonth() + 1, t.getUTCFullYear()];
  var y = q('y') || today[2], m = q('m') || today[1];
  if (y < 1900 || y > 2100) y = today[2];
  if (m < 1 || m > 12) m = today[1];

  var info = A.dayInfo(today[0], today[1], today[2]);
  $('today').innerHTML = 'Hôm nay ' + today[0] + '/' + today[1] + ': <b>' + esc(info.lunarText) + '</b>';
  var first = A.solarToLunar(1, m, y);
  $('title').innerHTML = 'Tháng ' + m + '/' + y + ' <span class="sub">(' + esc(A.monthName(first.month, first.leap)) + ' ' + esc(A.canChiYear(first.year)) + ')</span>';

  function link(mm, yy, text) { return '<a href="kindle.html?y=' + yy + '&amp;m=' + mm + '">' + text + '</a>'; }
  var pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y, nm = m === 12 ? 1 : m + 1, ny = m === 12 ? y + 1 : y;
  $('nav').innerHTML = link(pm, py, '‹ Trước') + link(today[1], today[2], 'Hôm nay') + link(nm, ny, 'Sau ›');

  var weeks = A.monthGrid(m, y), head = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  var html = '<tr>';
  for (var h = 0; h < 7; h++) html += '<th>' + head[h] + '</th>';
  html += '</tr>';
  for (var w = 0; w < weeks.length; w++) {
    html += '<tr>';
    for (var i = 0; i < 7; i++) {
      var c = weeks[w][i];
      if (!c) { html += '<td></td>'; continue; }
      var cls = [];
      for (var k = 0; k < c.events.length; k++) cls.push(c.events[k].kind === 'moon' ? 'moon' : 'hol');
      if (c.day === today[0] && m === today[1] && y === today[2]) cls.push('now');
      var l = c.lunar;
      html += '<td class="' + cls.join(' ') + '"><span class="s">' + c.day + '</span><span class="l">' +
        (l.day === 1 ? '1/' + l.month + (l.leap ? 'N' : '') : (l.day === 15 ? 'Rằm' : l.day)) + '</span></td>';
    }
    html += '</tr>';
  }
  $('grid').innerHTML = html;

  var up = A.upcoming(today[0], today[1], today[2], 45), li = '';
  for (var u = 0; u < up.length && u < 8; u++) {
    var names = [];
    for (var e = 0; e < up[u].events.length; e++) if (!up[u].events[e].quiet) names.push(up[u].events[e].name);
    li += '<li><b>' + up[u].solar[0] + '/' + up[u].solar[1] + '</b> ' + esc(names.join(', ')) +
      (up[u].inDays ? ' (còn ' + up[u].inDays + ' ngày)' : ' (hôm nay)') + '</li>';
  }
  $('up').innerHTML = li;
}());
