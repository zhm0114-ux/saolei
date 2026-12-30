/**
 * 扫雷 UI 层：渲染 + 事件绑定（依赖 js/game.js 的 Minesweeper 类）
 */
'use strict';

const DIFFICULTY = {
  beginner:     { rows: 9,  cols: 9,  mines: 10 },
  intermediate: { rows: 16, cols: 16, mines: 40 },
  expert:       { rows: 16, cols: 30, mines: 99 },
};

const boardEl = document.getElementById('board');
const faceEl = document.getElementById('face');
const timerEl = document.getElementById('timer');
const minesLeftEl = document.getElementById('mines-left');
const resetEl = document.getElementById('reset');
const difficultyEl = document.getElementById('difficulty');

const FACE_SMILE = '🙂';
const FACE_O = '😮';
const FACE_DEAD = '😵';
const FACE_WIN = '😎';

let game = null;
let cellEls = [];
let timerId = null;
let startTime = null;
let elapsed = 0;
let finished = false;

function init() {
  const cfg = DIFFICULTY[difficultyEl.value];
  game = new Minesweeper(cfg.rows, cfg.cols, cfg.mines);
  stopTimer();
  elapsed = 0;
  finished = false;
  startTime = null;
  faceEl.textContent = FACE_SMILE;
  renderBoard();
  updateStatus();
}

function renderBoard() {
  boardEl.innerHTML = '';
  boardEl.style.gridTemplateColumns = `repeat(${game.cols}, var(--cell-size))`;
  cellEls = [];
  for (let r = 0; r < game.rows; r++) {
    const rowEls = [];
    for (let c = 0; c < game.cols; c++) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cell';
      el.dataset.r = r;
      el.dataset.c = c;
      el.addEventListener('mousedown', onCellMouseDown);
      el.addEventListener('mouseup', onCellMouseUp);
      el.addEventListener('mouseleave', onCellMouseLeave);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('dblclick', () => {
        const { r, c } = cellFromEvent(el);
        doChord(r, c);
      });
      boardEl.appendChild(el);
      rowEls.push(el);
    }
    cellEls.push(rowEls);
  }
}

function cellFromEvent(el) {
  return { r: +el.dataset.r, c: +el.dataset.c };
}

// 按下瞬间变 😮；左右键同按视为和弦
let downButtons = new Set();
let chordPending = false;

function onCellMouseDown(e) {
  if (finished) return;
  downButtons.add(e.button);
  faceEl.textContent = FACE_O;
  if (downButtons.has(0) && downButtons.has(1)) {
    chordPending = true;
    const { r, c } = cellFromEvent(e.currentTarget);
    doChord(r, c);
  }
}

function onCellMouseUp(e) {
  if (finished) { downButtons.clear(); return; }
  faceEl.textContent = FACE_SMILE;
  if (chordPending) { chordPending = false; downButtons.clear(); return; }
  if (e.button === 0 && !downButtons.has(1)) {
    const { r, c } = cellFromEvent(e.currentTarget);
    doReveal(r, c);
  } else if (e.button === 2) {
    const { r, c } = cellFromEvent(e.currentTarget);
    doFlag(r, c);
  }
  downButtons.delete(e.button);
}

function onCellMouseLeave() {
  faceEl.textContent = finished ? faceEl.textContent : FACE_SMILE;
}

function doReveal(r, c) {
  const res = game.reveal(r, c);
  if (!res.changed) return;
  if (res.hitMine) return onLose();
  startTimerIfNeeded();
  renderGrid();
  checkEnd();
}

function doFlag(r, c) {
  if (game.cycleFlag(r, c)) {
    renderGrid();
    updateStatus();
  }
}

function doChord(r, c) {
  const res = game.chord(r, c);
  if (!res.changed) return;
  startTimerIfNeeded();
  if (res.hitMine) return onLose();
  renderGrid();
  checkEnd();
}

function onLose() {
  finished = true;
  stopTimer();
  faceEl.textContent = FACE_DEAD;
  renderGrid();
  // 展示全部雷，并标出错插的旗
  for (let r = 0; r < game.rows; r++) {
    for (let c = 0; c < game.cols; c++) {
      const cell = game.grid[r][c];
      if (cell.mine && cell.state !== 1) cellEls[r][c].classList.add('mine-shown');
      if (!cell.mine && cell.state === 2) cellEls[r][c].classList.add('wrong-flag');
    }
  }
  const [er, ec] = game.explodedAt || [];
  if (er !== undefined) cellEls[er][ec].classList.add('mine-hit');
}

function checkEnd() {
  if (!game.over) return;
  finished = true;
  stopTimer();
  if (game.won) {
    faceEl.textContent = FACE_WIN;
    game.flagAllMines();
    renderGrid();
  }
}

function renderGrid() {
  const snapshot = game.getGrid();
  for (let r = 0; r < game.rows; r++) {
    for (let c = 0; c < game.cols; c++) {
      const el = cellEls[r][c];
      const cell = snapshot[r][c];
      // 保留结束时的装饰类
      const keep = ['mine-hit', 'mine-shown', 'wrong-flag'].filter(k => el.classList.contains(k));
      el.className = 'cell ' + keep.join(' ');
      if (cell.state === 1) {
        el.classList.add('revealed');
        if (cell.mine) {
          el.classList.add('mine-shown');
        } else if (cell.n > 0) {
          el.textContent = cell.n;
          el.classList.add('n' + cell.n);
        }
      } else if (cell.state === 2) {
        el.classList.add('flagged');
      } else if (cell.state === 3) {
        el.classList.add('question');
      }
    }
  }
}

function updateStatus() {
  minesLeftEl.textContent = String(Math.max(0, game.mineCount - game.flags)).padStart(3, '0');
  timerEl.textContent = String(Math.min(999, elapsed)).padStart(3, '0');
}

function startTimerIfNeeded() {
  if (startTime !== null) return;
  startTime = Date.now();
  timerId = setInterval(() => {
    elapsed = Math.floor((Date.now() - startTime) / 1000);
    updateStatus();
  }, 250);
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

resetEl.addEventListener('click', init);
faceEl.addEventListener('click', init);
difficultyEl.addEventListener('change', init);

init();
