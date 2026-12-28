/* print.js: tờ lịch để in (ES5). ?y=2027 cả năm, ?y=2027&m=2 một tháng. */
(function () {
  'use strict';
  var A = window.AmLich;
  var $ = function (id) { return document.getElementById(id); };
  var HEAD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function query(name) {
    var m = new RegExp('[?&]' + name + '=(\\d+)').exec(window.location.search);
    return m ? +m[1] : null;
  }

  function monthHtml(m, y, big) {
    var weeks = A.monthGrid(m, y);
    var first = A.solarToLunar(1, m, y);
    var html = '<div class="mon"><h2>Tháng ' + m + (big ? ' năm ' + y : '') +
      ' <small>(' + esc(A.monthName(first.month, first.leap)) + ' ' + esc(A.canChiYear(first.year)) + ')</small></h2><table><tr>';
    for (var h = 0; h < 7; h++) html += '<th>' + HEAD[h] + '</th>';
    html += '</tr>';
    var notes = [];
    for (var w = 0; w < weeks.length; w++) {
      html += '<tr>';
      for (var i = 0; i < 7; i++) {
        var c = weeks[w][i];
        if (!c) { html += '<td></td>'; continue; }
        var cls = [];
        if (i === 6) cls.push('sun');
        var named = '';
        for (var k = 0; k < c.events.length; k++) {
          var e = c.events[k];
          cls.push(e.kind === 'moon' ? 'moon' : 'holiday');
          if (e.off) cls.push('off');
          if (e.kind !== 'moon' && !e.quiet && !named) named = e.name;
        }
        if (named) notes.push(c.day + ': ' + named);
        var l = c.lunar;
        var lab = l.day === 1 ? '1/' + l.month + (l.leap ? 'N' : '') : (l.day === 15 ? 'Rằm' : String(l.day));
        html += '<td class="' + cls.join(' ') + '"><span class="s">' + c.day + '</span><span class="l">' + lab + '</span>' +
          (big && named ? '<span class="e">' + esc(named) + '</span>' : '') + '</td>';
      }
      html += '</tr>';
    }
    html += '</table>';
    if (!big && notes.length) html += '<div class="notes">' + esc(notes.join('; ')) + '</div>';
    return html + '</div>';
  }

  function render() {
    var y = +$('year').value, m = +$('month').value;
    if (!(y >= 1900 && y <= 2100)) return;
    var html;
    if (m) {
      html = '<div class="one">' + monthHtml(m, y, true) + '</div>';
    } else {
      html = '<h1>Lịch âm dương ' + y + ' · năm ' + esc(A.canChiYear(y)) + '</h1><div class="year">';
      for (var i = 1; i <= 12; i++) html += monthHtml(i, y, false) + (i === 6 ? '</div><div class="page-break"></div><div class="year">' : '');
      html += '</div>';
    }
    $('sheet').innerHTML = html;
    document.title = 'Lịch âm dương ' + y + (m ? ' tháng ' + m : '');
  }

  var opts = '';
  for (var i = 1; i <= 12; i++) opts += '<option value="' + i + '">Tháng ' + i + '</option>';
  $('month').innerHTML += opts;
  var now = new Date(Date.now() + 7 * 3600 * 1000);
  $('year').value = String(query('y') || now.getUTCFullYear());
  $('month').value = String(query('m') || 0);
  $('year').addEventListener('change', render);
  $('month').addEventListener('change', render);
  $('print').addEventListener('click', function () { window.print(); });
  render();
}());
