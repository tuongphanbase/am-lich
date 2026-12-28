// Chạy app.js, print.js, kindle.js với DOM giả để bắt lỗi khi trang mở và khi bấm.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function makeEnv(search, hash) {
  const els = {};
  function el(id) {
    if (!els[id]) {
      els[id] = {
        id, innerHTML: '', textContent: '', value: '', checked: false, listeners: {},
        addEventListener(t, f) { this.listeners[t] = f; },
        getAttribute() { return null; },
      };
    }
    return els[id];
  }
  const store = {};
  const ctx = {
    document: { getElementById: el, title: '' },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    window: { location: { search: search || '', hash: hash || '' }, history: { replaceState() {} }, addEventListener() {}, print() {} },
    Date, Math, JSON, String, Object, RegExp, Array,
  };
  ctx.window.AmLich = null;
  vm.createContext(ctx);
  vm.runInContext(read('amlich.js'), ctx);
  ctx.window.AmLich = ctx.AmLich;
  return { ctx, el, els, store };
}

function ids(html) { return new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1])); }
function usedIds(js) { return new Set([...js.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1])); }

for (const [page, script] of [['index.html', 'app.js'], ['in.html', 'print.js'], ['kindle.html', 'kindle.js']]) {
  test(page + ' có đủ id mà ' + script + ' dùng, và nạp đúng script', () => {
    const html = read(page);
    const have = ids(html);
    for (const id of usedIds(read(script))) assert.ok(have.has(id), page + ' thiếu #' + id);
    assert.match(html, /<script src="amlich.js"><\/script>\s*<script src="/);
    for (const m of html.matchAll(/(?:src|href)="([^"#:?]+\.(?:js|css|html))"/g)) {
      assert.ok(fs.existsSync(path.join(ROOT, m[1])), 'thiếu file ' + m[1]);
    }
  });
}

test('app.js: mở trang, chọn ngày, đổi tháng, đổi ngày, thêm ngày giỗ', () => {
  const env = makeEnv('', '#2027-02-06');
  vm.runInContext(read('app.js'), env.ctx);
  const { el } = env;
  assert.match(el('grid').innerHTML, /Tết Nguyên đán/);
  assert.match(el('detail').innerHTML, /Thứ bảy, 6\/2\/2027/);
  assert.match(el('today').innerHTML, /Tết/);
  assert.notEqual(el('upcoming').innerHTML, '');

  el('next').listeners.click();
  assert.equal(el('month').value, '3');
  el('grid').listeners.click.call(el('grid'), { target: { getAttribute: (a) => (a === 'data-day' ? '20' : null) } });
  assert.match(el('detail').innerHTML, /20\/3\/2027/);

  el('solarInput').value = '2026-04-26';
  el('toLunar').listeners.submit({ preventDefault() {} });
  assert.match(el('toLunarOut').textContent, /mùng 10 tháng Ba năm Bính Ngọ/);

  el('lDay').value = '15'; el('lMonth').value = '8'; el('lYear').value = '2026';
  el('toSolar').listeners.submit({ preventDefault() {} });
  assert.match(el('toSolarOut').textContent, /25\/9\/2026/);
  el('lMonth').value = '3'; el('lLeap').checked = true;
  el('toSolar').listeners.submit({ preventDefault() {} });
  assert.match(el('toSolarOut').textContent, /không có tháng Ba nhuận/);

  el('pName').value = 'Giỗ <ông>'; el('pDay').value = '20'; el('pMonth').value = '1';
  el('personalForm').listeners.submit({ preventDefault() {} });
  assert.match(el('personalList').innerHTML, /Giỗ &lt;ông&gt;/);
  assert.deepEqual(JSON.parse(env.store['am-lich-ngay-rieng']), [{ name: 'Giỗ <ông>', day: 20, month: 1 }]);
  el('personalList').listeners.click({ target: { getAttribute: () => '0' } });
  assert.equal(JSON.parse(env.store['am-lich-ngay-rieng']).length, 0);
});

test('app.js: dữ liệu hỏng trong localStorage không làm hỏng trang', () => {
  const env = makeEnv('', '');
  env.store['am-lich-ngay-rieng'] = '{oops';
  vm.runInContext(read('app.js'), env.ctx);
  assert.notEqual(env.el('grid').innerHTML, '');
});

test('print.js: cả năm và một tháng', () => {
  let env = makeEnv('?y=2027', '');
  vm.runInContext(read('print.js'), env.ctx);
  assert.match(env.el('sheet').innerHTML, /Lịch âm dương 2027 · năm Đinh Mùi/);
  assert.equal((env.el('sheet').innerHTML.match(/class="mon"/g) || []).length, 12);
  env = makeEnv('?y=2027&m=2', '');
  vm.runInContext(read('print.js'), env.ctx);
  assert.match(env.el('sheet').innerHTML, /Tết Nguyên đán/);
});

test('kindle.js: tháng theo đường dẫn', () => {
  const env = makeEnv('?y=2027&m=2', '');
  vm.runInContext(read('kindle.js'), env.ctx);
  assert.match(env.el('title').innerHTML, /Tháng 2\/2027/);
  assert.match(env.el('nav').innerHTML, /m=1/);
  assert.match(env.el('grid').innerHTML, /1\/1/);
});
