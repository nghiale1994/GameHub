// One screen for a whole game: turn strip on top, shared counters, the board, the other
// players, and one bar at the bottom for whatever the viewer can do now. It only draws the
// view model and calls back; every rule and every offer stays with the authority.
const array=x=>Array.isArray(x)?x:[];
// A phone lying on its side keeps the older layout, which was made for it.
const FLAT='(orientation:landscape) and (max-device-width:500px),(orientation:landscape) and (max-device-height:500px)';
const glyphs={help:'?',menu:'☰'};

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
  ribbon.append(narrowMenu,round,strip,tools);dock.append(say,me,mid,commit,watchBar);node.append(ribbon,counters,board,drawer,side,dock,flip);
  let wide=true,drawerOpen=false,stepKey='',flipKey=null,flipOpen=false,note=null,noteKey='';

  const allowed=()=>query!==null&&!query.matches;
  // Wide screens get columns beside the board. On a tall one the board takes the full width.
  function size(){
    if(typeof window==='undefined')return;const w=window.innerWidth,h=window.innerHeight;wide=w>=900&&w>h;
    node.classList.toggle('gh-stage-wide',wide);node.classList.toggle('gh-stage-tall',!wide);
    node.classList.toggle('gh-stage-short',!wide&&h-Math.min(w,600)*.9073-136<332);placeMates();fade();
  }
  function placeMates(){const home=wide?side:panel;if(mates.parentNode!==home)home.append(mates);}
  function fade(){if(!strip.scrollWidth)return;strip.classList.toggle('gh-more-left',strip.scrollLeft>4);strip.classList.toggle('gh-more-right',strip.scrollLeft+strip.clientWidth<strip.scrollWidth-4);}
  strip.addEventListener('scroll',fade,{passive:true});
  strip.addEventListener('wheel',e=>{if(strip.scrollWidth<=strip.clientWidth||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;e.preventDefault();strip.scrollLeft+=e.deltaY;},{passive:false});
  const reveal=target=>{if(!target?.getBoundingClientRect)return;const a=target.getBoundingClientRect(),b=strip.getBoundingClientRect();if(a.left<b.left+30)strip.scrollLeft+=a.left-b.left-46;else if(a.right>b.right-30)strip.scrollLeft+=a.right-b.right+46;};

  function drawRibbon(track,roundLabel,watch){
    round.textContent=roundLabel;const left=strip.scrollLeft;
    const nodes=track.map((s,i)=>{
      const who=s.actorId??(s.kind==='machine'?'machine':null),b=who?button('','track-'+i,()=>api.watch(who)):el('span');b.classList.add('gh-step');b.dataset.kind=s.kind;b.dataset.state=s.state;
      if(s.color)b.dataset.factionColor=s.color;if(who&&watch===who)b.classList.add('gh-watched');addImage(b,s.assetId,'gh-step-art');b.append(el('span',s.label,'gh-step-name'));b.title=s.label;b.setAttribute('aria-label',s.label+(s.state==='now'?', đang diễn ra':s.state==='done'?', đã xong':''));return b;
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
    side.replaceChildren(list);mates.replaceChildren(...others.map(p=>mate(p,watch)));mates.dataset.count=String(others.length);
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
    const tab=button('','stage-mates',()=>{drawerOpen=!drawerOpen;api.redraw();});tab.classList.add('gh-drawer-tab');tab.setAttribute('aria-expanded',String(drawerOpen));tab.setAttribute('aria-label',drawerOpen?'Đóng thẻ phe':'Mở thẻ phe');
    const faces=el('span','','gh-drawer-faces');for(const p of others){const f=el('span','','gh-drawer-face');if(p.factionColor)f.dataset.factionColor=p.factionColor;if(array(p.metrics).find(m=>m.id==='hp')?.alert)f.dataset.alert='danger';addImage(f,p.assetId,'');faces.append(f);}
    tab.append(...(drawerOpen?[el('span','Đóng'),el('b','›')]:[el('b','‹'),faces]));drawer.replaceChildren(panel,tab);
  }
  function drawMe(p,tray,watchable){
    if(!p){me.replaceChildren();return;}
    const face=button('','stage-me',()=>api.watch(p.id),!watchable);face.classList.add('gh-me-face');face.title='Tìm mình trên bàn cờ';face.setAttribute('aria-label',face.title);
    if(p.factionColor)face.dataset.factionColor=p.factionColor;if(p.revealedCard)face.classList.add('gh-me-card');addImage(face,p.revealedCard?.assetId??p.assetId,'gh-me-art');if(p.revealedCard?.habitatAssetId){const h=el('span','','gh-me-habitat');addImage(h,p.revealedCard.habitatAssetId,'');face.append(h);}
    const name=button(p.revealedCard?.shortLabel??p.revealedCard?.label??p.name,'stage-my-card',()=>api.openCards(p.id));name.classList.add('gh-me-name');
    const stats=button('','stage-my-metrics',()=>api.openInfo('metrics:'+p.id));stats.classList.add('gh-me-figures');stats.setAttribute('aria-label','Xem chỉ số của bạn');stats.append(figures(p));
    const pips=button('','stage-my-pips',()=>api.openInfo('metrics:'+p.id));pips.classList.add('gh-me-pips');pips.setAttribute('aria-label','Xem chỉ số của bạn');for(const x of [hearts(p),points(p)])if(x)pips.append(x);
    me.replaceChildren(face,name,stats,pips,belongings(p,true,tray),pile(p));
  }
  function pile(p){
    const tab=array(p.library?.tabs).find(t=>t.pileAssetId==='pile-hand')??p.library?.tabs?.[0],b=button('','stage-cards',()=>api.openCards(p.id),!p.library);b.classList.add('gh-cards-button');addImage(b,'pile-hand','gh-metric-art');b.append(el('span','Bài'));
    if(Number.isSafeInteger(tab?.count))b.append(el('b',String(tab.count)));b.setAttribute('aria-label','Xem bài của bạn');return b;
  }
  // The actions in one fixed order: what can be done is a light button with its name, the rest
  // stays small. Pressing one of those says what is missing instead of doing nothing.
  function drawTray(tray,choices){
    const key=tray?[tray.openItem,tray.selected,...tray.actions.map(a=>a.enabled)].join():'';if(key!==noteKey){note=null;noteKey=key;}
    const out=[];
    if(tray){
      const item=tray.items.find(i=>i.id===tray.openItem),box=el('div','','gh-tray');
      if(item)box.dataset.mode='item';else if(tray.selected)box.dataset.mode='action';
      const tool=(a,{small=false}={})=>{
        const on=tray.selected===a.kind,b=button('','act-'+a.kind,()=>a.enabled?on?api.cancel():api.choose(a.kind):(note={label:a.label,conceptId:a.concept,reason:a.reason},api.redraw()),!tray.can);b.classList.add('gh-tool');b.dataset.ready=String(a.enabled);b.setAttribute('aria-pressed',String(on));b.title=a.label;
        b.setAttribute('aria-label',a.label+(on?', đang chọn, bấm để thôi':a.enabled?'':', chưa làm được, bấm để xem lý do'));const art=el('span','','gh-tool-art');if(a.badge)art.dataset.badge=a.badge;addImage(art,a.assetId,'');b.append(art);if(!small)b.append(el('span',a.label,'gh-tool-name'));if(on)b.append(el('span','×','gh-tool-off'));return b;
      };
      if(item){
        const title=el('div','','gh-tray-item');addImage(title,item.assetId,'gh-metric-art');title.append(appendRuns(el('strong'),[{text:item.label,conceptId:item.concept}]),button('Thôi dùng','item-close',()=>api.openItem(null)));
        box.append(title,...item.uses.map(u=>{const b=tool(u);if(u.note)b.append(el('small',u.note));return b;}));
      }else{const ready=tray.actions.filter(a=>a.enabled),rest=tray.actions.filter(a=>!a.enabled);box.append(...ready.map(a=>tool(a)),el('i','','gh-tray-break'),...rest.map(a=>tool(a)));box.dataset.ready=String(ready.length);}
      out.push(box);
      if(note)out.push(appendRuns(el('p','','gh-tray-note'),withTerms([{text:note.label,conceptId:note.conceptId},{text:': '},...(typeof note.reason==='string'?[{text:note.reason}]:array(note.reason))])));
    }
    if(choices)out.push(choices);return out;
  }
  function drawCards(hand){
    const box=el('div','','gh-hand-row');box.dataset.count=String(hand.cards.length);
    for(const c of hand.cards){
      const f=c.cardFace??{},on=hand.draft===c.id,b=button('','pick-'+c.id,()=>hand.pick(c.id),!hand.can||!c.allowed);b.classList.add('gh-pick');b.setAttribute('aria-pressed',String(on));addImage(b,c.assetId,'gh-pick-art');const text=el('span','','gh-pick-text');
      const facts=el('span','','gh-fighter');addImage(facts,c.habitatAssetId,'gh-icon');facts.append(el('span',c.habitatLabel??'','gh-pick-habitat'));if(f.ap!==undefined){addImage(facts,'hud-ap','gh-icon');facts.append(el('span',String(f.ap)));}if(f.abilityAssetId)addImage(facts,f.abilityAssetId,'gh-icon');
      text.append(el('strong',c.shortLabel??c.label),facts,el('small',f.abilityLabel??'','gh-pick-skill'));b.append(text);box.append(b);
    }
    const chosen=hand.cards.find(c=>c.id===hand.draft),about=el('div','','gh-pick-about');
    if(chosen?.cardFace){
      const f=chosen.cardFace,effect=f.abilityRuns??f.abilityDescription,kind=f.abilityType?[{text:' ('},{text:f.abilityType==='reveal'?'Kỹ năng khi lật':'Kỹ năng duy trì',conceptId:f.abilityTypeConcept},{text:')'}]:[];
      about.append(appendRuns(el('p'),[{text:f.abilityLabel??'',tone:'name'},...kind,{text:': '},...withTerms(effect)]));
    }
    else about.append(el('p','Bấm một lá để đọc kỹ năng.'));
    return [box,about];
  }
  function drawVote(vote){
    const box=el('div','','gh-vote');box.dataset.count=String(vote.options.length);
    for(const o of vote.options){const b=button('','vote-'+o.id,()=>vote.run(o.id),!vote.can||o.disabled);b.classList.add('gh-vote-card');b.setAttribute('aria-pressed',String(o.mine===true));addImage(b,o.assetId,'gh-mate-face');const text=el('span','','gh-vote-text');text.append(el('strong',o.label),el('small',o.detail??''));const marks=el('span','','gh-vote-marks');for(const v of o.voters)addImage(marks,v.assetId,'gh-vote-mark');marks.append(el('span',o.voters.length+'/'+vote.total));text.append(marks);b.append(text);box.append(b);}
    return [box];
  }
  // The Machine's own bar: its deck card by card, what is left and what has been drawn. A card
  // that is pressed shows on the board what it would do now.
  function drawPreview(p,mine){
    const card=p.cards.find(c=>c.id===p.card&&c.now),shown=card&&(p.flipped&&card.flip?card.flip:card.now),words=el('div','','gh-watch-words'),deck=el('div','','gh-deck'),row=el('div','','gh-watch-buttons');
    const line=appendRuns(el('span','','gh-preview-text'),withTerms(!card?'Bài Máy còn '+p.left+'/'+p.total+' lá, hết thì xáo lại. '+(p.reader?p.reader+' công khai lá sắp rút (viền vàng). ':'')+'Bấm một lá để xem trước trên bàn.':(card.left?'':'Lá này đã rút. ')+(card.flip?(p.flipped?'Nếu đảo sang '+p.other:'Hướng '+p.direction)+': ':'')+shown.text));
    if(shown?.alert)line.dataset.alert='danger';line.setAttribute('role','status');words.append(line);deck.setAttribute('role','group');deck.setAttribute('aria-label','Bài Máy');
    for(const c of p.cards){
      const state=c.next?'Sắp rút':c.left?'Còn':'Đã rút',b=button('','preview-'+c.id,()=>api.preview(c.id),!c.now);b.classList.add('gh-deck-card');b.dataset.left=String(c.left);if(c.next)b.dataset.next='true';b.setAttribute('aria-pressed',String(c===card));b.setAttribute('aria-label',c.label+(c.hard?', lá khó':'')+', '+state);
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
    const face=el('span','','gh-watch-face');if(p.factionColor)face.dataset.factionColor=p.factionColor;addImage(face,p.assetId,'');const title=el('strong',p.name);title.append(el('small',p.factionLabel??''));
    const line=p.finished?el('span','Đã vào Lõi'):fighting(p),hp=hearts(p),stats=button('','watch-metrics',()=>api.openInfo('metrics:'+p.id)),goods=button('','watch-items',()=>api.openInfo('items:'+p.id));
    stats.classList.add('gh-watch-stats');stats.setAttribute('aria-label','Xem chỉ số của '+p.name);stats.append(...(hp?[hp]:[]),figures(p));goods.classList.add('gh-watch-goods');goods.setAttribute('aria-label','Xem vật phẩm của '+p.name);goods.append(belongings(p,false));words.append(title,line,stats);
    buttons.append(...(p.library?[open('watch-cards','pile-hand','Bài',()=>api.openCards(p.id))]:[]),back);watchBar.replaceChildren(face,words,goods,buttons);
  }
  // All Defenders turn over at once: shown once a round, when it happens, never on a reload.
  function drawFlip(scene){
    const key=scene?.key??null;if(flipKey===null){flipKey=scene?.fresh?'':key??'';if(!scene?.fresh)return;}
    if(key&&key!==flipKey){
      flipKey=key;flipOpen=true;const row=el('div','','gh-flip-row');row.dataset.count=String(scene.cards.length);
      for(const {name,card:c} of scene.cards){const item=el('div','','gh-flip-card');item.append(el('span',name,'gh-flip-who'));addImage(item,c.assetId,'gh-flip-art');item.append(el('strong',c.shortLabel??c.label));
        for(const [asset,text] of [[c.habitatAssetId,c.habitatLabel],['hud-ap',(c.apLeft??c.cardFace?.ap)+' điểm'],[c.cardFace?.abilityAssetId,c.cardFace?.abilityType==='reveal'?'Khi lật':'Duy trì']])if(text){const l=el('span','','gh-flip-line');addImage(l,asset,'gh-icon');l.append(el('span',text));item.append(l);}row.append(item);}
      const next=button('Xem tiếp','flip-close',()=>{flipOpen=false;flip.hidden=true;flip.replaceChildren();api.redraw();});next.classList.add('gh-open-choice');flip.replaceChildren(el('h2','Lật Thủ vệ'),row,next);flip.hidden=false;
    }else if(!key&&flipOpen){flipOpen=false;flip.hidden=true;flip.replaceChildren();}
  }
  function render(s){
    size();drawRibbon(s.track,s.round,s.watch);drawCounters(s.counters,s.machineLabel);drawSide(s.goals,s.others,s.watch,s.round);
    const special=s.hand?drawCards(s.hand):s.vote?drawVote(s.vote):null;dock.dataset.mode=s.hand?'hand':s.vote?'vote':s.tray?'act':'plain';dock.classList.toggle('gh-dock-busy',!!s.busy);dock.classList.toggle('gh-dock-confirming',!!s.confirming);
    say.replaceChildren(s.live,...(s.zones.text?[s.zones.text]:[]));drawMe(special?null:s.me,s.tray,s.watchable);
    const scroll=mid.children[0]?.scrollLeft??0;mid.replaceChildren(...(special??drawTray(s.tray,null)),...(s.zones.choices?[s.zones.choices]:[]));if(scroll&&mid.children[0])mid.children[0].scrollLeft=scroll;
    commit.replaceChildren(...(s.zones.commit?[s.zones.commit]:[]));drawWatch(s.watch,s.rows,s.machine,s.viewer,s.mine,s.preview);drawFlip(s.flip);
  }
  return {node,board,size,allowed,render,busyWithFlip:()=>flipOpen,onChange:fn=>{query?.addEventListener?.('change',fn);return ()=>query?.removeEventListener?.('change',fn);}};
}
