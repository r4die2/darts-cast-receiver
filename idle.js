(() => {
  'use strict';
  const panel = document.getElementById('waiting-game');
  const ranking = document.getElementById('idle-ranking');
  const finishes = document.getElementById('idle-finishes');
  const routes = `170 T20 T20 Bull
167 T20 T19 Bull
164 T20 T18 Bull
161 T20 T17 Bull
160 T20 T20 D20
158 T20 T20 D19
157 T20 T19 D20
156 T20 T20 D18
155 T20 T19 D19
154 T20 T18 D20
153 T20 T19 D18
152 T20 T20 D16
151 T20 T17 D20
150 T20 T18 D18
149 T20 T19 D16
148 T20 T16 D20
147 T20 T17 D18
146 T20 T18 D16
145 T20 T15 D20
144 T20 T20 D12
143 T20 T17 D16
142 T20 T14 D20
141 T20 T15 D18
140 T20 T20 D10
139 T20 T19 D11
138 T20 T18 D12
137 T20 T19 D10
136 T20 T20 D8
135 Bull T15 D20
134 T20 T14 D16
133 T20 T19 D8
132 Bull T14 D20
131 T20 T13 D16
130 T20 20 Bull
129 T19 T16 D12
128 T18 T14 D16
127 T20 T17 D8
126 T19 19 Bull
125 25 T20 D20
124 T20 T14 D11
123 T19 T16 D9
122 T18 T20 D4
121 T20 T11 D14
120 T20 20 D20
119 T19 T12 D13
118 T20 18 D20
117 T20 17 D20
116 T20 16 D20
115 T20 15 D20
114 T18 20 D20
113 T19 16 D20
112 T20 12 D20
111 T20 11 D20
110 T20 10 D20
109 T20 9 D20
108 T18 14 D20
107 T19 10 D20
106 T20 14 D16
105 T20 13 D16
104 T19 15 D16
103 T19 10 D18
102 T20 10 D16
101 T20 9 D16
100 T20 8 D16
99 T19 10 D16`.split('\n').map(line => line.split(' '));

  function table(headers, rows) {
    const table = document.createElement('table');
    function row(parent, cells, tag) {
      const tr = parent.insertRow();
      for (const value of cells) {
        const cell = document.createElement(tag);
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
        if (tag === 'th') cell.scope = 'col';
        tr.append(cell);
      }
    }
    row(table.createTHead(), headers, 'th');
    const body = table.createTBody();
    rows.forEach(values => row(body, values, 'td'));
    return table;
  }
  for (let i = 0; i < routes.length; i += 17) {
    const group = routes.slice(i, i + 17);
    const board = table(['Остаток', '1-й', '2-й', '3-й'], group);
    const range = document.createElement('p');
    range.className = 'finish-range';
    range.id = 'finish-range-' + group[0][0];
    range.textContent = group[0][0] + ' – ' + group[group.length - 1][0];
    board.setAttribute('aria-labelledby', range.id);
    const card = document.createElement('div');
    card.className = 'finish-card';
    card.append(board);
    const column = document.createElement('div');
    column.append(range, card);
    finishes.append(column);
  }
  // One moving band per slide, clipped to the actual rounded cards.
  function addGlass(grid, cardSelector) {
    function svgElement(tag, attributes = {}) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
      return el;
    }
    const layer = svgElement('svg', {class:'idle-glass', 'aria-hidden':'true'});
    const clip = svgElement('clipPath', {id:grid.id + '-clip'});
    const gradient = svgElement('linearGradient', {id:grid.id + '-light'});
    // A bell-shaped falloff reaches zero on both sides before the band ends.
    for (const [offset, alpha] of [[0,0],[.1,.002],[.2,.009],[.3,.029],[.4,.057],[.5,.072],
                                  [.6,.057],[.7,.029],[.8,.009],[.9,.002],[1,0]]) {
      gradient.append(svgElement('stop', {offset, 'stop-color':'#effff5', 'stop-opacity':alpha}));
    }
    const defs = svgElement('defs');
    defs.append(clip, gradient);
    const surface = svgElement('g', {'clip-path':'url(#' + clip.id + ')'});
    const band = svgElement('g', {class:'idle-glass-band'});
    band.append(svgElement('rect', {width:'46%', height:'100%', transform:'skewX(-12)',
      fill:'url(#' + gradient.id + ')'}));
    surface.append(band);
    layer.append(defs, surface);
    grid.parentElement.append(layer);

    function fitCards() {
      const origin = layer.getBoundingClientRect();
      const rectangles = Array.from(grid.querySelectorAll(cardSelector), card => {
        const box = card.getBoundingClientRect();
        return svgElement('rect', {x:box.left - origin.left, y:box.top - origin.top,
          width:box.width, height:box.height, rx:parseFloat(getComputedStyle(card).borderTopLeftRadius)});
      });
      clip.replaceChildren(...rectangles);
    }
    const observer = new ResizeObserver(fitCards);
    observer.observe(grid);
    observer.observe(grid.parentElement);
    fitCards();
    return fitCards;
  }
  const fitRankingGlass = addGlass(ranking, 'tbody tr');
  addGlass(finishes, '.finish-card');

  let timer = null;
  let rankingKey;
  let idleDraw;
  let gameScene;
  let pendingGameDraw;
  let gameTransition;
  let fallbackTimer;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function updateRanking(state) {
    const players = Array.isArray(state.ranking) ? state.ranking : [];
    const key = JSON.stringify(players);
    if (key === rankingKey) return;
    rankingKey = key;
    const rows = players.filter(p => p && typeof p.name === 'string' &&
      Number.isFinite(p.winRate) && Number.isFinite(p.elo)).slice(0, 10).map((player, i) => {
      const details = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = player.name;
      const average = document.createElement('small');
      average.textContent = 'AVG  ' + (Number.isFinite(player.avg) ? player.avg.toFixed(1).replace('.', ',') : '—');
      details.append(name, average);
      return [i + 1, details, player.winRate.toFixed(1).replace('.', ',') + '%', player.elo];
    });
    ranking.replaceChildren();
    if (!rows.length) {
      ranking.textContent = 'Пока нет игроков в рейтинге';
      fitRankingGlass();
      return;
    }
    for (let i = 0; i < rows.length; i += 5) {
      ranking.append(table(['№', 'Игрок', 'Победы', 'Elo'], rows.slice(i, i + 5)));
    }
    fitRankingGlass();
  }

  function showPage(finishesVisible) {
    panel.classList.toggle('show-finishes', finishesVisible);
    ranking.parentElement.setAttribute('aria-hidden', String(finishesVisible));
    finishes.parentElement.setAttribute('aria-hidden', String(!finishesVisible));
  }

  function finishIdleEntry() {
    if (idleDraw && panel.classList.contains('is-visible') &&
        (reducedMotion.matches || Number(getComputedStyle(panel).opacity) === 1)) {
      idleDraw();
      idleDraw = null;
    }
  }
  panel.addEventListener('transitionend', event => {
    if (event.target === panel && event.propertyName === 'opacity') finishIdleEntry();
  });

  function cancelGameTransition() {
    pendingGameDraw = null;
    gameTransition?.skipTransition();
    gameTransition = null;
    clearTimeout(fallbackTimer);
    document.body.classList.remove('scene-leaving');
  }

  function presentGame(next, draw) {
    if (pendingGameDraw && next === gameScene) {
      pendingGameDraw = draw;
      return;
    }
    if (!gameScene || next === gameScene || reducedMotion.matches) {
      gameScene = next;
      draw();
      return;
    }
    cancelGameTransition();
    gameScene = next;
    pendingGameDraw = draw;
    const commit = () => {
      if (gameScene !== next || !pendingGameDraw) return;
      const latest = pendingGameDraw;
      pendingGameDraw = null;
      latest();
    };
    if (document.startViewTransition) {
      gameTransition = document.startViewTransition(commit);
    } else {
      document.body.classList.add('scene-leaving');
      fallbackTimer = setTimeout(() => {
        commit();
        document.body.classList.remove('scene-leaving');
      }, 300);
    }
  }

  window.CalcURateScenes = {
    render(state, draw) {
      if (state.mode === 'idle') {
        updateRanking(state);
        idleDraw = draw;
        if (timer === null) {
          if (!gameScene) {
            draw();
            idleDraw = null;
          }
          cancelGameTransition();
          gameScene = null;
          showPage(new URLSearchParams(location.search).get('preview') === 'finishes');
          // Establish the starting opacity even on the first frame after load.
          getComputedStyle(panel).opacity;
          panel.classList.add('is-visible');
          document.body.classList.add('showing-idle');
          document.body.classList.remove('showing-game');
          panel.setAttribute('aria-hidden', 'false');
          timer = setInterval(() => showPage(!panel.classList.contains('show-finishes')), 60000);
        }
        finishIdleEntry();
        return;
      }
      clearInterval(timer);
      timer = null;
      idleDraw = null;
      const result = state.waitingForContinue || state.players.some(p => p.remaining === 0);
      presentGame((state.mode || 'x01') + (result ? '-result' : ''), draw);
      panel.classList.remove('is-visible');
      document.body.classList.remove('showing-idle');
      document.body.classList.add('showing-game');
      panel.setAttribute('aria-hidden', 'true');
    }
  };
})();
