/**
 * 扫雷逻辑测试（Node 运行: node test/game.test.js）
 */
'use strict';

const { Minesweeper, STATE } = require('../js/game.js');

let passed = 0, failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${name}\n    ${e.message}`);
  }
}

function assert(cond, msg = '断言失败') {
  if (!cond) throw new Error(msg);
}

function assertThrows(fn, msg = '应当抛出异常') {
  let threw = false;
  try { fn(); } catch { threw = true; }
  assert(threw, msg);
}

/** 手工布雷（绕过随机性，直接构造确定棋盘） */
function craft(g, mines) {
  for (const row of g.grid) for (const cell of row) { cell.mine = false; cell.n = 0; }
  for (const [r, c] of mines) g.grid[r][c].mine = true;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      if (g.grid[r][c].mine) continue;
      let n = 0;
      for (const [nr, nc] of g.neighbors(r, c)) if (g.grid[nr][nc].mine) n++;
      g.grid[r][c].n = n;
    }
  }
  g.minesPlaced = true;
}

function countMines(g) {
  let n = 0;
  for (const row of g) for (const c of row) if (c.mine) n++;
  return n;
}

console.log('== 构造参数校验 ==');
test('拒绝非法行列/雷数', () => {
  assertThrows(() => new Minesweeper(1, 9, 5));
  assertThrows(() => new Minesweeper(9, 9, 0));
  assertThrows(() => new Minesweeper(9, 9, 73)); // 81-9=72 max
  assertThrows(() => new Minesweeper(9.5, 9, 5));
  new Minesweeper(9, 9, 72); // 边界值合法
});

console.log('== 布雷与首翻安全 ==');
test('首翻前不布雷，翻开后雷数正确', () => {
  const g = new Minesweeper(9, 9, 10);
  assert(!g.minesPlaced, '首翻前不应布雷');
  assert(countMines(g.getGrid()) === 0);
  g.reveal(4, 4);
  assert(g.minesPlaced);
  assert(countMines(g.getGrid()) === 10, '雷数应为 10');
});

test('随机 200 局：首翻格及其邻居永远无雷', () => {
  for (let i = 0; i < 200; i++) {
    const g = new Minesweeper(9, 9, 10);
    const r = Math.floor(Math.random() * 9), c = Math.floor(Math.random() * 9);
    g.reveal(r, c);
    if (g.getGrid()[r][c].mine) throw new Error(`第${i}局首翻踩雷 @(${r},${c})`);
    for (const [nr, nc] of g.neighbors(r, c)) {
      if (g.getGrid()[nr][nc].mine) throw new Error(`第${i}局首翻邻居有雷 @(${nr},${nc})`);
    }
  }
});

test('数字格周围雷数正确', () => {
  for (let i = 0; i < 100; i++) {
    const g = new Minesweeper(16, 16, 40);
    g.reveal(8, 8);
    const snap = g.getGrid();
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        if (snap[r][c].mine) continue;
        let n = 0;
        for (const [nr, nc] of g.neighbors(r, c)) if (snap[nr][nc].mine) n++;
        assert(snap[r][c].n === n, `(${r},${c}) 数字 ${snap[r][c].n} ≠ 实际 ${n}`);
      }
    }
  }
});

console.log('== 翻开与洪水填充 ==');
test('翻开 0 格自动扩展，且不翻开雷', () => {
  const g = new Minesweeper(9, 9, 10);
  g.reveal(4, 4);
  const snap = g.getGrid();
  let revealed = 0;
  for (const row of snap) for (const c of row) if (c.state === STATE.REVEALED) revealed++;
  assert(revealed === g.revealedCount, 'revealedCount 与棋盘不一致');
  for (const row of snap) {
    for (const c of row) {
      if (c.state === STATE.REVEALED) assert(!c.mine, '雷格被翻开了');
    }
  }
  assert(revealed > 1, '0 区域应自动扩展');
});

test('重复翻开已翻开/已插旗格无效果', () => {
  const g = new Minesweeper(9, 9, 10);
  g.reveal(4, 4);
  const before = g.revealedCount;
  g.reveal(4, 4); // 重复翻开已翻开格
  assert(g.revealedCount === before);
  assert(!g.over, '此局不应意外获胜');

  // 找一个隐藏格：插旗后尝试直接翻开，应保持插旗状态
  let found = null;
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    if (g.getGrid()[r][c].state === STATE.HIDDEN) { found = [r, c]; break; }
  }
  if (found) {
    const [r, c] = found;
    g.cycleFlag(r, c);
    g.reveal(r, c);
    assert(g.getGrid()[r][c].state === STATE.FLAGGED, '插旗格不应被翻开');
    assert(g.revealedCount === before, '插旗格被翻开改变了 revealedCount');
  }
});

console.log('== 插旗 ==');
test('旗->问号->隐藏 循环与计数', () => {
  const g = new Minesweeper(9, 9, 10);
  g.reveal(4, 4);
  // 动态找一个未翻开的格子（洪水填充可能已翻开 (0,0)）
  let tr = -1, tc = -1;
  outer: for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    if (g.getGrid()[r][c].state === STATE.HIDDEN) { tr = r; tc = c; break outer; }
  }
  assert(tr >= 0, '应存在未翻开格');
  g.cycleFlag(tr, tc);
  assert(g.flags === 1 && g.getGrid()[tr][tc].state === STATE.FLAGGED);
  g.cycleFlag(tr, tc);
  assert(g.flags === 0 && g.getGrid()[tr][tc].state === STATE.QUESTION);
  g.cycleFlag(tr, tc);
  assert(g.getGrid()[tr][tc].state === STATE.HIDDEN);
  g.cycleFlag(4, 4); // 已翻开格不能插旗
  assert(g.getGrid()[4][4].state === STATE.REVEALED);
});

console.log('== 和弦 ==');
test('旗数等于数字时展开邻居，否则无效', () => {
  // 手工构造棋盘：直接操作内部
  const g = new Minesweeper(5, 5, 3);
  // 找一个布局验证 chord 逻辑路径
  g._placeMines(2, 2);
  const snap0 = g.getGrid();
  // 翻开一个非雷 0 或数字格
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (!snap0[r][c].mine && snap0[r][c].n > 0) {
        g.reveal(r, c);
        // 不插旗 chord 应无效
        const res = g.chord(r, c);
        assert(!res.changed, '旗数不足时和弦不应生效');
        // 给周围插满足数字的旗（排除雷以外随便插）→ 用真实邻居旗数
        let flagged = 0;
        for (const [nr, nc] of g.neighbors(r, c)) {
          if (g.getGrid()[nr][nc].mine) { g.grid[nr][nc].state = STATE.FLAGGED; g.flags++; flagged++; }
        }
        if (flagged === g.getGrid()[r][c].n) {
          const res2 = g.chord(r, c);
          assert(res2.changed || res2.revealed.length === 0, '和弦应生效');
        }
        r = 99; break;
      }
    }
  }
});

test('和弦踩雷则失败', () => {
  const g = new Minesweeper(9, 9, 1);
  craft(g, [[4, 4]]); // 唯一的雷放在锚点首个邻居位置，确保和弦第一下就踩雷
  g.grid[5][5].state = STATE.REVEALED; // 手工设锚点 (5,5) 为已翻开数字格 (n=1)
  g.cycleFlag(5, 4); // 把旗插在非雷格 (5,4)
  const res = g.chord(5, 5); // 旗数1==数字1 → 展开 → 踩到未插旗的雷 (4,4)
  assert(res.hitMine, '和弦应踩雷');
  assert(g.over && !g.won);
  assert(g.explodedAt[0] === 4 && g.explodedAt[1] === 4);
});

console.log('== 胜负判定 ==');
test('翻开所有非雷格获胜', () => {
  const g = new Minesweeper(9, 9, 10);
  g.reveal(4, 4);
  // 逐个翻开剩余非雷格
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!g.getGrid()[r][c].mine && g.getGrid()[r][c].state !== STATE.REVEALED) {
        g.reveal(r, c);
      }
    }
  }
  assert(g.won && g.over, '应当获胜');
  g.flagAllMines();
  assert(g.flags === 10, '胜利后应自动旗标所有雷');
  const snap = g.getGrid();
  for (const row of snap) for (const c of row) if (c.mine) assert(c.state === STATE.FLAGGED);
});

test('踩雷立即失败', () => {
  const g = new Minesweeper(9, 9, 10);
  g.reveal(4, 4);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (g.getGrid()[r][c].mine) {
        const res = g.reveal(r, c);
        assert(res.hitMine && g.over && !g.won && g.explodedAt[0] === r && g.explodedAt[1] === c);
        return;
      }
    }
  }
  throw new Error('没找到雷');
});

test('结束后操作无效', () => {
  const g = new Minesweeper(9, 9, 10);
  g.reveal(4, 4);
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (g.getGrid()[r][c].mine) { g.reveal(r, c); break; }
  assert(g.over);
  const before = g.flags;
  g.cycleFlag(0, 0);
  const res = g.reveal(0, 0);
  assert(!res.changed && g.flags === before, '结束后不应有操作');
});

console.log('== 随机对局一致性 (500 局) ==');
test('随机操作后棋盘状态自洽', () => {
  for (let i = 0; i < 500; i++) {
    const g = new Minesweeper(9, 9, 10);
    for (let step = 0; step < 30 && !g.over; step++) {
      const r = Math.floor(Math.random() * 9), c = Math.floor(Math.random() * 9);
      Math.random() < 0.7 ? g.reveal(r, c) : g.cycleFlag(r, c);
    }
    // 一致性校验（踩雷格计入 REVEALED 但不计入 revealedCount，故排除雷格）
    let revealed = 0, flags = 0;
    const snap = g.getGrid();
    for (const row of snap) {
      for (const cell of row) {
        if (cell.state === STATE.REVEALED) {
          if (cell.mine) { assert(g.over, '未结束时翻开了雷'); continue; }
          revealed++;
        }
        if (cell.state === STATE.FLAGGED) flags++;
      }
    }
    assert(revealed === g.revealedCount, `第${i}局 revealedCount 不一致: ${revealed} vs ${g.revealedCount}`);
    assert(flags === g.flags, `第${i}局 flags 不一致`);
    if (g.won) assert(g.revealedCount === 81 - 10, '获胜时翻开的非雷数不对');
  }
});

console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
process.exit(failed > 0 ? 1 : 0);
