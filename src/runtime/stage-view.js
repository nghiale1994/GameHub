// One screen for a whole game: turn strip on top, shared counters, the board, the other
// players, and one bar at the bottom for whatever the viewer can do now. It only draws the
// view model and calls back; every rule and every offer stays with the authority.
const array=x=>Array.isArray(x)?x:[];
// A phone lying on its side keeps the older layout, which was made for it.
const FLAT='(orientation:landscape) and (max-device-width:500px),(orientation:landscape) and (max-device-height:500px)';
const glyphs={help:'?',menu:'☰'};

// Line pictures for the rows of the menu, drawn in the colour of the text.
const icons={help:'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M9.3 9.4a2.8 2.8 0 1 1 4.3 2.4c-1 .6-1.6 1.1-1.6 2.3M12 17v.1',history:'M4 5v4.5h4.5M4.3 9.5A8.3 8.3 0 1 1 3.8 13M12 8v4.5l3 2',
  music:'M9 18V5l10-2v13M9 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 0 1 5 0M19 16a2.5 2.5 0 1 1-5 0a2.5 2.5 0 0 1 5 0',effects:'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4M12 5V3',
  loud:'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',quiet:'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  people:'M9 11.5a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 5a3.5 3.5 0 0 1 0 6.5M18 14.3a6.5 6.5 0 0 1 3.5 5.7',solo:'M12 11.5a3.7 3.7 0 1 0 0-7.4a3.7 3.7 0 0 0 0 7.4M5 20.5a7 7 0 0 1 14 0',
  screen:'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',games:'M14 4h5v16h-5M4 12h10M8 8l-4 4l4 4'};
export function menuIcon(id){
  const box=document.createElement('span');box.className='gh-menu-icon';box.dataset.icon=id;box.setAttribute('aria-hidden','true');if(!icons[id]||typeof document.createElementNS!=='function')return box;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');path.setAttribute('d',icons[id]);svg.append(path);box.append(svg);return box;
}
export function createStage({el,button,addImage,metric,appendRuns,withTerms,api}){
  const query=typeof matchMedia==='function'?matchMedia(FLAT):null;
  const node=el('div','','gh-stage'),ribbon=el('div','','gh-ribbon'),round=el('strong','','gh-ribbon-round'),strip=el('div','','gh-ribbon-strip'),tools=el('div','','gh-ribbon-tools');
  const counters=el('div','','gh-stage-counters'),board=el('div','','gh-stage-board'),side=el('div','','gh-stage-side'),dock=el('section','','gh-dock');
  const say=el('div','','gh-dock-say'),me=el('div','','gh-dock-me'),mid=el('div','','gh-dock-mid'),commit=el('div','','gh-dock-commit'),watchBar=el('div','','gh-watch'),flip=el('div','','gh-flip');
  const mates=el('div','','gh-mates'),drawer=el('aside','','gh-drawer'),panel=el('div','','gh-drawer-panel');drawer.setAttribute('aria-label','Thẻ phe');panel.append(el('strong','Thẻ phe','gh-drawer-title'));
  strip.setAttribute('role','group');strip.setAttribute('aria-label','Thứ tự lượt, kéo ngang để xem tiếp');dock.setAttribute('aria-label','Việc của bạn');watchBar.hidden=true;flip.hidden=true;
  const toolButton=(id,label,run)=>{const b=button(glyphs[id],'stage-'+id,run);b.title=label;b.setAttribute('aria-label',label);return b;};
  tools.append(toolButton('help','Hướng dẫn',()=>api.openHelp()),...(api.soundButton?[api.soundButton()]:[]),toolButton('menu','Menu',()=>api.openMenu()));
  const narrowMenu=toolButton('menu','Menu',()=>api.openMenu());narrowMenu.classList.add('gh-ribbon-menu');
  // A dot on the menu button says that somebody in the room lost the connection; the menu says who.
  const menuButtons=[narrowMenu,...tools.children].filter(b=>b.dataset.action==='stage-menu');
  const drawMenu=away=>{for(const b of menuButtons){if(away)b.dataset.alert='away';else delete b.dataset.alert;b.title='Menu';b.setAttribute('aria-label',away?'Menu. '+away:'Menu');}};
  ribbon.append(narrowMenu,round,strip,tools);dock.append(say,me,mid,commit,watchBar);node.append(ribbon,counters,board,drawer,side,dock,flip);
  let wide=true,short=false,drawerOpen=false,stepKey='',flipKey=null,flipOpen=false,note=null,noteKey='',goalList=null,pin=null;

  const allowed=()=>query!==null&&!query.matches;
  // Wide screens get columns beside the board. On a tall one the board takes the full width.
  function size(){
    if(typeof window==='undefined')return;const w=window.innerWidth,h=window.innerHeight;wide=w>=900&&w>h;
    node.classList.toggle('gh-stage-wide',wide);node.classList.toggle('gh-stage-tall',!wide);
    const was=short;short=!wide&&h-Math.min(w,600)*.9073-136<332;node.classList.toggle('gh-stage-short',short);placeMates();if(was!==short)placeGoals();fade();
  }
  // A low phone has one strip for the goals and the counts, which saves a line for the board.
  function placeGoals(){if(!goalList)return;const rest=[...counters.children].filter(n=>n!==goalList);side.replaceChildren(...(short?[]:[goalList]),...(mates.parentNode===side?[mates]:[]));counters.replaceChildren(...(short?[goalList]:[]),...rest);}
  function placeMates(){const home=wide?side:panel;if(mates.parentNode!==home)home.append(mates);}
  function fade(){if(!strip.scrollWidth)return;strip.classList.toggle('gh-more-left',strip.scrollLeft>4);strip.classList.toggle('gh-more-right',strip.scrollLeft+strip.clientWidth<strip.scrollWidth-4);}
  strip.addEventListener('scroll',fade,{passive:true});
  strip.addEventListener('wheel',e=>{if(strip.scrollWidth<=strip.clientWidth||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;e.preventDefault();strip.scrollLeft+=e.deltaY;},{passive:false});
  const reveal=target=>{if(!target?.getBoundingClientRect)return;const a=target.getBoundingClientRect(),b=strip.getBoundingClientRect();if(a.left<b.left+30)strip.scrollLeft+=a.left-b.left-46;else if(a.right>b.right-30)strip.scrollLeft+=a.right-b.right+46;};

  function drawRibbon(track,roundLabel,watch,away){
    round.textContent=roundLabel;const left=strip.scrollLeft;
    const nodes=track.map((s,i)=>{
      const who=s.actorId??(s.kind==='machine'?'machine':null),b=who?button('','track-'+i,()=>api.watch(who)):el('span');b.classList.add('gh-step');b.dataset.kind=s.kind;b.dataset.state=s.state;
      if(s.color)b.dataset.factionColor=s.color;if(who&&watch===who)b.classList.add('gh-watched');addImage(b,s.assetId,'gh-step-art');b.append(el('span',s.label,'gh-step-name'));const gone=away.has(s.actorId);if(gone)b.dataset.away='true';b.title=s.label+(gone?', mất kết nối':'');b.setAttribute('aria-label',b.title+(s.state==='now'?', đang diễn ra':s.state==='done'?', đã xong':''));return b;
    });
    strip.replaceChildren(...nodes.flatMap((n,i)=>i?[el('i','','gh-step-link'),n]:[n]));strip.scrollLeft=left;
    const now=track.findIndex(s=>s.state==='now'),key=roundLabel+':'+now;
    if(key!==stepKey){stepKey=key;const n=nodes[now];if(n?.getBoundingClientRect)strip.scrollLeft+=n.getBoundingClientRect().left-strip.getBoundingClientRect().left-46;}
    if(watch)reveal(nodes.find(n=>n.classList.contains('gh-watched')));fade();
  }
  function drawCounters(rows,library){
    const row=m=>{const b=button('','counter-'+m.id,()=>api.openInfo(m.zone));metric(b,m);b.append(el('span',m.caption??m.label,'gh-counter-name'));b.setAttribute('aria-label','Xem chú thích: '+m.label);return b;};
    counters.replaceChildren(...rows.map(row));
    if(library){const b=button('','stage-machine',()=>api.openMachine());b.classList.add('gh-counter-deck');addImage(b,'pile-deck','gh-metric-art');b.append(el('span',library));counters.append(b);}
  }
  const hearts=p=>{const hp=array(p.metrics).find(m=>m.id==='hp');if(!hp)return null;const box=el('span','','gh-pips');if(hp.alert)box.dataset.alert=hp.alert;box.setAttribute('role','img');box.setAttribute('aria-label','Sinh lực '+hp.value+'/'+hp.max);for(let i=0;i<hp.max;i++){const one=el('span','','gh-pip');if(i>=hp.value)one.dataset.off='true';addImage(one,hp.assetId??'hud-hp','');box.append(one);}return box;};
  const figures=p=>{const box=el('span','','gh-figures');for(const id of ['support','camp','breach']){const m=array(p.metrics).find(x=>x.id===id);if(m)metric(box,m);}return box;};
  const points=p=>{const ap=p.ap;if(!Number.isSafeInteger(ap?.left))return null;const box=el('span','','gh-pips gh-pips-ap');if(ap.left===0)box.dataset.alert='danger';box.setAttribute('role','img');box.setAttribute('aria-label','Còn '+ap.left+' điểm hành động');for(let i=0;i<Math.max(ap.left,ap.total);i++){const one=el('span','','gh-pip');if(i>=ap.left)one.dataset.off='true';addImage(one,'hud-ap','');box.append(one);}return box;};
  const skill=f=>appendRuns(el('p'),[{text:f.abilityLabel??'',tone:'name'},...(f.abilityType?[{text:' ('},{text:f.abilityType==='reveal'?'Kỹ năng khi lật':'Kỹ năng duy trì',conceptId:f.abilityTypeConcept},{text:')'}]:[]),{text:': '},...withTerms(f.abilityRuns??f.abilityDescription)]);
  // The Defender in play as in the own bar: picture, flag of the faction, ground it lives on.
  const cardArt=(face,p)=>{const c=p.revealedCard;addImage(face,c?.assetId??p.assetId,'gh-me-art');if(!c)return;face.classList.add('gh-me-card');addImage(face,c.flagAssetId??p.flagAssetId,'gh-card-flag');if(c.habitatAssetId){const h=el('span','','gh-me-habitat');addImage(h,c.habitatAssetId,'');face.append(h);}};
  const fighting=(p,withName=true)=>{const box=el('span','','gh-fighter'),c=p.revealedCard;if(!c?.cardFace){box.append(el('span',p.detail??'Chưa có Thủ vệ'));return box;}if(withName)box.append(el('span',c.shortLabel??c.label));addImage(box,c.habitatAssetId,'gh-icon');addImage(box,'hud-ap','gh-icon');box.append(el('span',String(c.apLeft??c.cardFace.ap)));return box;};
  // Another player's things are only looked at; the viewer's own are used from here.
  function belongings(p,own,tray){
    const box=el('span','','gh-belongings');
    for(const i of array(p.items)){
      const uses=own?tray?.items.find(x=>x.id===i.id)?.uses??[]:[],open=tray?.openItem===i.id,usable=uses.some(u=>u.enabled),b=own?button('','item-'+i.id,()=>usable?api.openItem(open?null:i.id):api.openInfo('items:'+p.id)):el('span');
      b.classList.add('gh-item');b.dataset.item=i.id;b.dataset.available=String(i.available===true);if(usable)b.classList.add('gh-usable');if(own)b.setAttribute('aria-pressed',String(open===true));
      b.title=(i.label??'')+(i.available?'':' · Chưa có');b.setAttribute('aria-label',(i.label??'')+(usable?', dùng được ngay':i.available?', đang có':', chưa có'));addImage(b,i.assetId,'gh-metric-art');box.append(b);
    }
    return box;
  }
  function drawSide(goals,others,watch,roundLabel){
    const list=el('div','','gh-goals');list.append(el('strong',roundLabel,'gh-goals-round'),el('strong','Mục tiêu','gh-goals-title'));
    for(const g of goals){const line=button('','goal-'+g.id,()=>api.openRule(g.conceptId));line.classList.add('gh-goal-line');line.dataset.state=g.state;line.append(el('span',g.label+(g.max?' '+g.value+'/'+g.max:'')));if(g.max){const bar=el('span','','gh-goal-bar'),fill=el('span');fill.style.setProperty('width',Math.round(g.value/g.max*100)+'%');bar.append(fill);line.append(bar);}list.append(line);}
    goalList=list;placeGoals();mates.replaceChildren(...others.map(p=>mate(p,watch)));mates.dataset.count=String(others.length);
    drawDrawer(others);placeMates();
  }
  // One faction card. Each part opens its own thing: the face finds that leader on the board,
  // the Defender opens the cards, the figures and the items open their explanation.
  function mate(p,watch){
    const card=el('div','','gh-mate'),part=(action,cls,label,run,...nodes)=>{const b=button('',action+p.id,run);b.classList.add('gh-mate-part');b.classList.add(cls);b.setAttribute('aria-label',label+' '+p.name);b.append(...nodes);return b;};
    card.dataset.actor=p.id;if(p.factionColor)card.dataset.factionColor=p.factionColor;if(p.active)card.classList.add('gh-active');if(watch===p.id)card.classList.add('gh-watched');
    const find=()=>{drawerOpen=false;api.watch(p.id);},face=part('mate-','gh-mate-find','Tìm trên bàn cờ:',find);addImage(face,p.assetId,'gh-mate-face');
    const name=part('mate-name-','gh-mate-name','Tìm trên bàn cờ:',find,el('strong',p.name));if(p.offline)name.append(el('span','Mất kết nối','gh-seat-offline'));
    const hp=hearts(p),line=p.finished?el('span','Đã vào Lõi','gh-fighter'):fighting(p);
    card.append(face,name,...(p.library?[part('mate-cards-','gh-mate-fighter','Xem bài của',()=>api.openCards(p.id),line)]:[line]),
      part('mate-metrics-','gh-mate-figures','Xem chỉ số của',()=>api.openInfo('metrics:'+p.id),...(hp?[hp]:[]),figures(p)),
      part('mate-items-','gh-mate-items','Xem vật phẩm của',()=>api.openInfo('items:'+p.id),belongings(p,false)));return card;
  }
  // On a tall screen the faction cards wait behind one tab at the right edge of the board.
  function drawDrawer(others){
    drawer.hidden=!others.length;if(!others.length)drawerOpen=false;drawer.dataset.open=String(drawerOpen);panel.hidden=!drawerOpen;
    const tab=button('','stage-mates',()=>{drawerOpen=!drawerOpen;api.redraw();});tab.classList.add('gh-drawer-tab');tab.setAttribute('aria-expanded',String(drawerOpen));const gone=others.filter(p=>p.offline).map(p=>p.name);tab.setAttribute('aria-label',(drawerOpen?'Đóng thẻ phe':'Mở thẻ phe')+(gone.length?'. '+gone.join(', ')+' mất kết nối':''));
    const faces=el('span','','gh-drawer-faces');for(const p of others){const f=el('span','','gh-drawer-face');if(p.factionColor)f.dataset.factionColor=p.factionColor;if(array(p.metrics).find(m=>m.id==='hp')?.alert)f.dataset.alert='danger';if(p.offline)f.dataset.away='true';addImage(f,p.assetId,'');faces.append(f);}
    tab.append(...(drawerOpen?[el('span','Đóng'),el('b','›')]:[el('b','‹'),faces]));drawer.replaceChildren(panel,tab);
  }
  function drawMe(p,tray,watchable){
    if(!p){me.replaceChildren();return;}
    const face=button('','stage-me',()=>{api.watch(p.id);api.ping(p.id);},!watchable);face.classList.add('gh-me-face');face.title='Chỉ ô của bạn trên bàn cờ';face.setAttribute('aria-label',face.title);
    if(p.factionColor)face.dataset.factionColor=p.factionColor;cardArt(face,p);
    const name=button(p.revealedCard?.shortLabel??p.revealedCard?.label??p.name,'stage-my-card',()=>api.openCards(p.id));name.classList.add('gh-me-name');
    const stats=button('','stage-my-metrics',()=>api.openInfo('metrics:'+p.id));stats.classList.add('gh-me-figures');stats.setAttribute('aria-label','Xem chỉ số của bạn');stats.append(figures(p));
    const pips=button('','stage-my-pips',()=>api.openInfo('metrics:'+p.id));pips.classList.add('gh-me-pips');pips.setAttribute('aria-label','Xem chỉ số của bạn');for(const x of [hearts(p),points(p)])if(x)pips.append(x);
    me.replaceChildren(face,name,stats,pips,belongings(p,true,tray),pile(p));
  }
  function pile(p){
    const tab=array(p.library?.tabs).find(t=>t.pileAssetId==='pile-hand')??p.library?.tabs?.[0],b=button('','stage-cards',()=>api.openCards(p.id),!p.library);b.classList.add('gh-cards-button');addImage(b,'pile-hand','gh-metric-art');b.append(el('span','Bài'));
    if(Number.isSafeInteger(tab?.count))b.append(el('b',String(tab.count)));b.setAttribute('aria-label','Xem bài của bạn');return b;
  }
  // The actions in one fixed order and always two rows of pictures: light is what can be done, dim
  // the rest. Only the pressed one opens its name, in the same height, so the board keeps its size
  // and no button changes its place. Pressing a dim one says what is missing.
  function drawTray(tray,choices){
    const key=tray?[tray.openItem,...tray.actions.map(a=>a.enabled)].join():'';if(key!==noteKey||tray?.selected){note=null;noteKey=key;}
    const out=[];
    if(tray){
      const item=tray.items.find(i=>i.id===tray.openItem),box=el('div','','gh-tray');
      if(item)box.dataset.mode='item';else if(tray.selected)box.dataset.mode='action';
      const tool=a=>{
        const on=tray.selected===a.kind,told=!a.enabled&&note?.kind===a.kind,why=()=>{const again=note?.kind===a.kind;if(!item&&tray.selected)api.cancel();note=again?null:{kind:a.kind,label:a.label,conceptId:a.concept,reason:a.reason};api.redraw();};
        // A picture alone never acts: the first press on an action that happens at once opens its name.
        const b=button('','act-'+a.kind,()=>{hold(b,a.kind);return !a.enabled?why():on&&!tray.armed?api.cancel():!item&&!on&&a.instant?api.arm(a.kind):api.choose(a.kind);},!tray.can);b.classList.add('gh-tool');if(!item&&(on||told))b.dataset.open='true';b.dataset.ready=String(a.enabled);b.setAttribute('aria-pressed',String(on));b.title=a.label;
        b.setAttribute('aria-label',a.label+(on?tray.armed?', bấm lần nữa để làm ngay':', đang chọn, bấm để thôi':a.enabled?'':', chưa làm được, bấm để xem lý do'));const art=el('span','','gh-tool-art');if(a.badge)art.dataset.badge=a.badge;addImage(art,a.assetId,'');b.append(art);if(item||on||told)b.append(el('span',a.label,'gh-tool-name'));if(on&&!tray.armed)b.append(el('span','×','gh-tool-off'));return b;
      };
      if(item){
        // The line above names the item. Each use keeps its name, and under it what comes next:
        // what changes, where to choose, or what is missing.
        const plain=x=>typeof x==='string'?x:array(x).map(r=>r.text??'').join('');
        box.append(...item.uses.map(u=>{const b=tool(u),name=[...b.children].find(n=>n.className==='gh-tool-name'),words=el('span','','gh-use-words'),line=u.enabled?u.note??(u.instant?'Làm ngay':'Chọn trên bàn'):plain(u.reason);b.replaceChildren(...[...b.children].map(n=>n===name?words:n));words.append(name);if(line)words.append(el('small',line));return b;}),button('Thôi dùng','item-close',()=>api.openItem(null)));
      }else{const half=Math.ceil(tray.actions.length/2);for(const part of [tray.actions.slice(0,half),tray.actions.slice(half)]){const row=el('div','','gh-tray-row');row.append(...part.map(tool));box.append(row);}}
      out.push(box);
      if(note)out.push(appendRuns(el('p','','gh-tray-note'),withTerms([{text:note.label,conceptId:note.conceptId},{text:': '},...(typeof note.reason==='string'?[{text:note.reason}]:array(note.reason))])));
    }
    if(choices)out.push(choices);return out;
  }
  // Opening one name folds another, which would slide the pressed button away from the finger that
  // is about to press it again. Its row moves the other way, as far as there is room.
  const centre=n=>{const r=n.getBoundingClientRect(),m=mid.getBoundingClientRect();return r.left+r.width/2-m.left-m.width/2;};
  function hold(b,kind){if(b.getBoundingClientRect&&pin?.kind!==kind)pin={kind,at:centre(b)};}
  function keepPlace(){
    const b=[...(mid.children[0]?.children??[])].flatMap(r=>[...(r.children??[])]).find(n=>n.dataset.open);if(!pin||!b?.getBoundingClientRect||b.dataset.action!=='act-'+pin.kind){pin=null;return;}
    const row=b.parentNode,tools=[...row.children],wide=tools.at(-1).getBoundingClientRect().right-tools[0].getBoundingClientRect().left,room=Math.max(0,(mid.clientWidth-wide)/2),by=Math.max(-room,Math.min(room,pin.at-centre(b)));
    if(Math.abs(by)>1)row.style.setProperty('transform','translateX('+Math.round(by)+'px)');
  }
  function drawCards(hand){
    const box=el('div','','gh-hand-row');const many=hand.cards.length>5;box.dataset.count=String(hand.cards.length);
    // A solo hand holds up to both factions' cards: from six on they stand in rows, because a narrower card breaks its name.
    if(many){box.dataset.many='';box.style.setProperty('--gh-hand-columns',String(Math.min(5,Math.ceil(hand.cards.length/2))));}
    for(const c of hand.cards){
      const f=c.cardFace??{},on=hand.draft===c.id,b=button('','pick-'+c.id,()=>hand.pick(c.id),!hand.can||!c.allowed);b.classList.add('gh-pick');b.setAttribute('aria-pressed',String(on));addImage(b,c.assetId,'gh-pick-art');addImage(b,c.flagAssetId,'gh-card-flag');const text=el('span','','gh-pick-text');
      const facts=el('span','','gh-fighter');addImage(facts,c.habitatAssetId,'gh-icon');facts.append(el('span',c.habitatLabel??'','gh-pick-habitat'));if(f.ap!==undefined){addImage(facts,'hud-ap','gh-icon');facts.append(el('span',String(f.ap)));}if(f.abilityAssetId)addImage(facts,f.abilityAssetId,'gh-icon');
      text.append(el('strong',c.shortLabel??c.label),facts,el('small',f.abilityLabel??'','gh-pick-skill'));b.append(text);box.append(b);
    }
    const chosen=hand.cards.find(c=>c.id===hand.draft),about=el('div','','gh-pick-about');
    if(chosen?.cardFace)about.append(skill(chosen.cardFace));
    else about.append(appendRuns(el('p'),withTerms(chosen?.description??'Bấm một lá để đọc kỹ năng.')));
    return [box,about];
  }
  function drawVote(vote){
    const box=el('div','','gh-vote');box.dataset.count=String(vote.options.length);
    for(const o of vote.options){const b=button('','vote-'+o.id,()=>vote.run(o.id),!vote.can||o.disabled);b.classList.add('gh-vote-card');b.setAttribute('aria-pressed',String(o.mine===true));addImage(b,o.assetId,'gh-mate-face');const text=el('span','','gh-vote-text');text.append(el('strong',o.label),el('small',o.detail??''));const marks=el('span','','gh-vote-marks');for(const v of o.voters)addImage(marks,v.assetId,'gh-vote-mark');marks.append(el('span',o.voters.length+'/'+vote.total));text.append(marks);b.append(text);box.append(b);}
    return [box];
  }
  // The Machine's own bar: its deck card by card, what is left and what has been drawn. A card
  // that is pressed shows on the board what it would do now. Between turns there is nothing to
  // show yet: a card that is left then opens its text.
  function drawPreview(p,mine){
    const card=p.cards.find(c=>c.id===p.card&&c.now),shown=card&&(p.flipped&&card.flip?card.flip:card.now),words=el('div','','gh-watch-words'),deck=el('div','','gh-deck'),row=el('div','','gh-watch-buttons');
    const line=appendRuns(el('span','','gh-preview-text'),withTerms(!card?'Bài Máy còn '+p.left+'/'+p.total+' lá, hết thì xáo lại. '+(p.reader?p.reader+' công khai lá sắp rút (viền vàng). ':'')+(p.cards.some(c=>c.now)?'Bấm một lá để xem trước trên bàn.':'Bấm một lá còn lại để đọc.'):(card.left?'':'Lá này đã rút. ')+(card.flip?(p.flipped?'Nếu đảo sang '+p.other:'Hướng '+p.direction)+': ':'')+shown.text));
    if(shown?.alert)line.dataset.alert='danger';line.setAttribute('role','status');words.append(line);deck.setAttribute('role','group');deck.setAttribute('aria-label','Bài Máy');
    for(const c of p.cards){
      const state=c.next?'Sắp rút':c.left?'Còn':'Đã rút',b=button('','preview-'+c.id,()=>c.now?api.preview(c.id):api.readCard(c.type),!c.now&&!c.left);b.classList.add('gh-deck-card');b.dataset.left=String(c.left);if(c.next)b.dataset.next='true';b.setAttribute('aria-pressed',String(c===card));b.setAttribute('aria-label',c.label+(c.hard?', lá khó':'')+', '+state);
      addImage(b,c.assetId,'gh-metric-art');if(c.hard)b.append(el('b','Khó','gh-deck-hard'));const name=el('span','','gh-deck-name');name.append(el('strong',c.label),el('small',state));b.append(name);deck.append(b);
    }
    const flipIt=button(p.flipped?'Về hướng nay':'Nếu đảo hướng','preview-flip',()=>api.flipPreview(),!card?.flip),cards=button('Bài Máy','watch-machine',()=>api.openMachine()),close=backButton(mine);flipIt.setAttribute('aria-pressed',String(!!p.flipped&&!!card?.flip));for(const b of mine?[flipIt,cards]:[flipIt,cards,close])b.classList.add('gh-quiet');
    row.append(flipIt,cards,close);watchBar.replaceChildren(words,deck,row);
  }
  // Whatever is being looked at, the line above it still says what the viewer has to do.
  const backButton=mine=>{const b=button(mine==='turn'?'Về lượt bạn':mine?'Về việc của bạn':'Đóng','watch-close',()=>api.watch(null));if(mine)b.classList.add('gh-watch-back');return b;};
  function drawWatch(watched,rows,machine,viewer,mine,preview){
    // The bar already shows the viewer's own things: looking at oneself only points at the board.
    const watch=watched===viewer?null:watched;
    watchBar.hidden=!watch;dock.classList.toggle('gh-dock-watching',!!watch);const planning=watch==='machine'&&!!preview;watchBar.classList.toggle('gh-previewing',planning);if(planning){drawPreview(preview,mine);return;}if(!watch){watchBar.replaceChildren();return;}
    const back=backButton(mine),buttons=el('div','','gh-watch-buttons'),words=el('div','','gh-watch-words');
    const open=(action,assetId,label,run)=>{const b=button('',action,run);addImage(b,assetId,'gh-metric-art');b.append(el('span',label));return b;};
    if(watch==='machine'){
      const face=el('span','','gh-watch-face');addImage(face,'mech','');const title=el('strong','Người máy');
      words.append(title,el('span',(machine?.direction?'Hướng '+machine.direction+'. ':'')+'Đang nhấp nháy: '+(machine?.furnace?'lò nung và hai động cơ.':'hai động cơ.')));buttons.append(open('watch-machine','pile-deck','Bài Máy',()=>api.openMachine()),back);watchBar.replaceChildren(face,words,buttons);return;
    }
    const p=rows.find(r=>r.id===watch);if(!p){watchBar.hidden=true;dock.classList.remove('gh-dock-watching');return;}
    const face=button('','watch-face',()=>api.ping(p.id));face.classList.add('gh-watch-face');face.title='Chỉ ô của '+p.name+' trên bàn cờ';face.setAttribute('aria-label',face.title);if(p.factionColor)face.dataset.factionColor=p.factionColor;cardArt(face,p);
    // The picture and the name are the Defender's while one is in play; its name opens the card.
    const c=p.finished?null:p.revealedCard,title=el('strong');if(c&&p.library){const name=button(c.shortLabel??c.label,'watch-card-name',()=>api.openCards(p.id));title.append(name);}else title.append(el('span',c?c.shortLabel??c.label:p.name));
    title.append(el('small',c?'của '+p.name:p.factionLabel===p.name?'':p.factionLabel??''));
    const line=p.finished?el('span','Đã vào Lõi'):fighting(p,false),hp=hearts(p),stats=button('','watch-metrics',()=>api.openInfo('metrics:'+p.id)),goods=button('','watch-items',()=>api.openInfo('items:'+p.id));
    stats.classList.add('gh-watch-stats');stats.setAttribute('aria-label','Xem chỉ số của '+p.name);stats.append(...(hp?[hp]:[]),figures(p));goods.classList.add('gh-watch-goods');goods.setAttribute('aria-label','Xem vật phẩm của '+p.name);goods.append(belongings(p,false));words.append(title,line,stats);
    buttons.append(...(p.library?[open('watch-cards','pile-hand','Bài',()=>api.openCards(p.id))]:[]),back);watchBar.replaceChildren(face,words,goods,buttons);
  }
  // All Defenders turn over at once: shown once a round, when it happens, never on a reload.
  function drawFlip(scene){
    const key=scene?.key??null;if(flipKey===null){flipKey=scene?.fresh?'':key??'';if(!scene?.fresh)return;}
    if(key&&key!==flipKey){
      flipKey=key;flipOpen=true;const row=el('div','','gh-flip-row');row.dataset.count=String(scene.cards.length);
      for(const {name,card:c} of scene.cards){const item=el('div','','gh-flip-card');item.append(el('span',name,'gh-flip-who'));addImage(item,c.assetId,'gh-flip-art');addImage(item,c.flagAssetId,'gh-card-flag');item.append(el('strong',c.shortLabel??c.label));
        for(const [asset,text] of [[c.habitatAssetId,c.habitatLabel],['hud-ap',(c.cardFace?.ap??c.apLeft)+' điểm'],[c.cardFace?.abilityAssetId,c.cardFace?.abilityType==='reveal'?'Khi lật':'Duy trì']])if(text){const l=el('span','','gh-flip-line');addImage(l,asset,'gh-icon');l.append(el('span',text));item.append(l);}row.append(item);}
      const next=button('Xem tiếp','flip-close',()=>{flipOpen=false;flip.hidden=true;flip.replaceChildren();api.redraw();});next.classList.add('gh-open-choice');flip.replaceChildren(el('h2','Lật Thủ vệ'),row,next);flip.hidden=false;
    }else if(!key&&flipOpen){flipOpen=false;flip.hidden=true;flip.replaceChildren();}
  }
  function render(s){
    size();drawMenu(s.away);drawRibbon(s.track,s.round,s.watch,new Set(array(s.rows).filter(p=>p.offline).map(p=>p.id)));drawCounters(s.counters,s.machineLabel);drawSide(s.goals,s.others,s.watch,s.round);
    const special=s.hand?drawCards(s.hand):s.vote?drawVote(s.vote):null;dock.dataset.mode=s.hand?'hand':s.vote?'vote':s.tray?'act':'plain';dock.classList.toggle('gh-dock-busy',!!s.busy);dock.classList.toggle('gh-dock-confirming',!!s.confirming);
    say.replaceChildren(s.live,...(s.zones.text?[s.zones.text]:[]));drawMe(special?null:s.me,s.tray,s.watchable);
    const scroll=mid.children[0]?.scrollLeft??0;mid.replaceChildren(...(special??drawTray(s.tray,null)),...(s.zones.choices?[s.zones.choices]:[]));if(scroll&&mid.children[0])mid.children[0].scrollLeft=scroll;if(!special)keepPlace();
    commit.replaceChildren(...(s.zones.commit?[s.zones.commit]:[]));drawWatch(s.watch,s.rows,s.machine,s.viewer,s.mine,s.preview);drawFlip(s.flip);
  }
  return {node,board,size,allowed,render,busyWithFlip:()=>flipOpen,onChange:fn=>{query?.addEventListener?.('change',fn);return ()=>query?.removeEventListener?.('change',fn);}};
}
