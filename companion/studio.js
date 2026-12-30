const direct=location.pathname==='/direct', $=s=>document.querySelector(s), root=$('#root')
if(direct){document.title='Lumen — Compagnon';document.body.className='direct'}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
let timer,db,games,drafts,view,session='',turn=0,frame=0,selected=null,frames=[],seq=0,kind='',series=[],pos=0,choice='',answered=false,liveState='',lastData,epoch=0
const titles={home:'Accueil',sessions:'Sessions',games:'Parties',drafts:'Drafts',ladder:'Ladder',train:'Exercices',notes:'Carnet',account:'Mon compte'}
const brand='<div class="brand"><img src="'+(direct?'/lumen.svg':'/analyse.svg')+'" alt="">Lumen</div>'
function toast(s){$('#toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',3800)}
async function api(op,args={}){let r=await fetch('/api',{method:'POST',headers:{'X-Lumen':'local','Content-Type':'application/json'},body:JSON.stringify({op,...args})});if(!r.ok)throw Error('Données indisponibles');return r.json()}
function btn(text,act,v='',cls=''){return `<button class="${cls}" data-a="${act}" data-v="${esc(v)}">${esc(text)}</button>`}
const cap=t=>`<span class="eyebrow">${esc(t)}</span>`,pane=(s,c='')=>`<section class="panel ${c}">${s}</section>`,pre=s=>`<p class="pre">${esc(s)}</p>`,line=(l,r)=>`<div class="between wrap">${l+r}</div>`
const day=r=>new Date(r.ts*1000).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),event=r=>r.event==='Historic_Ladder'?'Historique classé':r.event.includes('CubeDraft_Powered')?'Powered Cube':r.event||'Session Arena'
const opts=(a,value)=>a.map(([v,t])=>`<option value="${esc(v)}" ${v==value?'selected':''}>${esc(t)}</option>`).join('')
const outcome=k=>({V:'Victoire',D:'Défaite',N:'Nulle'})[k]||'Draft'
const rate=a=>{let w=a.filter(r=>r.result==='V').length,l=a.filter(r=>r.result==='D').length;return w+l?Math.round(w/(w+l)*100)+' %':'—'}
const record=a=>['V','D','N'].map(k=>[k,a.filter(g=>g.result===k).length]).filter(([k,n])=>n||k!=='N').map(([k,n])=>n+' '+k).join(' · ')
const metric=(title,val,sub)=>pane(`<small>${esc(title)}</small><span class="value">${esc(val)}</span><small>${esc(sub)}</small>`)
const cache={}
async function info(id){return cache[id]??=await api('card',{id})}
const card=(id,t='')=>`<button data-a="card" data-v="${id}" data-card="${id}" class="card">${esc(cache[id]?.name||'…')}${t?`<small>${esc(t)}</small>`:''}</button>`
const cards=ids=>`<div class="deck">${ids.map(id=>card(id)).join('')||'<small>Aucune carte observée</small>'}</div>`
async function names(){let nodes=[...document.querySelectorAll('[data-card]')];let ids=[...new Set(nodes.map(n=>n.dataset.card))].filter(id=>!cache[id]);if(ids.length)Object.assign(cache,await api('cards',{ids}));for(let n of nodes)n.firstChild.textContent=cache[n.dataset.card]?.name||'Inconnue'}
async function showCard(id){let c=await info(id);$('#modal').innerHTML=line(cap('Carte · face principale'),btn('Fermer ×','close'))+'<h2>'+esc(c.name)+'</h2>'+(c.en&&c.en!==c.name?'<small>'+esc(c.en)+'</small>':'')+'<hr>'+pre(c.text);$('#modal').showModal()}
function tile(r){
 let k=r.result||'✧',l=db.ladder.find(g=>g.id===r.id)
 return `<button class="tile" data-a="go" data-v="${r.kind}/${r.id}"><span class="badge ${r.result||''}">${k}</span><span><b>${esc(event(r))}</b><small>${esc(l?.label||day(r))}</small></span><small>${r.kind==='draft'?r.picks.length+' choix':r.turn+' tours'} · ${l?day(r):outcome(k)}</small><b class="mint">›</b></button>`
}
function page(content){
 const section=({game:'games',draft:'drafts'})[view]||view
 root.innerHTML=`<header>${brand}<nav>${Object.entries(titles).map(([v,t])=>btn(t,'go',v,section===v?'active':'')).join('')}</nav>${btn('↗  Retour à Arena','window','play','primary')}</header><div class="page">${content}</div><footer><span>●  Historique sur ce PC &nbsp; · &nbsp; ${games.length} parties archivées</span><div class="row">${btn('Anciens panneaux','window','legacy','ghost')}${btn('Quitter Lumen','window','exit','ghost')}</div></footer>`
 names()
}
async function load(){db=await api('summary');games=db.rows.filter(r=>r.kind==='game').reverse();drafts=db.rows.filter(r=>r.kind==='draft').reverse()}
function home(){
 let last=games[0],rank=db.ladder.at(-1),phrase=db.report.split('\n').at(-1).replace('Exercice · ','')
 page(`<div class="hero">${cap('Le conseil de Lumen')}<h1>On reprend le fil ?</h1><p>${esc(phrase)}</p><div class="row wrap">${last?btn('Revoir ma dernière partie  →','go','game/'+last.id,'primary'):''}${btn('M’entraîner','go','train')}</div></div>
 <div class="stats">${metric('Parties',games.length,record(games))+metric('Victoires',rate(games),'Tous formats · hors nulles')+metric('Azorius Auras',rank?.position||'—','Historique · '+record(db.ladder))+metric('Exercices',db.count,db.attempts+' réponses enregistrées')}</div>
 <div class="grid">${pane(line('<h2>Dernières parties</h2>',btn('Tout voir →','go','games','ghost'))+games.slice(0,5).map(tile).join(''))}
 <div class="stack">${pane(line('<h2>Matchups</h2>',btn('Ladder →','go','ladder','ghost'))+groupList())}
 ${pane(cap('Drafts')+(drafts[0]?tile(drafts[0]):'En attente du premier draft.'))}</div></div>`)
}
function groupList(){return db.groups.slice(0,4).map(g=>`<div class="tile"><b>${esc(g.label)}</b><span></span><small>${esc(g.balance)}</small></div>`).join('')||'<small>Aucune partie classée identifiée.</small>'}
function library(filter=''){
 let a=view==='drafts'?drafts:games
 page(line('<h1>'+titles[view]+'</h1>'+(view==='drafts'?'<a class="mint" href="/cube" target="_blank" rel="noopener">Guide du Powered Cube ↗</a>':''),`<select id="format">${opts([['','Tous les formats'],...[...new Set(a.map(event))].map(x=>[x,x])],filter)}</select>`)+pane(a.filter(r=>!filter||event(r)===filter).map(tile).join('')||'Aucune session enregistrée.'))
}
function review(r){return pane(`<h2>Mon bilan</h2><div class="stack"><select id="topic">${opts(['','Choix assumé',...db.topics].map(t=>[t,t||'À examiner']),r.topic)}</select><textarea id="note" placeholder="Ce que je retiens…" maxlength="5000">${esc(r.note)}</textarea>${btn('Enregistrer','save',r.id)}</div>`)}
function notes(){page('<h1>Carnet de progression</h1><div class="grid">'+pane(db.rows.slice().reverse().map(r=>tile(r)+(r.topic?cap(r.topic):'')+pre(r.note)).join(''))+pane(cap('Tes tendances')+pre(db.report))+'</div>')}
function field(f){
 if(!f)return ''
 return pane(['opp','me'].map((k,i)=>{const a=f.board.filter(p=>p.side===k)
 return line(cap(i?'Ton champ de bataille':'Adversaire'),`<b class="${i?'mint':'rose'}">${f.life[k]??'—'} PV</b>`)+`<div class="deck">${a.map(p=>card(p.card,[p.power!=null?p.power+'/'+(p.tough??'?'):'',p.tapped?'Engagé':'',p.attack?'Attaque':'',p.block?.length?'Bloque':'',p.damage?p.damage+' bless.':''].filter(Boolean).join(' · '))).join('')||'<small>Aucun permanent visible</small>'}</div><hr>`}).join('')+cap('Ta main')+cards(f.hand),'board')
}
const providers={codex:'Codex CLI',agy:'Antigravity · Gemini Neon High',claude:'Claude',deepseek:'DeepSeek V4.1'}
// Sans choix du joueur, DeepSeek : le seul qui ne demande aucune IA sur ce PC.
let provider=localStorage.getItem('lumen-provider')||'deepseek',installed={}
// Un draft passe toujours par DeepSeek.
const drafting=()=>direct?session==='draft':view==='draft',assistant=()=>drafting()?'deepseek':provider
function showProvider(){
 const box=$('#provider')
 if(!box)return
 const used=assistant()
 for(const o of box.options)o.disabled=o.hidden=drafting()&&o.value!=='deepseek'
 box.value=used
 $('#providerInfo').textContent=used==='deepseek'?(installed.deepseek?'Envoi manuel · avec une capture d’Arena en partie et en draft':'À connecter dans Analyse → Mon compte'):!installed[used]?'Connexion à vérifier':used==='claude'?'Connexion CLI requise si nécessaire · claude auth login':'Envoi manuel · utilise ton quota'
 $('form button').textContent='Envoyer'
}
api('mode').then(data=>{installed=data;showProvider()}).catch(()=>{})
document.addEventListener('change',e=>{
 if(e.target.id!=='provider')return
 provider=e.target.value
 localStorage.setItem('lumen-provider',provider)
 if(provider==='deepseek')api('warm').catch(()=>{})
 historyChat=[]
 showProvider()
})
function chat(prompts){
 queueMicrotask(showProvider)
 return pane(`<div class="between"><b>Discuter avec Lumen</b>${direct?'<button data-a="expandChat" aria-expanded="false">Agrandir ↗</button>':'<small>IA en ligne</small>'}</div>
 <select id="provider" aria-label="Assistant IA">${opts(Object.entries(providers),assistant())}</select>
 <small id="providerInfo"></small><div class="messages" role="log" aria-label="Conversation avec Lumen"></div>
 <small>Raccourcis · sans quota IA</small><div class="chips">${prompts.map(q=>btn(q,'ask',q)).join('')}</div>
 ${direct?btn('Analyser la situation','analyzeSituation','','full primary'):''}
 <form class="row"><input aria-label="Question" maxlength="600" placeholder="Ta question…" required><button class="primary">Envoyer</button></form>
 <small>${direct?'Avec Codex, Analyser la situation joint une capture Arena. Les demandes partagent le contexte et jusqu’à deux échanges avec l’assistant choisi.':'Chaque demande IA partage le contexte disponible et jusqu’à deux échanges avec l’assistant choisi.'}</small>`,'talk')
}
let historyChat=[],pending=false
function resetChat(){epoch++;historyChat=[];pending=false}
async function ask(q,remote=false,label=q,capture=false){
 let el=$('.messages');if(!el||pending||!q.trim())return
 let token=epoch,used=remote?assistant():''
 const add=(t,c='')=>{let b=document.createElement('div');b.className='bubble '+c;b.textContent=t;el.append(b);el.scrollTop=el.scrollHeight;return b}
 const controls=[...el.closest('.talk').querySelectorAll('button[type="submit"],form button,#provider,[data-a="analyzeSituation"]')]
 pending=true
 add(direct&&session!=='idle'&&lastData?lastData.title+' · '+label:label,'mine')
 let b=add(used?providers[used]+' · en cours…':'Je regarde…')
 controls.forEach(control=>control.disabled=true)
 try{
 let answer=await api('chat',{q,provider:used,capture,history:used?historyChat.slice(-2):[],...(!direct&&selected?{game:selected.id,turn,frame,...(view==='draft'?{pick:+$('#pick').value}:{})}:{})})
 if(epoch!==token)return
 // Un message d’erreur n’est pas une réponse : l’IA le répéterait à la question suivante.
 if(used&&!answer.error)historyChat.push([q,answer.slice(0,800)]);b.textContent=(used?providers[used]+' · ':'')+(answer.error||answer)
 }catch{b.textContent='Réponse indisponible.'}finally{if(epoch===token){pending=false;controls.forEach(control=>control.disabled=false);el.scrollTop=el.scrollHeight}}
}
function replayFrame(){
 let t=frames[turn],f=t?.frames[frame];if(!f)return
 let tips=t.choices.filter(([i])=>i===frame).map(([,s])=>s)
 $('#moment').innerHTML=`<div class="between wrap"><h2>Tour ${t.no} · ${t.me===true?'À toi':t.me===false?'Adversaire':'?'}</h2>${btn('Décision suivante ✧','jump')}</div><div class="ticks">${frames.map((t,i)=>btn(t.no+(t.choices.length?' ✧':''),'turn',i,i===turn?'active':'')).join('')}</div>
 ${field(f)}<div class="row">${btn('‹','step',-1)}<input type="range" min="0" max="${t.frames.length-1}" value="${frame}" id="frame" aria-label="Étape du tour"><small>${frame+1} / ${t.frames.length}</small>${btn('›','step',1)}</div>
 ${pre(f.events.join('\n')||'État observé')}${tips.map(s=>'<div class="focus">'+esc(s)+'</div>').join('')}`
 names()
}
function replay(r,d,no,index){
 frames=d.turns;turn=frame=0
 const at=frames.findIndex(t=>t.no===Number(no))
 if(at>=0&&frames[at].frames[index]){turn=at;frame=Number(index)}
 page(line('<h1>'+esc(event(r))+' · '+outcome(r.result)+'</h1>',btn('Exercices de la partie','train',r.id))+
 `<div class="grid"><div class="stack">${pane('<div id="moment">Aucun détail de tour disponible.</div>')}${pane('<details><summary>Deck joué · '+r.deck.length+' cartes</summary>'+cards(r.deck)+'</details>')}</div><div class="stack"><section class="panel brief" id="gameReview"></section>${pane(cap('Débrief de Lumen')+pre(d.debrief))}${chat(['Quel autre plan ?','Que protéger ?'])}${review(r)}</div></div>`)
 replayFrame();followReview(r.id).catch(()=>{})
}
const mark=v=>v==null?'—':v.toFixed(1).replace('.',','),signed=v=>(v<0?'−':'+')+Math.abs(v).toFixed(1).replace('.',',')
function rowsHtml(d){return d.items.map((c,i)=>`<button class="tile" data-a="card" data-v="${c.id}"><b class="badge">${i+1}</b><span>${esc(c.name)}${c.power!=null?`<small class="scores"><b class="mint">${mark(c.fit)}</b> pour ton deck · brut ${c.guess?'≈':''}${mark(c.power)}</small>`:''}${c.parts?.length?`<small>${c.parts.slice(0,3).map(([t,v])=>`<span class="${v<0?'rose':'mint'}">${esc(t)} ${signed(v)}</span>`).join(' · ')}</small>`:`<small>${esc(c.why)}</small>`}${c.role?'<small class="gold">'+esc(c.role)+'</small>':''}${c.metric?'<small class="mint">'+esc(c.metric)+(c.back!=null?' · revient '+Math.round(c.back*100)+' %':'')+'</small>':''}</span></button>`).join('')}
async function pick(i){
 let r=selected,g=++seq,p=r.picks[i],d=await api('pick',{id:r.id,index:i})
 if(g!==seq||view!=='draft')return
 page(line('<h1>'+esc(event(r))+'</h1>'+(r.done||d.pool.length>=39?btn('Construire le deck','build',r.id,'primary'):''),`<div class="row">${btn('‹','pick',Math.max(0,i-1))}<select id="pick">${opts(r.picks.map(([b,n],j)=>[j,'Booster '+b+' · Choix '+n]),i)}</select>${btn('›','pick',Math.min(r.picks.length-1,i+1))}</div>`)+
 `<div class="grid">${pane(cap('Classement recalculé avec ton pool')+rowsHtml(d))}<div class="stack">${pane(cap('Ton choix')+cards(d.chosen)+'<hr>'+(d.reaction?`<div class="react ${d.reaction.kind}"><b>${esc(d.reaction.title)}</b>${pre(d.reaction.text)}</div><hr>`:'')+cap('Conseil avant ton choix')+pre(d.tip)+tableHtml(d)+source(d))}${r.done?chat(['Mon pool']):''}${pane(cap('Pool avant le choix · '+d.pool.length)+cards(d.pool))}${review(r)}</div></div>`)
}
function tableHtml(d){return (d.plan?.length?'<hr>'+cap('Plan qui se dessine')+pre(d.plan.join('\n')):'')+(d.table?.length?'<hr>'+cap('Lecture de table')+pre(d.table.join('\n')):'')}
function source(d){return (d.source?.includes('Powered Cube')?'<p><a class="mint" href="/cube" target="_blank" rel="noopener">Guide du Cube ↗</a> · Stats historiques</p>':'')+(d.source?`<a class="mint" target="_blank" rel="noopener" href="https://www.17lands.com/public_datasets">17Lands · ${esc(d.source)}</a>`:'<small>Estimation locale sans statistiques.</small>')}
function ladderPage(filter=''){
 let a=db.ladder.filter(g=>!filter||g.label===filter),last=a.at(-1)
 page(line('<h1>Azorius Auras</h1>',`<select id="matchup">${opts([['','Tous les matchups'],...db.groups.map(g=>[g.label,g.label])],filter)}</select>`)+
 `<div class="stats">${metric('Dernier relevé',last?.position||'—','* Division déduite')+metric('Bilan',rate(a),record(a))+metric('Version','V'+(last?.version||'—'),'Même liste de 60 cartes')+metric('Saison',last?.season||'—','Historique BO1')}</div>
 <div class="grid"><div class="stack">${pane('<h2>Progression</h2>'+a.slice().reverse().map(r=>tile(r)+line('<small>V'+r.version+' · '+esc(r.position)+'</small>',btn('Identifier le matchup','tag',r.id,'ghost'))).join(''))}</div><div class="stack">${pane(cap('Toutes versions')+groupList()+btn('Exercices de cette sélection','train',a.map(g=>g.id).join(','),'full'))}${pane(cap('Ajustements · dernière version globale')+pre(db.suggestion))}</div></div>`)
}
function trainMenu(){
 page('<h1>Entraînement</h1><div class="hero">'+cap(db.count+' situations issues de tes replays')+'<h2>Que ferais-tu aujourd’hui ?</h2><p>Choisis ta ligne avant de découvrir ta décision passée. Tes révisions sont prioritaires.</p>'+btn('Commencer une série','train','','primary')+'</div><div class="ticks">'+Object.entries(db.types).map(([k,t])=>btn(t,'theme',k)).join('')+'</div>')
}
let twinSession=''
function twinReview(t){
 if(!t)return ''
 return '<div class="focus" id="twinReview">'+cap('Ton jumeau avait prévu')+'<h2>'+esc(t.label)+'</h2>'+pre(t.why+' Même tendance dans '+t.votes+' des '+t.total+' parties comparables.')+
 '<details><summary>Voir les précédents</summary>'+t.examples.map(e=>btn(day(db.rows.find(r=>r.id===e.game))+' · T'+e.turn+' · '+e.question+' → '+e.label,'go','game/'+e.game+'/'+e.turn+'/'+e.index,'moment-link')).join('')+'</details></div>'
}
function twinPanel(s){
 const h=s.habits
 if(!h||!Object.keys(h.stats).length)return ''
 const ids=s.ids.join(','),tested=Object.values(h.stats).reduce((n,t)=>n+t.tested,0)
 const rows=Object.entries(h.stats).map(([k,t])=>'<hr>'+line('<b>'+esc(db.types[k])+'</b>',btn('Travailler','habit',k+'|'+ids,'ghost'))+pre(t.detail)+
 '<small>'+t.tested+' prédictions sur '+t.total+' décisions · '+t.adapted+' spécifiques à l’adversaire</small>'+
 (t.tested?'<details><summary>Résultats</summary>'+pre('Choix retrouvés · '+t.matches+' / '+t.tested+(k==='attack'?' · Toujours attaquer · '+t.baseline+' / '+t.tested:''))+'</details>':'')).join('')
 const casts=Object.entries(h.casts).map(([n,v])=>n+' × '+v).join(', ')
 return pane(cap('Jumeau numérique · prototype')+'<h2>Tes habitudes</h2>'+
 (tested?btn('Me mesurer à mon jumeau','twin',ids,'primary'):'')+rows+
 (casts?pre('Sorts défensifs lancés · '+casts+'. Leur cible et ton intention restent à vérifier.'):'')+
 '<details><summary>Comment apprend-il ?</summary>'+pre('Une voix majoritaire par partie antérieure de la même file et catégorie de deck. Deux précédents minimum, douze au maximum. Priorité au même archétype si les indices étaient déjà visibles. Sans majorité, aucune prédiction. La ressemblance ne mesure pas la qualité du jeu.\n\nMulligan · nombre de terrains et créature bon marché. Mana · mêmes terrains proposés en début de partie ou ensuite. Protection · fin de tour avec une source compatible et la même réponse disponible. Attaque · force relative et présence de créatures adverses dégagées.')+'</details>')+
 (h.opponents.length?pane('<h2>Selon l’adversaire</h2><small>Hypothèses au moment du choix. Une même partie peut apparaître avant et après identification. Avec peu de parties, le plateau peut expliquer les écarts.</small>'+h.opponents.map(o=>'<hr>'+line('<b>'+esc(o.label)+'</b>',btn('Voir T'+o.turn,'go','game/'+o.game+'/'+o.turn+'/'+o.index,'ghost'))+'<small>'+o.games+' partie(s) · '+esc(o.proof||'Indices insuffisants')+'</small>'+pre(o.counts.join(' · '))).join('')):'')
}
function exercise(){
 let x=series[pos];choice='';answered=false
 if(!x){if(twinSession)sessionsPage(twinSession);else trainMenu();toast(series.length?'Série terminée. Tes réponses sont enregistrées.':'Aucune situation pour ce filtre.');return}
 page(cap((twinSession?'Jumeau · ':'Exercice ')+(pos+1)+' / '+series.length+' · '+db.types[x.kind])+'<h2>'+esc(x.question)+'</h2><div class="grid">'+field(x.frame)+pane((x.opponent?cap(x.opponent)+pre(x.proof):'')+(x.aura?card(x.aura)+'<hr>':'')+'<div id="choices" class="stack">'+Object.entries(x.options).map(([k,t])=>btn(t,'choose',k)).join('')+'<textarea id="reason" placeholder="Ton raisonnement (facultatif)"></textarea><button data-a="answer" class="primary" disabled>Valider mon choix</button></div>')+'</div>')
}
function overlayHtml(d){
 const o=d.overlay
 if(!o)return ''
 const ready=Object.keys(o.grids).some(k=>k.startsWith(o.view+' '))
 return `<details class="notes"><summary>Notes sur les cartes · ${o.ask?'calage en cours':!o.on?'masquées':ready?'affichées':'à caler'}</summary><div class="chips">${btn(o.on?'Masquer':'Afficher','overlay',o.on?'off':'on')}${btn(o.view==='liste'?'Vue 5 × 3':'Vue 8 × 2','overlay',o.view==='liste'?'colonnes':'liste')}${btn(ready?'Recaler':'Caler en 2 clics','overlay','ask','primary')}</div><small>Écusson : note pour ton deck. « brut » : force de la carte seule. La vue doit être celle choisie dans Arena. Les notes s’effacent quand ta souris s’arrête sur une carte.</small></details>`
}
const KINDS=[['couleur','Hors couleurs'],['faible','En trop'],['terrain','Terrains à échanger'],['limite','À discuter']]
function curveHtml(curve){const top=Math.max(...curve,1);return `<div class="curve" role="img" aria-label="Courbe de mana : ${curve.map((n,i)=>n+' à '+i+(i===6?' ou plus':'')).join(', ')}">${curve.map((n,i)=>`<div><small>${n||''}</small><i style="height:${Math.round(n/top*44)}px"></i><small>${i===6?'6+':i}</small></div>`).join('')}</div>`}
const point=x=>`<div class="point"><div class="chips">${x.cards.map(id=>card(id)).join('')}</div>${pre(x.text)}</div>`
function guideHtml(g){
 const list=(t,a,k)=>a.length?`<h3 class="${k}">${t}</h3><ul>${a.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul>`:''
 return `<h2>${esc(g.title)}</h2>`+pre(g.plan)+(g.traps.length?'<h3 class="rose">Pièges</h3>'+g.traps.map(point).join(''):'')+(g.synergies.length?'<h3 class="mint">Synergies</h3>'+g.synergies.map(point).join(''):'')+
 list('Forces',g.strengths,'mint')+list('Faiblesses',g.weaknesses,'rose')+`<h3 class="gold">Comment le jouer</h3>`+g.play.map(x=>`<div class="point"><b>${esc(x.when)}</b>${pre(x.text)}</div>`).join('')+(g.mana?'<small>'+esc(g.mana)+'</small>':'')
}
function briefHtml(d){
 const b=d.brief
 if(!b)return ''
 if(!b.ready)return pane(cap('Ton deck')+(b.early?'<p>C’est noté. Clique sur <b>Done</b> dans Arena : l’analyse partira aussitôt.</p>':btn('Analyser le deck','analyse','','primary full')+'<small>L’analyse part de la liste validée avec Done dans Arena. Si tu cliques avant, elle attendra.</small>'))
 if(!b.asked)return pane(cap('Ton deck '+b.colors)+btn('Analyser le deck','analyse','','primary full')+'<small>Synergies, pièges, forces, faiblesses et plan de jeu, d’après la liste que tu as validée.</small>')
 const note=b.wait?'<p class="focus">DeepSeek relit tes cartes, compte environ une minute. Voici déjà l’analyse calculée.</p>':b.problem?'<p class="focus">'+esc(b.problem)+' L’analyse ci-dessous est calculée par Lumen.</p>'+btn('Réessayer','analyse','','ghost'):''
 return pane(cap('Brief du deck '+b.colors)+note+guideHtml(b.guide)+'<small>'+(b.deep?'Écrit par DeepSeek d’après le texte de tes cartes, puis contrôlé par Lumen. Une erreur reste possible.':'Calculé par Lumen.')+'</small>','brief')
}
function reviewHtml(g){
 const r=g.review,point=(x,k)=>`<div class="react ${k}">${x.when?'<b>'+esc(x.when)+'</b>'+(x.visible===false?' <small>visible seulement après coup</small>':''):''}${pre(x.text)}</div>`
 return (r.cause?`<h2>${esc(r.cause)}</h2>`:'')+pre(r.summary)+(r.good.length?'<h3 class="mint">Bien joué</h3>'+r.good.map(x=>point(x,'haut')).join(''):'')+
 (r.review.length?'<h3 class="rose">À revoir</h3>'+r.review.map(x=>point(x,'pari')).join(''):r.clear?'<h3 class="mint">À revoir</h3>'+pre('Rien de net. Tes choix se tenaient avec ce que tu savais.'):'')+
 (r.opponent?'<h3>En face</h3>'+pre(r.opponent):'')+(r.luck?'<h3>Pioche et mana</h3>'+pre(r.luck):'')+(r.keep?'<h3 class="gold">À retenir</h3>'+pre(r.keep):'')
}
function gameHtml(g){
 if(!g)return ''
 const head=line(cap('Dernière partie · '+outcome(g.result)),btn('Revoir ↗','analysis','game/'+g.id,'ghost'))
 if(!g.asked)return pane(head+btn('Bilan de la partie','gameReview',g.id,'primary full')+'<small>Ce que tu as bien fait, ce qui est à revoir s’il y en a, et la part de l’adversaire ou de la pioche.</small>')
 return pane(head+sheetHtml(g),'brief')
}
function sheetHtml(g){
 const note=g.wait?'<p class="focus">DeepSeek relit la partie, compte environ une minute. Voici déjà les faits.</p>':g.problem?'<p class="focus">'+esc(g.problem)+' Voici les faits relevés par Lumen.</p>'+(g.retry?btn('Réessayer','gameReview',g.id,'ghost'):''):''
 return note+reviewHtml(g)+'<small>'+(g.deep?'Écrit par DeepSeek d’après le relevé de la partie, puis contrôlé par Lumen. Une erreur reste possible.':'Calculé par Lumen.')+'</small>'+(g.deep?'<div>'+btn('Refaire le bilan','gameReview',g.id,'ghost')+'</div>':'')
}
function reviewBox(g){return cap('Bilan de la partie')+(g.asked?sheetHtml(g):btn('Bilan de la partie','gameReview',g.id,'primary full'))}
async function followReview(id){
 // Page d’analyse : on attend le texte de DeepSeek tant que cette partie est affichée.
 while(view==='game'&&selected?.id===id&&$('#gameReview')){
  const g=await api('revue',{id})
  if(!$('#gameReview')||selected?.id!==id)return
  $('#gameReview').innerHTML=reviewBox(g)
  if(!g.wait)return
  await new Promise(r=>setTimeout(r,2500))
 }
}
function trimHtml(v){
 if(!v.cards)return ''
 const groups=KINDS.map(([k,t])=>[t,v.cards.filter(c=>c.kind===k),k]).filter(([,a])=>a.length),out=v.cards.filter(c=>['couleur','faible'].includes(c.kind)).length
 return pane(cap('Ton deck en '+v.colors)+`<h2>${v.spells} sorts, ${v.lands} terrains</h2>`+(v.mox?`<small>${v.mox>1?v.mox+' Mox de tes couleurs comptent chacun':'Un Mox de tes couleurs compte'} comme un terrain</small>`:'')+`<small>${v.creatures} créatures · ${v.early} à deux manas ou moins · ${v.answers} réponses</small>`+curveHtml(v.curve)+(v.missing?`<div class="focus">Il te manque ${v.missing} sort${v.missing>1?'s':''} dans ces couleurs. Garde les meilleures cartes d’une troisième couleur.</div>`:''))+
 pane(cap('À retirer · '+out)+groups.map(([t,a,k])=>`<details class="cut ${k}" ${k==='faible'||k==='limite'?'open':''}><summary>${esc(t)} · ${a.length}</summary><div class="deck">${a.map(c=>`<button class="card" data-a="card" data-v="${c.id}">${esc(c.en)}<small>${esc(c.why)}</small></button>`).join('')}</div></details>`).join('')+'<small>Les mêmes repères s’affichent sur la liste d’Arena pendant la construction.</small>')
}
function bilanHtml(d){
 const v=d.bilan,ai=d.overlay?.ai
 const from=v.wait?'DeepSeek prépare le récit de ton draft…':v.story?'Récit écrit par DeepSeek · le reste est calculé par Lumen':v.status==='indisponible'?v.problem||'DeepSeek est indisponible':''
 return pane(line(cap('Bilan du draft'),v.id?btn('Revoir les choix ↗','analysis','draft/'+v.id,'ghost'):'')+(v.story?'<div class="react bilan">'+pre(v.story)+'</div>':'')+pre(v.text||'')+(from?'<small>'+esc(from)+'</small>':'')+
 `<details class="voice"><summary>Réglages du récit</summary><div class="chips">${[['oui','DeepSeek'],['non','Sans IA']].map(([k,t])=>btn(t,'writer',k,(k==='oui')===!!ai?'active':'')).join('')}</div><small>${ai?'À la fin du draft, DeepSeek reçoit tes cartes, tes choix et les notes, par DraftMaster. Rien à installer.':'Bilan calculé par Lumen, sans IA.'}</small></details>`)+(d.building||!d.brief?.ready?trimHtml(v):'')+
 (v.moments?.length?pane(cap('Moments à revoir')+v.moments.map(m=>`<div class="react ${m.kind}"><b>${esc(m.title)}</b> <small>${esc(m.at)}</small>${pre(m.text)}</div>`).join('')):'')
}
function sidebar(d){
 if(d.bilan)return '<div class="stack">'+briefHtml(d)+bilanHtml(d)+'</div>'
 if(d.mode==='idle')return `<div class="stack">${gameHtml(d.game)}${briefHtml(d)}<div class="hero">${cap('En direct')}<h1>${esc(d.title)}</h1><p>Je suis là pour ton draft, tes parties de cube et ton Azorius Auras.</p></div>
 ${pane(line('<b>Azorius Auras</b>',btn('Ladder ↗','analysis','ladder','ghost'))+line('<span class="gold">'+esc(d.rank)+'</span>','<small>'+esc(d.record)+'</small>')+'<hr>'+cap('À travailler')+pre(d.tip))}
 ${d.recent?.length?pane(line(cap('Reprendre l’analyse'),btn('Sessions ↗','analysis','sessions','ghost'))+d.recent.map(r=>line('<span>'+esc(event(r))+'<small>'+day(r)+'</small></span>',btn(outcome(r.result)+' ↗','analysis',r.kind+'/'+r.id,r.result==='V'?'ghost V':r.result==='D'?'ghost D':'ghost'))).join(''),'recent'):''}</div>`
 if(d.mode==='match'){
 let h=d.hint
  const b=d.brief?.ready?d.brief:null
  const now=(b?.now||[]).map(x=>`<div class="react ${x.kind==='traps'?'pari':'haut'}"><b>${x.kind==='traps'?'Piège':'Synergie'}</b>${pre(x.text)}</div>`).join('')
 return pane(cap(d.title)+(h?'<h2>'+esc(h.focus)+'</h2>'+pre(h.tip)+'<details class="risks"><summary class="mint">'+esc(h.label)+' · Détails</summary>'+pre(h.evidence)+'<small>'+esc(h.detail)+'</small><div class="focus pre">'+esc(h.watch)+'</div></details>':pre(d.tip))+now+(b?`<details class="plan"><summary>Brief du deck</summary>${guideHtml(b.guide)}</details>`:'')+`<details class="hand"><summary>Ta main · ${d.hand.length}</summary>${cards(d.hand)}</details>`)
 }
 // Pendant les choix, tout est sur les cartes et dans le bandeau : le panneau garde seulement le plan et le pool.
 return pane(line(cap(d.title),overlayHtml(d))+(tableHtml({plan:d.plan})||'<small>Ton plan apparaîtra ici dès qu’il se dessine.</small>')+`<details class="pool"><summary>Mon pool · ${d.pool.length}</summary>${cards(d.pool)}</details><details class="ranking"><summary>Classement détaillé</summary><div class="tiles">${rowsHtml(d)}</div></details>`)
}
function paint(){
 const open=['.notes','.voice','.pool','.ranking','.risks','.hand','.plan'].filter(c=>$('#live '+c)?.open)
 $('#live').innerHTML=sidebar(lastData);open.forEach(c=>{if($('#live '+c))$('#live '+c).open=true});names()
}
function postCoach(text){
 const box=$('.messages')
 if(!box||!text)return
 const bubble=document.createElement('div')
 bubble.className='bubble'
 bubble.textContent='Codex · '+text
 box.append(bubble)
 box.scrollTop=box.scrollHeight
}
let lastCoach=0
function coachFeed(d){
 if(!d.coachNotes && d.mode==='match'){
  fetch('/studio.js').then(r=>r.text()).then(s=>{
   const line=s.split('\n').find(x=>x.startsWith('//direct:'))
   if(line && session==='match'){
    const n=JSON.parse(line.slice(9))
    if(n.at>lastCoach && Date.now()-n.at<120000){postCoach(n.text);lastCoach=n.at}
   }
  }).catch(()=>{})
 }
 for(const note of d.coachNotes||[]){
  if(note.id<=lastCoach)continue
  postCoach(note.text)
  lastCoach=note.id
 }
}
let beat=null,pressed=false
// Un clic se perdrait si le panneau était redessiné entre l’appui et le relâchement.
for(const [name,down] of [['pointerdown',true],['pointerup',false],['pointercancel',false]])document.addEventListener(name,()=>{pressed=down},true)
document.addEventListener('pointermove',e=>{if(!e.buttons)pressed=false},true)
window.addEventListener('blur',()=>{pressed=false})
async function refreshLive(){
 let pause=40
 try{
 // La réponse arrive dès que quelque chose change, ou au bout d’une seconde.
 let d=await api('live',beat===null?{}:{seen:beat})
 beat=d.beat;delete d.beat
 if(session!==d.mode||d.gameKey!==lastData?.gameKey){
  lastCoach=0
  root.classList.remove('largeChat')
  session=d.mode;resetChat()
  if(d.mode==='locked')root.innerHTML=lockedHtml(d.message)
  else{
  root.innerHTML=line(brand,btn('Analyse ↗','window','analysis','primary'))+'<div id="live"></div>'+chat(d.cube?['Je garde ou pas ?','Quelles réponses anticiper ?']:d.mode==='match'?['Protection ?','Quelles réponses anticiper ?']:d.mode==='draft'?['Pourquoi ce premier choix ?','Compare les deux premiers choix.','GIH ?']:['Mon style','Ma progression','Mes erreurs'])+line('<small id="status"></small>',btn('Quitter','window','exit','ghost'))
  if(d.mode==='idle')$('.messages').innerHTML='<div class="bubble">On se fixe un objectif pour cette session ? Choisis un raccourci ou lance une partie. Je suivrai tes cartes ici.</div>'
  }
 }
 if(d.mode!=='locked'){
 $('#status').textContent=d.warning||'●  Journal Arena détecté'
 const sig=JSON.stringify(d)
 if(liveState!==sig&&!pressed){liveState=sig;lastData=d;paint()}
 coachFeed(d)
 }else lastData=d
 }catch{pause=350;beat=null;if($('#status'))$('#status').textContent='Connexion interrompue';else root.textContent='Connexion à Lumen…'}
 setTimeout(refreshLive,pause)
}
function sessionsPage(id){
 const list=db.sessions||[]
 if(!list.length)return page('<h1>Sessions</h1>'+pane('Le bilan apparaîtra après ta première partie archivée.'))
 const byId=new Map(games.map(g=>[g.id,g]))
 const s=list.find(q=>q.ids.includes(id))||list[0], matches=s.ids.map(k=>byId.get(k))
 const options=list.map(q=>{
  const first=byId.get(q.ids[0])
  return [first.id,day(first)+' · '+(q.auras?'Azorius Auras · ':'')+event(first)+' · '+q.ids.length+(q.ids.length>1?' parties':' partie')]
 })
 const metrics=s.metrics.map((m,i)=>{
  const old=s.previous?.[i]
  return metric(m.label,m.total?m.count+' / '+m.total:'—',m.detail+(old?.total?' Série précédente du même format : '+old.count+' / '+old.total+'.':''))
 }).join('')
 const moments=s.examples.map(x=>btn('Tour '+x.turn+' · '+x.question,'go','game/'+x.game+'/'+x.turn+'/'+x.index,'moment-link')).join('')
 page(line('<h1>Bilan de session</h1>','<select id="sessionPicker" aria-label="Session">'+opts(options,s.ids[0])+'</select>')+
 '<div class="hero">'+cap(record(matches)+' · '+s.exercises+' décisions reconstituées')+'<h2>'+esc(s.title)+'</h2>'+pre(s.goal)+
 (s.exercises?btn('Rejouer les décisions de la session','train',s.ids.join(','),'primary'):'')+'</div>'+
 '<div class="stats">'+metrics+'</div><div class="grid"><div class="stack">'+
 twinPanel(s)+pane('<h2>Ton style sur cette série</h2>'+s.observations.map(pre).join('')+'<small>Ces observations dépendent de ton deck et des situations rencontrées. Une action fréquente ne suffit pas à identifier une erreur.</small>')+
 (moments?pane('<h2>Moments à revoir</h2><div class="stack">'+moments+'</div>'):'')+'</div>'+
 pane('<h2>Les parties</h2>'+matches.slice().reverse().map(tile).join('')+'<hr><small>Nouvelle session après une heure entre deux fins de partie, un changement de file ou un passage vers ou depuis Azorius Auras. Les données manquantes sont exclues des ratios.</small>')+'</div>')
}
const connectHtml=()=>pre('1. Sur le site DraftMaster, connecte-toi avec ton e-mail, puis ouvre Mes matchs.\n2. Dans Mon compte, clique sur Connecter Lumen et copie le lien affiché.\n3. Colle-le ici. Il est valable dix minutes.')+
 '<div class="stack"><input id="cloudLink" aria-label="Lien de connexion" placeholder="https://…#ABCD-EFGH" autocomplete="off">'+btn('Connecter','link','','primary')+'<div id="cloudError" class="rose" role="alert"></div></div>'
// Sans compte, Lumen ne montre que ceci, dans ses deux fenêtres.
function lockedHtml(message){
 return `<div class="${direct?'stack':'page'}">${line(brand,btn('Quitter','window','exit','ghost'))}<h1>Connecte ton compte</h1>${message?'<div class="focus">'+esc(message)+'</div>':''}${pane(connectHtml())}<small>Tes parties déjà enregistrées restent sur ce PC.</small></div>`
}
async function account(){
 const s=await api('cloud')
 page('<h1>Mon compte DraftMaster</h1><div class="grid">'+pane(
  '<h2>Connecté · '+esc(s.player)+'</h2>'+pre(s.sent+' parties et drafts envoyés.'+(s.busy?' Envoi en cours…':''))+(s.message?'<div class="focus">'+esc(s.message)+'</div>':'')+
  '<div class="row wrap"><a class="mint" target="_blank" rel="noopener" href="'+esc(s.url)+'/matchs">Voir mes matchs ↗</a>'+btn('Déconnecter ce PC','unlink')+'</div>')+
 pane(cap('Ce qui est envoyé')+pre('Une fois connecté, Lumen envoie tes parties terminées, tes drafts, tes replays et tes bilans sur ton compte. Toi seul les vois, sauf si tu actives le partage sur le site.\n\nLe pseudo adverse, tes identifiants Arena et les archives brutes ne sont pas dans ces envois.\n\nÀ la fin d’un draft, DeepSeek reçoit le dossier du draft pour en écrire le récit. « Analyser le deck » lui envoie ta liste, « Bilan de la partie » le relevé des tours.\n\nQuand tu cliques sur Envoyer, il reçoit ta question et la situation connue. En partie et en draft, il reçoit aussi une capture de la fenêtre Arena, où les pseudos sont visibles. DraftMaster ne la conserve pas. Chaque échange est noté sur ce PC, dans Lumen-MTGA\\echanges.'))+'</div>')
}
document.addEventListener('change',e=>{if(e.target.id==='sessionPicker')location.hash='sessions/'+e.target.value})
async function route(){
 const link=await api('cloud')
 if(link.locked){view='locked';root.innerHTML=lockedHtml(link.message);return}
 let [v,id,no,index]=(location.hash.slice(1)||'home').split('/')
 view=v;resetChat();window.scrollTo(0,0);await load();selected=db.rows.find(r=>r.id===id)
 if(view==='game'&&selected)replay(selected,await api('game',{id}),no,index)
 else if(view==='sessions')sessionsPage(id)
 else if(view==='draft'&&selected)await pick(0)
 else if(['games','drafts'].includes(view))library()
 else if(view==='ladder')ladderPage()
 else if(view==='train')trainMenu()
 else if(view==='notes')notes()
 else if(view==='account')await account()
 else home()
}
document.addEventListener('submit',e=>{e.preventDefault();let input=e.target.querySelector('input');if(!pending&&input.value.trim()){ask(input.value,true);input.value=''}})
document.addEventListener('change',e=>{const t=e.target;if(t.id==='format')library(t.value);if(t.id==='matchup')ladderPage(t.value);if(t.id==='pick')pick(+t.value);if(t.id==='frame'){frame=+t.value;replayFrame()}})
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a]');if(!b)return
 const {a,v}=b.dataset
 try{
 if(a==='go'){if(location.hash==='#'+v)route();else location.hash=v}
 if(a==='window')await api('window',{action:v})
 if(a==='analysis'){new BroadcastChannel('lumen').postMessage(v);await api('window',{action:'analysis'})}
 if(a==='close')$('#modal').close()
 if(a==='build'){
  const lists=await api('build',{id:v})
  $('#modal').innerHTML=line(cap('Propositions · 40 cartes'),btn('Fermer','close'))+pre('Estimation par courbe et couleurs. Vérifie les synergies, les terrains engagés et les sources conditionnelles.')+
   (lists?lists.map((l,i)=>'<hr><h2>'+esc(l.style+' · '+l.colors)+'</h2>'+pre(l.spells+' sorts · '+(40-l.spells)+' terrains · '+l.early+' créatures à 0–2\nSources estimées · '+Object.entries(l.sources).map(([k,v])=>k+' '+v).join(' · ')+'\nCourbe de 0 à 6+ · '+l.curve.join(' / '))+'<textarea id="list'+i+'" readonly rows="9">'+esc(l.text)+'</textarea>'+btn('Copier la liste','copy',i)+pre('Coupes dans les couleurs · '+l.cuts.join(', '))).join('')||pre('Pool insuffisant pour proposer une liste cohérente.'):pre('Le moteur de draft ne répond pas. Réessaie dans un instant.'))
  $('#modal').showModal()
 }
 if(a==='link'){
  b.disabled=true
  const s=await api('link',{link:$('#cloudLink').value}).finally(()=>{b.disabled=false})
  if(s.error)$('#cloudError').textContent=s.error
  else{installed.deepseek=true;toast('Lumen est connecté');if(!direct)await route()}
 }
 if(a==='unlink'){await api('unlink');installed.deepseek=false;await route()}
 if(a==='copy'){const box=$('#list'+v);box.select();await navigator.clipboard.writeText(box.value);b.textContent='Liste copiée'}
 if(a==='card')showCard(v)
 if(a==='analyse')await api('analyse')
 if(a==='gameReview'){await api('bilan',{id:v});if(!direct)await followReview(v)}
 if(a==='overlay')await api('overlay',v==='ask'?{ask:true}:v==='on'||v==='off'?{on:v==='on'}:{view:v})
 if(a==='expandChat'){
  const big=root.classList.toggle('largeChat')
  b.textContent=big?'Réduire ↙':'Agrandir ↗'
  b.setAttribute('aria-expanded',String(big))
  const box=$('.messages');box.scrollTop=box.scrollHeight
 }
 if(a==='ask')ask(v)
 if(a==='analyzeSituation'){
  const capture=assistant()==='codex'&&lastData?.arenaCapture===true
  ask('Que dois-je faire maintenant ? Va droit au but.',true,capture?'Analyse la situation · capture Arena':'Analyse la situation',capture)
 }
 if(a==='pick')pick(+v)
 if(a==='writer')await api('overlay',{ai:v==='oui'})
 if(a==='turn'){turn=+v;frame=0;replayFrame()}
 if(a==='step'){frame+=+v;if(frame<0){if(turn>0){turn--;frame=frames[turn].frames.length-1}else frame=0}if(frame>=frames[turn].frames.length){if(turn+1<frames.length){turn++;frame=0}else frame--}replayFrame()}
 if(a==='jump'){let all=frames.flatMap((t,i)=>t.choices.map(([j])=>[i,j]));if(!all.length)return toast('Aucune décision documentée.');[turn,frame]=all.find(([i,j])=>i>turn||i===turn&&j>frame)||all[0];replayFrame()}
 if(a==='save'){await api('note',{id:v,topic:$('#topic').value,note:$('#note').value});toast('Bilan enregistré');await load()}
 if(a==='tag'){let r=db.ladder.find(g=>g.id===v);$('#modal').innerHTML=line(cap('Matchup estimé'),btn('Fermer','close'))+pre(r.auto+' · '+r.evidence.join(', '))+pre('Sorts vus · '+r.spells.join(', '))+`<input id="tag" placeholder="Vide pour détection auto" value="${esc(r.manual?r.label:'')}">`+btn('Enregistrer','settag',v);$('#modal').showModal()}
 if(a==='settag'){await api('tag',{id:v,label:$('#tag').value});$('#modal').close();await route()}
 if(a==='habit'){let [kind,ids]=v.split('|');twinSession=ids.split(',')[0];series=await api('training',{games:ids.split(','),kind});pos=0;exercise()}
 if(['train','theme','twin'].includes(a)){twinSession=a==='twin'?v.split(',')[0]:'';series=await api('training',{kind:a==='theme'?v:'',games:a!=='theme'&&v?v.split(','):[],twin:a==='twin'});pos=0;exercise()}
 if(a==='choose'){choice=v;document.querySelectorAll('[data-a=choose]').forEach(x=>x.classList.toggle('active',x===b));$('[data-a=answer]').disabled=false}
 if(a==='answer'&&choice&&!answered){answered=true;let r;try{r=await api('answer',{uid:series[pos].uid,key:choice,note:$('#reason').value})}catch(err){answered=false;throw err}$('#choices').innerHTML=twinReview(r.twin)+pre(r.text)+btn('☆ À revoir','review',r.id)+btn('Suivant →','next','','primary')+btn('Revoir la partie','go','game/'+r.game+'/'+r.turn+'/'+r.index)}
 if(a==='review'){let flag=b.classList.toggle('active');await api('review',{id:+v,flag});b.textContent=flag?'★ À revoir':'☆ À revoir'}
 if(a==='next'){pos++;if(pos===series.length)await load();exercise()}
 }catch{toast('Action indisponible. Réessaie dans un instant.')}
})
if(direct)refreshLive()
else{
 const channel=new BroadcastChannel('lumen')
 channel.onmessage=e=>{location.hash=e.data}
 window.onhashchange=route
 route()
 setInterval(async()=>{if(view==='locked'){if(!(await api('cloud')).locked)route()}
 else if(['home','games','drafts','ladder'].includes(view)&&db&&document.visibilityState==='visible'&&!$('#modal').open&&!$('#choices')&&db.version!==await api('version'))route()},4000)
}

//direct:{"at": 1798308069778, "text": "Tu as encore une ligne maintenant : engage Birds of Paradise pour produire 1 mana, puis \u00e9quipe Skullclamp SUR Birds. Il meurt et tu pioches deux cartes. Garde Nuisance pour piloter le Copter au prochain tour."}
