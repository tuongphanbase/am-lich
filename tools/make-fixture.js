// Tạo tests/fixtures/sample.json từ amlich.js: một ngày mỗi 17 ngày, 1900-2100.
// am_lich.py được test với bảng này, nên hai bản phải cho cùng kết quả.
// Chạy lại khi sửa thuật toán: node tools/make-fixture.js
'use strict';
var fs = require('fs');
var path = require('path');
var A = require('../amlich.js');
var rows = [];
for (var jd = A.jdFromDate(1, 1, 1900); jd <= A.jdFromDate(31, 12, 2100); jd += 17) {
  var d = A.jdToDate(jd);
  var l = A.solarToLunar(d[0], d[1], d[2]);
  rows.push([A.isoFromJd(jd), l.day, l.month, l.year, l.leap ? 1 : 0, l.monthDays, A.tietKhiIndex(jd)]);
}
var out = path.join(__dirname, '..', 'tests', 'fixtures', 'sample.json');
fs.writeFileSync(out, JSON.stringify({ note: 'ngay duong, ngay am, thang am, nam am, nhuan, so ngay thang am, tiet khi', rows: rows }) + '\n');
console.log('Wrote', rows.length, 'rows to', out);
