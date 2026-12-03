import { WORDS } from './words.js';

const $ = (id) => document.getElementById(id);
const screens = { menu: $('menu'), play: $('play'), pause: $('pause'), end: $('end') };
const alphabet = 'ETAOINSHRDLUCMFWYPVBGKJQXZ';
let state;
let rainTimer = null;
let tickTimer = null;
let paused = false;
let shotMode = new URLSearchParams(location.search).get('shot');

function makeState() {
  return { columns: Array.from({length:7},()=>[]), typed:'', feedback:'Words in the rain become light.', feedbackType:'idle', score:0, combo:1, streak:0, bestCombo:1, words:[], longest:'', cleared:0, active:true, rainMs:1200, speedLevel:1, survival:0, rainStep:0, freezeUntil:0, wasFrozen:false, goldBurstColumns:[], lastRenderedCombo:1 };
}
function screen(name) { Object.entries(screens).forEach(([key,node])=>node.classList.toggle('hidden',key!==name)); }
function scoreText(value) { return String(value).padStart(4,'0'); }
function inventory() { return state.columns.flatMap((column,col)=>column.map((tile,row)=>({letter:tile.letter,col,row,id:tile.id,type:tile.type||'normal'}))); }
function assignTyped() {
  const used = new Set(); const picks = [];
  for (const letter of state.typed.toUpperCase()) {
    const tile = inventory().find(item=>item.letter===letter&&!used.has(item.id));
    if (tile) { used.add(tile.id); picks.push(tile.id); } else picks.push(null);
  }
  return picks;
}
function isFrozen() { return state.freezeUntil > Date.now(); }
function dangerHeight() { return Math.max(0,...state.columns.map(column=>column.length)); }
function renderColumns() {
  const root=$('columns'); root.innerHTML=''; const picks=assignTyped().filter(Boolean); const picked=new Set(picks); const height=dangerHeight();
  $('play').classList.toggle('danger',height>=6); $('play').classList.toggle('critical',height>=7); $('dangerAlert').classList.toggle('hidden',height<6); $('dangerAlert').textContent=height>=7?'DANGER! SKY LINE':'DANGER ZONE';
  for(let col=0;col<7;col++) {
    const lane=document.createElement('div'); lane.className='lane'; if(state.goldBurstColumns.includes(col))lane.classList.add('gold-clearing'); if(state.columns[col].length>=6) lane.classList.add('near'); if(state.columns[col].length>=7) lane.classList.add('critical-lane'); lane.dataset.column=String(col);
    const cells=Array.from({length:8},()=>null); state.columns[col].forEach((tile,row)=>{ if(row<8) cells[row]=tile; });
    for(let row=7;row>=0;row--) {
      const cell=document.createElement('button'); cell.type='button'; cell.className='letter-slot'; const tile=cells[row];
      if(tile){cell.textContent=tile.letter;cell.classList.add('filled');cell.dataset.tileId=String(tile.id);if(tile.type==='gold')cell.classList.add('golden');if(tile.type==='freeze')cell.classList.add('freezing');if(picked.has(tile.id))cell.classList.add('selected');cell.addEventListener('click',()=>appendLetter(tile.letter));}
      else cell.setAttribute('aria-hidden','true'); lane.appendChild(cell);
    }
    root.appendChild(lane);
  }
  $('cleared').textContent=String(state.cleared).padStart(2,'0'); $('score').textContent=scoreText(state.score); const comboNode=$('combo'); comboNode.textContent=`×${state.combo}`; if(state.lastRenderedCombo!==state.combo){state.lastRenderedCombo=state.combo;if(state.combo>1){comboNode.classList.remove('combo-pulse');void comboNode.offsetWidth;comboNode.classList.add('combo-pulse');}} $('speedLevel').textContent=`Lv ${state.speedLevel}`;
  const meter=Math.max(0,Math.min(100,(state.combo-1)/4*100)); $('comboMeter').style.width=`${meter}%`; $('comboLabel').textContent=state.combo>=5?'MAX COMBO':state.combo>1?'KEEP IT GOING':'BUILD YOUR STREAK'; $('comboPanel')?.classList.toggle('pulse',state.combo>1);
  $('rainRate').textContent=`RAIN · ${(state.rainMs/1000).toFixed(2)} SEC`; $('typedWord').textContent=state.typed.toUpperCase(); $('placeholder').classList.toggle('hidden',state.typed.length>0); $('feedback').textContent=state.feedback; $('feedback').className=`feedback ${state.feedbackType}`; $('wordBar').classList.toggle('shake',state.feedbackType==='bad');
  if(isFrozen()){ $('freezeStatus').textContent=`FROZEN · ${Math.ceil((state.freezeUntil-Date.now())/1000)}s`; $('freezeStatus').className='frozen-label'; $('play').classList.add('frozen'); } else { $('freezeStatus').textContent='TYPE A WORD TO MAKE LIGHT'; $('freezeStatus').className=''; $('play').classList.remove('frozen'); }
}
function updateSpeed() {
  const oldMs=state.rainMs; const level=1+Math.floor(state.score/500)+Math.floor(state.survival/15); const nextMs=Math.max(450,1200-(level-1)*100);
  if(level>state.speedLevel){state.speedLevel=level;showFlash(`SPEED UP! Lv ${level}`,'speedFlash');}
  state.rainMs=nextMs; if(oldMs!==nextMs)setRain();
}
function spawn(letter, col, forcedType) {
  if (!state?.active || paused || isFrozen()) return;
  const target=col===undefined?Math.floor(Math.random()*7):col; if(state.columns[target].length>=8){finish();return;}
  const next=letter||alphabet[Math.floor(Math.random()*alphabet.length)]; let type=forcedType||'normal'; if(!forcedType){const roll=Math.random();type=roll<.04?'gold':roll<.08?'freeze':'normal';}
  state.columns[target].push({letter:next,id:state.rainStep++,type});
  if(state.columns[target].length>=8){renderColumns();finish();return;} renderColumns();
}
function setRain() { clearInterval(rainTimer); if(state?.active&&!paused&&!isFrozen())rainTimer=setInterval(()=>spawn(),state.rainMs); }
function appendLetter(letter) { if(!state?.active||paused||state.typed.length>=12)return;state.typed+=letter.toLowerCase();state.feedback='Letters light up as they match.';state.feedbackType='idle';renderColumns(); }
function reject(message) { state.feedback=message;state.feedbackType='bad';state.combo=1;showFlash('COMBO LOST','comboLost');renderColumns();setTimeout(()=>{if(state?.active){state.feedbackType='idle';renderColumns();}},650); }
function submitWord() {
  if(!state?.active||paused)return; const word=state.typed.trim().toLowerCase(); if(!word)return;
  if(word.length<3){reject('Need at least 3 letters');return;} if(!WORDS.has(word)){reject('Not a word');return;}
  const picks=assignTyped(); if(picks.some(id=>id===null)){reject('Letter not on screen');return;}
  const selected=new Set(picks); const pickedTiles=inventory().filter(item=>selected.has(item.id)); const columnsUsed=new Set(); const goldenCols=new Set(); let freezeHit=false; let saved=false;
  for(const item of pickedTiles){columnsUsed.add(item.col);if(item.type==='gold')goldenCols.add(item.col);if(item.type==='freeze')freezeHit=true;if(state.columns[item.col].length>=7&&(item.row===state.columns[item.col].length-1||item.type==='gold'))saved=true;}
  state.goldBurstColumns=[...goldenCols]; let extraCleared=0; for(let col=0;col<7;col++){if(goldenCols.has(col)){extraCleared+=state.columns[col].filter(tile=>!selected.has(tile.id)).length;state.columns[col]=[];continue;}state.columns[col]=state.columns[col].filter(tile=>!selected.has(tile.id));}
  const multiplier=Math.min(5,state.streak+1); const base=word.length*10*multiplier;let bonus=0;const bonusParts=[];
  if(word.length>=6){bonus+=50;bonusParts.push('LONG WORD! +50');burst();}
  if(columnsUsed.size===7){bonus+=200;bonusParts.push('RAINBOW CLEAR! +200');}
  if(goldenCols.size){bonus+=100;bonusParts.push('GOLD RUSH! +100');showFlash('GOLD RUSH!','goldRush');}
  if(freezeHit){state.freezeUntil=Date.now()+5000;state.wasFrozen=true;bonusParts.push('FROZEN · 5s');showFlash('FROZEN · 5s','freezeFlash');}
  if(saved){bonusParts.push('SAVED!');showFlash('SAVED!','savedFlash');}
  state.score+=base+bonus;if(word.length>=6)showScorePopup(`+${base+bonus}!`);state.cleared+=word.length+extraCleared;state.streak+=1;state.combo=Math.min(5,state.streak);state.bestCombo=Math.max(state.bestCombo,state.combo);state.words.push(word.toUpperCase());if(word.length>state.longest.length)state.longest=word.toUpperCase();state.typed='';state.feedback=`CLEARED! +${base}${bonus?` +${bonus} BONUS`:''}`;state.feedbackType='good';
  if(bonusParts.length)showBonus(bonusParts.join(' · ')); updateSpeed();setRain();renderColumns(); if(goldenCols.size)setTimeout(()=>{if(state?.active){state.goldBurstColumns=[];renderColumns();}},650);
}
function showBonus(text) { const banner=$('bonusBanner');banner.textContent=text;banner.classList.remove('hidden');setTimeout(()=>banner.classList.add('hidden'),1700); }
function showFlash(text,id){const node=$(id)||$('dramaFlash');if(!node)return;node.textContent=text;node.dataset.flashType=id||'notice';node.classList.remove('hidden');node.classList.remove('flash');void node.offsetWidth;node.classList.add('flash');setTimeout(()=>node.classList.add('hidden'),1350);}
function showScorePopup(text){const node=$('scorePopup');node.textContent=text;node.classList.remove('hidden');node.classList.remove('rise');void node.offsetWidth;node.classList.add('rise');setTimeout(()=>node.classList.add('hidden'),1300);}
function burst(){ $('play').classList.remove('burst');void $('play').offsetWidth;$('play').classList.add('burst');setTimeout(()=>$('play').classList.remove('burst'),600); }
function startGame() { clearInterval(rainTimer);clearInterval(tickTimer);state=makeState();paused=false;state.active=true;screen('play');$('pause').classList.add('hidden');renderColumns();setRain();tickTimer=setInterval(()=>{if(state?.active&&!paused){state.survival+=.25;const frozen=isFrozen();if(state.wasFrozen&&!frozen){state.wasFrozen=false;setRain();}updateSpeed();renderColumns();}},250); }
function finish() { if(!state?.active)return;state.active=false;clearInterval(rainTimer);clearInterval(tickTimer);paused=false;screen('end');$('finalScore').textContent=scoreText(state.score);$('finalWords').textContent=String(state.words.length);$('finalLongest').textContent=state.longest||'—';$('finalCombo').textContent=`×${state.bestCombo}`;$('finalLetters').textContent=String(state.cleared);$('endMessage').textContent=state.words.length?`You made ${state.words.length} little bursts of light.`:'The rain won this round. Try another forecast.';}
function pauseGame(){if(!state?.active)return;paused=true;clearInterval(rainTimer);$('pause').classList.remove('hidden');}
function resumeGame(){paused=false;$('pause').classList.add('hidden');setRain();}
function clearTyped(){if(!state)return;state.typed='';state.feedback='Word cleared from the bar.';state.feedbackType='idle';renderColumns();}
function handleKey(event){if(event.key==='Escape'){clearTyped();return;}if((event.key==='p'||event.key==='P')&&state?.active){paused?resumeGame():pauseGame();return;}if(!state?.active||paused)return;if(event.key==='Enter'){event.preventDefault();submitWord();}else if(event.key==='Backspace'){event.preventDefault();state.typed=state.typed.slice(0,-1);state.feedback='Keep spelling…';state.feedbackType='idle';renderColumns();}else if(/^[a-z]$/i.test(event.key)){appendLetter(event.key);}}
function stagedTile(letter,id,type='normal'){return {letter,id,type};}
function stageShot() {
  if(!shotMode)return false; state=makeState();state.active=false;screen(shotMode==='menu'?'menu':shotMode==='end'?'end':'play');
  if(shotMode==='play'){const staged=['MIST','RAIN','CLOUD','DUSK','GLOW','STAR','NIGHT'];staged.forEach((letters,col)=>[...letters].forEach((letter,row)=>state.columns[col].push(stagedTile(letter,col*10+row))));state.typed='rain';state.score=360;state.combo=3;state.streak=3;state.bestCombo=3;state.words=['MIST','SUN'];state.cleared=7;state.feedback='Letters light up as they match.';state.feedbackType='idle';renderColumns();}
  else if(shotMode==='storm'){const staged=['RAINBOW','THUNDER','SUNRISE','GLOWING','STARLIT','WEATHER','DROPLET'];staged.forEach((letters,col)=>[...letters].forEach((letter,row)=>state.columns[col].push(stagedTile(letter,col*10+row,col===3&&row===6?'gold':col===5&&row===5?'freeze':'normal'))));state.typed='orange';state.score=2840;state.combo=5;state.streak=5;state.bestCombo=5;state.speedLevel=6;state.rainMs=700;state.words=['MIST','CLOUD','NIGHT','STORM'];state.cleared=21;state.goldBurstColumns=[];renderColumns();$('feedback').textContent='RAINBOW CLEAR! +200 · GOLD RUSH! +100';$('feedback').className='feedback rainbow';$('bonusBanner').textContent='RAINBOW CLEAR! +200 · GOLD RUSH! +100';$('bonusBanner').classList.remove('hidden');}
  else if(shotMode==='end'){const staged=['SUNRISE','THUNDER','RAINBOW','GLOWING','STARLIT','WEATHER','DROPLET'];staged.forEach((letters,col)=>[...letters].forEach((letter,row)=>state.columns[col].push(stagedTile(letter,col*10+row))));state.score=3260;state.combo=1;state.bestCombo=9;state.words=['RAIN','MIST','CLOUD','THUNDER','RAINBOW','SUNRISE'];state.longest='THUNDER';state.cleared=35;state.active=true;finish();}
  requestAnimationFrame(()=>requestAnimationFrame(()=>{window.__shotReady=true;}));return true;
}
$('startBtn').addEventListener('click',startGame);$('againBtn').addEventListener('click',startGame);$('pauseBtn').addEventListener('click',pauseGame);$('resumeBtn').addEventListener('click',resumeGame);$('restartBtn').addEventListener('click',startGame);$('submitBtn').addEventListener('click',submitWord);$('menuBtn').addEventListener('click',()=>{clearInterval(rainTimer);clearInterval(tickTimer);state=makeState();screen('menu');});document.addEventListener('keydown',handleKey);
state=makeState();screen('menu');if(!stageShot())renderColumns();
