'use strict';

(async function init() {
  const stage = $('stage'), free = $('free'), status = $('free-status');
  let moves = [], model, color, ended = true, busy = false, paused = false;
  function controls() {
    $('one-free').disabled = $('run-free').disabled = busy || ended;
    $('new-free').disabled = busy;
    $('pause-free').disabled = !busy;
  }
  function mode(compare) {
    paused = true;
    stage.hidden = compare;
    free.hidden = !compare;
    $('compare').setAttribute('aria-pressed', String(compare));
    $('reproduce').setAttribute('aria-pressed', String(!compare));
    if (compare && !$('paper-stop')?.disabled) $('paper-stop')?.click();
  }
  async function newGame() {
    model = $('model').value;
    color = $('side').value;
    moves = [];
    const r = await api('board', {moves});
    board('free-board', r.board);
    $('players').textContent = color === 'White' ? 'White: '+model+' · Black: Stockfish' : 'White: Stockfish · Black: '+model;
    status.textContent = 'White to move';
    ended = false;
  }
  async function play(auto) {
    paused = false;
    do {
      const turn = moves.length % 2 ? 'Black' : 'White';
      const fish = turn !== color;
      const r = fish ? await api('paper/stockfish', {moves}) :
        await api('move', {moves, kind:model, depth:2, budget:1000});
      moves.push(r.search.move);
      board('free-board', r.board);
      ended = Boolean(r.board.result) || moves.length >= 120;
      const outcome = r.board.result === '1-0' ? 'White wins' : r.board.result === '0-1' ? 'Black wins' : r.board.result ? 'Draw' : 'Unfinished at 120 half-moves';
      status.textContent = turn+' · '+(fish?'Stockfish':model)+' played '+r.search.san+' · '+(ended?outcome:r.board.turn+' to move');
    } while (auto && !paused && !ended);
  }
  async function action(fn) {
    if (busy) return;
    busy = true; controls();
    try { await fn(); } catch (e) { status.textContent = e.message; }
    finally { busy = false; controls(); }
  }
  controls();
  try {
    await showPaperMatch();
    const info = await api('status');
    for (const name of info.course_evaluators) $('model').add(new Option(name,name,false,name==='MLP 64'));
    await newGame(); controls();
    $('compare').onclick = () => mode(true);
    $('reproduce').onclick = () => mode(false);
    $('new-free').onclick = () => action(newGame);
    $('one-free').onclick = () => action(()=>play(false));
    $('run-free').onclick = () => action(()=>play(true));
    $('pause-free').onclick = () => { paused = true; };
  } catch (e) { $('browser-status').textContent = e.message; }
})();
