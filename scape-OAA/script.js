// SCAPE — Maze Runner
// All logic contained here: seeded maze generation, rendering, input, timer, audio, and level flow.

(function () {
    'use strict';

    // Config
    const OUT_W = 50; // final ascii width
    const OUT_H = 25; // final ascii height (reduced per request)
    const CELL_W = Math.floor(OUT_W / 2); // cell grid width
    const CELL_H = Math.floor(OUT_H / 2); // cell grid height
    const TIMER_SECONDS = 60;
    const WALL_CHAR = '█';
    const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

    // DOM
    const mazeEl = document.getElementById('maze');
    const timerEl = document.getElementById('timer');
    const lettersTbody = document.querySelector('#letters-table tbody');
    const restartBtn = document.getElementById('restart');
    const appEl = document.getElementById('app');

    // Game state
    let currentIndex = 0; // 0..25 for A..Z
    let mazeGrid = null; // 2D array of chars
    let player = { x: 0, y: 0, char: 'A', italic: false };
    let goal = { x: OUT_W - 1, y: OUT_H - 1 };
    let timer = TIMER_SECONDS;
    let timerId = null;
    let timerRunning = false;
    let movementRAFId = null;
    const pressedKeys = new Set();
    let lastPressedKey = null;
    let moveAccumulator = 0;
    const MOVE_SPEED_CELLS_PER_SEC = 10; // tuned speed
    let lastFrameTs = null;
    let audioEl = null;
    let audioList = null;
    let disabled = false;

    // Utility: seeded RNG (mulberry32)
    function mulberry32(seed) {
        return function () {
            seed |= 0; seed = seed + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    // Maze generation using recursive backtracker on CELL_W x CELL_H cells
    function generateMaze(seed) {
        const rand = mulberry32(seed);
        // cells: visited flag and walls between
        const W = CELL_W | 0, H = CELL_H | 0;
        const visited = Array.from({ length: H }, () => Array.from({ length: W }, () => false));
        const mazeCells = Array.from({ length: H }, () => Array.from({ length: W }, () => ({}))); // placeholder

        // Directions
        const DIRS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];

        // carve passages
        const stack = [];
        const startX = 0, startY = 0;
        visited[startY][startX] = true;
        stack.push({ x: startX, y: startY });

        while (stack.length) {
            const cur = stack[stack.length - 1];
            const neighbors = [];
            for (const d of DIRS) {
                const nx = cur.x + d.dx, ny = cur.y + d.dy;
                if (nx >= 0 && nx < W && ny >= 0 && ny < H && !visited[ny][nx]) neighbors.push({ x: nx, y: ny, dir: d });
            }
            if (neighbors.length === 0) { stack.pop(); continue; }
            // pick random neighbor
            const n = neighbors[Math.floor(rand() * neighbors.length)];
            // remove wall between cur and n (we just mark visited)
            visited[n.y][n.x] = true;
            // store passage (not strictly needed)
            stack.push({ x: n.x, y: n.y });
        }

        // build ascii map of OUT_W x OUT_H where every cell and wall
        const out = Array.from({ length: OUT_H }, () => Array.from({ length: OUT_W }, () => WALL_CHAR));
        for (let cy = 0; cy < H; cy++) {
            for (let cx = 0; cx < W; cx++) {
                const ox = cx * 2, oy = cy * 2;
                out[oy][ox] = ' ';
            }
        }
        // carve connections using the same RNG to ensure connectivity
        // simple approach: run randomized Prim-like carving by knocking walls between visited neighbors
        // We'll perform another backtracker walk to carve linking corridors
        const carved = Array.from({ length: H }, () => Array.from({ length: W }, () => false));
        const stack2 = [];
        carved[0][0] = true; stack2.push({ x: 0, y: 0 });
        while (stack2.length) {
            const cur = stack2[stack2.length - 1];
            const neigh = [];
            for (const d of DIRS) {
                const nx = cur.x + d.dx, ny = cur.y + d.dy;
                if (nx >= 0 && nx < W && ny >= 0 && ny < H && !carved[ny][nx]) neigh.push({ x: nx, y: ny, dir: d });
            }
            if (neigh.length === 0) { stack2.pop(); continue; }
            const n = neigh[Math.floor(rand() * neigh.length)];
            // carve passage between cur and n in out map
            const ax = cur.x * 2, ay = cur.y * 2;
            const bx = n.x * 2, by = n.y * 2;
            const wallX = (ax + bx) / 2, wallY = (ay + by) / 2;
            out[wallY][wallX] = ' ';
            out[by][bx] = ' ';
            carved[n.y][n.x] = true;
            stack2.push({ x: n.x, y: n.y });
        }

        // mark start and end at corresponding cell centers (ensure solvable)
        out[0][0] = 'S';
        const endX = (W - 1) * 2, endY = (H - 1) * 2;
        out[endY][endX] = 'E';
        return out;
    }

    // Compute appropriate box-drawing glyph for a wall at (x,y)
    function getWallGlyph(x, y, map) {
        const isWall = (xx, yy) => {
            if (xx < 0 || xx >= OUT_W || yy < 0 || yy >= OUT_H) return false;
            return map[yy][xx] === WALL_CHAR;
        };
        const U = isWall(x, y - 1), R = isWall(x + 1, y), D = isWall(x, y + 1), L = isWall(x - 1, y);
        // map combinations to box drawing
        if (U && D && L && R) return '┼';
        if (U && D && L) return '┤';
        if (U && D && R) return '├';
        if (L && R && U) return '┴';
        if (L && R && D) return '┬';
        if (U && D) return '│';
        if (L && R) return '─';
        if (D && R) return '┌';
        if (D && L) return '┐';
        if (U && R) return '└';
        if (U && L) return '┘';
        if (U || D) return '│';
        if (L || R) return '─';
        return WALL_CHAR;
    }

    // Render maze as innerHTML using spans so we can style player char
    function renderMaze(map, playerPos) {
        const rows = [];
        for (let y = 0; y < OUT_H; y++) {
            let row = '';
            for (let x = 0; x < OUT_W; x++) {
                if (playerPos && playerPos.x === x && playerPos.y === y) {
                    // player char
                    const sclass = 'player-char' + (player.italic ? ' player-italic' : '');
                    row += `<span class="${sclass}">${escapeHtml(player.char)}</span>`;
                } else {
                    const ch = map[y][x];
                    if (ch === 'S') {
                        row += `<span class="start-cell">${escapeHtml(ch)}</span>`;
                    } else if (ch === 'E') {
                        row += `<span class="end-cell">${escapeHtml(ch)}</span>`;
                    } else if (ch === WALL_CHAR) {
                        row += escapeHtml(getWallGlyph(x, y, map));
                    } else {
                        row += escapeHtml(ch);
                    }
                }
            }
            rows.push(row);
        }
        mazeEl.innerHTML = rows.join('\n');
    }

    function escapeHtml(ch) {
        if (ch === ' ') return '&nbsp;';
        if (ch === '&') return '&amp;';
        if (ch === '<') return '&lt;';
        if (ch === '>') return '&gt;';
        return ch;
    }

    // Initialize letters table
    function initLettersTable() {
        lettersTbody.innerHTML = '';
        for (const L of LETTERS) {
            const tr = document.createElement('tr');
            const tdL = document.createElement('td'); tdL.textContent = L;
            const tdS = document.createElement('td'); tdS.textContent = 'pending'; tdS.dataset.letter = L; tdS.classList.add('status-pending');
            tr.appendChild(tdL); tr.appendChild(tdS);
            lettersTbody.appendChild(tr);
        }
    }

    // Update a letter status and apply color class
    function updateLetterStatus(letter, status) {
        const td = lettersTbody.querySelector(`td[data-letter="${letter}"]`);
        if (!td) return;
        const token = String(status).toLowerCase().replace(/\s+/g, '-');
        td.textContent = status;
        td.classList.remove('status-solved', 'status-failed', 'status-in-progress', 'status-pending');
        if (token === 'solved') td.classList.add('status-solved');
        else if (token === 'failed') td.classList.add('status-failed');
        else if (token === 'in-progress' || token === 'inprogress') td.classList.add('status-in-progress');
        else td.classList.add('status-pending');
    }

    // Movement handling
    const KEY_TO_DIR = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

    function canMoveTo(x, y) {
        if (x < 0 || x >= OUT_W || y < 0 || y >= OUT_H) return false;
        const ch = mazeGrid[y][x];
        return ch === ' ' || ch === 'S' || ch === 'E';
    }

    function movePlayer(dx, dy) {
        if (disabled) return false;
        const nx = player.x + dx, ny = player.y + dy;
        if (!canMoveTo(nx, ny)) return false;
        player.x = nx; player.y = ny;
        // toggle italic on each move
        player.italic = !player.italic;
        renderMaze(mazeGrid, { x: player.x, y: player.y });
        // start timer on first move
        if (!timerRunning) { startTimer(); startAudio(); }
        // check goal
        const atGoal = (player.x === goal.x && player.y === goal.y);
        if (atGoal) onLevelSolved();
        return true;
    }

    function onLevelSolved() {
        disabled = true; stopTimer(); stopAudio(); updateLetterStatus(player.char, 'solved');
        appEl.classList.add('solved-animation');
        setTimeout(() => {
            appEl.classList.remove('solved-animation');
            disabled = false; nextLevel();
        }, 2000);
    }

    function onLevelFailed() {
        disabled = true; stopTimer(); stopAudio(); updateLetterStatus(player.char, 'failed');
        appEl.classList.add('failed-animation');
        setTimeout(() => {
            appEl.classList.remove('failed-animation');
            disabled = false; nextLevel();
        }, 5000);
    }

    // Timer
    function startTimer() {
        if (timerRunning) return;
        timerRunning = true;
        timer = TIMER_SECONDS;
        timerEl.textContent = timer;
        timerId = setInterval(() => {
            timer--;
            timerEl.textContent = timer;
            if (timer <= 0) { clearInterval(timerId); timerRunning = false; onLevelFailed(); }
        }, 1000);
    }

    function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; timerRunning = false; } }

    // Input events: track pressed keys and drive movement by a tick loop
    function handleKeyDown(e) {
        // Shortcuts: R = reset level, Ctrl+R = restart full game
        if (e.key === 'r' || e.key === 'R') {
            e.preventDefault();
            if (e.ctrlKey) { restartGame(); }
            else { stopTimer(); stopAudio(); setupLevel(currentIndex); }
            return;
        }
        if (disabled) return;
        if (!(e.key in KEY_TO_DIR)) return;
        e.preventDefault();
        pressedKeys.add(e.key);
        lastPressedKey = e.key;
    }
    function handleKeyUp(e) {
        if (e.key in KEY_TO_DIR) pressedKeys.delete(e.key);
        if (lastPressedKey === e.key) {
            // pick another pressed key if available
            lastPressedKey = pressedKeys.size ? Array.from(pressedKeys).pop() : null;
        }
    }

    function movementFrame(ts) {
        if (disabled) { lastFrameTs = ts; movementRAFId = requestAnimationFrame(movementFrame); return; }
        if (!lastFrameTs) lastFrameTs = ts;
        const dt = (ts - lastFrameTs) / 1000;
        lastFrameTs = ts;
        if (!lastPressedKey) { movementRAFId = requestAnimationFrame(movementFrame); return; }
        const dir = KEY_TO_DIR[lastPressedKey];
        if (!dir) { movementRAFId = requestAnimationFrame(movementFrame); return; }
        const [dx, dy] = dir;
        moveAccumulator += MOVE_SPEED_CELLS_PER_SEC * dt;
        while (moveAccumulator >= 1) {
            if (!movePlayer(dx, dy)) { moveAccumulator = 0; break; }
            moveAccumulator -= 1;
        }
        movementRAFId = requestAnimationFrame(movementFrame);
    }

    // Level management
    function setupLevel(index) {
        currentIndex = index;
        player.char = LETTERS[index];
        // deterministic seed: letter index + a constant offset
        const seed = index + 100;
        mazeGrid = generateMaze(seed);
        // place player at S coords (0,0) and goal at mapped E cell coords
        player.x = 0; player.y = 0; player.italic = false;
        goal = { x: (CELL_W - 1) * 2, y: (CELL_H - 1) * 2 };
        timer = TIMER_SECONDS; timerEl.textContent = timer; stopTimer(); stopAudio(); disabled = false;
        renderMaze(mazeGrid, { x: player.x, y: player.y });
        // ensure letters table has pending for this letter (in case restart)
        updateLetterStatus(player.char, 'in-progress');
        // ensure movement loop is active
        if (!movementRAFId) movementRAFId = requestAnimationFrame(movementFrame);
    }

    function nextLevel() {
        currentIndex++;
        if (currentIndex >= LETTERS.length) { gameEnd(); return; }
        setupLevel(currentIndex);
    }

    function gameEnd() {
        // final overlay summary
        const solved = [], failed = [];
        for (const ch of LETTERS) {
            const td = lettersTbody.querySelector(`td[data-letter="${ch}"]`);
            if (!td) continue;
            if (td.textContent === 'solved') solved.push(ch);
            if (td.textContent === 'failed') failed.push(ch);
        }
        const overlay = document.getElementById('overlay');
        overlay.classList.remove('hidden');
        overlay.innerHTML = `<div style="color:#fff;text-align:center"><h1>Game Over</h1><p>Solved: ${solved.join(', ') || 'None'}</p><p>Failed: ${failed.join(', ') || 'None'}</p><button id=closeSummary>Close</button></div>`;
        document.getElementById('closeSummary').addEventListener('click', () => { overlay.classList.add('hidden'); restartGame(); });
    }

    // Audio: attempt to fetch directory listing and parse audio file names; fallback silently
    // Try multiple strategies to discover audio files under resources/audio/
    function parseDirectoryListing(text) {
        const re = /href\s*=\s*"([^"]+\.(mp3|ogg|wav))"/ig;
        const files = [];
        let m; while ((m = re.exec(text))) { files.push('resources/audio/' + m[1]); }
        return files;
    }

    function loadAudioList() {
        // Attempt 1: directory listing
        return fetch('resources/audio/').then(r => {
            if (!r.ok) return [];
            return r.text().then(txt => parseDirectoryListing(txt));
        }).catch(() => []);
    }

    // Probe a candidate audio file by trying to load its metadata
    function probeAudioFile(url) {
        return new Promise((resolve) => {
            const a = new Audio();
            a.preload = 'metadata';
            let done = false;
            const cleanup = () => { if (!done) { done = true; a.src = ''; a.remove(); } };
            a.addEventListener('loadedmetadata', () => { cleanup(); resolve(true); });
            a.addEventListener('canplay', () => { cleanup(); resolve(true); });
            a.addEventListener('error', () => { cleanup(); resolve(false); });
            // small timeout to avoid long blocking
            setTimeout(() => { if (!done) { cleanup(); resolve(false); } }, 3000);
            try { a.src = url; } catch (e) { cleanup(); resolve(false); }
        });
    }

    async function ensureAudioLoaded() {
        if (audioList !== null) return audioList;
        audioList = await loadAudioList();
        if (audioList && audioList.length > 0) return audioList;
        // Attempt manifest.json
        try {
            const m = await fetch('resources/audio/manifest.json');
            if (m.ok) { const js = await m.json(); audioList = (js.files || []).map(f => 'resources/audio/' + f); if (audioList.length) return audioList; }
        } catch (e) { }
        // Heuristic probe: common names
        const candidates = [];
        const names = ['track', 'song', 'audio', 'music'];
        for (const n of names) {
            for (let i = 1; i <= 8; i++) {
                for (const ext of ['mp3', 'ogg', 'wav']) candidates.push(`resources/audio/${n}${i}.${ext}`);
            }
        }
        const found = [];
        for (const c of candidates) {
            try {
                // eslint-disable-next-line no-await-in-loop
                const ok = await probeAudioFile(c);
                if (ok) found.push(c);
            } catch (e) { }
            if (found.length >= 5) break;
        }
        audioList = found;
        return audioList;
    }

    async function startAudio() {
        const list = await ensureAudioLoaded();
        if (!list || list.length === 0) return;
        const choice = list[Math.floor(Math.random() * list.length)];
        if (audioEl) { audioEl.pause(); audioEl = null; }
        audioEl = new Audio(choice);
        audioEl.loop = true; audioEl.preload = 'auto';
        try { await audioEl.play(); } catch (e) { /* blocked by autoplay until user gesture; move handler should be a gesture */ }
    }

    function stopAudio() { if (audioEl) { audioEl.pause(); audioEl = null; } }

    // Restart whole game
    function restartGame() {
        // reset letters table and stop any running timers/audio
        stopTimer(); stopAudio();
        if (movementRAFId) { cancelAnimationFrame(movementRAFId); movementRAFId = null; }
        pressedKeys.clear(); lastPressedKey = null; moveAccumulator = 0; lastFrameTs = null;
        initLettersTable();
        currentIndex = 0; setupLevel(0);
        const overlay = document.getElementById('overlay'); if (overlay) overlay.classList.add('hidden');
        // ensure movement loop is running
        if (!movementRAFId) movementRAFId = requestAnimationFrame(movementFrame);
    }

    // Event wiring
    function attachEvents() {
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        if (restartBtn) restartBtn.addEventListener('click', restartGame);
        // Reset current level and restart full game buttons
        const resetBtn = document.getElementById('reset-level');
        if (resetBtn) resetBtn.addEventListener('click', () => { stopTimer(); stopAudio(); setupLevel(currentIndex); });
        const restartAllBtn = document.getElementById('restart-all');
        if (restartAllBtn) restartAllBtn.addEventListener('click', restartGame);
        // start movement loop via requestAnimationFrame
        if (movementRAFId) cancelAnimationFrame(movementRAFId);
        movementRAFId = requestAnimationFrame(movementFrame);
        // start loading audio manifest in background
        // Preload audio probing in background but do not play until user gesture
        ensureAudioLoaded();
    }

    // Initialize
    function init() { initLettersTable(); attachEvents(); setupLevel(0); }

    // Start
    init();

})();


