// Kiểm tra amlich.js: ngày Tết, tháng nhuận, đổi qua lại mọi ngày 1900-2100, ngày lễ.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../amlich.js');

const TET = { 1985: [21, 1], 2007: [17, 2], 2020: [25, 1], 2023: [22, 1], 2025: [29, 1],
  2026: [17, 2], 2027: [6, 2], 2028: [26, 1], 2030: [2, 2] };

test('Tết Nguyên đán theo giờ Việt Nam', () => {
  for (const [y, [d, m]] of Object.entries(TET)) {
    assert.deepEqual(A.lunarToSolar(1, 1, +y, false), [d, m, +y], y);
  }
});

test('tháng nhuận', () => {
  assert.equal(A.leapMonthOf(2025), 6);
  assert.equal(A.leapMonthOf(2026), 0);
  assert.equal(A.leapMonthOf(2033), 11);
  assert.equal(A.lunarToSolar(1, 3, 2026, true), null);
});

test('đổi dương -> âm -> dương cho mọi ngày 1900-2100', () => {
  const end = A.jdFromDate(31, 12, 2100);
  for (let jd = A.jdFromDate(1, 1, 1900); jd <= end; jd++) {
    const d = A.jdToDate(jd);
    const l = A.solarToLunar(d[0], d[1], d[2]);
    assert.deepEqual(A.lunarToSolar(l.day, l.month, l.year, l.leap), d);
  }
});

test('khớp bảng mẫu (cùng bảng mà am_lich.py được kiểm)', () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', 'sample.json'), 'utf8')).rows;
  for (const [iso, d, m, y, leap, days, tk] of rows) {
    const [yy, mm, dd] = iso.split('-').map(Number);
    const l = A.solarToLunar(dd, mm, yy);
    assert.deepEqual([l.day, l.month, l.year, l.leap ? 1 : 0, l.monthDays, A.tietKhiIndex(l.jd)], [d, m, y, leap, days, tk], iso);
  }
});

test('can chi, thứ, giờ hoàng đạo', () => {
  assert.equal(A.canChiYear(2026), 'Bính Ngọ');
  assert.equal(A.canChiDay(A.jdFromDate(1, 1, 2000)), 'Mậu Ngọ');
  assert.equal(A.THU[A.weekday(A.jdFromDate(28, 12, 2026))], 'Thứ hai');
  const gio = A.gioHoangDao(A.jdFromDate(1, 1, 2000)).map((g) => g.chi); // ngày Ngọ
  assert.deepEqual(gio, ['Tý', 'Sửu', 'Mão', 'Ngọ', 'Thân', 'Dậu']);
});

test('ngày lễ, rằm, mùng một', () => {
  const names = (d, m, y, p) => A.eventsOn(d, m, y, p).map((e) => e.name);
  assert.deepEqual(names(26, 4, 2026), ['Giỗ tổ Hùng Vương']);
  assert.ok(names(5, 2, 2027).includes('Giao thừa (Tất niên)'));
  assert.deepEqual(names(22, 1, 2027), ['Rằm tháng Chạp']);
  assert.ok(names(2, 9, 2026).includes('Quốc khánh'));
  assert.ok(names(25, 2, 2027, [{ name: 'Giỗ ông', day: 20, month: 1 }]).includes('Giỗ ông'));
});

test('lưới tháng bắt đầu thứ hai, đủ ngày', () => {
  const weeks = A.monthGrid(2, 2027);
  assert.ok(weeks.every((w) => w.length === 7));
  const days = weeks.flat().filter(Boolean);
  assert.equal(days.length, 28);
  assert.equal(weeks[0].findIndex(Boolean), 0); // 1/2/2027 là thứ hai
});

test('sắp tới và Tết sau', () => {
  const up = A.upcoming(28, 12, 2026, 10);
  assert.equal(up[0].iso, '2027-01-01');
  assert.equal(up[0].inDays, 4);
  const t = A.nextTet(28, 12, 2026);
  assert.deepEqual(t.solar, [6, 2, 2027]);
  assert.equal(t.canChi, 'Đinh Mùi');
});

test('amlich.js chỉ dùng cú pháp ES5 (cho trình duyệt Kindle)', () => {
  for (const f of ['amlich.js', 'app.js', 'print.js', 'kindle.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.doesNotMatch(src, /\b(let|const|class)\s|=>|`/, f);
  }
});
