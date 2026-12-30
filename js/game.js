/**
 * 扫雷核心逻辑（纯逻辑层，不依赖 DOM / 浏览器，可直接用 Node 测试）
 *
 * 格子状态:
 *   state: 0 = 未翻开, 1 = 已翻开, 2 = 已插旗, 3 = 已标记(问号)
 *   mine:  是否是雷
 *   n:     周围雷数 (0-8)
 */
'use strict';

const STATE = {
  HIDDEN: 0,
  REVEALED: 1,
  FLAGGED: 2,
  QUESTION: 3,
};

class Minesweeper {
  /**
   * @param {number} rows
   * @param {number} cols
   * @param {number} mines
   */
  constructor(rows = 9, cols = 9, mines = 10) {
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || !Number.isInteger(mines)) {
      throw new TypeError('rows/cols/mines 必须是整数');
    }
    if (rows < 2 || cols < 2) throw new RangeError('行列至少为 2');
    const maxMines = rows * cols - 9; // 首翻及其邻居必须无雷
    if (mines < 1 || mines > maxMines) {
      throw new RangeError(`雷数必须在 1..${maxMines} 之间`);
    }
    this.rows = rows;
    this.cols = cols;
    this.mineCount = mines;
    this.grid = this._emptyGrid(rows, cols);
    this.minesPlaced = false; // 首翻后才布雷
    this.over = false;
    this.won = false;
    this.revealedCount = 0; // 已翻开非雷格数
    this.flags = 0;
    this.explodedAt = null; // [r, c]
  }

  _emptyGrid(rows, cols) {
    return Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => ({ mine: false, n: 0, state: STATE.HIDDEN }))
    );
  }

  inBounds(r, c) {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  }

  neighbors(r, c) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (this.inBounds(nr, nc)) out.push([nr, nc]);
      }
    }
    return out;
  }

  /** 首次翻开安全：该格及其所有邻居不放雷 */
  _placeMines(safeR, safeC) {
    const safe = new Set([[safeR, safeC], ...this.neighbors(safeR, safeC)].map(([r, c]) => r * this.cols + c));
    const candidates = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (!safe.has(r * this.cols + c)) candidates.push([r, c]);
      }
    }
    // Fisher-Yates 部分洗牌
    for (let i = 0; i < this.mineCount; i++) {
      const j = i + Math.floor(Math.random() * (candidates.length - i));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      const [r, c] = candidates[i];
      this.grid[r][c].mine = true;
    }
    // 计算数字
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.grid[r][c].mine) continue;
        let n = 0;
        for (const [nr, nc] of this.neighbors(r, c)) if (this.grid[nr][nc].mine) n++;
        this.grid[r][c].n = n;
      }
    }
    this.minesPlaced = true;
  }

  /**
   * 翻开格子。返回 { changed, hitMine, revealed: [[r,c],...] }
   */
  reveal(r, c) {
    if (this.over || !this.inBounds(r, c)) return { changed: false, hitMine: false, revealed: [] };
    const cell = this.grid[r][c];
    if (cell.state === STATE.REVEALED || cell.state === STATE.FLAGGED) {
      return { changed: false, hitMine: false, revealed: [] };
    }
    if (!this.minesPlaced) this._placeMines(r, c);

    if (cell.mine) {
      cell.state = STATE.REVEALED;
      this.over = true;
      this.explodedAt = [r, c];
      return { changed: true, hitMine: true, revealed: [[r, c]] };
    }

    const revealed = [];
    this._floodReveal(r, c, revealed);
    this._checkWin();
    return { changed: true, hitMine: false, revealed };
  }

  _floodReveal(r, c, revealed) {
    const queue = [[r, c]];
    while (queue.length) {
      const [cr, cc] = queue.pop();
      const cell = this.grid[cr][cc];
      // 洪水填充不越过已翻开格、已插旗格与雷
      if (cell.state === STATE.REVEALED || cell.state === STATE.FLAGGED || cell.mine) continue;
      cell.state = STATE.REVEALED;
      this.revealedCount++;
      revealed.push([cr, cc]);
      if (cell.n === 0) {
        for (const [nr, nc] of this.neighbors(cr, cc)) {
          if (this.grid[nr][nc].state !== STATE.REVEALED) queue.push([nr, nc]);
        }
      }
    }
  }

  /** 循环切换格子状态: 隐藏 -> 旗 -> 问号 -> 隐藏 */
  cycleFlag(r, c) {
    if (this.over || !this.inBounds(r, c)) return false;
    const cell = this.grid[r][c];
    if (cell.state === STATE.REVEALED) return false;
    if (cell.state === STATE.HIDDEN) {
      cell.state = STATE.FLAGGED;
      this.flags++;
    } else if (cell.state === STATE.FLAGGED) {
      cell.state = STATE.QUESTION;
      this.flags--;
    } else {
      cell.state = STATE.HIDDEN;
    }
    return true;
  }

  /**
   * 和弦：对已翻开的数字格，若周围旗数等于数字，翻开周围所有未插旗的格子。
   * 返回 { changed, hitMine, revealed }（revealed 为所有被翻开格子的合并列表）
   */
  chord(r, c) {
    if (this.over || !this.inBounds(r, c)) return { changed: false, hitMine: false, revealed: [] };
    const cell = this.grid[r][c];
    if (cell.state !== STATE.REVEALED || cell.n === 0) {
      return { changed: false, hitMine: false, revealed: [] };
    }
    let flagged = 0;
    for (const [nr, nc] of this.neighbors(r, c)) {
      if (this.grid[nr][nc].state === STATE.FLAGGED) flagged++;
    }
    if (flagged !== cell.n) return { changed: false, hitMine: false, revealed: [] };

    let result = { changed: false, hitMine: false, revealed: [] };
    const seen = new Set();
    for (const [nr, nc] of this.neighbors(r, c)) {
      const ncell = this.grid[nr][nc];
      if (ncell.state === STATE.HIDDEN || ncell.state === STATE.QUESTION) {
        const key = nr * this.cols + nc;
        if (seen.has(key)) continue;
        seen.add(key);
        const res = this.reveal(nr, nc);
        result.changed = result.changed || res.changed;
        result.hitMine = result.hitMine || res.hitMine;
        for (const p of res.revealed) {
          const k = p[0] * this.cols + p[1];
          if (!seen.has(k)) { seen.add(k); result.revealed.push(p); }
        }
        if (this.over) break;
      }
    }
    return result;
  }

  _checkWin() {
    const total = this.rows * this.cols;
    if (this.revealedCount === total - this.mineCount) {
      this.over = true;
      this.won = true;
    }
  }

  /** 胜利时给所有雷自动插旗 */
  flagAllMines() {
    if (!this.won) return;
    for (const row of this.grid) {
      for (const cell of row) {
        if (cell.mine && cell.state !== STATE.FLAGGED) {
          cell.state = STATE.FLAGGED;
        }
      }
    }
    this.flags = this.mineCount;
  }

  getGrid() {
    // 深拷贝快照，供 UI / 测试使用
    return this.grid.map(row => row.map(cell => ({ ...cell })));
  }
}

// 支持 Node require（CommonJS），也支持浏览器 <script> 引入后挂到 window
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Minesweeper, STATE };
}
if (typeof window !== 'undefined') {
  window.Minesweeper = Minesweeper;
  window.MS_STATE = STATE;
}
