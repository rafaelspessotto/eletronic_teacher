/* ===== APP: estado, 3D, editor e painéis ===== */
const $=id=>document.getElementById(id);
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='rastreador-circuito-v2';
let circ,undo=[],mode='placa',tool='sel',sel=null,sim=null,drawing=null,showV=true,TS=null;
try{showV=localStorage.getItem('rastreador-etiquetas')!=='0'}catch(e){}
circ=(()=>{try{const s=localStorage.getItem(KEY);if(s){const r=normalizar(JSON.parse(s));if(r.circ&&r.circ.componentes.length)return r.circ}}catch(e){}return normalizar(EXEMPLO).circ})();
const save=()=>{if(mode==='aprender')return;try{localStorage.setItem(KEY,JSON.stringify(circ))}catch(e){}};
const snap=()=>{undo.push(JSON.stringify(circ));if(undo.length>80)undo.shift()};
const byId=id=>circ.componentes.find(c=>c.id===id);
const T=id=>circ.testes[id]||{chega:'',passa:'',nota:''},Tw=id=>circ.testes[id]||(circ.testes[id]={chega:'',passa:'',nota:''});
function edit(fn){snap();fn();changed()}
let timeRun=false,tState={t:0,vc:{},st:null},tSpeed=1,tAcc=0,tLast=0,tUiAt=0,traceLbl={};const DT=.005;
let AC=null,master=null,osc=null,og=null,soundOn=true,spkS={},micLvl={},micErr='',micAn=null,micBuf=null;
let sigCirc=null,sigs={};const sigOf=c=>{const o={...c};delete o.queimado;if(c.tipo==='fio')delete o.cor;return JSON.stringify(o)};
function limparRespostas(){if(sigCirc!==circ){sigCirc=circ;sigs={};for(const c of circ.componentes)sigs[c.id]=sigOf(c);return}
  const n={};for(const c of circ.componentes){const g=sigOf(c);n[c.id]=g;if(sigs[c.id]!==undefined&&sigs[c.id]!==g&&circ.testes&&circ.testes[c.id]){const t=circ.testes[c.id];if(t.chega||t.passa){t.chega='';t.passa=''}}}sigs=n}
function changed(){sincronizar(circ);if(mode!=='aprender')limparRespostas();for(const c of circ.componentes)if(c.tipo!=='fio'&&npins(c)===2)cortarPista(c);sincronizar(circ);if(sel&&!(sel.k==='c'?byId(sel.id):sel.k==='t'?byTx(sel.id):circ.pistas.some(p=>p.id===sel.id)))sel=null;for(const c of circ.componentes)delete c.queimado;const so=()=>tState.t>0?{dt:DT,vc:tState.vc,st:tState.st,t:tState.t,mic:micLvl}:{};sim=simular(circ,so());for(let k=0;k<8;k++){const q=circ.componentes.filter(c=>sim.comp[c.id]&&sim.comp[c.id].queima);if(!q.length)break;q.forEach(c=>{c.queimado=true});sim=simular(circ,so())}TS=testState();save();build();renderAll()}
function doUndo(){if(mode==='aprender'||!undo.length)return;circ=normalizar(JSON.parse(undo.pop())).circ;changed()}

/* ---------- lógica de teste ---------- */
const FALHA={motor:'motor com a bobina ou as escovas partidas, ou com o eixo preso',microfone:'microfone desligado, ao contrário ou com a cápsula estragada',altifalante:'bobina do altifalante partida (mede OL em Ω)',pot:'potenciómetro gasto (a pista interna perdeu contacto) ou com o cursor a fazer mau contacto',npn:'transístor queimado ou em curto, ou a base não recebe corrente',fonte:'fonte descarregada, desligada ou mal encaixada',resistencia:'resistência aberta (queimada) ou solda fria',led:'LED queimado ou montado ao contrário',
  diodo:'díodo aberto ou montado ao contrário',condensador:'nada: em corrente contínua o condensador não deixa passar corrente',interruptor:'contacto gasto ou interruptor partido',
  botao:'contacto do botão gasto',fusivel:'fusível queimado. Troca-o, mas procura também o que o queimou',lampada:'filamento partido',fio:'fio partido ou mal soldado'};
function inOut(c){const r=sim.comp[c.id];if(c.tipo==='fonte')return[r.nets[1],r.nets[0]];return r.va>=r.vb-1e-9?[r.nets[0],r.nets[1]]:[r.nets[1],r.nets[0]]}
function inPin(c){const r=sim.comp[c.id];return c.tipo==='fonte'?1:r.va>=r.vb-1e-9?0:1}
function testState(){
  const C=circ.componentes,R=sim.comp,reached=new Set(),status={},msgs=[];
  const fontes=C.filter(c=>c.tipo==='fonte');
  for(const f of fontes)if(T(f.id).passa==='sim')reached.add(R[f.id].nets[0]);
  for(let ch=true;ch;){ch=false;for(const c of C){if(c.tipo==='fonte')continue;const t=T(c.id),[a,b]=inOut(c);
    if(t.chega==='sim'&&t.passa==='sim'&&reached.has(a)&&!reached.has(b)){reached.add(b);ch=true}}}
  /* ordem: a partir do + de cada fonte, seguindo as ligações */
  const order=[],seen=new Set(),q=fontes.map(f=>R[f.id].nets[0]),qs=new Set(q);fontes.forEach(f=>{order.push(f);seen.add(f.id)});
  while(q.length){const n=q.shift();for(const c of C){if(seen.has(c.id))continue;const r=R[c.id];if(r.nets[0]!==n&&r.nets[1]!==n)continue;
    seen.add(c.id);order.push(c);const o=r.nets[0]===n?r.nets[1]:r.nets[0];if(!qs.has(o)){qs.add(o);q.push(o)}}}
  C.forEach(c=>{if(!seen.has(c.id))order.push(c)});
  let next=null;
  for(const c of order){const t=T(c.id),[a]=inOut(c),r=R[c.id];
    if(c.tipo==='fonte'){status[c.id]=t.passa==='sim'?'ok':t.passa==='nao'?'bad':'off';
      if(t.passa==='nao')msgs.push(['bad',`${c.id} não tem tensão: ${FALHA.fonte}. Sem fonte, nada mais funciona.`]);
      if(!t.passa&&!next)next=c;continue}
    if(t.chega==='sim'&&t.passa==='sim'){status[c.id]='ok';continue}
    if(t.chega==='sim'&&(t.passa||'nao')==='nao'){
      if(Math.abs(r.i)<1e-5){status[c.id]='ok';msgs.push(['warn',`${c.id}: a energia chega mas não passa, e o simulador prevê o mesmo (${porqueNao(c,r)}). Não é avaria.`])}
      else{status[c.id]='bad';msgs.push(['bad',`${c.id}: a energia chega mas não passa. Suspeito principal: ${FALHA[c.tipo]}.`])}continue}
    if(t.chega==='nao'&&reached.has(a)){status[c.id]='bad';msgs.push(['bad',`A energia está na pista antes de ${c.id}, mas não chega ao ${c.id}. O problema está na solda ou na pista dessa ligação.`]);continue}
    status[c.id]='off';if(!next&&reached.has(a))next=c}
  for(const f of fontes)if(reached.has(R[f.id].nets[1]))msgs.unshift(['ok',`Circuito fechado e confirmado: a corrente sai do + de ${f.id}, passa por tudo o que testaste e volta ao −.`]);
  if(next){status[next.id]='next';const t=T(next.id);
    msgs.push(['next',`Próximo a testar: ${next.id} (${TYPES[next.tipo].nome}). Pergunta: ${next.tipo==='fonte'?'tem tensão?':t.chega==='sim'?'a corrente passa para o outro lado?':'a energia chega à entrada?'}`])}
  if(!fontes.length)msgs.push(['warn','Não há nenhuma fonte de energia. Adiciona uma a partir da gaveta de componentes.']);
  return{reached,status,msgs,order,next}}
function porqueNao(c,r){if(c.tipo==='npn')return'a base não recebe corrente, por isso o transístor está desligado';if(c.tipo==='interruptor')return'está desligado';if(c.tipo==='botao')return'não está carregado';if(c.tipo==='condensador')return'em contínua não passa corrente';
  if(c.tipo==='led'||c.tipo==='diodo')return r.va-r.vb<0?'está ao contrário':'a tensão não chega para conduzir';if(c.tipo==='fusivel'&&r.blown)return'o fusível queimou';return'não há caminho de volta para a corrente'}

/* ---------- cena 3D ---------- */
const stage=$('stage');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));stage.prepend(renderer.domElement);$('loading').remove();
const tip=document.createElement('div');tip.style.cssText='position:absolute;pointer-events:none;z-index:3;padding:6px 10px;border-radius:9px;background:#15191b;color:#fff;font:600 14px/1.35 Archivo,sans-serif;white-space:nowrap;display:none;box-shadow:0 4px 14px #0004';stage.appendChild(tip);
const scene=new THREE.Scene();
const cam=new THREE.PerspectiveCamera(40,1,.1,200);cam.position.set(0,11,12.5);
const ctr=new OrbitControls(cam,renderer.domElement);ctr.enableDamping=true;ctr.maxDistance=40;ctr.minDistance=3;
scene.add(new THREE.HemisphereLight(0xffffff,0x334433,1.6));
const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.position.set(4,10,6);scene.add(sun);
const board=new THREE.Group();scene.add(board);
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.55,metalness:0,...o});
const pcb=new THREE.Mesh(new THREE.BoxGeometry(1,.16,1),M(0x1d6b3c,{roughness:.4}));pcb.position.y=-.08;board.add(pcb);
const V3=(x,z,y=0)=>new THREE.Vector3(x,y,z);
function drawLabel(s,text,bg,fg){const c=s.userData.c,g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.font='700 44px Archivo, sans-serif';
  const w=Math.min(c.width-16,g.measureText(text).width+44),x=(c.width-w)/2;g.fillStyle=bg;g.beginPath();g.roundRect(x,14,w,68,34);g.fill();
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.fillText(text,c.width/2,50);s.material.map.needsUpdate=true}
function label(text,bg='rgba(255,255,255,.93)',fg='#15191b',sc=1){const c=document.createElement('canvas');c.width=512;c.height=96;
  const tx_=new THREE.CanvasTexture(c);tx_.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tx_,depthTest:false}));s.userData.c=c;s.scale.set(2.1*sc,.4*sc,1);s.renderOrder=5;drawLabel(s,text,bg,fg);return s}
const MAXD=5000;
const dots=new THREE.InstancedMesh(new THREE.SphereGeometry(.055,10,8),new THREE.MeshBasicMaterial({color:0xffd21a}),MAXD);dots.count=0;dots.frustumCulled=false;
const dotsS=new THREE.InstancedMesh(new THREE.SphereGeometry(.05,10,8),new THREE.MeshBasicMaterial({color:0xffe680,transparent:true,opacity:.6}),MAXD);dotsS.count=0;dotsS.frustumCulled=false;
let flow=[],pick=[],comp3d={},trace3d={};
const H={motor:1.05,microfone:.55,altifalante:.45,pot:.95,npn:.5,fonte:1.0,resistencia:.55,led:.62,diodo:.42,condensador:.9,interruptor:.6,botao:.5,fusivel:.35,lampada:.5,fio:.7};
function wpt(c,lx,y){const a=(c.rot||0)*Math.PI/180;return V3(c.x+lx*Math.cos(a),c.y+lx*Math.sin(a),y)}
const smokeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,30);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const smokeG=new THREE.Group();let smoke=[];
/* contorno azul à volta do componente quando o rato passa pelo nome dele na lista */
const hoverG=new THREE.Group();let hoverId=null;
function hoverHL(id){if(id===hoverId)return;hoverId=id;for(const o of hoverG.children){o.geometry.dispose()}hoverG.clear();const c=id&&byId(id);if(!c)return;
  const h=TYPES[c.tipo].half,W=2*h+.8,D=c.tipo==='fonte'?1.7:1.35,t=.08,mat=new THREE.MeshBasicMaterial({color:0x2f7bff});
  for(const [w,d,x,z] of [[W+t,t,0,-D/2],[W+t,t,0,D/2],[t,D,-W/2,0],[t,D,W/2,0]]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,.06,d),mat);m.position.set(x,.05,z);hoverG.add(m)}
  hoverG.position.set(c.x,0,c.y);hoverG.rotation.y=-(c.rot||0)*Math.PI/180}
function buildSmoke(){for(const s of smokeG.children)s.material.dispose();smokeG.clear();smoke=[];
  for(const c of circ.componentes){const p=perigo(c,sim.comp[c.id]);if(!p)continue;const N=Math.round(5+5*p.fumo);
    for(let k=0;k<N;k++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,color:p.cor,transparent:true,depthWrite:false,opacity:0}));sp.renderOrder=2;smokeG.add(sp);
      smoke.push({sp,x:c.x,z:c.y,y0:c.tipo==='fonte'?1.1:.6,ph:k/N,f:p.fumo,seed:Math.random()*6.28})}}}
function clearBoard(){for(const o of [...board.children]){if(o===pcb||o===dots||o===dotsS||o===smokeG||o===hoverG)continue;board.remove(o);
  o.traverse(x=>{if(x.geometry)x.geometry.dispose();if(x.material)(Array.isArray(x.material)?x.material:[x.material]).forEach(m=>{if(m.map)m.map.dispose();m.dispose()})})}}
function pad(x,z){const g=new THREE.Group();
  const m=new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,.03,16),M(0xd9d9d9,{metalness:.8,roughness:.3}));m.position.set(x,.015,z);g.add(m);
  const b=new THREE.Mesh(new THREE.SphereGeometry(.17,12,8,0,Math.PI*2,0,Math.PI/2),M(0xbfc5c8,{metalness:.9,roughness:.25}));b.rotation.x=Math.PI;b.position.set(x,-.16,z);g.add(b);board.add(g)}
/* componente em perigo: texto da etiqueta e fumo (forte = escuro e denso) */
function perigo(c,r){if(!r)return null;
  if(c.queimado)return{txt:'queimado!',fumo:1,cor:0x3f3f3f};
  if(c.tipo==='fonte'&&r.i>3)return{txt:'curto-circuito!',fumo:.8,cor:0x6a6a6a};
  if(c.tipo==='resistencia'&&r.p>c.potencia)return{txt:'a aquecer!',fumo:Math.min(1,.4+r.p/c.potencia/6),cor:0x9a9a9a};
  if(c.tipo==='motor'&&r.aquece)return{txt:'a aquecer!',fumo:Math.min(1,.35+r.p/(c.nominal*c.nominal/(c.nominal*c.nominal/3))/5),cor:0x9a9a9a};
  if(c.tipo==='altifalante'&&r.p>c.potencia)return{txt:'a aquecer!',fumo:Math.min(1,.4+r.p/c.potencia/6),cor:0x9a9a9a};
  if(c.tipo==='pot'&&r.p>c.potencia)return{txt:'a aquecer!',fumo:Math.min(1,.4+r.p/c.potencia/6),cor:0x9a9a9a};
  if(c.tipo==='npn'&&r.i>.1)return{txt:'vai queimar!',fumo:Math.min(1,.4+r.i/.3),cor:0x8a8a8a};
  if(c.tipo==='led'&&r.i>.02)return{txt:'vai queimar!',fumo:Math.min(1,.4+r.i/.1),cor:0x8a8a8a};
  return null}
function tagText(c){const n=circ.testes&&circ.testes[c.id]&&circ.testes[c.id].nota?' ✎':'';return tagText0(c)+n}
function tagText0(c){switch(c.tipo){case'fonte':return`${c.id} · ${fmt(c.tensao)} V`;case'resistencia':return`${c.id} · ${fmtOhm(c.valor)}`;case'pot':return`${c.id} · ${fmtOhm(c.valor)} · ${Math.round(c.posicao)}%`;case'altifalante':return`${c.id} · ${fmt(c.impedancia)} Ω`;case'motor':return sim&&sim.comp[c.id]?`${c.id} · ${fmt(Math.abs(sim.comp[c.id].rpm||0),0)} rpm`:c.id;case'condensador':return`${c.id} · ${fmtF(c.capacitancia)}`;
  case'fusivel':return sim&&sim.comp[c.id]&&sim.comp[c.id].blown?`${c.id} · queimado!`:`${c.id} · ${fmtI(c.corrente)}`;default:return c.id}}
const silkCol=()=>['branco','amarelo'].includes(circ.placa.cor)?'#1b1b1b':'#f2f2ea';
function silk(t){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle=silkCol();g.font='800 64px Archivo, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,32,36);
  const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(.46,.46),new THREE.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.renderOrder=1;return m}
/* texto impresso na placa (serigrafia) */
function textoMesh(t,on){const fs=96,c=document.createElement('canvas'),g=c.getContext('2d');g.font=`800 ${fs}px Archivo, sans-serif`;const w=Math.max(40,Math.ceil(g.measureText(t.texto||' ').width)+24);
  c.width=w;c.height=fs*1.35;g.font=`800 ${fs}px Archivo, sans-serif`;g.fillStyle=on?'#f5c400':silkCol();g.textBaseline='middle';g.textAlign='center';g.fillText(t.texto,w/2,c.height/2+4);
  if(on){g.strokeStyle='#f5c400';g.lineWidth=6;g.setLineDash([14,10]);g.strokeRect(3,3,w-6,c.height-6)}
  const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;const h=t.tamanho,ww=h*w/c.height;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(ww,h),new THREE.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.rotation.z=-(t.rot||0)*Math.PI/180;mesh.position.set(t.x,.006,t.y);mesh.renderOrder=1;mesh.userData.texto=t.id;return mesh}
const byTx=id=>(circ.textos||[]).find(t=>t.id===id);
function novoTexto(x,z){let n=1;while(byTx('T'+n))n++;return{id:'T'+n,texto:'Texto',x:r2(grid(x)),y:r2(grid(z)),rot:0,tamanho:.5}}
function rbox(w,d,h,r){const sh=new THREE.Shape(),x=-w/2,y=-d/2;sh.moveTo(x+r,y);sh.lineTo(x+w-r,y);sh.quadraticCurveTo(x+w,y,x+w,y+r);sh.lineTo(x+w,y+d-r);sh.quadraticCurveTo(x+w,y+d,x+w-r,y+d);
  sh.lineTo(x+r,y+d);sh.quadraticCurveTo(x,y+d,x,y+d-r);sh.lineTo(x,y+r);sh.quadraticCurveTo(x,y,x+r,y);
  const geo=new THREE.ExtrudeGeometry(sh,{depth:h,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:3,curveSegments:8});geo.rotateX(-Math.PI/2);return geo}
function makeComp(c,r){const g=new THREE.Group(),h=TYPES[c.tipo].half;g.position.set(c.x,0,c.y);g.rotation.y=-(c.rot||0)*Math.PI/180;g.userData.id=c.id;
  const halo=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0x8a9399,transparent:true,opacity:.5,depthWrite:false}));
  halo.rotation.x=-Math.PI/2;halo.position.y=.004;halo.scale.set(2*h+.5,c.tipo==='fonte'?1.4:1.1,1);halo.userData.b=[halo.scale.x,halo.scale.y];g.add(halo);
  const add=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);g.add(m);return m};
  const leg=(x,len=.36)=>add(new THREE.CylinderGeometry(.03,.03,len,6),M(0xbbbbbb,{metalness:.8}),x,len/2,0);
  const axial=(x,y)=>[-1,1].forEach(s=>leg(s*x));let lit=null;
  switch(c.tipo){
  case'fonte':{add(new THREE.BoxGeometry(2*h-.35,.95,1.05),M(0x23374a),0,.48,0);add(new THREE.BoxGeometry(.5,.97,1.07),M(0xf5c400),-.25,.48,0);
    add(new THREE.CylinderGeometry(.13,.13,.2,12),M(0xd23a2a),-h+.35,1.02,0);add(new THREE.CylinderGeometry(.13,.13,.2,12),M(0x222222),h-.35,1.02,0);break}
  case'resistencia':{add(new THREE.CylinderGeometry(.2,.2,.8,20),M(c.queimado?0x3b2b20:0xd8c39a),0,.3,0,0,0,Math.PI/2);
    bandas(c.valor).forEach((b,i)=>add(new THREE.CylinderGeometry(.205,.205,.07,20),M(b[1]),[-.26,-.12,.02,.26][i],.3,0,0,0,Math.PI/2));axial(.6);break}
  case'led':{const col=c.queimado?0x2e2424:(LED_CORES[c.cor]||LED_CORES.vermelho).hex;const mat=new THREE.MeshStandardMaterial({color:col,transparent:true,opacity:.78,roughness:.15,emissive:col,emissiveIntensity:0});
    add(new THREE.CylinderGeometry(.28,.28,.45,24),mat,0,.55,0);add(new THREE.SphereGeometry(.28,24,12,0,Math.PI*2,0,Math.PI/2),mat,0,.775,0);add(new THREE.CylinderGeometry(.33,.33,.06,24),mat,0,.33,0);
    leg(-.3,.42);leg(.3,.32);const L=new THREE.PointLight(col,0,4);L.position.y=1;g.add(L);lit={mat,L};break}
  case'diodo':{add(new THREE.CylinderGeometry(.14,.14,.6,16),M(0x1a1a1a),0,.25,0,0,0,Math.PI/2);add(new THREE.CylinderGeometry(.145,.145,.08,16),M(0xdddddd),.2,.25,0,0,0,Math.PI/2);axial(.6);break}
  case'condensador':if(c.variante==='ceramico'){add(new THREE.CylinderGeometry(.3,.3,.12,24),M(0xe0a020),0,.55,0,Math.PI/2);leg(-.15,.4);leg(.15,.4)}
    else{add(new THREE.CylinderGeometry(.32,.32,.85,24),M(0x1f3fa0),0,.55,0);add(new THREE.BoxGeometry(.06,.8,.36),M(0xdde3ff),.3,.55,0);add(new THREE.CylinderGeometry(.3,.3,.02,24),M(0xcccccc,{metalness:.8}),0,.985,0);leg(-.15,.2);leg(.15,.2)}
    axial(.6);break;
  case'interruptor':{const met=M(0xc9ced3,{metalness:.85,roughness:.28});
    const body=new THREE.Mesh(rbox(.96,.62,.3,.12),M(0x26292d,{roughness:.45}));body.position.y=.03;g.add(body);
    const plate=new THREE.Mesh(rbox(.62,.5,.04,.08),met);plate.position.y=.36;g.add(plate);
    add(new THREE.CylinderGeometry(.15,.15,.12,24),met,0,.46,0);add(new THREE.CylinderGeometry(.17,.17,.04,6),met,0,.42,0);
    const lev=new THREE.Group();lev.position.set(0,.5,0);lev.rotation.z=c.ligado?-.5:.5;g.add(lev);
    const rod=new THREE.Mesh(new THREE.CylinderGeometry(.045,.06,.42,16),met);rod.position.y=.21;lev.add(rod);
    const cap=new THREE.Mesh(new THREE.CapsuleGeometry(.075,.09,6,16),M(c.ligado?0x22c26e:0xd8402f,{roughness:.5}));cap.position.y=.46;lev.add(cap);
    [-1,1].forEach(k=>{add(new THREE.BoxGeometry(.16,.03,.1),met,k*.55,.07,0);add(new THREE.CylinderGeometry(.03,.03,.08,8),met,k*.6,.04,0)});break}
  case'botao':{add(new THREE.BoxGeometry(.8,.3,.8),M(0x1b1b1b),0,.15,0);add(new THREE.CylinderGeometry(.24,.24,.2,20),M(0xd23a2a),0,c.premido?.33:.42,0);break}
  case'fusivel':{add(new THREE.CylinderGeometry(.22,.22,.9,20),M(c.queimado?0x4a4038:0xcfe8ff,{transparent:true,opacity:c.queimado?.8:.45,roughness:.05}),0,.35,0,0,0,Math.PI/2);
    [-1,1].forEach(s=>add(new THREE.CylinderGeometry(.24,.24,.22,20),M(0xcccccc,{metalness:.9,roughness:.25}),s*.52,.35,0,0,0,Math.PI/2));
    if(!c.queimado)add(new THREE.CylinderGeometry(.02,.02,.9,6),M(0x777777),0,.35,0,0,0,Math.PI/2);break}
  case'lampada':{add(new THREE.CylinderGeometry(.22,.26,.3,16),M(0xbbbbbb,{metalness:.8}),0,.15,0);const mat=new THREE.MeshStandardMaterial({color:0xfff3d0,transparent:true,opacity:.55,roughness:.05,emissive:0xffc860,emissiveIntensity:0});
    add(new THREE.SphereGeometry(.38,24,16),mat,0,.62,0);const L=new THREE.PointLight(0xffc860,0,5);L.position.y=.8;g.add(L);lit={mat,L,lamp:true};axial(.6);break}
  case'motor':{const can=M(c.queimado?0x55504a:0xc8ccd0,{metalness:.85,roughness:.3});add(new THREE.CylinderGeometry(.42,.42,.62,32),can,0,.38,0);
    add(new THREE.BoxGeometry(.86,.06,.6),M(0xd8d8d8,{metalness:.7}),0,.1,0);add(new THREE.CylinderGeometry(.43,.43,.08,32),M(0xb0402c,{roughness:.6}),0,.72,0);
    add(new THREE.CylinderGeometry(.04,.04,.25,10),M(0xdddddd,{metalness:.9}),0,.86,0);
    const hub=new THREE.Group();hub.position.y=.98;g.add(hub);const pm=M(0xf0a020,{roughness:.5});
    for(const a2 of [0,Math.PI]){const bl=new THREE.Mesh(new THREE.BoxGeometry(.85,.03,.16),pm);bl.position.x=Math.cos(a2)*.42;bl.position.z=Math.sin(a2)*.42;bl.rotation.y=-a2;bl.rotation.x=.35*(a2?-1:1);hub.add(bl)}
    hub.add(new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.1,16),pm));mot3d[c.id]=hub;
    const lm=M(0xbbbbbb,{metalness:.8});[-h,h].forEach(x=>add(new THREE.CylinderGeometry(.03,.03,.1,6),lm,x,.05,0));break}
  case'microfone':{add(new THREE.CylinderGeometry(.34,.34,.42,28),M(0xc4c9cc,{metalness:.85,roughness:.3}),0,.33,0);add(new THREE.CylinderGeometry(.3,.3,.02,28),M(0x1a1a1a,{roughness:.95}),0,.55,0);
    add(new THREE.CylinderGeometry(.06,.06,.01,12),M(0x444444),0,.565,0);const lm=M(0xbbbbbb,{metalness:.8});[-h,h].forEach(x=>{const top=V3(x*.3,0,.14),bot=V3(x,0,.02),d=top.distanceTo(bot),m=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,d,6),lm);m.position.copy(top).lerp(bot,.5);m.lookAt(top);m.rotateX(Math.PI/2);g.add(m)});break}
  case'altifalante':{add(new THREE.CylinderGeometry(.68,.62,.14,36),M(0x2a2d30,{metalness:.5,roughness:.5}),0,.12,0);add(new THREE.TorusGeometry(.6,.04,8,36),M(0x1a1a1a,{roughness:.9}),0,.22,0,Math.PI/2);
    const cone=new THREE.Group();cone.position.y=.2;g.add(cone);const cm=new THREE.Mesh(new THREE.CylinderGeometry(.56,.16,.14,36,1,true),M(0x3a3f44,{roughness:.85,side:THREE.DoubleSide}));cm.position.y=-.05;cone.add(cm);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(.17,20,10,0,Math.PI*2,0,Math.PI/2),M(0x1c1f22,{roughness:.5}));cap.position.y=-.12;cone.add(cap);spk3d[c.id]=cone;
    const lm=M(0xbbbbbb,{metalness:.8});[-h,h].forEach(x=>add(new THREE.CylinderGeometry(.03,.03,.1,6),lm,x,.05,0));break}
  case'pot':{const bm=M(c.queimado?0x2a2a2a:0x1f4e9e,{roughness:.45});add(new THREE.BoxGeometry(1.15,.36,.8),bm,0,.24,0);
    add(new THREE.CylinderGeometry(.17,.17,.22,20),M(0xc9ced1,{metalness:.9,roughness:.3}),0,.53,0);
    const ang=(c.posicao/100-.5)*1.5*Math.PI,kn=new THREE.Group();kn.position.set(0,.74,0);kn.rotation.y=-ang;g.add(kn);
    const km=new THREE.Mesh(new THREE.CylinderGeometry(.3,.33,.32,28),M(0x222629,{roughness:.6}));kn.add(km);
    for(let k=0;k<14;k++){const a2=k/14*Math.PI*2,r2=new THREE.Mesh(new THREE.BoxGeometry(.04,.3,.06),M(0x2c3135,{roughness:.6}));r2.position.set(Math.cos(a2)*.315,0,Math.sin(a2)*.315);r2.rotation.y=-a2;kn.add(r2)}
    const ind=new THREE.Mesh(new THREE.BoxGeometry(.05,.02,.24),M(0xf2f2f2,{emissive:0x666666}));ind.position.set(0,.17,-.14);kn.add(ind);
    const lm=M(0xbbbbbb,{metalness:.8});[-h,0,h].forEach(x=>add(new THREE.CylinderGeometry(.03,.03,.1,6),lm,x,.05,0));break}
  case'npn':{const bodyM=M(0x1c1c1c,{roughness:.5});const b=new THREE.Mesh(new THREE.CylinderGeometry(.3,.3,.5,24,1,false,-Math.PI/2,Math.PI),bodyM);b.position.y=.55;g.add(b);
    const f=new THREE.Mesh(new THREE.PlaneGeometry(.6,.5),bodyM);f.position.set(0,.55,0);g.add(f);
    const lm=M(0xbbbbbb,{metalness:.8});[-h,0,h].forEach(x=>{const top=V3(x*.4,0,.3),bot=V3(x,0,.02),d=top.distanceTo(bot),m=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,d,6),lm);m.position.copy(top).lerp(bot,.5);m.lookAt(top);m.rotateX(Math.PI/2);g.add(m)});break}
  case'fio':{const pts=[V3(-h,0,0),V3(-h*.6,0,.75),V3(h*.6,0,.75),V3(h,0,0)];g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),30,.07,8),M(FIO_CORES[c.cor]||0x2266dd,{roughness:.55})));break}}
  const pg_=perigo(c,r);const lb=pg_?label(`${c.id} · ${pg_.txt}`,'rgba(224,54,44,.95)','#fff'):label(tagText(c));lb.position.set(0,c.tipo==='fonte'?1.55:1.3,0);g.add(lb);
  board.add(g);pinIdx(c).forEach(i=>{const p=pinPos(c,i);pad(p[0],p[1])});
  /* serigrafia branca impressa na placa: + e − alinhados, cada um em frente à sua perna */
  if(c.tipo==='npn'||c.tipo==='pot'){const a=(c.rot||0)*Math.PI/180,px=-Math.sin(a),pz=Math.cos(a);(c.tipo==='pot'?['A','W','B']:['E','B','C']).forEach((t,i)=>{const q=pinPos(c,i),m=silk(t);m.position.set(q[0]+px*.34,.007,q[1]+pz*.34);board.add(m)})}
  if(['led','diodo','fonte','microfone','altifalante','motor'].includes(c.tipo)||(c.tipo==='condensador'&&c.variante==='eletrolitico')){
    const a=(c.rot||0)*Math.PI/180,px=-Math.sin(a),pz=Math.cos(a),off=c.tipo==='fonte'?.75:.34;
    [['+',-h],['−',h]].forEach(([t,lx])=>{const q=wpt(c,lx,0),m=silk(t);m.position.set(q.x+px*off,.007,q.z+pz*off);board.add(m)})}
  return{g,halo,lit}}
let spk3d={},mot3d={};
function build(){clearBoard();pick=[];comp3d={};trace3d={};traceLbl={};spk3d={};mot3d={};
  pcb.scale.set(circ.placa.largura,1,circ.placa.altura);pcb.material.color.setHex(PLACA_CORES[circ.placa.cor]||PLACA_CORES.verde);
  for(const t of circ.textos||[]){const tm=textoMesh(t,sel&&sel.k==='t'&&sel.id===t.id);board.add(tm);pick.push(tm)}{const d=circ.placa.largura+'x'+circ.placa.altura;if(d!==lastDims){lastDims=d;fitCam(false)}}
  for(const c of circ.componentes){const o=makeComp(c,sim.comp[c.id]);comp3d[c.id]=o;pick.push(o.g)}
  for(const t of circ.pistas){const sel_=sel&&sel.k==='p'&&sel.id===t.id;const hlp=mode==='aprender'&&LHL.p.has(t.id);const mat=M(sel_?0xffe08a:hlp?0xffc21a:0xc98a3c,{metalness:.6,roughness:.35});trace3d[t.id]=mat;let best=null,bl=-1;
    for(let i=1;i<t.pontos.length;i++){const a=V3(t.pontos[i-1][0],t.pontos[i-1][1],.012),b=V3(t.pontos[i][0],t.pontos[i][1],.012),d=a.distanceTo(b);if(d<1e-4)continue;
      const m=new THREE.Mesh(new THREE.BoxGeometry(d+.16,.03,.16),mat);m.position.copy(a).lerp(b,.5);m.rotation.y=-Math.atan2(b.z-a.z,b.x-a.x);m.userData.trace=t.id;board.add(m);pick.push(m);const mb=m.clone();mb.position.y=-.178;board.add(mb);
      if(d>bl){bl=d;best=m.position.clone()}}
    t.pontos.forEach((q,k)=>{const solta=(k===0&&!t.inicio)||(k===t.pontos.length-1&&!t.fim),r=solta?.17:.08;const j=new THREE.Mesh(new THREE.CylinderGeometry(r,r,solta?.05:.035,16),mat);j.position.set(q[0],solta?.02:.014,q[1]);board.add(j);const jb=j.clone();jb.position.y=-.178;board.add(jb)})
    if(showV&&best){const s=traceLbl[t.id]=sim.tsolta[t.id]?label('solta','rgba(140,147,153,.95)','#fff',.85):label(fmtV(sim.tv[t.id]),'rgba(245,196,0,.95)','#15191b',.85);s.position.copy(best).setY(.42);board.add(s)}}
  buildFlow();buildSmoke();styleAll()}
/* no modo Testar, um componente só mostra corrente se a energia lhe chega pelo caminho confirmado e ele deixa passar */
function liveInTest(c){const t=T(c.id);if(t.passa!=='sim')return false;if(c.tipo==='fonte')return true;const [a,b]=inOut(c);return t.chega==='sim'&&TS.reached.has(a)&&TS.reached.has(b)}
function buildFlow(){flow=[];const test=mode==='placa';
  const push=(pts,i)=>{const parado=Math.abs(i)<1e-7;if(parado&&!test)return;if(i<0)pts=[...pts].reverse();const L=[0];for(let k=1;k<pts.length;k++)L.push(L[k-1]+pts[k].distanceTo(pts[k-1]));
    const len=L[L.length-1];if(len<1e-3)return;flow.push({pts,L,len,n:Math.max(1,Math.round(len/(parado?.5:.42))),sp:parado?0:Math.max(.06,Math.min(1.6,.08+.26*Math.log10(Math.abs(i)/1e-6)))})};
  for(const s of sim.segs){if(test&&!TS.reached.has(s.net))continue;push([V3(s.pa[0],s.pa[1],.09),V3(s.pb[0],s.pb[1],.09)],s.i)}
  for(const c of circ.componentes){const r=sim.comp[c.id];if(test&&!liveInTest(c))continue;
    const h=TYPES[c.tipo].half,y=H[c.tipo];let pts;
    if(c.tipo==='pot'){push([wpt(c,-h,.1),wpt(c,-h,.5),wpt(c,0,.5),wpt(c,0,.1)],r.ia);push([wpt(c,0,.1),wpt(c,0,.5),wpt(c,h,.5),wpt(c,h,.1)],r.ib);continue}
    if(c.tipo==='npn'){push([wpt(c,h,.1),wpt(c,h,.55),wpt(c,-h,.55),wpt(c,-h,.1)],r.i);push([wpt(c,0,.1),wpt(c,0,.4),wpt(c,-h*.6,.4),wpt(c,-h,.1)],r.ib||0);continue}
    if(c.tipo==='fio')pts=new THREE.CatmullRomCurve3([V3(-h,0,0),V3(-h*.6,0,.75),V3(h*.6,0,.75),V3(h,0,0)]).getPoints(16).map(p=>wpt(c,p.x,p.y));
    else pts=[wpt(c,-h,.1),wpt(c,-h,y),wpt(c,h,y),wpt(c,h,.1)];
    push(c.tipo==='fonte'?pts.reverse():pts,r.i)}}
const COL={off:0x8a9399,next:0xf08c00,ok:0x2fa84f,bad:0xe0362c};
function styleAll(){const test=mode==='placa';
  for(const c of circ.componentes){const o=comp3d[c.id],r=sim.comp[c.id],isSel=sel&&sel.k==='c'&&sel.id===c.id;
    let col,op;if(mode==='aprender'){const h=LHL.c.has(c.id);col=h?0xf5c400:0x8a9399;op=h?.8:.12}else if(test){col=COL[TS.status[c.id]||'off'];op=isSel?.95:.55}else{col=isSel?0xf5c400:r.warn.length?0xf08c00:0x8a9399;op=isSel?.9:r.warn.length?.6:.22}
    o.halo.material.color.setHex(col);o.halo.material.opacity=op;
    if(o.lit){const show=true;const k=o.lit.lamp?(r.brilho||0):r.on?Math.min(1.4,Math.abs(r.i)/.012):0;o.lit.mat.emissiveIntensity=show?1.6*k:0;o.lit.L.intensity=show?6*k:0}}}

/* ---------- interação ---------- */
const ray=new THREE.Raycaster(),ptr=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function setPtr(e){const r=renderer.domElement.getBoundingClientRect();ptr.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ptr,cam)}
function hit(e){setPtr(e);const h=ray.intersectObjects(pick,true).find(i=>!i.object.isSprite);if(!h)return null;let o=h.object;if(o.userData.trace)return{k:'p',id:o.userData.trace};if(o.userData.texto)return{k:'t',id:o.userData.texto};
  while(o&&!o.userData.id)o=o.parent;return o?{k:'c',id:o.userData.id}:null}
/* no modo pista, se o rato estiver em cima de um componente, usa o ponto do componente (e não o da placa por trás dele) */
function pistaPt(e){setPtr(e);const h=ray.intersectObjects(pick,true).find(i=>!i.object.isSprite&&!i.object.userData.trace);return h?[h.point.x,h.point.z]:planePt(e)}
function planePt(e){setPtr(e);const p=new THREE.Vector3();return ray.ray.intersectPlane(plane,p)?[p.x,p.z]:null}
const r2=v=>Math.round(v*100)/100,grid=v=>Math.round(v/.25)*.25;
function snapAt(x,z){let best=null,bd=.4;
  for(const c of circ.componentes)for(const i of pinIdx(c)){const p=pinPos(c,i),d=Math.hypot(p[0]-x,p[1]-z);if(d<bd){bd=d;best={p:[r2(p[0]),r2(p[1])],ref:{comp:c.id,pino:i}}}}
  if(best)return best;bd=.25;
  for(const t of circ.pistas)for(const q of t.pontos){const d=Math.hypot(q[0]-x,q[1]-z);if(d<bd){bd=d;best={p:[q[0],q[1]],onV:true}}}
  if(best)return best;bd=.3;
  /* a meio de uma pista: prende ao ponto mais perto (na grelha, se a pista for reta) e marca para criar uma junção */
  for(const t of circ.pistas)for(let i=1;i<t.pontos.length;i++){const a=t.pontos[i-1],b=t.pontos[i],dx=b[0]-a[0],dz=b[1]-a[1],L2=dx*dx+dz*dz;if(L2<1e-6)continue;
    const u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/L2));let px=a[0]+u*dx,pz=a[1]+u*dz;const d=Math.hypot(px-x,pz-z);if(d>=bd)continue;
    if(Math.abs(dz)<1e-6){const g=r2(grid(px));if(g>Math.min(a[0],b[0])&&g<Math.max(a[0],b[0]))px=g}else if(Math.abs(dx)<1e-6){const g=r2(grid(pz));if(g>Math.min(a[1],b[1])&&g<Math.max(a[1],b[1]))pz=g}
    bd=d;best={p:[r2(px),r2(pz)],onV:true,seg:{t:t.id,i}}}
  return best||{p:[r2(grid(x)),r2(grid(z))]}}
function juntar(seg,p){if(!seg)return;const t=circ.pistas.find(q=>q.id===seg.t);if(!t)return;if(t.pontos.some(q=>q[0]===p[0]&&q[1]===p[1]))return;
  for(let i=1;i<t.pontos.length;i++){const a=t.pontos[i-1],b=t.pontos[i];if(onSeg(p,a,b)!==null){t.pontos.splice(i,0,[p[0],p[1]]);return}}}
/* fantasma (colocar) e pré-visualização (pista) */
const ghost=new THREE.Mesh(new THREE.BoxGeometry(1.4,.4,.7),new THREE.MeshBasicMaterial({color:0xf5c400,transparent:true,opacity:.35}));ghost.visible=false;scene.add(ghost);
const ring=new THREE.Mesh(new THREE.RingGeometry(.2,.3,24),new THREE.MeshBasicMaterial({color:0xf5c400,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.visible=false;scene.add(ring);
const prevLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xf5c400}));prevLine.visible=false;scene.add(prevLine);
function withCorner(pts,p){const l=pts[pts.length-1];return(l[0]!==p[0]&&l[1]!==p[1])?[...pts,[p[0],l[1]],p]:[...pts,p]}
let ortho=false;
function showPreview(p){if(!drawing){prevLine.visible=false;return}const pts=(ortho?withCorner(drawing.pts,p):[...drawing.pts,p]).map(q=>V3(q[0],q[1],.1));prevLine.geometry.setFromPoints(pts);prevLine.visible=true}
function addPoint(s){if(!drawing){drawing={pts:[s.p],inicio:s.ref||null,seg0:s.seg||null};hintUpdate();return}
  const l=drawing.pts[drawing.pts.length-1];if(l[0]===s.p[0]&&l[1]===s.p[1]){if(drawing.pts.length>=2)finish(null);return}
  drawing.pts=ortho?withCorner(drawing.pts,s.p):[...drawing.pts,s.p];if(s.ref||s.onV)finish(s.ref||null,s.seg)}
function finish(ref,seg1){const d=drawing;drawing=null;prevLine.visible=false;
  if(d&&d.pts.length>=2){let n=1;while(circ.pistas.some(p=>p.id==='P'+n))n++;
    edit(()=>{juntar(d.seg0,d.pts[0]);juntar(seg1,d.pts[d.pts.length-1]);circ.pistas.push({id:'P'+n,pontos:d.pts,inicio:d.inicio,fim:ref})})}hintUpdate()}
let down=null,drag=null;
renderer.domElement.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};tip.style.display='none';
  if(mode==='placa'&&!flipTo&&tool==='sel'&&e.button===0){const h=hit(e);if(h&&(h.k==='c'||h.k==='t')){drag={id:h.id,k:h.k,moved:false};ctr.enabled=false}}});
renderer.domElement.addEventListener('pointermove',e=>{
  if(drag){const p=planePt(e);if(!p)return;const c=drag.k==='t'?byTx(drag.id):byId(drag.id),nx=r2(grid(p[0])),nz=r2(grid(p[1]));if(nx!==c.x||nz!==c.y){if(!drag.moved){snap();drag.moved=true}c.x=nx;c.y=nz;changed()}return}
  if(mode==='placa'&&!flipTo&&tool!=='sel'){const p=planePt(e);if(!p)return;let s=snapAt(p[0],p[1]);
    if(tool==='pista'){ortho=e.shiftKey;const q=pistaPt(e);if(q){s=snapAt(q[0],q[1])}ring.visible=!!(s.ref||s.onV);ring.position.set(s.p[0],.12,s.p[1]);showPreview(s.p);ghost.visible=false}
    else{ghost.visible=true;ghost.position.set(r2(grid(p[0])),.2,r2(grid(p[1])));ring.visible=false}renderer.domElement.style.cursor='crosshair';return}
  if(down)return;
  const h=hit(e);renderer.domElement.style.cursor=h?'pointer':'grab';showTip(h,e)});
renderer.domElement.addEventListener('pointerleave',()=>{tip.style.display='none'});
renderer.domElement.addEventListener('pointerup',e=>{if(!down&&!drag)return;const moved=down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>6;down=null;
  if(drag){const d=drag;drag=null;ctr.enabled=true;if(!d.moved){sel={k:d.k,id:d.id};changed()}else if(d.k==='c'&&cortarPista(byId(d.id)))changed();return}
  if(moved||e.button!==0)return;
  if(mode==='placa'&&!flipTo&&tool==='pista'){ortho=e.shiftKey;const p=pistaPt(e);if(p)addPoint(snapAt(p[0],p[1]));return}
  if(mode==='placa'&&!flipTo&&PI[tool]){const p=planePt(e);if(!p)return;const k=tool;setTool('sel');placeComp(k,p[0],p[1]);return}
  sel=hit(e);changed()});
renderer.domElement.addEventListener('dblclick',()=>{if(drawing)finish(null)});
function showTip(h,e){if(!h){tip.style.display='none';return}let txt;
  if(h.k==='p'){const ss=sim.segs.filter(s=>s.trace===h.id),i=ss.reduce((m,s)=>Math.max(m,Math.abs(s.i)),0);txt=sim.tsolta[h.id]?`Pista ${h.id} · solta: sem ligação ao − da fonte, a tensão fica indefinida`:`Pista ${h.id} · ${fmtV(sim.tv[h.id])} · ${fmtI(i)}`}
  else if(byId(h.id).tipo==='pot'){const r=sim.comp[h.id],c=byId(h.id);txt=`${h.id} · cursor a ${Math.round(c.posicao)}% · ${fmtV(r.vw)} no cursor · A→W ${fmtOhm(r.ra)} · W→B ${fmtOhm(r.rb)}`}
  else if(byId(h.id).tipo==='npn'){const r=sim.comp[h.id];txt=`${h.id} · ${r.modo} · coletor ${fmtI(r.i)} · base ${fmtI(r.ib)}`}
  else{const c=byId(h.id),r=sim.comp[h.id];const vv=k=>r.solto[k]?'solta':fmtV(k?r.vb:r.va),ip=inPin(c);txt=c.tipo==='fonte'?`${c.id} · ${fmtV(c.tensao)} · dá ${fmtI(r.i)}`:`${c.id} · entra ${vv(ip)} · sai ${vv(1-ip)} · ${fmtI(r.i)}`}
  const nota=h.k==='c'&&circ.testes&&circ.testes[h.id]&&circ.testes[h.id].nota;tip.innerHTML=esc(txt)+(nota?`<div style="margin-top:6px;padding:6px 8px;border-radius:6px;background:#f5c400;color:#15191b;font-weight:600;white-space:pre-wrap;max-width:300px">Nota: ${esc(nota)}</div>`:'');tip.style.display='block';const rr=stage.getBoundingClientRect();
  let x=e.clientX-rr.left+14,y=e.clientY-rr.top+14;const w=tip.offsetWidth;if(x+w>rr.width-8)x=e.clientX-rr.left-w-14;tip.style.left=x+'px';tip.style.top=y+'px'}
addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,textarea,select'))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();doUndo();return}
  if(mode==='aprender'){if(e.key==='ArrowRight')lessonGo(lstep+1);if(e.key==='ArrowLeft')lessonGo(lstep-1);return}
  if(mode!=='placa')return;
  if(e.key==='Escape'){if(drawing){drawing=null;prevLine.visible=false;hintUpdate()}else setTool('sel')}
  if(e.key==='Enter'&&drawing)finish(null);
  if((e.key==='Delete'||e.key==='Backspace')&&sel)apagar();
  if((e.key==='r'||e.key==='R')&&sel&&(sel.k==='c'||sel.k==='t'))rodar()});
function apagar(){const s=sel;sel=null;edit(()=>{if(s.k==='t'){circ.textos=circ.textos.filter(t=>t.id!==s.id)}else if(s.k==='c'){circ.componentes=circ.componentes.filter(c=>c.id!==s.id);delete circ.testes[s.id]}else circ.pistas=circ.pistas.filter(p=>p.id!==s.id)})}
function rodar(){if(sel.k==='t'){const t=byTx(sel.id);edit(()=>{t.rot=((t.rot||0)+90)%360});return}const c=byId(sel.id);edit(()=>{c.rot=((c.rot||0)+90)%360;cortarPista(c)})}

/* vistas */
let camTo=null,flipTo=0;
const camF=()=>Math.max(circ.placa.largura/12.4,circ.placa.altura/7.4,.6);let lastDims='';
/* parte da placa tapada pela janela flutuante (à esquerda): a imagem é deslocada para a placa ficar no meio do espaço livre */
function tapado(){const W=stage.clientWidth;if(FL.hidden||flState.min)return 0;const r=FL.offsetLeft+FL.offsetWidth;return FL.offsetLeft<W*.25&&r<W*.75?r:0}
let vShift=0;
function viewShift(){const W=stage.clientWidth,H=stage.clientHeight;if(!W||!H)return;const want=tapado()/2;vShift+=(want-vShift)*.2;if(Math.abs(want-vShift)<.5)vShift=want;
  if(Math.abs(vShift)<.5){if(cam.view&&cam.view.enabled){cam.clearViewOffset()}return}cam.setViewOffset(W,H,-vShift,0,W,H)}
function fitCam(top){const L=circ.placa.largura,A=circ.placa.altura,W=stage.clientWidth||800,H=stage.clientHeight||500,t=Math.tan(cam.fov*Math.PI/360),asp=Math.max(.3,(W-tapado())/H);
  const d=Math.max(L/2*1.08/(t*asp),A/2*1.08/t)+.3;ctr.maxDistance=Math.max(40,d*3);ctr.target.set(0,0,0);
  if(top)camTo=new THREE.Vector3(0,d,.01);else{const v=new THREE.Vector3(0,11,12.5).normalize().multiplyScalar(d*1.2);camTo=v}}
document.querySelectorAll('[data-cam]').forEach(b=>b.addEventListener('click',()=>fitCam(b.dataset.cam==='top')));
$('flip').addEventListener('click',()=>{flipTo=flipTo?0:Math.PI;if(flipTo){drawing=null;setTool('sel')}hintUpdate()});
const syncV=()=>{$('tensoes').setAttribute('aria-pressed',String(showV));$('tensoes').title=showV?'Etiquetas de tensão: ligadas (clica para desligar). Com o rato por cima vês sempre a tensão.':'Etiquetas de tensão: desligadas (clica para ligar). Com o rato por cima vês sempre a tensão.'};syncV();
$('tensoes').addEventListener('click',()=>{showV=!showV;try{localStorage.setItem('rastreador-etiquetas',showV?'1':'0')}catch(e){}syncV();build()});
new ResizeObserver(()=>{const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}).observe(stage);
if(stage.clientWidth<500)cam.position.set(0,15,16);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,mtx=new THREE.Matrix4(),tmp=new THREE.Vector3(),clock=new THREE.Clock();
board.add(dots);board.add(dotsS);board.add(smokeG);board.add(hoverG);
renderer.setAnimationLoop(()=>{const t=clock.getElapsedTime();viewShift();if(timeRun){tTick(t-tLast);tLive(t)}motAnim(t-tLast);tLast=t;
  if(camTo){cam.position.lerp(camTo,.12);if(cam.position.distanceTo(camTo)<.05)camTo=null}
  board.rotation.z+=(flipTo-board.rotation.z)*.1;ctr.update();
  let n=0,ns=0;for(const f of flow){const st=f.sp===0;for(let k=0;k<f.n&&(st?ns:n)<MAXD;k++){const x=(((reduce?0:t)*f.sp/f.len)+k/f.n)%1*f.len;let i=1;while(i<f.L.length-1&&f.L[i]<x)i++;
    const a=f.pts[i-1],b=f.pts[i],u=(x-f.L[i-1])/((f.L[i]-f.L[i-1])||1);tmp.copy(a).lerp(b,Math.min(1,Math.max(0,u)));mtx.makeTranslation(tmp.x,tmp.y,tmp.z);if(st)dotsS.setMatrixAt(ns++,mtx);else dots.setMatrixAt(n++,mtx)}}
  dots.count=n;dots.instanceMatrix.needsUpdate=true;dotsS.count=ns;dotsS.instanceMatrix.needsUpdate=true;
  if(hoverId){const k=1+.05*Math.sin(t*6);hoverG.scale.set(k,1,k)}
  for(const s of smoke){const u=((reduce?.5:t*.35)+s.ph)%1;s.sp.position.set(s.x+Math.sin(u*5+s.seed)*.22*u,s.y0+u*1.8,s.z+Math.cos(u*4+s.seed)*.15*u);const sc=.25+u*(.6+.5*s.f);s.sp.scale.set(sc,sc,1);s.sp.material.opacity=(u<.15?u/.15:1-u)*.55*s.f}
  if(sel&&sel.k==='c'&&comp3d[sel.id]){const h=comp3d[sel.id].halo,s=1+.06*Math.sin(t*4);h.scale.set(h.userData.b[0]*s,h.userData.b[1]*s,1)}
  renderer.render(scene,cam)});

/* ---------- painéis ---------- */
const SYM={
 fonte:'<path d="M2 19h28M30 6v26M38 19h36"/><path d="M38 12v14" stroke-width="4.5"/><text x="19" y="11">+</text>',
 resistencia:'<path d="M2 19h14l3.7-8 7.4 16 7.4-16 7.4 16 7.3-16 7.4 16 3.4-8H74"/>',
 led:'<path d="M2 19h26M46 19h28M46 9v20"/><path class="fill" d="M28 9v20l18-10z"/><path d="M50 9l8-7m0 0h-4.5m4.5 0v4.5M57 14l8-7m0 0h-4.5m4.5 0v4.5"/>',
 diodo:'<path d="M2 19h26M46 19h28M46 9v20"/><path class="fill" d="M28 9v20l18-10z"/>',
 cond_e:'<path d="M2 19h30M32 8v22M44 8q-6 11 0 22M41 19h33"/><text x="21" y="11">+</text>',
 cond_c:'<path d="M2 19h31M33 8v22M43 8v22M43 19h31"/>',
 interruptor:'<path d="M2 19h21.5M52.5 19H74M28 17.5 47 7"/><circle cx="26" cy="19" r="2.5"/><circle cx="50" cy="19" r="2.5"/>',
 botao:'<path d="M2 26h21.5M52.5 26H74M21 18h34M38 18V8M31 8h14"/><circle cx="26" cy="26" r="2.5"/><circle cx="50" cy="26" r="2.5"/>',
 fusivel:'<rect x="18" y="12" width="40" height="14" rx="2"/><path d="M2 19h72"/>',
 lampada:'<path d="M2 19h24M50 19h24M29.5 10.5l17 17M46.5 10.5l-17 17"/><circle cx="38" cy="19" r="12"/>',
 motor:'<path d="M2 19h22M52 19h22"/><circle cx="38" cy="19" r="14"/><path d="M31 26V12l7 9 7-9v14"/>',
 microfone:'<path d="M2 19h20M54 19h20M27 7v24"/><circle cx="38" cy="19" r="11"/>',
 altifalante:'<path d="M2 19h26M2 19M28 13h8v12h-8zM36 13l10-10v32l-10-10"/><path d="M52 12q5 7 0 14M57 8q8 11 0 22"/>',
 pot:'<path d="M2 19h14l3.7-8 7.4 16 7.4-16 7.4 16 7.3-16 7.4 16 3.4-8H74M38 0v7"/><path class="fill" d="M38 11l-4.5-6h9z"/>',
 npn:'<circle cx="44" cy="19" r="16"/><path d="M2 19h30M32 9v20M32 14l14-8V1M32 24l14 8v5"/><path class="fill" d="M46 32l-7-.5 3.5-5z"/>',
 texto:'<path d="M14 30 24 8l10 22M17.5 23h13M46 16q4-3 9-1 3 1 3 5v10M58 22q-8-2-12 1-3 3 0 6 4 3 12-2"/>',
 fio:'<path d="M6 19Q38 -2 70 19"/><circle class="fill" cx="6" cy="19" r="3"/><circle class="fill" cx="70" cy="19" r="3"/>'};
const PIL=[{k:'fonte',tipo:'fonte',label:'Fonte DC'},{k:'resistencia',tipo:'resistencia',label:'Resistência'},{k:'led',tipo:'led',label:'LED'},{k:'diodo',tipo:'diodo',label:'Díodo'},
 {k:'cond_e',tipo:'condensador',props:{variante:'eletrolitico'},label:'Condensador eletrolítico'},{k:'cond_c',tipo:'condensador',props:{variante:'ceramico',capacitancia:100e-9,tensao_max:50},label:'Condensador cerâmico'},
 {k:'interruptor',tipo:'interruptor',label:'Interruptor'},{k:'botao',tipo:'botao',label:'Botão de pressão'},{k:'fusivel',tipo:'fusivel',label:'Fusível'},{k:'lampada',tipo:'lampada',label:'Lâmpada'},{k:'pot',tipo:'pot',label:'Potenciómetro'},{k:'motor',tipo:'motor',label:'Motor DC'},{k:'microfone',tipo:'microfone',label:'Microfone'},{k:'altifalante',tipo:'altifalante',label:'Altifalante'},{k:'npn',tipo:'npn',label:'Transístor NPN'},{k:'fio',tipo:'fio',label:'Fio / jumper'},{k:'texto',tipo:'texto',label:'Texto'}];
const PI=Object.fromEntries(PIL.map(p=>[p.k,p]));
$('pgrid').innerHTML=PIL.map(p=>`<button class="pi" data-k="${p.k}" title="Arrasta para a placa"><svg viewBox="0 0 76 38" aria-hidden="true">${SYM[p.k]}</svg>${esc(p.label)}</button>`).join('');
function ghostFor(k){const h=k==='texto'?.6:TYPES[PI[k].tipo].half;ghost.scale.set((2*h+.2)/1.4,1,1)}
function placeComp(k,x,z){if(k==='texto'){edit(()=>{const t=novoTexto(x,z);circ.textos=circ.textos||[];circ.textos.push(t);sel={k:'t',id:t.id}});setTimeout(()=>{const i=$('txin');if(i){i.focus();i.select()}},50);return}const it=PI[k];edit(()=>{const c={id:novoId(circ,it.tipo),tipo:it.tipo,x:r2(grid(x)),y:r2(grid(z)),rot:0,...TYPES[it.tipo].def,...(it.props||{})};circ.componentes.push(c);sel={k:'c',id:c.id};cortarPista(c)})}
/* se as duas pernas ficam em cima do mesmo troço de pista, corta a pista entre elas (o componente fica em série) */
function onSeg(p,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],L2=dx*dx+dz*dz;if(L2<1e-6)return null;const u=((p[0]-a[0])*dx+(p[1]-a[1])*dz)/L2;if(u<-.001||u>1.001)return null;return Math.hypot(a[0]+u*dx-p[0],a[1]+u*dz-p[1])<.03?u:null}
function cortarPista(c){const P=[0,1].map(i=>pinPos(c,i).map(r2));
  for(const t of circ.pistas)for(let i=1;i<t.pontos.length;i++){const a=t.pontos[i-1],b=t.pontos[i],u=P.map(p=>onSeg(p,a,b));if(u[0]===null||u[1]===null)continue;
    const f=u[0]<=u[1]?0:1,g=1-f,clean=arr=>arr.filter((q,k)=>k===0||q[0]!==arr[k-1][0]||q[1]!==arr[k-1][1]);
    const A=clean([...t.pontos.slice(0,i),P[f]]),B=clean([P[g],...t.pontos.slice(i)]);circ.pistas=circ.pistas.filter(x=>x!==t);
    if(A.length>=2)circ.pistas.push({id:t.id,pontos:A,inicio:t.inicio,fim:{comp:c.id,pino:f}});
    if(B.length>=2){let n=1;while(circ.pistas.some(p=>p.id==='P'+n))n++;circ.pistas.push({id:'P'+n,pontos:B,inicio:{comp:c.id,pino:g},fim:t.fim})}
    return true}
  return false}
function setTool(t){tool=t;drawing=null;prevLine.visible=false;ghost.visible=false;ring.visible=false;renderer.domElement.style.cursor='';if(PI[t])ghostFor(t);renderToolbar();hintUpdate()}
let tabs_={placa:'comp',aprender:'list'},palHidden=false;try{palHidden=localStorage.getItem('rastreador-gaveta')==='0'}catch(e){}
function setPal(h){palHidden=h;try{localStorage.setItem('rastreador-gaveta',h?'0':'1')}catch(e){}renderToolbar()}
function renderToolbar(){const ed=mode==='placa';
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $('pal').hidden=palHidden;$('paltab').hidden=!palHidden;
  if(!ed&&tabs_[mode]==='comp')tabs_[mode]='list';const tb=tabs_[mode];
  document.querySelectorAll('[data-tab]').forEach(b=>{b.setAttribute('aria-selected',String(b.dataset.tab===tb));if(b.dataset.tab==='comp')b.hidden=!ed});
  document.querySelectorAll('[data-pane]').forEach(d=>{d.hidden=d.dataset.pane!==tb});
  $('tabList').textContent=mode==='aprender'?'Passos':'Ordem de teste';
  document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));
  document.querySelectorAll('.pi').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===tool)));
  $('painel').setAttribute('aria-pressed',String(!flState.hidden))}
document.querySelector('.tools2').addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(b)setTool(b.dataset.tool)});
$('palClose').addEventListener('click',()=>setPal(true));$('paltab').addEventListener('click',()=>setPal(false));
/* arrastar da gaveta para a placa */
let pdrag=null;
const overCanvas=e=>document.elementFromPoint(e.clientX,e.clientY)===renderer.domElement;
$('pgrid').addEventListener('pointerdown',e=>{const b=e.target.closest('.pi');if(!b||e.button!==0)return;e.preventDefault();pdrag={k:b.dataset.k,x:e.clientX,y:e.clientY,el:null}});
addEventListener('pointermove',e=>{if(!pdrag)return;
  if(!pdrag.el){if(Math.hypot(e.clientX-pdrag.x,e.clientY-pdrag.y)<6)return;const d=document.createElement('div');d.className='dragc';d.innerHTML=`<svg viewBox="0 0 76 38">${SYM[pdrag.k]}</svg>`;document.body.appendChild(d);pdrag.el=d;ghostFor(pdrag.k)}
  pdrag.el.style.left=e.clientX+'px';pdrag.el.style.top=e.clientY+'px';
  const p=overCanvas(e)&&planePt(e);if(p){ghost.visible=true;ghost.position.set(r2(grid(p[0])),.2,r2(grid(p[1])))}else ghost.visible=false});
addEventListener('pointerup',e=>{if(!pdrag)return;const d=pdrag;pdrag=null;ghost.visible=false;
  if(d.el){d.el.remove();const p=overCanvas(e)&&planePt(e);if(p){if(tool!=='sel')setTool('sel');placeComp(d.k,p[0],p[1])}}else setTool(tool===d.k?'sel':d.k)});
addEventListener('pointercancel',()=>{if(pdrag&&pdrag.el)pdrag.el.remove();pdrag=null;ghost.visible=false});
/* janela flutuante */
const FL=$('float');let flState={x:12,y:12,min:false,hidden:false};try{Object.assign(flState,JSON.parse(localStorage.getItem('rastreador-janela')||'{}'))}catch(e){}
function clampFloat(){const fk=FL.classList.contains('big')?'wB':'wN';FL.style.width=flState[fk]?Math.min(flState[fk],stage.clientWidth-24)+'px':'';const W=stage.clientWidth,H=stage.clientHeight,w=FL.offsetWidth||350;
  flState.x=Math.max(0,Math.min(flState.x,W-Math.min(w,W)));flState.y=Math.max(0,Math.min(flState.y,H-48));
  FL.style.left=flState.x+'px';FL.style.top=flState.y+'px';FL.style.maxHeight=Math.max(120,H-flState.y-12)+'px';FL.style.height=FL.classList.contains('tall')&&!flState.min?FL.style.maxHeight:''}
function applyFloat(){FL.hidden=flState.hidden;FL.classList.toggle('min',flState.min);clampFloat();try{localStorage.setItem('rastreador-janela',JSON.stringify(flState))}catch(e){}}
$('fmin').addEventListener('click',()=>{flState.min=!flState.min;applyFloat()});
$('fclose').addEventListener('click',()=>{flState.hidden=true;applyFloat();renderToolbar()});
$('painel').addEventListener('click',()=>{flState.hidden=!flState.hidden;if(!flState.hidden)flState.min=false;applyFloat();renderToolbar()});
let fdrag=null;
$('fnext').addEventListener('click',()=>{irProximo();$('insp').scrollTop=0});
$('fh').addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;fdrag={x:e.clientX,y:e.clientY,ox:flState.x,oy:flState.y};$('fh').setPointerCapture(e.pointerId)});
$('fh').addEventListener('pointermove',e=>{if(!fdrag)return;flState.x=fdrag.ox+e.clientX-fdrag.x;flState.y=fdrag.oy+e.clientY-fdrag.y;clampFloat()});
$('fh').addEventListener('pointerup',()=>{if(fdrag){fdrag=null;applyFloat()}});
$('fh').addEventListener('dblclick',e=>{if(!e.target.closest('button')){flState.min=!flState.min;applyFloat()}});
new ResizeObserver(()=>clampFloat()).observe(stage);
$('jsonBtn').addEventListener('click',()=>{tabs_[mode]='json';setPal(false)});
$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b){tabs_[mode]=b.dataset.tab;renderToolbar()}});
/* pega para alargar / estreitar a janela flutuante */
{const rz=$('frs');let d0=null;const key=()=>FL.classList.contains('big')?'wB':'wN';
  rz.addEventListener('pointerdown',e=>{d0={x:e.clientX,w:FL.offsetWidth};rz.classList.add('on');rz.setPointerCapture(e.pointerId);e.preventDefault()});
  rz.addEventListener('pointermove',e=>{if(!d0)return;const w=Math.round(Math.max(280,Math.min(stage.clientWidth-flState.x-12,d0.w+e.clientX-d0.x)));flState[key()]=w;FL.style.width=w+'px'});
  rz.addEventListener('pointerup',()=>{if(!d0)return;d0=null;rz.classList.remove('on');applyFloat()});
  rz.addEventListener('dblclick',()=>{delete flState[key()];applyFloat()})}
/* pega para alargar / estreitar o painel lateral */
{const pal=$('pal'),rz=$('rsz');let w0=null;try{const w=+localStorage.getItem('rastreador-largura');if(w>=240)pal.style.setProperty('--side',w+'px')}catch(e){}
  rz.addEventListener('pointerdown',e=>{w0={x:e.clientX,w:pal.offsetWidth};rz.classList.add('on');rz.setPointerCapture(e.pointerId);e.preventDefault()});
  rz.addEventListener('pointermove',e=>{if(!w0)return;const w=Math.max(240,Math.min(innerWidth*.7,w0.w+w0.x-e.clientX));pal.style.setProperty('--side',Math.round(w)+'px')});
  rz.addEventListener('pointerup',()=>{if(!w0)return;w0=null;rz.classList.remove('on');try{localStorage.setItem('rastreador-largura',String(pal.offsetWidth))}catch(e){}})}
function hintUpdate(){const h=$('hint');
  h.textContent=mode==='aprender'?'Visita guiada: lê a janela, carrega em “Experimenta” e passa o rato pelas pistas. Setas do teclado mudam de passo.':flipTo&&mode==='placa'?'Estás a ver o lado das soldas: só dá para testar e ver. Vira outra vez a placa para editar.':
    tool==='pista'?(drawing?'Clica para fazer cantos (a pista vai a direito, também na diagonal; com Shift faz cantos em ângulo reto). Termina num pino ou noutra pista, ou com duplo clique / Enter. Esc cancela.':'Clica num pino (círculo amarelo) para começar a pista.'):
    PI[tool]?`Clica na placa para pôr: ${PI[tool].label}. Esc cancela.`:'Arrasta componentes da gaveta para a placa (arrasta para mover, R roda, Delete apaga). Para procurar avarias, clica num componente e responde às perguntas.';
  $('legend').innerHTML='';$('legend').hidden=true}
function renderAll(){renderToolbar();hintUpdate();renderPanel();renderList();renderDiag();renderJSON();tUI()}
function fieldsFor(c){const f=[];const sel_=(k,opts,lab)=>f.push(`<label class="f">${lab}<select data-f="${k}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${String(c[k])===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`);
  const inp=(k,lab,val,hint='')=>f.push(`<label class="f">${lab}<input data-f="${k}" value="${esc(val)}" inputmode="decimal">${hint?`<span class="small">${hint}</span>`:''}</label>`);
  const chips=(k,vals)=>f.push(`<div class="chipset">${vals.map(([v,t])=>`<button data-set="${k}" data-v="${v}">${t}</button>`).join('')}</div>`);
  switch(c.tipo){
  case'fonte':inp('tensao','Tensão (V)',c.tensao);chips('tensao',[[3,'3 V · 2 AA'],[4.5,'4,5 V · 3 AA'],[5,'5 V · USB'],[9,'9 V'],[12,'12 V']]);break;
  case'resistencia':f.push(`<div id="rc" data-rcid="${esc(c.id)}" style="display:flex;flex-direction:column;gap:12px"></div>`);break;
  case'led':sel_('cor',Object.entries(LED_CORES).map(([k,v])=>[k,`${k} (acende a partir de ~${fmt(v.vf)} V)`]),'Cor');break;
  case'diodo':sel_('modelo',Object.entries(DIODOS).map(([k,v])=>[k,`${k}: ${v.desc}, ${fmt(v.vf,2)} V`]),'Modelo');break;
  case'condensador':sel_('variante',[['eletrolitico','Eletrolítico (tem + e −)'],['ceramico','Cerâmico (sem polaridade)']],'Tipo');inp('capacitancia','Capacidade',fmtF(c.capacitancia).replace(/\s/g,'').replace('µF','u').replace('nF','n').replace('pF','p'),'Ex.: 100u (microfarad), 100n (nanofarad)');inp('tensao_max','Tensão máxima (V)',c.tensao_max);break;
  case'interruptor':f.push(`<div class="swrow"><button class="sw" role="switch" aria-checked="${!!c.ligado}" aria-label="Interruptor ${esc(c.id)}" data-act="toggle" data-k="ligado"><span class="sw-k"></span></button></div>`);break;
  case'botao':f.push(`<div class="swrow"><button class="sw" role="switch" aria-checked="${!!c.premido}" aria-label="Botão ${esc(c.id)} carregado" data-act="toggle" data-k="premido"><span class="sw-k"></span></button></div>`);break;
  case'fusivel':sel_('corrente',[[.05,'50 mA'],[.1,'100 mA'],[.25,'250 mA'],[.5,'500 mA'],[1,'1 A'],[2,'2 A']],'Corrente máxima');break;
  case'fio':f.push(`<div><div class="tag" style="margin-bottom:8px">Cor do fio: ${esc(c.cor)}</div><div class="cores">${Object.entries(FIO_CORES).map(([k,v])=>`<button class="cor" data-act="fcor" data-v="${k}" aria-pressed="${c.cor===k}" title="${k}" aria-label="Fio ${k}" style="background:#${v.toString(16).padStart(6,'0')}"></button>`).join('')}</div><p class="small" style="margin:8px 0 0">A cor não muda nada na eletricidade: serve só para te organizares (por exemplo, vermelho para o +, preto para o −).</p></div>`);break;
  case'motor':sel_('nominal',[[3,'3 V (brinquedo, o mais pequeno)'],[6,'6 V'],[12,'12 V']],'Tensão para que foi feito');
    sel_('carga',[['livre','Livre (eixo solto)'],['roda','A puxar uma roda ou hélice'],['travado','Travado (eixo preso)']],'O que está no eixo');break;
  case'microfone':f.push(`<label class="f">Volume do som que chega: <b data-pv>${Math.round(c.nivel)}%</b><input type="range" min="0" max="100" step="1" value="${c.nivel}" data-r="nivel" ${c.real?'disabled':''} aria-label="Volume do som no ${esc(c.id)}"></label>`);
    sel_('tom',[['grave','Grave (uns 200 Hz, voz grossa)'],['medio','Médio (440 Hz, um apito)'],['agudo','Agudo (1000 Hz, um assobio)']],'Tom do som (o que se ouve no altifalante)');
    f.push(`<div class="swrow"><button class="sw" role="switch" aria-checked="${!!c.real}" aria-label="Usar o microfone do computador" data-act="micreal"><span class="sw-k"></span></button><span>Usar o microfone do computador (fala ou assobia para ele)</span></div>${micErr?`<p class="warn">${esc(micErr)}</p>`:''}`);break;
  case'altifalante':sel_('impedancia',[[4,'4 Ω'],[8,'8 Ω (o mais comum)'],[16,'16 Ω'],[32,'32 Ω (auscultadores)']],'Impedância (a “resistência” da bobina)');sel_('potencia',[[.1,'0,1 W (miniatura)'],[.25,'0,25 W'],[.5,'0,5 W'],[1,'1 W'],[3,'3 W']],'Potência que aguenta');
    f.push(`<div class="swrow"><button class="sw" role="switch" aria-checked="${soundOn}" aria-label="Som do altifalante no computador" data-act="som"><span class="sw-k"></span></button><span>Ouvir no computador (com o relógio a correr)</span></div>`);break;
  case'pot':f.push(`<label class="f">Posição do cursor: <b data-pv>${Math.round(c.posicao)}%</b><input type="range" min="0" max="100" step="1" value="${c.posicao}" data-r="posicao" aria-label="Posição do cursor do ${esc(c.id)}">
      <span class="small" style="display:flex;justify-content:space-between"><span>todo para o lado A</span><span>todo para o lado B</span></span></label>`);
    chips('posicao',[[0,'0%'],[25,'25%'],[50,'50%'],[75,'75%'],[100,'100%']]);
    inp('valor','Valor total (entre A e B)',fmtOhm(c.valor).replace(/\s/g,''),'Os mais comuns: 1k, 10k, 100k');chips('valor',[[1000,'1k'],[5000,'5k'],[10000,'10k'],[50000,'50k'],[100000,'100k']]);
    sel_('potencia',[[.1,'0,1 W (trimmer)'],[.25,'1/4 W'],[.5,'1/2 W'],[1,'1 W']],'Potência que aguenta');break;
  case'npn':sel_('beta',[[50,'50'],[100,'100 (BC547 típico)'],[200,'200'],[300,'300']],'Ganho β: quantas vezes a corrente do coletor pode ser maior do que a da base');break;
  case'lampada':inp('tensao','Tensão nominal (V)',c.tensao);inp('potencia','Potência (W)',c.potencia);break}
  return f.join('')}
function readout(c){const r=sim.comp[c.id],cells=[];
  if(c.tipo==='motor'){const ip=inPin(c);cells.push(['Velocidade',fmt(Math.abs(r.rpm||0),0)+' rpm'],['Sentido',Math.abs(r.rpm||0)<1?'parado':r.rpm>0?'horário':'anti-horário'],['Corrente',fmtI(r.i)],['Tensão aos terminais',fmtV(Math.abs(r.va-r.vb))],['Tensão que ele gera',fmtV(Math.abs(r.fcem||0))],['Calor na bobina',fmt(r.p,2)+' W'])}
  else if(c.tipo==='microfone')cells.push(['Sinal agora',fmt((r.sinal||0)*1000,1)+' mV'],['Corrente',fmtI(r.i)],['Volume',Math.round(micLvl[c.id]!==undefined?micLvl[c.id]:c.nivel)+'%']);
  else if(c.tipo==='altifalante'){const a=spkS[c.id];cells.push(['Corrente agora',fmtI(r.i)],['Variação (som)',fmtI(a?Math.sqrt(a.ac2)*1.41:0)],['Potência',r.p<.1?fmt(r.p*1000,2)+' mW':fmt(r.p,2)+' W'])}
  else if(c.tipo==='pot'){const vv=k=>r.solto[k]?'solta':fmtV(k?r.vb:r.va);cells.push(['Ponta A',vv(0)],['Cursor (W)',fmtV(r.vw)],['Ponta B',vv(1)],['A → W',fmtOhm(r.ra)],['W → B',fmtOhm(r.rb)],['Corrente A→W',fmtI(r.ia)],['Corrente W→B',fmtI(r.ib)],['Potência',fmt(r.p,3)+' W'])}
  else if(c.tipo==='npn')cells.push(['Estado',r.modo],['Base → emissor',fmtV(r.v[1]-r.v[0])],['Corrente na base',fmtI(r.ib)],['Coletor → emissor',fmtV(r.v[2]-r.v[0])],['Corrente no coletor',fmtI(r.i)]);
  else if(c.tipo==='fonte')cells.push(['Tensão',fmtV(c.tensao)],['Corrente que dá',fmtI(r.i)],['Potência',fmt(r.p,2)+' W']);
  else{const ip=inPin(c),vv=k=>r.solto[k]?'solta':fmtV(k?r.vb:r.va);cells.push(['Entrada',vv(ip)],['Saída',vv(1-ip)],['Corrente',fmtI(r.i)]);if(c.tipo==='resistencia'||c.tipo==='lampada')cells.push(['Potência',fmt(r.p,3)+' W']);if(c.tipo==='condensador')cells.push(['Carregado com',fmtV(Math.abs(r.carga))])}
  return`<div class="exp">${cells.map(([a,b])=>`<div>${a}<strong>${esc(b)}</strong></div>`).join('')}</div>`}
const tx=(s,c)=>s.replace(/\{Z\}/g,c.tipo==='altifalante'?fmt(c.impedancia):'').replace(/\{V\}/g,c.tipo==='fonte'?fmt(c.tensao):'').replace(/\{VF\}/g,fmt(vfOf(c),2));
let lastSelKey='';
let rpKey='';
function renderPanel(){const P=$('insp'),k=mode+'|'+(sel?sel.k+sel.id:'')+'|'+(mode==='aprender'?lstep:''),top=P.scrollTop;renderPanel0();P.scrollTop=k===rpKey?top:0;rpKey=k}
function renderPanel0(){const P=$('insp');$('fnext').hidden=mode!=='placa';FL.classList.remove('wide','tall','big');FL.style.height='';clampFloat();$('ffoot').hidden=true;if(mode==='aprender'){$('ftitle').textContent=`Aprender · ${lstep+1}/${STEPS.length}`;renderLesson(P);return}const key=sel?sel.k+sel.id:'';if(key&&key!==lastSelKey&&flState.hidden){flState.hidden=false;applyFloat();renderToolbar()}lastSelKey=key;
  $('ftitle').textContent=!sel?'Como usar a placa':sel.k==='t'?'Texto '+sel.id:sel.k==='p'?'Pista '+sel.id:`${sel.id} · ${byId(sel.id)?TYPES[byId(sel.id).tipo].nome:''}`;
  if(!sel){P.innerHTML=`<div class="empty"><div class="tag">Montar</div><ol><li>Arrasta componentes da gaveta (à direita) para a placa; com “Pista” ligas os pinos.</li><li>Clica num componente para mudar os valores, rodá-lo ou apagá-lo.</li></ol>
    <div class="tag">Testar (procurar avarias)</div><ol><li>Começa pela fonte de energia: mede se tem tensão.</li><li>Segue o caminho: o componente laranja é o próximo a testar.</li><li>Em cada um, responde: a energia chega? E passa para o outro lado?</li><li>Onde a energia chega mas não passa, encontraste o problema.</li><li>A seta → no canto desta janela leva-te ao próximo componente a testar.</li></ol>${nmsgH()}</div>${placaHTML()}`;return}
  if(sel.k==='t'){const t=byTx(sel.id);P.innerHTML=`<div><div class="tag">Texto na placa · arrasta para mover</div></div><p>Texto impresso na placa (a “serigrafia”), como os nomes e avisos das placas reais. Não conduz eletricidade.</p>
    <label class="f">Texto<input id="txin" value="${esc(t.texto)}" maxlength="60"></label>
    <div><div class="tag" style="margin-bottom:6px">Tamanho</div><div class="chipset">${[[.3,'Pequeno'],[.5,'Normal'],[.8,'Grande'],[1.3,'Enorme']].map(([v,n])=>`<button data-txs="${v}" aria-pressed="${t.tamanho===v}">${n}</button>`).join('')}</div></div>
    <div class="row"><button class="btn" data-act="rot">Rodar 90°</button><button class="btn danger" data-act="del">Apagar</button></div>`;return}
  if(sel.k==='p'){const t=circ.pistas.find(p=>p.id===sel.id),ss=sim.segs.filter(s=>s.trace===t.id),i=ss.reduce((m,s)=>Math.max(m,Math.abs(s.i)),0);
    const lig=r=>r?`${esc(r.comp)} · pino ${esc(TYPES[byId(r.comp).tipo].pinos[r.pino])}`:'ponta livre / junção';
    P.innerHTML=`<div><div class="tag">Pista</div></div><p>Um caminho de cobre: tudo o que está ligado a ela tem a mesma tensão.${sim.tsolta[t.id]?' Está solta: não tem caminho até ao − da fonte (há algo aberto pelo meio), por isso não tem uma tensão definida e não passa corrente.':''}</p>
      <div class="exp"><div>Tensão<strong>${sim.tsolta[t.id]?'solta':fmtV(sim.tv[t.id])}</strong></div><div>Corrente<strong>${fmtI(i)}</strong></div></div>
      <p class="small">Começa em: ${lig(t.inicio)}<br>Acaba em: ${lig(t.fim)}</p>${mode==='placa'?'<div class="row"><button class="btn danger" data-act="del">Apagar pista</button></div>':''}`;return}
  const c=byId(sel.id),r=sim.comp[c.id],ty=TYPES[c.tipo],t=T(c.id);
  const warns=r.warn.map(w=>`<p class="warn">${esc(w)}</p>`).join('')+(c.queimado?'<p class="small" style="margin:0">Na vida real, uma peça queimada fica estragada e tem de ser trocada por uma nova. Aqui volta a funcionar assim que deixar de haver o que a queimou, para poderes experimentar valores.</p>':'')+(r.bypass?'<button class="btn pri" data-act="cut">Pôr em série (cortar a pista entre as pernas)</button>':'');
  const isF=c.tipo==='fonte';
  P.innerHTML=`<div class="tsec tfirst"><div class="tag">Testar ${esc(c.id)}</div>
    ${isF?'':`<div class="qrow"><span>A energia chega à entrada?</span>${qSw('chega',t.chega)}</div>`}
    <div class="qrow ${!isF&&t.chega!=='sim'?'off':''}"><span>${isF?`A fonte tem tensão (perto de ${fmt(c.tensao)} V)?`:'A corrente passa e sai do outro lado?'}</span>${qSw('passa',t.passa)}</div>${isF?'':`<p class="small" style="margin:-6px 0 0;visibility:${t.chega!=='sim'?'visible':'hidden'}">Responde primeiro à de cima: só dá para saber se passa depois de a energia chegar.</p>`}
    ${nmsgH()}</div>
    <div><div class="tag">${esc(ty.nome)} · arrasta na placa para mover</div></div><p>${esc(tx(ty.desc,c))}</p>${fieldsFor(c)}
    <div><div class="tag" style="margin-bottom:6px">Valores esperados (em relação ao − da fonte)</div><div id="rdo">${readout(c)}</div></div>${['condensador','microfone','altifalante','motor'].includes(c.tipo)?tCtl():''}${warns}
    <div class="tsec">    <details><summary>Como testar com o multímetro</summary><p>${esc(tx(ty.how,c))}</p></details>
    <label class="q"><span>As tuas notas</span><textarea id="nota" rows="2" placeholder="Ex.: medi 8,7 V na entrada">${esc(t.nota)}</textarea></label>
</div>
    <div class="row"><button class="btn" data-act="rot">Rodar 90°</button><button class="btn danger" data-act="del">Apagar</button></div>`;if(c.tipo==='resistencia')rcMount()}
const PLACAS=[[12.4,7.4,'Pequena'],[18,11,'Média'],[24,15,'Grande'],[32,20,'Enorme']];
function placaHTML(){const L=circ.placa.largura,A=circ.placa.altura,fora=circ.componentes.filter(c=>Math.abs(c.x)>L/2-.2||Math.abs(c.y)>A/2-.2).map(c=>c.id);
  return`<div class="psec"><div class="tag">Tamanho da placa</div><div class="chipset">${PLACAS.map(([w,h,n])=>`<button data-placa="${w}x${h}" aria-pressed="${w===L&&h===A}">${n} · ${fmt(w)}×${fmt(h)}</button>`).join('')}</div>
  <div class="tag" style="margin-top:6px">Cor da placa</div><div class="cores">${Object.entries(PLACA_CORES).map(([k,v])=>`<button class="cor" data-pcor="${k}" aria-pressed="${circ.placa.cor===k}" title="${k}" aria-label="Placa ${k}" style="background:#${v.toString(16).padStart(6,'0')}"></button>`).join('')}</div>
  <div class="row2"><label class="f">Largura<input type="number" id="plw" min="6" max="60" step="0.5" value="${L}"></label><label class="f">Altura<input type="number" id="plh" min="4" max="40" step="0.5" value="${A}"></label></div>
  ${fora.length?`<p class="warn">Fora da placa: ${esc(fora.join(', '))}. Arrasta-os para dentro ou aumenta a placa.</p>`:''}</div>`}
function setPlaca(w,h){w=Math.max(6,Math.min(60,+w||12.4));h=Math.max(4,Math.min(40,+h||7.4));edit(()=>{circ.placa.largura=w;circ.placa.altura=h})}
let nextMsg=null;
function irProximo(){const cur=sel&&sel.k==='c'?sel.id:'',n=TS.next,say=(id,t)=>{sel=id?{k:'c',id}:sel;nextMsg={id:id||cur,t};changed();const m=document.querySelector('#insp .nmsg');if(m)m.scrollIntoView({block:'nearest',behavior:'smooth'})};
  if(n&&n.id!==cur){nextMsg=null;sel={k:'c',id:n.id};changed();$('insp').scrollTop=0;return}
  if(n){say(n.id,n.tipo==='fonte'?'Este já é o próximo: responde primeiro se a fonte tem tensão (Sim, Não ou Não sei).':'Este já é o próximo a testar: responde primeiro às perguntas acima (a energia chega? e passa?).');return}
  const st=TS.status,falta=TS.order.find(c=>st[c.id]!=='ok'&&st[c.id]!=='bad'&&c.id!==cur),bad=TS.order.find(c=>st[c.id]==='bad');
  if(bad&&bad.id===cur){say(cur,`Encontraste o problema: a energia chega ao ${cur} mas não passa. Depois do ${cur} já não há energia, por isso não há próximo. Vê o Diagnóstico; se trocares a peça (ou mudares a resposta), o teste continua.`);return}
  if(bad&&bad.id!==cur){say(bad.id,`Não dá para continuar a partir daqui: a energia pára em ${bad.id}. Este é o suspeito; vê o Diagnóstico. Para continuar, corrige-o (ou muda as respostas).`);return}
  if(!falta){say(null,'Já testaste tudo o que dava para testar. Vê o resumo no separador Diagnóstico.');return}
  say(falta.id,`Não há um próximo “seguro”: a energia ainda não foi confirmada até à entrada de ${falta.id}. Confirma primeiro os componentes antes dele, ou testa-o diretamente se já sabes que a energia lá chega.`)}
const nmsgH=()=>nextMsg&&nextMsg.id===(sel&&sel.k==='c'?sel.id:'')?`<p class="warn nmsg">${esc(nextMsg.t)}</p>`:'';
const qSw=(q,v)=>`<div class="qsw"><button class="sw3" role="switch" data-q3="${q}" data-s="${v||'x'}" aria-checked="${v==='sim'}" aria-label="${v==='sim'?'Sim':'Não'}" title="${v?'Clica para trocar entre Sim e Não':'Ainda não confirmado: clica para Sim'}"><span class="sw-k"></span></button></div>`;
const segB=v=>[['sim','Sim'],['nao','Não'],['','Não sei']].map(([k,l])=>`<button data-v="${k}" aria-pressed="${v===k}">${l}</button>`).join('');
const insp=$('insp');
$('ffoot').addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;if(b.dataset.act==='lprev')lessonGo(lstep-1);if(b.dataset.act==='lnext')lessonGo(lstep+1);$('insp').scrollTop=0});
insp.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.la!==undefined){lessonAct(+b.dataset.la);return}if(b.dataset.act==='lprev'){lessonGo(lstep-1);return}if(b.dataset.act==='lnext'){lessonGo(lstep+1);return}
  if(b.dataset.q3&&sel){nextMsg=null;const t=Tw(sel.id),q=b.dataset.q3;t[q]=b.dataset.clr?'':t[q]==='sim'?'nao':'sim';if(q==='chega'&&t.chega!=='sim')t.passa='';save();TS=testState();buildFlow();styleAll();renderAll();return}
  const g=b.closest('.seg');if(g&&sel){nextMsg=null;const t=Tw(sel.id),q=g.dataset.q;t[q]=b.dataset.v;if(q==='chega'&&b.dataset.v!=='sim')t.passa='';save();TS=testState();buildFlow();styleAll();renderAll();return}
  const act=b.dataset.act;
  if(act==='next'){irProximo();return}
  if(act==='cut'){const c=byId(sel.id);edit(()=>{cortarPista(c)});return}
  if(act==='del')return apagar();if(act==='rot')return rodar();
  if(act==='fcor'){const c=byId(sel.id);edit(()=>{c.cor=b.dataset.v});return}
  if(b.dataset.txs){const t=byTx(sel.id);edit(()=>{t.tamanho=+b.dataset.txs});return}
  if(b.dataset.pcor){edit(()=>{circ.placa.cor=b.dataset.pcor});return}
  if(b.dataset.placa){const [w,h]=b.dataset.placa.split('x');setPlaca(w,h);return}
  if(act==='som'){soundOn=!soundOn;if(soundOn)audio();else sndSilence();renderPanel();return}
  if(act==='micreal'){const c=byId(sel.id);if(!c.real){micStart().then(ok=>{if(ok){micErr='';edit(()=>{c.real=true})}else renderPanel()})}else edit(()=>{c.real=false});return}
  if(act==='toggle'){const c=byId(sel.id);edit(()=>{c[b.dataset.k]=!c[b.dataset.k]});return}
  if(b.dataset.set){const c=byId(sel.id);edit(()=>{c[b.dataset.set]=parseFloat(b.dataset.v)})}});
insp.addEventListener('change',e=>{const el=e.target;if(el.id==='txin'){rSnap=false;return}if(el.id==='plw'||el.id==='plh'){setPlaca($('plw').value,$('plh').value);return}if(el.id==='nota'){build();return}if(el.dataset.r){rSnap=false;changed();return}if(!el.dataset.f||!sel)return;const c=byId(sel.id),k=el.dataset.f;let v=el.value;
  if(typeof TYPES[c.tipo].def[k]==='number'){v=(k==='valor'||k==='capacitancia')?parseNum(v):parseFloat(String(v).replace(',','.'));if(!(v>0)){el.setCustomValidity('Valor inválido');el.reportValidity();return}}
  edit(()=>{c[k]=v})});
let rSnap=false;
insp.addEventListener('input',e=>{const el=e.target;if(el.id==='txin'&&sel&&sel.k==='t'){const t=byTx(sel.id);if(!rSnap){snap();rSnap=true}t.texto=el.value.slice(0,60);save();build();renderJSON();return}if(el.dataset&&el.dataset.r&&sel){const c=byId(sel.id);if(!rSnap){snap();rSnap=true}c[el.dataset.r]=+el.value;
    sim=simular(circ,tState.t>0?{dt:DT,vc:tState.vc,st:tState.st,t:tState.t,mic:micLvl}:{});TS=testState();save();build();const ro=$('rdo');if(ro)ro.innerHTML=readout(c);const pv=insp.querySelector('[data-pv]');if(pv)pv.textContent=Math.round(c[el.dataset.r])+'%';renderDiag();renderJSON();return}if(e.target.id==='nota'&&sel){Tw(sel.id).nota=e.target.value;save();renderJSON()}});
const GRUPOS=[[0,'O básico'],[4,'Resistência e Lei de Ohm'],[8,'LEDs e potência'],[10,'Circuitos com ramos'],[12,'Tempo e transístores'],[15,'Ferramentas']];
const IC_OK='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function renderList(){const L=$('list');L.classList.toggle('steps',mode==='aprender');if(mode==='aprender'){$('listT').textContent=`Passos da visita · ${lstep+1} de ${STEPS.length}`;
  L.innerHTML=`<div class="sprog"><span style="width:${Math.round(lstep/(STEPS.length-1)*100)}%"></span></div>`+STEPS.map((s,i)=>{const g=GRUPOS.find(x=>x[0]===i),st=i===lstep?'cur':i<lstep?'done':'';
    return`${g?`<div class="sgrp">${g[1]}</div>`:''}<button class="step ${st}" data-step="${i}" ${i===lstep?'aria-current="step"':''}><span class="sn">${i<lstep?IC_OK:i+1}</span><span class="st">${s.t}</span></button>`}).join('');
  const c=L.querySelector('.cur');if(c&&c.scrollIntoView)c.scrollIntoView({block:'nearest'});return}
  const test=mode==='placa';$('listT').textContent=test?'Ordem de teste':'Componentes';
  const list=test?TS.order:circ.componentes;
  $('list').innerHTML=list.map(c=>`<button class="chip ${test?TS.status[c.id]:''} ${sel&&sel.id===c.id?'sel':''}" data-id="${esc(c.id)}">${esc(c.id)}</button>`).join('')||'<span class="small">Ainda não há componentes.</span>'}
$('list').addEventListener('pointerover',e=>{const b=e.target.closest('[data-id]');hoverHL(b?b.dataset.id:null)});
$('list').addEventListener('pointerleave',()=>hoverHL(null));
$('list').addEventListener('focusin',e=>{const b=e.target.closest('[data-id]');if(b)hoverHL(b.dataset.id)});
$('list').addEventListener('focusout',()=>hoverHL(null));
$('list').addEventListener('click',e=>{const st=e.target.closest('[data-step]');if(st){lessonGo(+st.dataset.step);return}const b=e.target.closest('[data-id]');if(b){sel={k:'c',id:b.dataset.id};changed()}});
function renderDiag(){let m;
  {m=[...TS.msgs];sim.avisos.filter(([id,t])=>/Queimad|Curto/.test(t)).forEach(([id,t])=>m.unshift(['bad',`${id}: ${t}`]));m.push(['sub','Simulação']);for(const f of circ.componentes.filter(c=>c.tipo==='fonte')){const r=sim.comp[f.id];m.push(['ok',`${f.id} (${fmt(f.tensao)} V) dá ${fmtI(r.i)} ao circuito.`])}
    sim.avisos.forEach(([id,t])=>m.push(['warn',`${id}: ${t}`]));if(!sim.avisos.length)m.push(['ok','Sem avisos: nenhum componente está a trabalhar fora dos seus limites.']);
    for(const t of circ.pistas)for(let i=1;i<t.pontos.length;i++)for(const c of circ.componentes)for(const k of pinIdx(c)){const q=pinPos(c,k).map(r2);
      const ligado=[t.inicio,t.fim].some(r=>r&&r.comp===c.id&&r.pino===k);const u=onSeg(q,t.pontos[i-1],t.pontos[i]);
      if(!ligado&&u!==null&&u>.02&&u<.98)m.push(['warn',`A pista ${t.id} passa por cima do pino ${TYPES[c.tipo].pinos[k]} de ${c.id} e fica ligada a ele. Se não era isso que querias, apaga-a e desenha-a por outro caminho.`])}
    const soltos=circ.componentes.filter(c=>{const r=sim.comp[c.id];return!sim.segs.some(s=>s.net===r.nets[0])||!sim.segs.some(s=>s.net===r.nets[1])});
    if(soltos.length)m.push(['warn',`Com pinos sem pista: ${soltos.map(c=>c.id).join(', ')}. Liga-os com “Desenhar pista”.`])}
  $('diag').innerHTML=m.map(([c,t])=>`<p class="${c}">${esc(t)}</p>`).join('')}
/* ---------- JSON ---------- */
const pretty=o=>JSON.stringify(o,null,2).replace(/\[\s+([-\d.e,\s]+?)\s+\]/g,(m,a)=>'['+a.replace(/\s+/g,' ').trim()+']').replace(/\{\s+("comp"[^{}]*?)\s+\}/g,(m,a)=>'{ '+a.replace(/\s+/g,' ')+' }');
function renderJSON(){const ta=$('json');if(document.activeElement!==ta)ta.value=pretty(circ);if(document.activeElement!==$('cname'))$('cname').value=circ.nome}
const jmsg=(t,bad)=>{$('jmsg').textContent=t;$('jmsg').style.color=bad?'var(--bad)':''};
function carregar(txt,origem){let j;try{j=JSON.parse(txt)}catch(e){jmsg('Não consegui ler: o texto não é JSON válido ('+e.message+').',true);return false}
  const r=normalizar(j);if(!r.circ){jmsg(r.erros.join(' '),true);return false}snap();circ=r.circ;sel=null;changed();
  jmsg(r.erros.length?`${origem} carregado, com avisos: ${r.erros.join(' ')}`:`${origem} carregado: ${circ.componentes.length} componentes e ${circ.pistas.length} pistas.`,r.erros.length>0)}
$('japply').addEventListener('click',()=>carregar($('json').value,'Texto'));
$('jfile').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;if(mode==='aprender')setMode('placa');trocarCircuito();const rd=new FileReader();rd.onload=()=>{if(carregar(String(rd.result),'Ficheiro')===false)mostrarErroJSON()};rd.readAsText(f);e.target.value=''});
$('jcopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(pretty(circ));jmsg('Copiado.')}catch(e){$('json').select();jmsg('Não deu para copiar sozinho: o texto ficou selecionado, carrega Ctrl+C.')}});
$('jdown').addEventListener('click',()=>{try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([pretty(circ)],{type:'application/json'}));
  a.download=(circ.nome||'circuito').replace(/[^\wÀ-ÿ -]/g,'').trim().replace(/\s+/g,'-')+'.json';document.body.appendChild(a);a.click();a.remove();jmsg('Descarregado para a pasta de transferências.')}catch(e){jmsg('Este sítio não deixa descarregar. Usa Copiar.',true)}});
$('cname').addEventListener('change',e=>{edit(()=>{circ.nome=e.target.value.slice(0,80)})});
/* ---------- modo Aprender: visita guiada ---------- */
let userCirc=null,lstep=0,LHL={c:new Set(),p:new Set()};
const LBASE={formato:FORMATO,versao:1,nome:'Aula: circuito básico',componentes:[
  {id:'V1',tipo:'fonte',x:-4.5,y:0,rot:90,tensao:9},
  {id:'SW1',tipo:'interruptor',x:-2,y:-2.5,rot:0,ligado:true},
  {id:'R1',tipo:'resistencia',x:1,y:-2.5,rot:0,valor:470,potencia:.25},
  {id:'LED1',tipo:'led',x:3.5,y:-2.5,rot:0,cor:'vermelho'}],
 pistas:[{id:'P1',pontos:[[-4.5,-.9],[-4.5,-2.5],[-2.6,-2.5]],inicio:{comp:'V1',pino:0},fim:{comp:'SW1',pino:0}},
  {id:'P2',pontos:[[-1.4,-2.5],[.4,-2.5]],inicio:{comp:'SW1',pino:1},fim:{comp:'R1',pino:0}},
  {id:'P3',pontos:[[1.6,-2.5],[2.9,-2.5]],inicio:{comp:'R1',pino:1},fim:{comp:'LED1',pino:0}},
  {id:'P4',pontos:[[4.1,-2.5],[5,-2.5],[5,2.5],[-4.5,2.5],[-4.5,.9]],inicio:{comp:'LED1',pino:1},fim:{comp:'V1',pino:1}}]};
function addParalelo(c){
  c.componentes.push({id:'R2',tipo:'resistencia',x:.75,y:0,rot:0,valor:1000,potencia:.25},{id:'LED2',tipo:'led',x:4,y:0,rot:0,cor:'verde'});
  c.pistas.push({id:'P5',pontos:[[-.5,-2.5],[-.5,0],[.15,0]],inicio:null,fim:{comp:'R2',pino:0}},
    {id:'P6',pontos:[[1.35,0],[3.4,0]],inicio:{comp:'R2',pino:1},fim:{comp:'LED2',pino:0}},
    {id:'P7',pontos:[[4.6,0],[5,0]],inicio:{comp:'LED2',pino:1},fim:null})}
const L_=id=>circ.componentes.find(c=>c.id===id);
const setV=v=>c=>{L_('V1').tensao=v},setR=v=>c=>{L_('R1').valor=v};
const virarLED=()=>{const d=L_('LED1');d.rot=d.rot?0:180;for(const t of circ.pistas)for(const k of['inicio','fim'])if(t[k]&&t[k].comp==='LED1')t[k].pino=1-t[k].pino};
const ALL=['V1','SW1','R1','LED1'];
const trocar=n=>c=>{const j=JSON.parse(JSON.stringify(n));for(const k of Object.keys(c))delete c[k];Object.assign(c,j)};
const QBASE=(()=>{const j=JSON.parse(JSON.stringify(PISCA)),keep=['V1','RC1','LED1','Q1','RB1'],kp=['P1','P2','P3','P4','P5','P6','P7','P8'];
  j.nome='Aula: o transístor como interruptor';j.componentes=j.componentes.filter(c=>keep.includes(c.id));j.pistas=j.pistas.filter(p=>kp.includes(p.id));
  for(const c of j.componentes)c.x+=2.5;for(const p of j.pistas){p.pontos=p.pontos.map(([x,y])=>[x+2.5,y]);if(p.id==='P1'||p.id==='P2')p.pontos[2][0]=0}
  return j})();
const addCond=c=>{c.componentes.push({id:'C1',tipo:'condensador',x:0,y:2.5,rot:180,capacitancia:470e-6,variante:'eletrolitico',tensao_max:16})};
const setRB=v=>()=>{L_('RB1').valor=v};
const setCs=v=>()=>{L_('C1').capacitancia=v;L_('C2').capacitancia=v;tClear();timeRun=true;tLast=clock.getElapsedTime()};
const recomecar=()=>{tClear();timeRun=true;tLast=clock.getElapsedTime()};
const STEPS=[
 {t:'O teu primeiro circuito',hl:{c:ALL,p:['P1','P2','P3','P4']},
  h:'Isto é um circuito simples: uma <b>fonte</b> (V1), um <b>interruptor</b> (SW1), uma <b>resistência</b> (R1) e um <b>LED</b> (LED1), ligados por <b>pistas</b> de cobre.<br><br>A corrente sai do <b>+</b> da fonte, dá a volta pelas pistas e regressa ao <b>−</b>. Tem de ser um <b>caminho fechado</b>, como uma pista de corridas.<br><br>Passa o rato por cima das pistas e dos componentes para veres os números de cada um.'},
 {t:'Tensão: volts (V)',hl:{c:['V1'],p:['P1']},acts:[['3 V',setV(3)],['5 V',setV(5)],['9 V',setV(9)],['12 V',setV(12)]],
  h:'A <b>tensão</b> é a “pressão” elétrica: a força que empurra a corrente. Mede-se em <b>volts</b> (V).<br><br>A fonte V1 tem agora <b>{VS:V1}</b>. As etiquetas amarelas mostram a tensão de cada pista em relação ao − da fonte: a pista P1, logo à saída do +, está a <b>{V:P1}</b>.<br><br>Experimenta mudar a fonte e vê os números (e o brilho do LED) a mudar.'},
 {t:'Corrente: amperes (A)',hl:{c:['R1','LED1'],p:['P1','P2','P3','P4']},acts:[['Fonte de 3 V',setV(3)],['Fonte de 9 V',setV(9)],['Fonte de 12 V',setV(12)]],
  h:'A <b>corrente</b> é a quantidade de eletricidade que passa por segundo, como o caudal de água num cano. Mede-se em <b>amperes</b> (A).<br><br>1 A é muito para eletrónica, por isso usa-se o <b>miliampere</b>: 1 A = 1000 mA.<br><br>As bolinhas amarelas são a corrente: quanto mais depressa andam, mais corrente passa. Agora passam <b>{I:R1}</b> pelo circuito. Muda a fonte e repara na velocidade.'},
 {t:'Circuito aberto',setup:c=>{c.componentes[1].ligado=false},hl:{c:['SW1'],p:['P1','P2']},acts:[['Ligar / desligar o SW1',()=>{const s=L_('SW1');s.ligado=!s.ligado}]],
  h:'O interruptor SW1 está agora <b>{SW:SW1}</b>.<br><br>Com ele desligado, a corrente pára em <b>todo</b> o circuito, porque deixa de haver caminho de volta: passam <b>{I:R1}</b>.<br><br>Mas a pista P1, antes do interruptor, continua a <b>{V:P1}</b>. A <b>tensão continua lá</b>, como a pressão num cano com a torneira fechada. As pistas depois do interruptor ficam “soltas”: não têm ligação a nada que lhes dê tensão.'},
 {t:'Resistência: ohms (Ω)',hl:{c:['R1'],p:[]},acts:[['220 Ω',setR(220)],['470 Ω',setR(470)],['1 kΩ',setR(1000)],['10 kΩ',setR(10000)]],
  h:'A <b>resistência</b> trava a corrente, como um cano mais estreito. Mede-se em <b>ohms</b> (Ω); 1 kΩ = 1000 Ω.<br><br>Mais ohms, menos corrente. A R1 tem <b>{R:R1}</b> e deixa passar <b>{I:R1}</b>.<br><br>O valor está escrito nas <b>riscas coloridas</b>: {B:R1}. Troca a resistência e vê as cores, a corrente e o brilho do LED mudarem.'},
 {t:'As cores da resistência',custom:'rc',hl:{c:['R1'],p:[]},
  h:'O valor de uma resistência está pintado nela, em <b>riscas coloridas</b>. Cada cor é um número (preto 0, castanho 1, vermelho 2, laranja 3, amarelo 4, verde 5, azul 6, violeta 7, cinzento 8, branco 9).<br><br>As duas primeiras riscas são os algarismos, a terceira diz quantos zeros juntar e a quarta diz a tolerância. Escreve um valor ou escolhe as cores, e vê a R1 da placa mudar.'},
 {t:'A tensão “cai” na resistência',hl:{c:['R1'],p:['P2','P3']},acts:[['220 Ω',setR(220)],['470 Ω',setR(470)],['1 kΩ',setR(1000)]],
  h:'Antes da R1, a pista P2 está a <b>{V:P2}</b>. Depois dela, a pista P3 está só a <b>{V:P3}</b>.<br><br>A resistência “ficou” com <b>{VR:R1}</b>. Chama-se <b>queda de tensão</b>, e o que sobra vai para o LED.<br><br>É por isso que, ao medir com o multímetro, a tensão vai baixando à medida que avanças no circuito, e é assim que se descobre onde está um problema.'},
 {t:'A Lei de Ohm',hl:{c:['R1'],p:['P2','P3']},acts:[['Fonte 5 V',setV(5)],['Fonte 9 V',setV(9)],['Fonte 12 V',setV(12)],['R1 = 470 Ω',setR(470)],['R1 = 1 kΩ',setR(1000)]],
  h:'As três coisas estão ligadas por uma regra simples, a <b>Lei de Ohm</b>:<br><b>Corrente = Tensão ÷ Resistência</b> (I = V ÷ R).<br><br>Na R1: <b>{VR:R1} ÷ {R:R1} = {I:R1}</b>.<br><br>Mais tensão, mais corrente; mais resistência, menos corrente. Experimenta os botões e confirma a conta.'},
 {t:'O LED só conduz num sentido',hl:{c:['LED1'],p:['P3','P4']},acts:[['Virar o LED ao contrário',virarLED],['Fonte de 1,5 V',setV(1.5)],['Fonte de 9 V',setV(9)]],
  h:'Um LED é um <b>díodo</b>: só deixa passar corrente do <b>ânodo</b> (+, a perna comprida) para o <b>cátodo</b> (−). E precisa de uma tensão mínima para acender: uns 1,8 V no vermelho.<br><br>Agora o LED recebe <b>{VR:LED1}</b> e passam <b>{I:LED1}</b>.<br><br>Vira-o ao contrário: a corrente pára. Depois volta a virá-lo e experimenta uma fonte de 1,5 V, que não chega para ele acender.'},
 {t:'Potência: watts (W)',hl:{c:['R1'],p:[]},acts:[['Fonte de 9 V',setV(9)],['Fonte de 15 V',setV(15)],['Fonte de 24 V',setV(24)]],
  h:'A <b>potência</b> é quanta energia um componente gasta por segundo. Quase toda vira calor (ou luz, no LED). Mede-se em <b>watts</b> (W):<br><b>Potência = Tensão × Corrente</b> (P = V × I).<br><br>A R1 gasta <b>{VR:R1} × {I:R1} = {P:R1}</b>.<br><br>Uma resistência comum aguenta 0,25 W. Com 15 V passa disso e começa a <b>aquecer</b> (sai fumo). Com 24 V gasta mais do dobro e <b>queima</b>: abre o circuito e a corrente pára. Experimenta os três botões; ao voltar aos 9 V, a R1 volta a funcionar.'},
 {t:'Em paralelo: dois caminhos',setup:addParalelo,hl:{c:['V1','R1','LED1','R2','LED2'],p:['P5','P6','P7']},
  h:'Juntei um segundo ramo: a R2 (1 kΩ) e um LED verde. Agora a corrente tem <b>dois caminhos</b> e divide-se:<br>• ramo de cima: <b>{I:R1}</b><br>• ramo de baixo: <b>{I:R2}</b><br><br>A fonte dá a <b>soma</b> dos dois: <b>{I:V1}</b>.<br><br>Os dois ramos recebem a mesma tensão da fonte. Como a R2 é maior, passa menos corrente por ela e o LED verde brilha menos.'},
 {t:'Onde pôr o interruptor?',setup:addParalelo,hl:{c:['SW1','SW2'],p:[]},
  acts:[['Ligar / desligar o SW1',()=>{const s=L_('SW1');s.ligado=!s.ligado}],['Pôr um interruptor só no ramo verde',()=>{if(!L_('SW2'))circ.componentes.push({id:'SW2',tipo:'interruptor',x:2.25,y:0,rot:0,ligado:true})}],['Ligar / desligar o SW2',()=>{const s=L_('SW2');if(s)s.ligado=!s.ligado}]],
  h:'O SW1 está no caminho <b>comum</b> aos dois ramos: desligá-lo apaga os <b>dois</b> LEDs, porque a corrente de ambos tem de passar por ele.<br><br>Para controlar só um LED, o interruptor tem de estar <b>dentro do ramo</b> desse LED.<br><br>Põe um interruptor no ramo verde e desliga-o: o LED vermelho continua aceso.'},
 {t:'O condensador no tempo',setup:addCond,tempo:true,vel:.25,hl:{c:['C1','LED1'],p:['P4']},
  h:'Pus um <b>condensador</b> (C1, 470 µF) no caminho de volta. Um condensador é como um <b>balde</b>: enche-se de carga e, quando está cheio, já não entra mais nada.<br><br>Até agora tudo era instantâneo. Aqui o <b>tempo</b> conta: o relógio aqui em baixo está a correr (em câmara lenta). Vai a <b>{T:0}</b>.<br><br>No início o condensador está vazio e deixa passar corrente: o LED acende. À medida que enche, a corrente diminui até parar e o LED apaga. Agora tem <b>{VC:C1}</b> e passam <b>{I:LED1}</b>.<br><br>Um condensador <b>não deixa passar corrente contínua</b> de forma permanente: só enquanto está a carregar. Carrega em ↻ para o esvaziar e ver outra vez.'},
 {t:'O transístor: um interruptor eletrónico',setup:trocar(QBASE),hl:{c:['Q1','RB1'],p:['P8']},acts:[['Base com 22 kΩ',setRB(22000)],['Base com 470 kΩ',setRB(470000)],['Base com 10 MΩ',setRB(1e7)]],
  h:'O <b>transístor NPN</b> (Q1) tem três pernas: <b>coletor</b> (C), <b>base</b> (B) e <b>emissor</b> (E). Uma corrente <b>pequena</b> a entrar pela base controla uma corrente <b>grande</b> do coletor para o emissor. É um interruptor que se liga com eletricidade, sem dedos.<br><br>Agora entram <b>{IB:Q1}</b> na base e passam <b>{IC:Q1}</b> pelo LED. Estado: <b>{Q:Q1}</b>.<br><br>• <b>Saturação</b>: interruptor fechado, LED aceso no máximo.<br>• <b>Ativo</b>: a corrente do coletor é cerca de 100 vezes a da base (o “ganho”).<br>• <b>Corte</b>: base sem corrente, interruptor aberto.<br><br>Muda a resistência da base e vê o LED a reagir.'},
 {t:'Pisca-pisca com dois transístores',setup:trocar(PISCA),tempo:true,hl:{c:['Q1','Q2','C1','C2'],p:[]},acts:[['Condensadores de 22 µF',setCs(22e-6)],['47 µF',setCs(47e-6)],['100 µF',setCs(100e-6)]],
  h:'Juntando as duas coisas, faz-se um <b>pisca-pisca</b> (chama-se <b>multivibrador astável</b>). Cada transístor liga o seu LED, e cada condensador, ao carregar, <b>desliga o outro</b> transístor durante algum tempo. Assim ficam a revezar-se sozinhos, para sempre.<br><br>Q1 está em <b>{Q:Q1}</b> e Q2 em <b>{Q:Q2}</b>. Tempo: <b>{T:0}</b>.<br><br>Cada LED fica aceso mais ou menos <b>0,7 × R × C</b> segundos (a resistência da base vezes o condensador). Com 22 kΩ e 47 µF dá uns 0,7 s; agora os condensadores têm {C:C1}. Condensadores maiores, pisca mais devagar.<br><br>Era isto que querias com um só condensador: para piscar é preciso um circuito que <b>volte a esvaziá-lo</b>, e aqui são os transístores que o fazem.'},
 {t:'O multímetro',custom:'mm',hl:{c:['V1'],p:[]},
  h:'O <b>multímetro</b> é a ferramenta para medir tudo o que aprendeste: tensão, corrente e resistência. Tem um <b>seletor</b> que escolhe o que medir e <b>duas pontas</b>: a preta vai sempre à tomada <b>COM</b>; a vermelha muda conforme o modo.<br><br>Roda o seletor (arrasta o botão, clica num modo ou usa as setas) e vê para que serve cada posição. O visor mostra o que mediria no circuito da aula, e o componente medido fica realçado na placa.'},
 {t:'Agora é contigo',hl:{c:[],p:[]},acts:[['Levar este circuito para a Placa','editar'],['Voltar ao meu circuito','sair']],
  h:'Já conheces o essencial:<br>• <b>Tensão</b> (V, volts): a força que empurra.<br>• <b>Corrente</b> (A, amperes): o que passa.<br>• <b>Resistência</b> (Ω, ohms): o que trava.<br>• <b>Potência</b> (W, watts): o que se gasta.<br><br>E as duas contas: <b>I = V ÷ R</b> e <b>P = V × I</b>.<br><br>Podes levar este circuito para o modo Editar e experimentar à vontade, ou voltar ao teu circuito.'}
];
function lessonGo(i){lstep=Math.max(0,Math.min(STEPS.length-1,i));const s=STEPS[lstep],c=JSON.parse(JSON.stringify(LBASE));if(s.setup)s.setup(c);
  if(flState.hidden||flState.min){flState.hidden=false;flState.min=false;flState.x=12;flState.y=12}applyFloat();renderToolbar();
  if(!showV&&(s.etiquetas||/\{V:|etiqueta/i.test(s.h))){showV=true;syncV()}
  tClear();tSpeed=s.vel||1;circ=normalizar(c).circ;sel=null;LHL={c:new Set(s.hl.c),p:new Set(s.hl.p)};changed();if(s.tempo){timeRun=true;tLast=clock.getElapsedTime()}tUI()}
function lfill(h){return h.replace(/\{(\w+):(\w+)\}/g,(m,k,id)=>{const c=L_(id),r=sim.comp[id];
  switch(k){case'V':return sim.tsolta[id]?'solta (sem tensão definida)':fmtV(sim.tv[id]||0);case'VS':return c?fmtV(c.tensao):'?';case'I':return r?fmtI(r.i):'0 mA';
    case'VR':return r?fmtV(Math.abs(r.va-r.vb)):'?';case'R':return c?fmtOhm(c.valor):'?';case'P':return r?fmt(Math.abs(r.va-r.vb)*Math.abs(r.i),3)+' W':'?';
    case'SW':return c&&c.ligado?'ligado':'desligado';case'VC':return r?fmtV(Math.abs(r.carga||0)):'0 V';case'Q':return r?r.modo:'?';case'IB':return r?fmtI(r.ib||0):'?';case'IC':return r?fmtI(r.i):'?';case'T':return fmt(tState.t,2)+' s';case'C':return c?fmt(c.capacitancia*1e6)+' µF':'?';case'B':return c?bandas(c.valor).map(b=>b[0]).join(', '):''}return m})}
function renderLesson(P){const s=STEPS[lstep];
  const warns=[...LHL.c].flatMap(id=>sim.comp[id]?sim.comp[id].warn.map(w=>`<p class="warn">${esc(id)}: ${esc(w)}</p>`):[]).join('');
  P.innerHTML=`<div class="tag">Passo ${lstep+1} de ${STEPS.length}</div><h2>${s.t}</h2><p>${lfill(s.h)}</p>${s.tempo?tCtl():''}${s.custom==='mm'?'<div id="mm"></div>':''}${s.custom==='rc'?'<div id="rc" style="display:flex;flex-direction:column;gap:12px"></div>':''}${warns}
    ${s.acts?`<div><div class="tag" style="margin-bottom:6px">Experimenta</div><div class="chipset">${s.acts.map((a,i)=>`<button data-la="${i}">${a[0]}</button>`).join('')}</div></div>`:''}`;
  const ft=$('ffoot');ft.hidden=false;ft.innerHTML=(lstep?'<button class="btn" data-act="lprev">← Anterior</button>':'')+(lstep<STEPS.length-1?'<button class="btn pri" data-act="lnext" style="margin-left:auto">Seguinte →</button>':'');
  FL.classList.add('wide','tall');if(s.custom==='mm'){FL.classList.add('big');flState.x=12}clampFloat();tUI();if(s.custom==='mm')mmMount();if(s.custom==='rc')rcMount()}
function lessonAct(i){const a=STEPS[lstep].acts[i][1];if(a==='editar'){trocarCircuito();const lc=circ;circ=userCirc;userCirc=null;mode='placa';snap();circ=lc;circ.nome='Circuito da aula';sel=null;setTool('sel');changed();return}
  if(a==='sair'){setMode('placa');return}a();changed()}
function setMode(m){if(m===mode)return;guardarFicheiro(!recusou);tClear();if(mode==='aprender'&&userCirc){circ=userCirc;userCirc=null}mode=m;sel=null;setTool('sel');
  if(m==='aprender'){userCirc=circ;flState.hidden=false;flState.min=false;applyFloat();lessonGo(0);return}changed()}

/* ---------- multímetro interativo (modo Aprender) ---------- */
let mmPos=1;
const MM=[
 {k:'off',lab:'OFF',nome:'Desligado',hl:[],jack:[],
  para:'O multímetro está desligado.',como:'Roda o seletor para escolher o que queres medir. No fim, volta sempre a pô-lo em OFF para não gastar a pilha dele.'},
 {k:'vdc',lab:'V⎓',nome:'Tensão contínua (V⎓)',hl:['V1'],jack:['com','v'],ler:()=>[(+L_('V1').tensao).toFixed(2),'V'],
  para:'Medir tensão de pilhas, baterias, carregadores USB e de qualquer ponto de uma placa. É o modo que mais vais usar para encontrar avarias.',
  como:'Circuito <b>ligado</b>. Ponta preta no − da fonte (ou em GND) e ponta vermelha no ponto que queres medir. O multímetro fica <b>ao lado</b> do circuito (em paralelo): não precisas de cortar nada.',
  escala:'Os números deste setor (por exemplo 200m, 2, 20, 200, 600) são <b>escalas</b> do mesmo modo: escolhe a primeira maior do que o valor que esperas. Para uma pilha de 9 V, usa 20. Muitos multímetros escolhem a escala sozinhos (“auto”).',
  aqui:()=>`Nos terminais da fonte V1 mediria <b>${fmtV(L_('V1').tensao)}</b>.`},
 {k:'vac',lab:'V~',nome:'Tensão alternada (V~)',hl:[],jack:['com','v'],ler:()=>['230','V~'],
  para:'Medir tensão alternada, como a das tomadas de casa (230 V em Portugal). Placas com pilhas e USB não têm tensão alternada.',
  como:'Igual à tensão contínua: pontas em paralelo, preta em COM e vermelha em VΩmA.',
  aviso:'<b>Perigo:</b> 230 V pode matar. Não meças tomadas nem aparelhos ligados à rede sem formação e um multímetro próprio para isso (categoria CAT III).',
  aqui:()=>'O circuito da aula só tem corrente contínua, por isso aqui não mediria nada.'},
 {k:'ohm',lab:'Ω',nome:'Resistência (Ω)',hl:['R1'],jack:['com','v'],ler:()=>{const v=L_('R1').valor;return v>=1000?[fmt(v/1000,2).replace(',','.'),'kΩ']:[String(v),'Ω']},
  para:'Medir o valor de uma resistência, ver se uma lâmpada tem o filamento inteiro ou se um fio está partido.',
  como:'Circuito <b>desligado</b> (sem pilha). Se puderes, tira o componente da placa, porque os outros componentes ligados a ele alteram a medida. Encosta uma ponta em cada perna; aqui não há + nem −.',
  escala:'“OL” no visor quer dizer resistência enorme: o caminho está <b>aberto</b> (fio partido, resistência queimada).',
  aqui:()=>`Na R1, fora do circuito, mediria <b>${fmtOhm(L_('R1').valor)}</b>; confirma pelas cores: ${bandas(L_('R1').valor).map(b=>b[0]).join(', ')}.`},
 {k:'dio',lab:'dio',nome:'Díodo e continuidade',hl:['LED1'],jack:['com','v'],ler:()=>['1.80','V'],
  para:'Duas coisas no mesmo sítio. <b>Continuidade:</b> o multímetro apita se os dois pontos estiverem ligados, o que serve para ver se uma pista ou um fio estão inteiros. <b>Díodo:</b> testa díodos e LEDs.',
  como:'Circuito <b>desligado</b>. Para um LED: ponta vermelha no ânodo (perna comprida), preta no cátodo. Mostra ~1,8 V (e às vezes o LED acende fraquinho). Ao contrário, deve mostrar OL. Se der 0 nos dois sentidos, o díodo está em curto; se der OL nos dois, está aberto.',
  aqui:()=>'No LED1 vermelho mediria cerca de <b>1,8 V</b> num sentido e OL no outro.'},
 {k:'ma',lab:'mA⎓',nome:'Corrente pequena (mA⎓)',hl:['R1','LED1'],jack:['com','v'],ler:()=>[(Math.abs(sim.comp.R1?sim.comp.R1.i:0)*1000).toFixed(1),'mA'],
  para:'Medir quanta corrente passa num caminho, até umas centenas de miliamperes (LEDs, sensores, pequenos circuitos).',
  como:'Aqui é diferente: tens de <b>abrir o circuito</b> e pôr o multímetro <b>no meio</b>, para a corrente passar por dentro dele (em série). Por exemplo, tira uma perna da resistência da placa e liga as pontas uma de cada lado da abertura.',
  aviso:'<b>Erro clássico:</b> neste modo, nunca encostes as pontas aos dois lados de uma fonte, como farias para medir tensão. Isso é um curto-circuito através do multímetro e queima o fusível dele.',
  aqui:()=>`No caminho da R1 e do LED1 mediria <b>${fmtI(sim.comp.R1?sim.comp.R1.i:0)}</b>, igual antes e depois da resistência.`},
 {k:'a10',lab:'10A',nome:'Corrente grande (10 A⎓)',hl:[],jack:['com','a10'],ler:()=>['0.03','A'],
  para:'Medir correntes grandes, como as de motores, lâmpadas ou fitas de LEDs, até 10 A.',
  como:'Também em série, como na corrente pequena, mas a ponta vermelha muda para a tomada <b>10A</b>. Se não sabes quanta corrente vai passar, começa sempre aqui e só depois passa para mA.',
  aviso:'Medições curtas: com correntes perto de 10 A, não mais de uns 10 segundos de cada vez. No fim, volta a pôr a ponta vermelha em VΩmA, senão a próxima medida de tensão faz um curto.',
  aqui:()=>`O circuito da aula puxa só ${fmtI(sim.comp.R1?sim.comp.R1.i:0)}, que nesta escala aparece como 0,03 A (pouco preciso). Para este circuito, o modo mA é melhor.`}];
function mmAng(i){return -90+i*360/MM.length}
function mmSVG(){const m=MM[mmPos],cx=150,cy=262,ON='#e0362c',jx={a10:75,com:150,v:225};
  const pos=(i,r)=>{const a=mmAng(i)*Math.PI/180;return[cx+r*Math.cos(a),cy+r*Math.sin(a)]};
  const rd=m.ler?m.ler():['',''];
  const labs=MM.map((o,i)=>{const [x,y]=pos(i,96),[x1,y1]=pos(i,70),[x2,y2]=pos(i,80),on=i===mmPos;
    const txt=o.k==='dio'?`<path d="M${x-12} ${y}h6m0-6v12l9-6z m9-6v12" fill="${on?'#f5c400':'#ddd'}" stroke="${on?'#f5c400':'#ddd'}" stroke-width="1.5"/><path d="M${x+7} ${y-5}q4 5 0 10M${x+11} ${y-8}q6 8 0 16" fill="none" stroke="${on?'#f5c400':'#ddd'}" stroke-width="1.4"/>`
      :`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="700" fill="${on?'#f5c400':'#e8e8e8'}">${o.lab}</text>`;
    return`<g data-mm="${i}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="19" fill="transparent"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${on?'#f5c400':'#999'}" stroke-width="3"/>${txt}</g>`}).join('');
  const [px,py]=pos(mmPos,48);
  const jack=(k,lab,red)=>{const on=m.jack.includes(k),col=k==='com'?'#111':ON;
    return`<circle cx="${jx[k]}" cy="402" r="15" fill="#1a1a1a" stroke="${red?ON:'#666'}" stroke-width="3"/><circle cx="${jx[k]}" cy="402" r="6" fill="#444"/>
    ${on?`<circle cx="${jx[k]}" cy="402" r="9" fill="${col}" stroke="#fff" stroke-width="1.5"/><path d="M${jx[k]} 411v28" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`:''}
    <text x="${jx[k]}" y="${k==='com'?378:378}" text-anchor="middle" font-size="12" font-weight="700" fill="#e8e8e8">${lab}</text>`};
  return`<svg viewBox="0 0 300 450" width="100%" style="max-width:300px;display:block;margin:0 auto;touch-action:none" role="img" aria-label="Multímetro no modo ${m.nome}">
  <rect x="6" y="6" width="288" height="438" rx="30" fill="#f2b705"/><rect x="22" y="22" width="256" height="406" rx="18" fill="#2b2e31"/>
  <rect x="42" y="40" width="216" height="92" rx="8" fill="#9fb08a" stroke="#1c1f21" stroke-width="4"/>
  <text x="230" y="102" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="46" font-weight="700" fill="#1d2418" opacity="${m.k==='off'?0:1}">${rd[0]}</text>
  <text x="240" y="122" text-anchor="end" font-size="15" font-weight="700" fill="#1d2418">${rd[1]}</text>
  ${m.k==='dio'?'<text x="58" y="62" font-size="12" font-weight="700" fill="#1d2418">·)) díodo</text>':''}
  <text x="150" y="152" text-anchor="middle" font-size="12" fill="#c9c9c9" letter-spacing="1">multímetro</text>
  <circle cx="${cx}" cy="${cy}" r="62" fill="#1c1d1f" stroke="#555" stroke-width="2"/>${labs}
  <g data-knob style="cursor:grab"><circle cx="${cx}" cy="${cy}" r="44" fill="#3a3d41" stroke="#666" stroke-width="2"/>
  <rect x="${cx-9}" y="${cy-44}" width="18" height="88" rx="8" fill="#55595e" transform="rotate(${mmAng(mmPos)+90} ${cx} ${cy})"/>
  <line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="#f5c400" stroke-width="4" stroke-linecap="round"/></g>
  ${jack('a10','10A',true)}${jack('com','COM',false)}${jack('v','VΩmA',true)}</svg>`}
function mmInfo(){const m=MM[mmPos],J={com:'COM (ponta preta)',v:'VΩmA (ponta vermelha)',a10:'10A (ponta vermelha)'};
  return`<h3 style="margin:4px 0 0;font-size:18px">${m.nome}</h3><p>${m.para}</p>
  ${m.jack.length?`<p class="small" style="font-size:14px"><b>Pontas:</b> ${m.jack.map(j=>J[j]).join(' + ')}</p>`:''}
  <p><b>Como medir:</b> ${m.como}</p>${m.escala?`<p class="small" style="font-size:14px">${m.escala}</p>`:''}
  ${m.aviso?`<p class="warn">${m.aviso}</p>`:''}${m.aqui?`<p style="border-left:4px solid var(--cur);padding-left:10px">${m.aqui()}</p>`:''}
  <div class="row" style="justify-content:center"><button class="btn" data-mmstep="-1" aria-label="Rodar para a esquerda">◀ Rodar</button><button class="btn" data-mmstep="1" aria-label="Rodar para a direita">Rodar ▶</button></div>`}
function mmSet(i){mmPos=(i+MM.length)%MM.length;LHL={c:new Set(MM[mmPos].hl),p:new Set()};styleAll();const el=document.getElementById('mm');if(!el)return;const fb=$('insp'),top=fb.scrollTop;el.querySelector('.mmsvg').innerHTML=mmSVG();el.querySelector('.mminfo').innerHTML=mmInfo();fb.scrollTop=top}
function mmMount(){const el=document.getElementById('mm');if(!el)return;el.innerHTML=`<div class="mmsvg">${mmSVG()}</div><div class="mminfo" style="display:flex;flex-direction:column;gap:10px">${mmInfo()}</div>`;
  {const inf=el.querySelector('.mminfo'),keep=mmPos;let h=0;for(let k=0;k<MM.length;k++){mmPos=k;inf.innerHTML=mmInfo();h=Math.max(h,inf.offsetHeight)}mmPos=keep;inf.innerHTML=mmInfo();inf.style.minHeight=h+'px'}
  LHL={c:new Set(MM[mmPos].hl),p:new Set()};styleAll();
  let drag=false;const ang=e=>{const svg=el.querySelector('svg'),pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const q=pt.matrixTransform(svg.getScreenCTM().inverse());return Math.atan2(q.y-262,q.x-150)*180/Math.PI};
  el.addEventListener('pointerdown',e=>{const k=e.target.closest('[data-knob]'),g=e.target.closest('[data-mm]');if(g){mmSet(+g.dataset.mm);return}if(k){drag=true;el.setPointerCapture(e.pointerId);e.preventDefault()}});
  el.addEventListener('pointermove',e=>{if(!drag)return;let a=ang(e)+90;a=(a+360)%360;const i=Math.round(a/(360/MM.length))%MM.length;if(i!==mmPos)mmSet(i)});
  el.addEventListener('pointerup',()=>{drag=false});
  el.addEventListener('click',e=>{const b=e.target.closest('[data-mmstep]');if(b)mmSet(mmPos+ +b.dataset.mmstep)})}

/* ---------- código de cores da resistência (modo Aprender) ---------- */
const RC_MULT=[[-2,'prateado',0xc0c0c0,'×0,01'],[-1,'dourado',0xd4af37,'×0,1'],...BANDAS.map((b,i)=>[i,b[0],b[1],'×'+['1','10','100','1k','10k','100k','1M','10M','100M','1G'][i]])];
const RC_TOL=[['castanho',0x7b4a12,'±1%'],['vermelho',0xd42020,'±2%'],['dourado',0xd4af37,'±5%'],['prateado',0xc0c0c0,'±10%']];
let rcTol=2;
const lum=n=>(0.299*(n>>16&255)+0.587*(n>>8&255)+0.114*(n&255))/255;
const hex=n=>'#'+n.toString(16).padStart(6,'0');
function rcParts(v){let e=Math.floor(Math.log10(v))-1,d=Math.round(v/10**e);if(d>=100){d=Math.round(d/10);e++}e=Math.max(-2,Math.min(9,e));return{d1:Math.floor(d/10),d2:d%10,e}}
function rcValor(p){return +((p.d1*10+p.d2)*10**p.e).toPrecision(3)}
function rcSVG(p){const cols=[BANDAS[p.d1][1],BANDAS[p.d2][1],RC_MULT.find(m=>m[0]===p.e)[2],RC_TOL[rcTol][1]],xs=[112,146,180,248];
  return`<svg viewBox="0 0 360 110" width="100%" role="img" aria-label="Resistência com as riscas ${[BANDAS[p.d1][0],BANDAS[p.d2][0],RC_MULT.find(m=>m[0]===p.e)[1],RC_TOL[rcTol][0]].join(', ')}">
  <path d="M6 55H74M286 55H354" stroke="#a9a9a9" stroke-width="6" stroke-linecap="round"/>
  <path d="M74 30q0-16 22-16h22q10 0 16 8h92q6-8 16-8h22q22 0 22 16v50q0 16-22 16h-22q-10 0-16-8h-92q-6 8-16 8h-22q-22 0-22-16z" fill="#dcc79c" stroke="#b9a274" stroke-width="2"/>
  ${cols.map((c,i)=>`<rect x="${xs[i]}" y="${i===0||i===3?15:22}" width="16" height="${i===0||i===3?80:66}" rx="2" fill="${hex(c)}" stroke="#0003"/>`).join('')}
  <text x="120" y="108" text-anchor="middle" font-size="10" fill="currentColor">1</text><text x="154" y="108" text-anchor="middle" font-size="10" fill="currentColor">2</text>
  <text x="188" y="108" text-anchor="middle" font-size="10" fill="currentColor">×</text><text x="256" y="108" text-anchor="middle" font-size="10" fill="currentColor">±</text></svg>`}
function rcRow(lab,items,cur,key){return`<div><div class="tag" style="margin-bottom:4px">${lab}</div><div class="rcsw">${items.map(([k,name,col,txt])=>
  `<button data-rc="${key}" data-v="${k}" title="${name} ${txt}" aria-label="${name} ${txt}" aria-pressed="${k===cur}" style="background:${hex(col)};color:${lum(col)>.55?'#15191b':'#fff'}"><span>${txt}</span></button>`).join('')}</div></div>`}
let rcId='R1',rcOpen=false;
const E12=[10,12,15,18,22,27,33,39,47,56,68,82],RVALS=[1,10,100,1000,10000,100000].flatMap(m=>E12.map(v=>v*m)).concat([1e6]);
function rcHTML(){const c=byId(rcId)||L_('R1'),p=rcParts(c.valor),m=RC_MULT.find(x=>x[0]===p.e),r=sim.comp[c.id];
  return`<div class="rcfig" style="color:var(--mute)">${rcSVG(p)}</div>
  <label class="f">Valores que se vendem (série E12)<select id="rcsel">${RVALS.includes(c.valor)?'':`<option value="" selected>${esc(fmtOhm(c.valor))} (valor fora da lista)</option>`}${RVALS.map(v=>`<option value="${v}" ${v===c.valor?'selected':''}>${esc(fmtOhm(v))} · ${rcParts(v)?bandas(v).slice(0,3).map(b=>b[0]).join(', '):''}</option>`).join('')}</select></label>
  ${(()=>{const pw=r?r.p:0,lim=c.potencia,q=c.queimado||(pw<1e-6&&circ.componentes.some(x=>x.queimado))?'bad':pw>lim?'bad':pw>lim*.7?'warn':'ok';const qq=circ.componentes.filter(x=>x.queimado&&x.id!==c.id).map(x=>x.id);const txt=c.queimado?`Queimou: teve de gastar mais do dobro dos ${fmt(lim,2)} W que aguenta.`:pw<1e-6?(qq.length?`Não passa corrente por ela porque ${qq.join(', ')} ${qq.length>1?'queimaram':'queimou'}: com este valor passa corrente a mais para ${qq.length>1?'eles':qq[0]}.`:'Não passa corrente por ela, por isso não aquece.'):`Está a gastar ${pw<.01?fmt(pw*1000,1)+' mW':fmt(pw,2)+' W'} de ${fmt(lim,2)} W que aguenta${pw>2*lim?' → vai queimar!':pw>lim?' → está a aquecer de mais!':pw>lim*.7?' → já aquece bastante.':': está tranquila.'}`;return`<p class="pwr ${q}">${txt}</p>`})()}
  <details class="rcmore" ${mode==='aprender'||rcOpen?'open':''}><summary>Escrever o valor ou escolher as cores</summary><div class="rcin">
  <label class="f">Ou escreve o valor<input id="rcval" value="${esc(fmtOhm(c.valor).replace(/\s/g,''))}" inputmode="decimal"><span class="small">Escreve por exemplo 220, 4k7, 10k ou 1M e carrega Enter</span></label>
  <p style="border-left:4px solid var(--cur);padding-left:10px"><b>${BANDAS[p.d1][0]}</b> (${p.d1}) · <b>${BANDAS[p.d2][0]}</b> (${p.d2}) · <b>${m[1]}</b> (${m[3]}) · <b>${RC_TOL[rcTol][0]}</b> (${RC_TOL[rcTol][2]})<br>
  → ${p.d1}${p.d2} ${m[3]} = <b>${fmtOhm(rcValor(p))}</b> ${RC_TOL[rcTol][2]}${rcValor(p)!==c.valor?`<br><span class="small">As riscas só mostram 2 algarismos: o valor que escreveste (${fmtOhm(c.valor)}) fica arredondado a ${fmtOhm(rcValor(p))}.</span>`:''}<br><span class="small">${mode==='aprender'?`Com esta R1 passam ${fmtI(r?r.i:0)} no LED.`:`Passam ${fmtI(r?r.i:0)} por esta resistência.`}</span></p>
  ${rcRow('1.ª risca: primeiro algarismo',BANDAS.map((b,i)=>[i,b[0],b[1],String(i)]),p.d1,'d1')}
  ${rcRow('2.ª risca: segundo algarismo',BANDAS.map((b,i)=>[i,b[0],b[1],String(i)]),p.d2,'d2')}
  ${rcRow('3.ª risca: multiplicador (quantos zeros)',RC_MULT,p.e,'e')}
  ${rcRow('4.ª risca: tolerância (quanto pode variar)',RC_TOL.map((t,i)=>[i,t[0],t[1],t[2]]),rcTol,'t')}
  <p class="small" style="font-size:14px">Lê-se a partir do lado oposto à risca dourada ou prateada (a tolerância, que costuma estar um pouco afastada das outras). Algumas resistências têm 5 riscas: três algarismos, multiplicador e tolerância.</p></div></details>`}
function rcSet(v){if(!(v>0)||v>1e10)return false;if(mode!=='aprender'){const c=byId(rcId);if(!c)return false;const top=$('insp').scrollTop;edit(()=>{c.valor=v});$('insp').scrollTop=top;return true}L_('R1').valor=v;sim=simular(circ);TS=testState();build();rcRender();return true}
function rcRender(){const el=document.getElementById('rc');if(!el)return;const fb=$('insp'),top=fb.scrollTop;el.innerHTML=rcHTML();fb.scrollTop=top}
function rcMount(){const el=document.getElementById('rc');if(!el)return;rcId=el.dataset.rcid||'R1';rcRender();
  el.addEventListener('toggle',e=>{if(e.target.classList.contains('rcmore')&&mode!=='aprender')rcOpen=e.target.open},true);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-rc]');if(!b)return;const k=b.dataset.rc,v=+b.dataset.v;
    if(k==='t'){rcTol=v;rcRender();return}const p=rcParts((byId(rcId)||L_('R1')).valor);p[k]=v;
    if(p.d1===0&&p.d2===0){p.d2=1}rcSet(rcValor(p))});
  el.addEventListener('change',e=>{if(e.target.id==='rcsel'){if(e.target.value)rcSet(+e.target.value);return}if(e.target.id!=='rcval')return;const v=parseNum(e.target.value);if(!rcSet(v)){e.target.setCustomValidity('Valor inválido');e.target.reportValidity()}})}

/* ---------- simulação no tempo ---------- */
const IC_PLAY='<svg class="i" viewBox="0 0 24 24"><path d="M7 5v14l12-7z"/></svg>',IC_PAUSE='<svg class="i" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>';
function tCtl(){return`<div><div class="tag" style="margin-bottom:6px">Simulação no tempo</div><p class="small" style="margin:0 0 8px">Põe o relógio a correr para ver o que muda com o tempo: condensadores a carregar, motores a arrancar, som no altifalante. O circuito todo acompanha.</p>
  <div class="tbox"><button class="ic" data-t="play"></button><button class="ic" data-t="reset" aria-label="Recomeçar do zero (condensadores vazios)" title="Recomeçar do zero (condensadores vazios)"><svg class="i" viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v5h5"/></svg></button>
  <span data-t="val" class="small" style="min-width:74px;font-variant-numeric:tabular-nums"></span><button class="tsp" data-t="speed" aria-label="Velocidade do tempo" title="Velocidade: normal ou câmara lenta"></button></div></div>`}
function tUI(){for(const b of document.querySelectorAll('[data-t=play]')){b.innerHTML=timeRun?IC_PAUSE:IC_PLAY;b.setAttribute('aria-pressed',String(timeRun));const l=timeRun?'Pausar o tempo':'Pôr o tempo a correr';b.setAttribute('aria-label',l);b.title=l}
  for(const e of document.querySelectorAll('[data-t=val]'))e.textContent='t = '+fmt(tState.t,tState.t<10?2:1)+' s';for(const e of document.querySelectorAll('[data-t=speed]'))e.textContent=tSpeed===1?'1×':'¼×'}
function tClear(){timeRun=false;spkS={};sndSilence();tState={t:0,vc:{},st:null};tAcc=0;tUI()}
/* ---------- som: altifalante e microfone ---------- */
const TOM={grave:200,medio:440,agudo:1000};
function audio(){try{if(!AC){AC=new (window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=.35;master.connect(AC.destination);
  osc=AC.createOscillator();osc.type='triangle';og=AC.createGain();og.gain.value=0;osc.connect(og);og.connect(master);osc.start()}if(AC.state==='suspended')AC.resume()}catch(e){}return AC}
function sndSilence(){if(og&&AC)og.gain.setTargetAtTime(0,AC.currentTime,.03)}
function sndClick(a){if(!soundOn||!AC||a<.02)return;const n=Math.round(AC.sampleRate*.025),b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);
  for(let k=0;k<n;k++)d[k]=(Math.random()*2-1)*Math.exp(-k/(n/6));const src=AC.createBufferSource(),gg=AC.createGain();gg.gain.value=Math.min(1,a);src.buffer=b;src.connect(gg);gg.connect(master);src.start()}
function spkStep(r){for(const c of circ.componentes){if(c.tipo!=='altifalante')continue;const i=r.comp[c.id]?r.comp[c.id].i:0;let a=spkS[c.id];
    if(!a)a=spkS[c.id]={prev:i,mean:i,ac2:0,click:0};const d=i-a.prev;if(Math.abs(d)>.002)a.click=Math.max(a.click,Math.abs(d)/.05);
    a.mean+=(i-a.mean)*DT/.4;const dev=i-a.mean;a.ac2+=(dev*dev-a.ac2)*DT/.15;a.dev=dev;a.prev=i}}
function spkOut(){let best=0,tom=0;for(const c of circ.componentes){if(c.tipo!=='altifalante')continue;const a=spkS[c.id];if(!a)continue;
    const cone=spk3d[c.id];if(cone)cone.position.y=.2+Math.max(-.09,Math.min(.09,(a.dev||0)/.004*.05));
    if(a.click){sndClick(a.click);a.click=0}best=Math.max(best,Math.sqrt(a.ac2))}
  const mic=circ.componentes.find(c=>c.tipo==='microfone');if(mic)tom=TOM[mic.tom]||440;
  if(!AC||!og)return;const g=soundOn&&timeRun&&tom?Math.min(.9,Math.pow(best/.003,.7)*.4):0;if(tom)osc.frequency.setTargetAtTime(tom,AC.currentTime,.02);og.gain.setTargetAtTime(g,AC.currentTime,.05)}
async function micStart(){if(micAn)return true;try{audio();const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false}});
    const src=AC.createMediaStreamSource(st);micAn=AC.createAnalyser();micAn.fftSize=1024;micBuf=new Float32Array(micAn.fftSize);src.connect(micAn);return true}
  catch(e){micErr='Não consegui usar o microfone do computador ('+(e&&e.name==='NotAllowedError'?'a autorização foi recusada':'não há microfone ou o navegador não deixa')+'). Usa o deslizador de volume.';return false}}
function micRead(){for(const c of circ.componentes){if(c.tipo!=='microfone')continue;if(c.real&&micAn){micAn.getFloatTimeDomainData(micBuf);let q=0;for(const v of micBuf)q+=v*v;
    const lv=Math.min(100,Math.sqrt(q/micBuf.length)*600);micLvl[c.id]=(micLvl[c.id]||0)*.6+lv*.4}else delete micLvl[c.id]}}
function motAnim(d){for(const id in mot3d){const r=sim&&sim.comp[id];if(!r)continue;const c=byId(id);let rpm=r.rpm||0;
    const vis=Math.sign(rpm)*Math.min(5,Math.abs(rpm)/8000*4)*(timeRun?tSpeed:1);mot3d[id].rotation.y-=vis*2*Math.PI*Math.min(d,.1)}}
function tTick(dtReal){tAcc+=Math.min(dtReal,.1)*tSpeed;let r=null,n=0;
  micRead();
  while(tAcc>=DT&&n<16){r=simular(circ,{dt:DT,vc:tState.vc,st:tState.st,t:tState.t,mic:micLvl});spkStep(r);for(const c of circ.componentes){if(c.tipo==='condensador'&&r.comp[c.id])tState.vc[c.id]=r.comp[c.id].carga;if(c.tipo==='motor'&&r.comp[c.id])tState.vc[c.id]=r.comp[c.id].omega}
    tState.st=r.st;tState.t+=DT;tAcc-=DT;n++;
    const q=circ.componentes.filter(c=>r.comp[c.id]&&r.comp[c.id].queima);if(q.length){q.forEach(c=>{c.queimado=true});build()}}
  if(tAcc>DT*16)tAcc=0;if(!r)return;sim=r;buildFlow();styleAll();spkOut()}
function tLive(now){if(now-tUiAt<.2)return;tUiAt=now;TS=testState();tUI();
  for(const t of circ.pistas){const s=traceLbl[t.id];if(s)drawLabel(s,sim.tsolta[t.id]?'solta':fmtV(sim.tv[t.id]),sim.tsolta[t.id]?'rgba(140,147,153,.95)':'rgba(245,196,0,.95)',sim.tsolta[t.id]?'#fff':'#15191b')}
  for(const el of document.querySelectorAll('[data-lv]')){const [k,id]=el.dataset.lv.split(':');el.textContent=lval(k,id)}
  if(mode==='aprender'){const P=document.querySelector('#insp > p');if(P)P.innerHTML=lfill(STEPS[lstep].h)}const ro=$('rdo'),sc=sel&&sel.k==='c'&&byId(sel.id);if(mode!=='aprender'&&ro&&sc&&sim.comp[sc.id])ro.innerHTML=readout(sc);renderDiag()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;const k=b.dataset.t;
  if(k==='play'){timeRun=!timeRun;tLast=clock.getElapsedTime();if(timeRun)audio();else sndSilence();tUI();if(!timeRun)renderAll()}
  else if(k==='reset'){const was=timeRun;tClear();changed();if(was){timeRun=true;tUI()}}
  else if(k==='speed'){tSpeed=tSpeed===1?.25:1;tUI()}});
/* ---------- topo ---------- */
/* ---------- guardar num ficheiro .json (File System Access, Chrome/Edge) ---------- */
let fh=null,fhName='',lastSaved='',gen=0,recusou=false;const FS=typeof window.showSaveFilePicker==='function';
const idb=(()=>{let p;return()=>p||(p=new Promise((res,rej)=>{const r=indexedDB.open('rastreador',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))})();
async function kvSet(k,v){try{const db=await idb();await new Promise((res,rej)=>{const t=db.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error)})}catch(e){}}
async function kvGet(k){try{const db=await idb();return await new Promise((res,rej)=>{const r=db.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}catch(e){return null}}
function saveUI(err){const b=$('guardar'),st=$('gstat');
  b.title=err||(fh?`Guarda em ${fhName}${lastSaved?' (última vez às '+lastSaved+')':''}. Também guarda sozinho quando mudas de modo. Ctrl+S`:FS?'Guardar o circuito num ficheiro .json (Ctrl+S). Depois disso, guarda sozinho sempre que mudas de modo.':'Este navegador não deixa guardar diretamente num ficheiro: usa “Descarregar .json”. O circuito fica guardado no navegador.');
  const nm=fh?fhName.replace(/\.json$/i,''):'';st.title=b.title;st.innerHTML=err?'<b style="color:var(--bad)">Não guardou</b>':fh?`<b>${esc(nm)}</b><span>${lastSaved?'guardado às '+lastSaved:'.json'}</span>`:'<span>Ainda não guardado num ficheiro (só no navegador)</span>'}
async function guardarFicheiro(pedir){const txt=pretty(mode==='aprender'&&userCirc?userCirc:circ),nome=((mode==='aprender'&&userCirc?userCirc:circ).nome||'circuito').replace(/[^\wÀ-ÿ -]/g,'').trim().replace(/\s+/g,'-')||'circuito',g=gen;let h=fh;
  try{if(!h){if(!FS||!pedir)return false;
      h=await window.showSaveFilePicker({suggestedName:nome+'.json',startIn:'desktop',types:[{description:'Circuito (JSON)',accept:{'application/json':['.json']}}]});
      if(g===gen){fh=h;fhName=h.name;kvSet('ficheiro',h)}}
    if(h.queryPermission&&(await h.queryPermission({mode:'readwrite'}))!=='granted'&&(!pedir||(await h.requestPermission({mode:'readwrite'}))!=='granted'))return false;
    const w=await h.createWritable();await w.write(txt);await w.close();
    if(g===gen){lastSaved=new Date().toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'});saveUI()}return true}
  catch(e){if(e.name==='AbortError')recusou=true;else saveUI('Não consegui guardar no ficheiro ('+e.message+'). O circuito continua guardado no navegador.');return false}}
/* o circuito vai ser trocado por outro: guarda o atual no ficheiro dele e desliga-o (o próximo pede ficheiro novo) */
function trocarCircuito(){guardarFicheiro(false);gen++;fh=null;fhName='';lastSaved='';kvSet('ficheiro',null);saveUI()}
kvGet('ficheiro').then(h=>{if(h&&!fh){fh=h;fhName=h.name;saveUI()}});
$('guardar').addEventListener('click',()=>{recusou=false;guardarFicheiro(true)});
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();recusou=false;guardarFicheiro(true)}});
/* abrir um circuito guardado: com o Chrome/Edge fica ligado ao ficheiro (Ctrl+S e as gravações automáticas vão para ele) */
function mostrarErroJSON(){tabs_[mode]='json';palHidden=false;renderToolbar()}
async function abrirCircuito(){if(typeof window.showOpenFilePicker!=='function'){$('jfile').click();return}
  try{const [h]=await window.showOpenFilePicker({startIn:'desktop',types:[{description:'Circuito (JSON)',accept:{'application/json':['.json']}}]});const txt=await (await h.getFile()).text();
    if(mode==='aprender')setMode('placa');trocarCircuito();if(carregar(txt,'Ficheiro')===false){mostrarErroJSON();return}gen++;fh=h;fhName=h.name;kvSet('ficheiro',h);saveUI()}catch(err){if(err&&err.name!=='AbortError'){jmsg('Não consegui abrir o ficheiro ('+err.message+').',true);mostrarErroJSON()}}}
$('jfile').closest('label').addEventListener('click',e=>{if(typeof window.showOpenFilePicker==='function'){e.preventDefault();abrirCircuito()}});
$('abrir').addEventListener('click',abrirCircuito);
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();abrirCircuito()}});
saveUI();
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
$('undo').addEventListener('click',doUndo);
/* tema: claro ou escuro */
{const IC={light:'<svg class="i" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',dark:'<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'};
  let t=document.documentElement.dataset.theme==='dark'?'dark':'light';
  const apply=()=>{document.documentElement.dataset.theme=t;const b=$('tema'),l=t==='dark'?'Mudar para o tema claro':'Mudar para o tema escuro';b.innerHTML=IC[t];b.title=l;b.setAttribute('aria-label',l);try{localStorage.setItem('rastreador-tema',t)}catch(e){}};
  apply();$('tema').addEventListener('click',()=>{t=t==='dark'?'light':'dark';apply()})}
$('novo').addEventListener('click',()=>{if(mode==='aprender')setMode('placa');trocarCircuito();snap();circ=normalizar({nome:'Circuito novo',componentes:[{id:'V1',tipo:'fonte',x:-4.5,y:0,rot:90,tensao:9}]}).circ;sel=null;mode='placa';setTool('sel');changed()});
/* menu do circuito: novo, abrir, exemplos */
{const B=$('fmenu'),L=$('fmenuL'),EXI='<svg class="i" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 12h3l1.5-3 3 6 1.5-3H19"/></svg>';
  $('exlist').innerHTML=EXEMPLOS.map((e,i)=>`<button role="menuitem" data-ex="${i}">${EXI}<span>${esc(e.nome)}</span></button>`).join('');
  const abre=v=>{L.hidden=!v;B.setAttribute('aria-expanded',String(v));if(v)L.querySelector('button').focus()};
  B.addEventListener('click',e=>{e.stopPropagation();abre(L.hidden)});
  L.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;abre(false);const ex=b.dataset.ex;
    if(ex!==undefined){if(mode==='aprender')setMode('placa');trocarCircuito();snap();tClear();circ=normalizar(EXEMPLOS[+ex]).circ;sel=null;changed()}});
  document.addEventListener('click',e=>{if(!L.hidden&&!e.target.closest('.mwrap'))abre(false)});
  L.addEventListener('keydown',e=>{const it=[...L.querySelectorAll('button')],k=it.indexOf(document.activeElement);
    if(e.key==='Escape'){abre(false);B.focus()}else if(e.key==='ArrowDown'){e.preventDefault();it[(k+1)%it.length].focus()}else if(e.key==='ArrowUp'){e.preventDefault();it[(k-1+it.length)%it.length].focus()}})}
applyFloat();setTool('sel');changed();
