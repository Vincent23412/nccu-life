import { api } from './api.js';
import './style.css';

const start = document.querySelector('#start-screen');
const screen = document.querySelector('#game-screen');
const form = document.querySelector('#new-game-form');
const startError = document.querySelector('#start-error');
const savedGames = document.querySelector('#saved-games');
const refreshGamesButton = document.querySelector('#refresh-games');
const labels = { academic: '學業成績', skills: '專業技能', social: '社交人脈', stress: '身心壓力', money: '經濟資源', experience: '特殊經驗' };
const days = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
let busy = false;
let actionError = '';
let latestChanges = null;
let currentGame = null;
let aiNarrative = null;
let turnResult = null;

function resultStorageKey(gameId) {
  return `turnResult:${gameId}`;
}

function saveTurnResult(gameId, result) {
  turnResult = { ...result, gameId };
  localStorage.setItem(resultStorageKey(gameId), JSON.stringify(turnResult));
}

function clearTurnResult(gameId) {
  localStorage.removeItem(resultStorageKey(gameId));
  turnResult = null;
}

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function renderChanges(changes) {
  if (!changes || !Object.keys(changes).length) return '';
  const rows = Object.entries(changes).map(([key, value]) => {
    if (key === 'time') return `<li>時間：${esc(value.from.semester)} 第 ${value.from.week} 週 ${esc(days[value.from.day - 1])} ${esc(value.from.period)} → ${esc(value.to.semester)} 第 ${value.to.week} 週 ${esc(days[value.to.day - 1])} ${esc(value.to.period)}</li>`;
    if (key === 'location') return `<li>位置：${esc(value.from)} → ${esc(value.to)}</li>`;
    const label = labels[key] || key;
    return `<li>${label}：${value > 0 ? '+' : ''}${value}</li>`;
  }).join('');
  return `<aside class="change-card"><b>本次變化</b><ul>${rows}</ul></aside>`;
}

function eventMarkup(event) {
  if (!event) return '<article class="story"><div class="eyebrow">CAMPUS LIFE</div><h3>目前沒有待處理事件</h3><p>遊戲進度與已完成的事件紀錄都已保存。</p></article>';
  const selectedChoice = event.choices?.find((choice) => choice.id === event.choiceId);
  return `<article class="story ${event.status === 'pending' ? 'story-pending' : ''}"><div class="eyebrow">${event.status === 'pending' ? 'EVENT · 待處理' : esc(event.category || 'STORY')}</div><h3>${esc(event.title)}</h3><p>${esc(event.description)}</p>${selectedChoice ? `<div class="selected-choice"><b>你的決定：${esc(selectedChoice.label)}</b><p>${esc(selectedChoice.description)}</p></div>` : event.status === 'resolved' && event.choiceId ? `<small class="muted-light">已選擇：${esc(event.choiceId)}</small>` : ''}</article>`;
}

function resultMarkup(result) {
  const event = result.event;
  if (!event) return '';
  const selected = result.choice?.label || event.choices?.find((choice) => choice.id === event.choiceId)?.label || '自訂決定';
  const nextLabel = result.game?.state?.gameStatus === 'graduated' ? '查看畢業結算' : '進入下一個事件';
  return `<article class="turn-result"><div class="eyebrow">${esc(event.type || 'EVENT')} · AI 判定結果</div><h3>${esc(event.title)}</h3><p class="result-choice">你的決定：${esc(selected)}</p><p class="result-outcome">${esc(result.choice?.description || event.outcome || '你的選擇已記錄。')}</p>${renderChanges(result.changes)}<button id="continue-next" class="primary">${nextLabel}　→</button></article>`;
}

function renderGame(game) {
  currentGame = game;
  start.hidden = true;
  screen.hidden = false;
  const { state, player } = game;
  const current = game.pendingEvent || game.currentEvent;
  const pending = game.pendingEvent;
  const visibleResult = turnResult?.gameId === game.gameId ? turnResult : null;
  const actionContent = game.state.gameStatus === 'graduated'
    ? `<article class="story"><div class="eyebrow">畢業結算</div><h3>${esc(game.state.graduationResult?.rating || '已完成大學旅程')}</h3><p>綜合評分 ${esc(game.state.graduationResult?.score ?? '—')} 分</p><p>${(game.state.graduationResult?.titles || []).map((title) => esc(title.title)).join(' · ') || '這段旅程留下了屬於你的回憶。'}</p></article>`
    : pending ? '<p class="muted">請處理目前事件，完成後會自動進入下一個主線事件。</p>'
      : '<p class="muted">正在準備下一個主線事件…請更新狀態。</p>';
  const choiceContent = pending?.choices?.length
    ? `<div class="choices">${pending.choices.map((choice) => `<button class="choice" data-choice="${esc(choice.id)}" ${busy || !choice.available ? 'disabled' : ''}><b>${esc(choice.label)}</b><small>${esc(choice.description)}</small>${!choice.available ? '<small class="choice-unavailable">目前資源不足</small>' : ''}</button>`).join('')}</div>`
    : '';
  const customDecisionContent = pending
    ? `<form id="custom-decision-form" class="custom-decision"><label for="custom-decision-input">自己決定怎麼做</label><textarea id="custom-decision-input" name="customDecision" rows="3" minlength="3" maxlength="280" required placeholder="描述你想採取的做法，AI 會依事件與目前狀態判斷結果（3–280 字）"></textarea><button class="primary" type="submit" ${busy ? 'disabled' : ''}>提交自訂決定</button></form>`
    : '';
  const historyItems = (game.actionHistory || []).slice(0, 8).map((item) => `<article class="history-item"><b>${esc(item.actionName)}</b><span>${esc(item.periodBefore)} → ${esc(item.periodAfter)}</span></article>`).join('');
  const eventItems = (game.events || []).filter((item) => item.status === 'resolved' || (!visibleResult && item.status === 'pending')).slice(0, 8).map((item) => `<article class="history-item"><b>${esc(item.title)}</b><span>${item.type === 'MAIN' ? `主線 ${item.eventIndex || ''}` : esc(item.type)} · ${item.status === 'pending' ? '待處理' : '已完成'}</span></article>`).join('');

  screen.innerHTML = `
    <div class="game-top">
      <div><div class="eyebrow">${esc(state.semester)} · 主線事件 ${state.mainEventsCompleted}/${state.mainEventsTotal}</div><h2>嗨，${esc(player.name)}</h2><p>${esc(player.department)} · 大${player.academicYear}　／　${esc(state.location)}</p></div>
      <div class="game-controls"><button id="generate-narrative" class="quiet" ${busy ? 'disabled' : ''}>AI 校園旁白</button><button id="refresh-game" class="quiet" ${busy ? 'disabled' : ''}>更新狀態</button><button id="delete-game" class="danger-quiet" ${busy ? 'disabled' : ''}>刪除存檔</button></div>
    </div>
    <div class="stats">${Object.entries(labels).map(([key, label]) => `<div class="stat"><span>${label}</span><b>${esc(state[key])} / 200</b></div>`).join('')}</div>
    ${visibleResult ? resultMarkup(visibleResult) : `${renderChanges(latestChanges)}${eventMarkup(current)}`}
    ${aiNarrative ? `<article class="ai-narrative"><div class="eyebrow">${esc(aiNarrative.provider)} · ${esc(aiNarrative.model)} · RAG ${esc(aiNarrative.ragChunks || 0)} 段</div><p>${esc(aiNarrative.text)}</p></article>` : ''}
    ${actionError ? `<p class="error action-error">${esc(actionError)}</p>` : ''}
    <div class="columns">
      <section class="panel"><h3>${visibleResult ? '回合已記錄' : pending ? '選擇如何回應' : game.state.gameStatus === 'graduated' ? '大學旅程完成' : '等待下一個事件'}</h3>${visibleResult ? '<p class="muted">這題的選擇和數值變化都已保存。按上方按鈕繼續。</p>' : pending ? `${choiceContent}${customDecisionContent}` : actionContent}</section>
      <section class="panel"><div class="section-heading"><h3>最近發生</h3><button id="back-home" class="quiet" ${busy ? 'disabled' : ''}>存檔列表</button></div><div class="history">${eventItems || '<p class="muted">目前還沒有事件紀錄。</p>'}</div><h3 class="subheading">行動紀錄</h3><div class="history">${historyItems || '<p class="muted">今天還沒有執行行動。</p>'}</div></section>
    </div>
    <p class="muted note">主線事件依四年八學期順序進行。進度與事件選擇已儲存於 PostgreSQL；進階／隨機事件不計入主線事件數。</p>`;

  document.querySelector('#refresh-game').onclick = () => loadGame(game.gameId);
  document.querySelector('#generate-narrative').onclick = () => generateNarrative(game.gameId);
  document.querySelector('#delete-game').onclick = () => deleteGame(game.gameId);
  document.querySelector('#back-home').onclick = showStart;
  const continueNext = () => {
    clearTurnResult(game.gameId);
    latestChanges = null;
    renderGame(currentGame);
  };
  screen.querySelector('#continue-next')?.addEventListener('click', continueNext);
  screen.querySelectorAll('[data-action]').forEach((button) => {
    button.onclick = () => runAction(game.gameId, button.dataset.action);
  });
  screen.querySelectorAll('[data-choice]').forEach((button) => {
    button.onclick = () => chooseEvent(game.gameId, pending.id, button.dataset.choice);
  });
  const customDecisionForm = screen.querySelector('#custom-decision-form');
  if (customDecisionForm) customDecisionForm.onsubmit = (event) => {
    event.preventDefault();
    const customDecision = new FormData(customDecisionForm).get('customDecision').trim();
    submitCustomDecision(game.gameId, pending.id, customDecision);
  };
}

async function loadGame(id) {
  if (busy) return;
  if (currentGame?.gameId !== id) aiNarrative = null;
  busy = true;
  actionError = '';
  screen.setAttribute('aria-busy', 'true');
  let game = null;
  try {
    game = await api.getGame(id);
    localStorage.setItem('gameId', game.gameId);
    const savedTurnResult = localStorage.getItem(resultStorageKey(id));
    if (savedTurnResult) {
      const parsedResult = JSON.parse(savedTurnResult);
      if (parsedResult.game?.version === game.version) turnResult = parsedResult;
      else clearTurnResult(id);
    } else if (turnResult?.gameId !== id) turnResult = null;
  } catch (error) {
    localStorage.removeItem('gameId');
    showStart();
    startError.textContent = error.message;
    await loadSavedGames();
  } finally {
    busy = false;
    screen.removeAttribute('aria-busy');
  }
  if (game) renderGame(game);
}

async function withBusy(operation, message = '正在處理請求…') {
  if (busy) return;
  busy = true;
  actionError = '';
  renderBusyState(message);
  try { await operation(); }
  catch (error) { actionError = error.message; }
  finally { busy = false; }
}

function renderBusyState(message) {
  screen.querySelectorAll('button, textarea, input, select').forEach((control) => { control.disabled = true; });
  const active = document.createElement('p');
  active.className = 'muted loading-message';
  active.textContent = message;
  screen.prepend(active);
}

async function runAction(gameId, actionId) {
  let updatedGame = null;
  await withBusy(async () => {
    const idempotencyKey = crypto.randomUUID();
    const result = await api.act(gameId, actionId, idempotencyKey);
    latestChanges = result.changes;
    updatedGame = result.game;
  });
  if (!updatedGame) {
    const message = actionError;
    try { updatedGame = await api.getGame(gameId); } catch {}
    actionError = message;
  }
  if (updatedGame) renderGame(updatedGame);
}

async function chooseEvent(gameId, eventId, choiceId) {
  let updatedGame = null;
  let resolved = null;
  await withBusy(async () => {
    const result = await api.choose(gameId, eventId, choiceId);
    latestChanges = result.changes;
    updatedGame = result.game;
    resolved = result;
  });
  if (!updatedGame) {
    const message = actionError;
    try { updatedGame = await api.getGame(gameId); } catch {}
    actionError = message;
  }
  if (updatedGame) {
    if (resolved) saveTurnResult(gameId, resolved);
    renderGame(updatedGame);
  }
}

async function submitCustomDecision(gameId, eventId, customDecision) {
  let updatedGame = null;
  let resolved = null;
  await withBusy(async () => {
    const result = await api.chooseCustom(gameId, eventId, customDecision);
    latestChanges = result.changes;
    updatedGame = result.game;
    resolved = result;
  }, 'AI 正在判斷你的決定…');
  if (!updatedGame) {
    const message = actionError;
    try { updatedGame = await api.getGame(gameId); } catch {}
    actionError = message;
  }
  if (updatedGame) {
    if (resolved) saveTurnResult(gameId, resolved);
    renderGame(updatedGame);
    if (actionError && updatedGame.pendingEvent?.id === eventId) {
      const input = screen.querySelector('#custom-decision-input');
      if (input) input.value = customDecision;
    }
  }
}

async function generateNarrative(gameId) {
  await withBusy(async () => {
    aiNarrative = await api.generateNarrative(gameId);
  }, '正在生成 AI 校園旁白…');
  if (currentGame) renderGame(currentGame);
}

async function deleteGame(gameId) {
  await withBusy(async () => {
    await api.deleteGame(gameId);
    localStorage.removeItem('gameId');
    clearTurnResult(gameId);
    latestChanges = null;
    showStart();
    await loadSavedGames();
  });
}

function showStart() {
  screen.hidden = true;
  start.hidden = false;
  actionError = '';
}

async function loadSavedGames() {
  savedGames.innerHTML = '<p class="muted">載入存檔中…</p>';
  try {
    const games = await api.listGames();
    savedGames.innerHTML = games.length
      ? games.map((game) => `<button class="saved-game" data-game="${esc(game.gameId)}"><b>${esc(game.player.name)}</b><span>${esc(game.player.department)} · 大${game.player.academicYear}</span><small>${esc(game.state.semester)} 第 ${game.state.week} 週 · ${esc(game.state.period)}</small></button>`).join('')
      : '<p class="muted">還沒有存檔，建立角色開始遊戲吧。</p>';
    savedGames.querySelectorAll('[data-game]').forEach((button) => { button.onclick = () => loadGame(button.dataset.game); });
  } catch (error) {
    savedGames.innerHTML = `<p class="error">無法載入存檔：${esc(error.message)}</p>`;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  startError.textContent = '';
  const body = Object.fromEntries(new FormData(form));
  body.academicYear = Number(body.academicYear);
  busy = true;
  const submit = form.querySelector('button');
  submit.disabled = true;
  submit.textContent = '正在建立存檔…';
  try {
    const game = await api.createGame(body);
    localStorage.setItem('gameId', game.gameId);
    latestChanges = null;
    aiNarrative = null;
    clearTurnResult(game.gameId);
    busy = false;
    renderGame(game);
  } catch (error) {
    startError.textContent = error.message;
  } finally {
    busy = false;
    submit.disabled = false;
    submit.innerHTML = '開始新遊戲 <span>→</span>';
  }
});

refreshGamesButton.onclick = loadSavedGames;
async function initialize() {
  await loadSavedGames();
  const savedId = localStorage.getItem('gameId');
  if (savedId) await loadGame(savedId);
}
initialize();
