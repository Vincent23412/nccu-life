import { api } from './api.js';
import './style.css';
const start=document.querySelector('#start-screen'), screen=document.querySelector('#game-screen'), form=document.querySelector('#new-game-form'), error=document.querySelector('#start-error');
const labels={money:'金錢',energy:'體力',stress:'壓力',happiness:'快樂',academic:'課業',social:'社交',credits:'學分'};
function esc(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function render(id) {
  const [game,actions,events,current]=await Promise.all([api.getGame(id),api.getActions(id),api.getEvents(id),api.getCurrentEvent(id)]);
  start.hidden=true; screen.hidden=false;
  screen.innerHTML=`<div class="game-top"><div><div class="eyebrow">${esc(game.state.semester)} · 第 ${game.state.week} 週</div><h2>嗨，${esc(game.player.name)}</h2><p>${esc(game.player.major)}　／　${esc(game.state.period)}　／　${esc(game.state.location)}</p></div><button id="new-game" class="quiet">返回首頁</button></div><div class="stats">${Object.entries(labels).map(([key,label])=>`<div class="stat"><span>${label}</span><b>${esc(game.state[key])}${key==='money'?' 元':''}</b></div>`).join('')}</div><article class="story"><div class="eyebrow">CURRENT STORY</div><h3>${esc(current.title)}</h3><p>${esc(current.description)}</p></article><div class="columns"><section class="panel"><h3>接下來要做什麼？</h3><div class="actions">${actions.map(a=>`<button class="action" data-action="${esc(a.id)}"><b>${esc(a.label)}</b><small>${esc(a.description)}</small></button>`).join('')}</div></section><section class="panel"><h3>最近發生</h3><div class="history">${events.length?events.map(e=>`<article><b>${esc(e.title)}</b><p>${esc(e.description)}</p></article>`).join(''):'<p class="muted">故事才剛開始。</p>'}</div></section></div><p class="muted note">目前為 Phase 1 示範流程，角色數值與時間尚未依行動變化。</p>`;
  document.querySelector('#new-game').onclick=()=>{localStorage.removeItem('gameId');screen.hidden=true;start.hidden=false;};
  screen.querySelectorAll('[data-action]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{await api.act(id,button.dataset.action);await render(id);}catch(e){alert(e.message);}finally{button.disabled=false;}});
}
form.addEventListener('submit',async event=>{event.preventDefault();error.textContent='';const data=Object.fromEntries(new FormData(form));try{const game=await api.createGame(data);localStorage.setItem('gameId',game.gameId);await render(game.gameId);}catch(e){error.textContent=e.message;}});
const saved=localStorage.getItem('gameId');if(saved)render(saved).catch(()=>{localStorage.removeItem('gameId');});
