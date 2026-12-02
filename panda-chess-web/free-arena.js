'use strict';

(async function init() {
  const stage = $('stage'), free = $('free'), status = $('free-status');
  let moves = [], seats = {}, position, selected, ended = true, busy = false, paused = false;
  const humanTurn = () => position && seats[position.turn] === 'Human';
  function controls() {
    $('one-free').disabled = $('run-free').disabled = busy || ended || humanTurn();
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
    const r = await api('board', {moves:[]});
    moves = []; selected = null; seats = {White:$('white-seat').value, Black:$('black-seat').value};
    $('players').textContent = 'White: '+seatName(seats.White)+' · Black: '+seatName(seats.Black);
    render(r.board);
  }
  function seatName(id) {
    return {random:'Random Chess Player Panda',positional:'Positional Scout',material:'Material Goblin'}[id] || id;
  }
  function render(next, last='') {
    position = next;
    ended = Boolean(next.result) || moves.length >= 120;
    const outcome = next.result === '1-0' ? 'White wins' : next.result === '0-1' ? 'Black wins' : next.result ? 'Draw' : 'Unfinished at 120 half-moves';
    board('free-board', next, !ended && humanTurn() ? clickSquare : null, selected);
    $('promotion-label').hidden = ended || !humanTurn() || !next.legal_moves.some(m=>m.length===5 && m.startsWith(selected || '-'));
    status.textContent = last + (ended ? outcome : next.turn+' to move'+(humanTurn()?' · Select a piece and its destination':''));
  }
  function clickSquare(square) {
    if (busy || ended || !humanTurn()) return;
    const pair = selected + square;
    const move = position.legal_moves.find(m=>m===pair || m===pair+$('promotion').value);
    if (!move) {
      selected = square !== selected && position.legal_moves.some(m=>m.startsWith(square)) ? square : null;
      render(position);
      return;
    }
    action(async () => {
      const next = await api('board',{moves:[...moves,move]});
      moves.push(move); selected = null;
      render(next.board, 'Human played '+move+' · ');
      if (!ended && !humanTurn() && !free.hidden) await play(false);
    });
  }
  async function play(auto) {
    paused = false;
    do {
      const turn = moves.length % 2 ? 'Black' : 'White';
      const player = seats[turn];
      const r = player === 'Stockfish' ? await api('paper/stockfish', {moves}) :
        await api('move', {moves, kind:player, depth:2, budget:1000});
      moves.push(r.search.move);
      render(r.board,turn+' · '+seatName(player)+' played '+r.search.san+' · ');
    } while (auto && !paused && !ended && !humanTurn());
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
    const players = ['Human', ...info.course_evaluators, 'Stockfish', 'random', 'positional', 'material'];
    for (const [seat, initial] of [['white-seat','MLP 64'], ['black-seat','Stockfish']]) {
      for (const player of players) $(seat).add(new Option(seatName(player),player,false,player===initial));
    }
    await newGame(); controls();
    $('compare').onclick = () => mode(true);
    $('reproduce').onclick = () => mode(false);
    $('new-free').onclick = () => action(newGame);
    $('one-free').onclick = () => action(()=>play(false));
    $('run-free').onclick = () => action(()=>play(true));
    $('pause-free').onclick = () => { paused = true; };
  } catch (e) { $('browser-status').textContent = e.message; }
})();
