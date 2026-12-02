'use strict';

async function showPaperMatch() {
  const games = await api('paper/schedule', {});
  $('stage').innerHTML = `<section class="panel"><h2>Paper match · MLP 64 vs Material</h2>
    <p>Eight openings, both colors. Each player searches up to two half-moves and 256 nodes per turn. A game still in progress after 120 additional half-moves counts as unfinished.</p>
    <p>Published results for MLP 64: 0 wins · 1 draw · 13 losses · 2 unfinished.</p>
    <div class="controls"><label>Opening and colors<select id="paper-game"></select></label>
    <button id="paper-step">Compute one move</button><button id="paper-run">Run all 16 from the start</button>
    <button id="paper-stop">Pause after this move</button></div>
    <div id="paper-board" class="board"></div><p id="paper-status" role="status"></p>
    <p id="paper-tally"></p><ol id="paper-results"></ol></section>`;
  const select = $('paper-game'), step = $('paper-step'), run = $('paper-run'), stop = $('paper-stop');
  const status = $('paper-status'), results = $('paper-results');
  const label = g => g.opening + ' · White: ' + g.white + ' · Black: ' + (g.white === 'Material' ? 'MLP 64' : 'Material');
  games.forEach((g, i) => select.add(new Option(label(g), i)));
  let index = 0, moves = [], finished = false, paused = false, batch = false;
  let tally = [0,0,0,0];
  async function update(compute) {
    const s = await api('paper/position', {game:index, moves, step:compute});
    if (!select.isConnected) return;
    moves = s.moves;
    finished = s.finished;
    board('paper-board', s.board);
    const outcome = s.result === '*' ? 'unfinished at cap' : s.result === '1/2-1/2' ? 'draw' : (s.result === '1-0' ? games[index].white : games[index].white === 'Material' ? 'MLP 64' : 'Material') + ' won';
    status.textContent = label(games[index]) + ' · Half-move ' + moves.length +
      (s.san ? ' · ' + s.san : '') + ' · ' + (finished ? outcome : s.board.turn + ' to move') +
      (finished ? (s.matches ? ' · Matches paper record' : ' · Differs from paper record') : '');
    if (batch && finished) {
      const bucket = ['MLP 64 won','draw','Material won','unfinished at cap'].indexOf(outcome);
      tally[bucket]++;
      $('paper-tally').textContent = 'Computed for MLP 64: ' + tally[0] + ' wins · ' + tally[1] + ' draws · ' + tally[2] + ' losses · ' + tally[3] + ' unfinished';
      const item = document.createElement('li');
      item.textContent = status.textContent;
      results.append(item);
    }
  }
  async function execute(action, auto=false) {
    select.disabled = step.disabled = run.disabled = true;
    stop.disabled = !auto;
    paused = false;
    try { await action(); }
    catch (error) { status.textContent = error.message; }
    finally {
      select.disabled = run.disabled = false;
      step.disabled = finished || batch;
      stop.disabled = true;
    }
  }
  select.onchange = () => execute(async () => {
    batch = false; run.textContent = 'Run all 16 from the start'; index = Number(select.value); moves = []; await update(false);
  });
  step.onclick = () => execute(() => update(true));
  stop.onclick = () => { paused = true; stop.disabled = true; };
  run.onclick = () => execute(async () => {
    if (!batch) { index = 0; moves = []; results.replaceChildren(); tally = [0,0,0,0]; $('paper-tally').textContent = ''; batch = true; }
    while (select.isConnected && !paused && index < games.length) {
      select.value = String(index);
      await update(true);
      if (finished) { index++; moves = []; }
    }
    if (index === games.length) { batch = false; index--; }
    run.textContent = batch ? 'Resume all games' : 'Run all 16 from the start';
  }, true);
  await update(false);
}
