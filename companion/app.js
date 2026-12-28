const {rows,cards}=data,main=document.querySelector('main'),modal=document.querySelector('dialog')
const colors={W:'#eee4bf',U:'#82c5ef',B:'#bba2ce',R:'#f18e78',G:'#88ce97'}
const escapeText=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const key='lumen-boros-v1'
let state=JSON.parse(localStorage.getItem(key)||'{"pos":0,"notes":{},"answers":{},"stars":{}}')
let tab=0,deck=0,pos=state.pos,selected=null,shown=false
const save=()=>localStorage.setItem(key,JSON.stringify(state))
const tag=i=>'B'+(1+Math.floor(i/15))+' · P'+(1+i%15)
const picked=n=>rows[n-1].pick
const name=id=>escapeText(cards[id].name)
const color=m=>colors[m]||'#b9c3cf'
const cost=id=>'<span class="cost">'+cards[id].mana.split(' ').filter(Boolean).map(m=>'<i style="--c:'+color(m)+'">'+m+'</i>').join('')+'</span>'
const link=id=>`<button class="link" onclick="inspectCard(${id})">${name(id)}</button>`
const list=ids=>'<div class="list">'+ids.map(id=>`<button class="link" onclick="inspectCard(${id})">${cost(id)}${name(id)}</button>`).join('')+'</div>'
function inspectCard(id){
 const c=cards[id]
 modal.querySelector('article').innerHTML=cost(id)+'<h2>'+name(id)+'</h2><small>'+escapeText(c.en)+'</small><hr><b>'+escapeText(c.kind)+' '+c.pt+'</b><hr>'+c.rules.map(t=>'<p>'+escapeText(t).replaceAll('\n','<br>')+'</p>').join('')+'<small>Texte local d’Arena · face principale, certains rappels et symboles peuvent manquer.</small>'
 modal.showModal()
}
const owl=`<div class="row"><img alt="" src="lumen.svg" width="62"><div><b class="mint">Lumen</b><br><small>Ta coach de draft</small></div></div>`
function go(t){tab=t;render();window.scrollTo(0,0)}
function jump(i){if(i<0||i>44)return;selected=null;shown=false;state.pos=pos=i;save();go(0)}
function choose(id){
 if(shown){inspectCard(id);return}
 selected=id;render()
 if(innerWidth<=900)document.querySelector('aside').scrollIntoView()
}
function reveal(){
 if(selected)state.answers[pos]=selected
 shown=true;save();render()
 if(innerWidth<=900)document.querySelector('aside').scrollIntoView()
}
function star(){state.stars[pos]=!state.stars[pos];save();document.querySelector('#star').textContent=starLabel()}
function starLabel(){return state.stars[pos]?'★ À revoir':'☆ Marquer'}
function replay(){
 const {pack,pick}=rows[pos], [prefix,topic,q,lesson]=lessons[pos], rec=pack.find(id=>cards[id].en.startsWith(prefix))
 const pool=rows.slice(0,pos).map(r=>r.pick)
 const focus=selected||state.answers[pos]
 return `<div class="line head"><div><label>Cube puissant &nbsp; / &nbsp; Atelier de draft</label><h1>Booster ${1+Math.floor(pos/15)} · Choix ${pos%15+1}</h1></div>
 <div class="row"><button onclick="jump(${pos-1})" ${pos?'':'disabled'}>←</button><select aria-label="Aller au choix" onchange="jump(+this.value)">${rows.map((r,i)=>`<option value="${i}" ${pos===i?'selected':''}>${tag(i)}</option>`).join('')}</select><button onclick="jump(${pos+1})" ${pos===44?'disabled':''}>→</button></div></div>
 <div class="track">${rows.map((_,i)=>`<button title="${tag(i)}" aria-label="${tag(i)}" class="${pos===i?'now':i<pos?'past':''}" onclick="jump(${i})"></button>`).join('')}</div>
 <div class="grid"><section><div class="line"><b>${pack.length} carte${pack.length>1?'s':''} disponible${pack.length>1?'s':''}</b><button onclick="showPool()">Mon pool · ${pos}</button></div>
 <div class="cards">${pack.map(id=>{
 const c=cards[id],symbols=[...new Set(c.mana.match(/[WUBRG]/g)||[])]
 return `<button class="card ${focus===id?'selected':''}" style="--c:${symbols.length>1?'#eec577':color(symbols[0])}" onclick="choose(${id})">${cost(id)}${name(id)}<small>${escapeText(c.kind)} ${c.pt}${shown&&id===pick?' · <b class="gold">Arena</b>':''}${shown&&id===rec?' · <b class="mint">Lumen</b>':''}</small></button>`
 }).join('')}</div><small>${shown?'Clique sur une carte pour lire son texte.':'Sélectionne une carte pour lire son texte, puis compare ton choix.'} Le replay conserve tes picks d’origine.</small></section>
 <aside><div class="panel">${owl}<hr><label>${topic}</label><p class="coach">${q}</p>
 ${shown?`<div class="gold">Ton pick Arena · ${link(pick)}</div><div class="mint">Mon conseil · ${link(rec)}</div>${focus?`<div>Ton essai · ${link(focus)}</div>`:''}<hr><p>${lesson}</p>
 <button class="primary full" onclick="${pos===44?'go(1)':'jump('+(pos+1)+')'}">${pos===44?'Construire le deck':'Choix suivant'} →</button>`:
 `${focus?`<hr>${cost(focus)}<h3>${name(focus)}</h3><small>${escapeText(cards[focus].kind)} ${cards[focus].pt}</small><div class="tip">${cards[focus].rules.map(t=>'<p>'+escapeText(t)+'</p>').join('')}</div>`:'<p class="sub">Prends ton temps. Quel serait ton choix aujourd’hui ?</p>'}
 <button class="primary full" onclick="reveal()">${focus?'Comparer nos choix':'Voir le conseil directement'} →</button>`}
 </div><div class="panel"><div class="line"><b>Ma réflexion</b><button id="star" onclick="star()">${starLabel()}</button></div><p class="tip">Enregistrée sur ce navigateur</p><textarea placeholder="Je choisirais cette carte parce que…" oninput="state.notes[pos]=this.value;save()">${escapeText(state.notes[pos]||'')}</textarea></div></aside></div>`
}
function showPool(){
 modal.querySelector('article').innerHTML='<h2>Avant ce choix</h2>'+ (pos?list(rows.slice(0,pos).map(r=>r.pick)):'Tu ouvres ton premier booster.')
 modal.showModal()
}
const common=[2,3,4,6,9,12,13,16,17,18,20,24,25,33,35,36,37,39]
const builds=[
 {title:'Pression',extras:[8,10,21,23,27,40],lands:[5,7,31,32],plan:'Pose une menace au premier tour, puis ouvre le passage. Garde Foudre pour les derniers points si tu peux enlever le bloqueur autrement.',risk:'Le Mox de chrome coûte une carte supplémentaire. Ne l’imprime que si l’accélération change ton attaque. Avec 16 terrains, une main à un terrain reste fragile.',test:'Au tour trois, combien de dégâts as-tu déjà infligés ?'},
 {title:'Arrivées en jeu',extras:[1,21,30,38,44],lands:[5,7,11,19,32],plan:'Rejoue les arrivées d’Ajani et de Loran avec Phelia ou l’Ange. Garde le Gardien pour une position où tu peux défendre la monarchie.',risk:'Tu as davantage de sorts à quatre manas. Anticipe les terrains engagés et garde deux sources blanches pour le Gardien. Phlage revient sans l’échappée si tu l’exiles puis le ramènes, il se sacrifiera à nouveau.',test:'Combien de cartes ou de jetons tes arrivées répétées ont-elles produits ?'}
]
function deckInfo(d){
 const spells=common.concat(d.extras).map(picked).sort((a,b)=>cards[a].mana.split(' ').length-cards[b].mana.split(' ').length)
 const creatures=spells.filter(id=>cards[id].kind.startsWith('Créature')),other=spells.filter(id=>!creatures.includes(id)),lands=d.lands.map(picked)
 return {spells,creatures,other,lands}
}
function decks(){
 const d=builds[deck],{spells,creatures,other,lands}=deckInfo(d)
 return `<label>Construction · Rouge et blanc</label><h1>Deux plans de jeu</h1>
 <div class="tabs">${builds.map((b,i)=>`<button class="${deck===i?'active':''}" onclick="deck=${i};render()">${b.title}</button>`).join('')}</div>
 <div class="grid"><section class="panel"><div class="line"><h2>${d.title} · 40 cartes</h2><button onclick="exportDeck()">Exporter</button></div>
 <label>Créatures · ${creatures.length}</label>${list(creatures)}<hr><label>Autres sorts · ${other.length}</label>${list(other)}<hr><label>Terrains · ${40-spells.length}</label>${list(lands)}<p>6 Montagnes · 6 Plaines</p>
 <details><summary>Cartes écartées · ${45-spells.length-lands.length}</summary>${list(rows.map(r=>r.pick).filter(n=>![...spells,...lands].includes(n)))}</details></section>
 <aside><div class="panel">${owl}<hr><label>Comment gagner</label><p>${d.plan}</p><label>Point de vigilance</label><p>${d.risk}</p><hr><label>À observer en partie</label><p class="coach">${d.test}</p></div>
 <div class="panel"><h3>Ce qui change</h3><small>Ces cartes entrent dans cette version.</small>${list([...d.extras.filter(n=>!builds[1-deck].extras.includes(n)),...d.lands.filter(n=>!builds[1-deck].lands.includes(n))].map(picked))}</div></aside></div>`
}
function exportDeck(){
 const {spells,lands}=deckInfo(builds[deck])
 const lines=['Deck',...[...spells,...lands].map(id=>'1 '+cards[id].en),'6 Mountain','6 Plains']
 modal.querySelector('article').innerHTML='<h2>Liste Arena</h2><textarea rows="12" readonly>'+escapeText(lines.join('\n'))+'</textarea><button class="full primary" onclick="copyDeck(this)">Copier la liste</button>'
 modal.showModal()
}
async function copyDeck(el){
 const area=modal.querySelector('textarea')
 area.select()
 try{await navigator.clipboard.writeText(area.value);el.textContent='Liste copiée'}catch{el.textContent='Appuie sur Ctrl + C'}
}
function journal(){
 const ids=rows.map((_,i)=>i).filter(i=>state.stars[i]||state.notes[i]||state.answers[i])
 return `<label>Progression personnelle</label><h1>Mon carnet</h1><p>${Object.keys(state.answers).length} choix essayés sur 45 · ${Object.values(state.stars).filter(Boolean).length} à revoir</p>
 ${ids.map(i=>`<div class="panel"><div class="line"><b>${state.stars[i]?'★ ':''}${tag(i)} · ${lessons[i][1]}</b><button onclick="jump(${i})">Revoir →</button></div><p>${lessons[i][2]}</p>${state.answers[i]?'Mon essai · '+link(state.answers[i]):''}<p style="white-space:pre-wrap" class="mint">${escapeText(state.notes[i]||'')}</p></div>`).join('')||'<p>Marque un choix, confirme un essai ou écris une réflexion pendant le replay pour la retrouver ici.</p>'}`
}
function render(){
 document.querySelectorAll('nav button').forEach((el,i)=>el.classList.toggle('active',i===tab))
 main.innerHTML=[replay,decks,journal][tab]()+`<footer>Session enregistrée · Conseils rédigés pour ce draft, indépendants du classement Untapped. Textes issus de la base locale MTGA, face principale uniquement.</footer>`
}
render()
