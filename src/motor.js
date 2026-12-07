/* ===== MOTOR: tipos de componentes, formato JSON e simulador (sem 3D) ===== */
const FORMATO='rastreador-corrente',VERSAO=1;
const LED_CORES={vermelho:{vf:1.8,hex:0xff2a1a},laranja:{vf:2.0,hex:0xff7a00},amarelo:{vf:2.1,hex:0xffc400},verde:{vf:2.2,hex:0x22dd44},azul:{vf:3.0,hex:0x2a6bff},branco:{vf:3.0,hex:0xf4f4ff}};
const DIODOS={'1N4007':{vf:0.7,desc:'retificador comum'},'1N4148':{vf:0.65,desc:'sinal, pequeno'},'1N5819':{vf:0.3,desc:'Schottky, queda baixa'}};
const TYPES={
  fonte:{nome:'Fonte DC',pref:'V',half:.9,pinos:['+','−'],def:{tensao:9},
    desc:'Pilha, bateria ou carregador. Empurra a corrente do + para o −, à volta do circuito.',
    how:'Multímetro em V⎓ (tensão contínua): ponta vermelha no +, preta no −. Deve dar perto de {V} V. Bem menos que isso: está fraca ou descarregada.'},
  resistencia:{nome:'Resistência',pref:'R',half:.6,pinos:['a','b'],def:{valor:470,potencia:0.25},
    desc:'Trava a passagem da corrente. Parte da tensão “fica” nela, por isso depois dela a tensão é menor.',
    how:'Com energia: mede a tensão de cada lado em relação ao − da fonte e compara com os esperados. Desligada do circuito: modo Ω, deve dar perto do valor das cores.'},
  led:{nome:'LED',pref:'LED',half:.6,pinos:['ânodo (+)','cátodo (−)'],def:{cor:'vermelho'},
    desc:'Díodo que emite luz. Só deixa passar corrente do ânodo (+, perna comprida) para o cátodo (−), e precisa de uma tensão mínima para acender.',
    how:'Confirma a orientação: perna comprida para o lado de maior tensão. Em modo díodo o multímetro mostra ~{VF} V num sentido e nada no outro.'},
  diodo:{nome:'Díodo',pref:'D',half:.6,pinos:['ânodo (+)','cátodo (−)'],def:{modelo:'1N4007'},
    desc:'Válvula de sentido único: deixa passar a corrente do ânodo para o cátodo (o lado da risca) e bloqueia ao contrário. Come ~{VF} V quando conduz.',
    how:'Desligado: modo díodo. Ponta vermelha no ânodo, preta no cátodo (risca): ~{VF} V. Ao contrário: nada (OL). Se der 0 V nos dois sentidos, está em curto.'},
  condensador:{nome:'Condensador',pref:'C',half:.6,pinos:['+','−'],def:{capacitancia:100e-6,variante:'eletrolitico',tensao_max:16},
    desc:'Guarda carga elétrica, como um pequeno depósito. Em corrente contínua, depois de carregado, já não deixa passar corrente: fica com a tensão dos pontos onde está ligado.',
    how:'Com energia: a tensão entre as pernas deve ser a esperada. Se for eletrolítico, a risca marca o −: ao contrário pode rebentar. Desligado e descarregado: modo capacímetro, se o multímetro tiver.'},
  interruptor:{nome:'Interruptor',pref:'SW',half:.6,pinos:['a','b'],def:{ligado:true},
    desc:'Abre ou fecha o caminho. Desligado, a corrente não passa.',
    how:'Com energia e ligado: os dois lados devem ter a mesma tensão. Desligado: tensão num lado e 0 V (ou a do resto do circuito) no outro.'},
  botao:{nome:'Botão de pressão',pref:'BT',half:.6,pinos:['a','b'],def:{premido:false},
    desc:'Só fecha o caminho enquanto está carregado. Ao largar, abre outra vez.',
    how:'Desligado: modo continuidade. Deve apitar só com o botão carregado.'},
  fusivel:{nome:'Fusível',pref:'F',half:.6,pinos:['a','b'],def:{corrente:0.1},
    desc:'Proteção. Se passar mais corrente do que o seu valor, queima e corta tudo.',
    how:'Desligado: modo continuidade nas duas pontas. Se não apitar, está queimado. Antes de trocar, procura o que o queimou.'},
  lampada:{nome:'Lâmpada',pref:'LP',half:.6,pinos:['a','b'],def:{tensao:6,potencia:0.6},
    desc:'Filamento que aquece e brilha com a corrente. Funciona nos dois sentidos.',
    how:'Desligada: modo Ω entre as pernas. Valor baixo (alguns ohms) está boa; OL quer dizer filamento partido.'},
  npn:{nome:'Transístor NPN',pref:'Q',half:.5,pinos:['emissor (E)','base (B)','coletor (C)'],def:{beta:100},
    desc:'Interruptor eletrónico: uma corrente pequena a entrar na base (B) deixa passar uma corrente muito maior do coletor (C) para o emissor (E). Sem corrente na base, fica desligado.',
    how:'Com energia: entre base e emissor deve haver ~0,65 V quando está a conduzir. Coletor perto de 0 V (em relação ao emissor) quer dizer ligado a fundo; perto da tensão da fonte, desligado. Desligado do circuito: modo díodo entre base e emissor e entre base e coletor (~0,6 V num sentido, OL no outro).'},
  pot:{nome:'Potenciómetro',pref:'RV',half:.6,pinos:['ponta A','cursor (W)','ponta B'],def:{valor:10000,posicao:50,potencia:.25},
    desc:'Resistência ajustável, como o botão do volume. Entre as duas pontas (A e B) tem sempre o valor total; o cursor (W, a perna do meio) desliza por dentro e divide esse valor em duas partes. Rodar o botão muda quanto fica de cada lado.',
    how:'Desligado: modo Ω entre A e B dá o valor total. Entre o cursor e uma das pontas, o valor deve mudar suavemente ao rodar; se saltar ou der OL em algumas posições, a pista interna está gasta. Com energia: a tensão no cursor deve subir e descer ao rodar.'},
  microfone:{nome:'Microfone',pref:'MIC',half:.6,pinos:['+','−'],def:{nivel:50,tom:'medio',real:false},
    desc:'Transforma som em eletricidade: a membrana vibra com o som e produz uma tensão minúscula que sobe e desce (uns milésimos de volt). Sozinho não chega para mexer um altifalante: o sinal tem de ser amplificado, por exemplo com um transístor. Só produz sinal com o relógio da simulação a correr. Aqui o som aparece em câmara muito lenta (4 vibrações por segundo) para se ver a tensão a mexer.',
    how:'Com energia e som: em V~ (ou num osciloscópio) vê-se uma tensão pequena a variar quando se fala. Um microfone de eletreto (o mais comum) tem polaridade: a perna ligada à caixa metálica é o −. Na vida real precisa de uma resistência de alimentação (2k2 a 10k) do + da fonte para a perna +.'},
  altifalante:{nome:'Altifalante',pref:'SPK',half:.7,pinos:['+','−'],def:{impedancia:8,potencia:.5},
    desc:'Transforma eletricidade em som: a corrente passa numa bobina que empurra a membrana. Só faz som quando a corrente VARIA: com corrente contínua dá um estalo ao ligar e depois fica parado (e a aquecer). Para a simulação, é uma resistência pequena ({Z} Ω).',
    how:'Desligado: modo Ω entre as pernas dá um pouco menos do que o valor escrito nele (um de 8 Ω mede uns 6 a 7 Ω). OL: bobina partida. Ao encostar as pontas ouve-se um pequeno estalo, o que é bom sinal.'},
  motor:{nome:'Motor DC',pref:'M',half:.6,pinos:['+','−'],def:{nominal:3,carga:'livre'},
    desc:'Motor elétrico pequeno, como os de brinquedos. A corrente na bobina faz o eixo rodar; ao contrário (+ e − trocados), roda para o outro lado. Enquanto roda, ele próprio gera uma tensão contra a pilha (a força contra-eletromotriz), por isso a rodar livre gasta pouca corrente e travado gasta muita.',
    how:'Com energia: a tensão entre as pernas deve ser perto da da fonte. Se tem tensão e não roda, roda-o à mão: se arranca, as escovas estão gastas; se está preso, é mecânico. Desligado: modo Ω entre as pernas dá poucos ohms (OL quer dizer bobina ou escova partida).'},
  fio:{nome:'Fio / jumper',pref:'W',half:.9,pinos:['a','b'],def:{cor:'azul'},
    desc:'Liga dois pontos. Idealmente não perde tensão nenhuma.',
    how:'Desligado: continuidade de ponta a ponta. Abana-o com cuidado: se o apito falha, está partido por dentro.'}
};
const MOTOR=n=>{const v=n||3,R=v*v/3,k=(v-.15*3/v*R)/838,inl=.15*3/v;return{R,k,b:k*inl/838,J:4.6e-7*(v/3)**2,istall:v/R}};
const PLACA_CORES={verde:0x1d6b3c,azul:0x1f4f8f,preto:0x17191a,vermelho:0x9b2020,roxo:0x4d2b7d,branco:0xe8e8e2,amarelo:0xd6a10a};
const FIO_CORES={vermelho:0xd8262b,preto:0x222222,azul:0x2266dd,verde:0x22a447,amarelo:0xf2c300,laranja:0xf07a12,branco:0xeeeeee,cinzento:0x8a8f94,roxo:0x7b3fc0};
const RINT={fonte:.05,fio:.01,interruptor:.02,botao:.02,fusivel:.05},G_PISTA=1000,GMIN=1e-9,OPEN=1e-12;

const npins=c=>TYPES[c.tipo].pinos.length,pinIdx=c=>Array.from({length:npins(c)},(_,i)=>i);
function pinPos(c,i){const h=TYPES[c.tipo].half,n=npins(c),a=(c.rot||0)*Math.PI/180,lx=n===2?(i?h:-h):-h+i*2*h/(n-1);return[c.x+lx*Math.cos(a),c.y+lx*Math.sin(a)]}
const fmt=(n,d=1)=>{const r=Math.round(n*10**d)/10**d;return (Object.is(r,-0)?0:r).toLocaleString('pt-PT',{maximumFractionDigits:d})};
const fmtV=v=>Math.abs(v)<.005?'0 V':fmt(v,Math.abs(v)<10?2:1)+' V';
const fmtI=i=>{i=Math.abs(i);return i<1e-7?'0 mA':i<1e-4?fmt(i*1e6,i<1e-5?2:1)+' µA':i<1?fmt(i*1000,i<.01?2:1)+' mA':fmt(i,2)+' A'};
const fmtOhm=r=>r>=1e6?fmt(r/1e6,2)+' MΩ':r>=1e3?fmt(r/1e3,2)+' kΩ':fmt(r,2)+' Ω';
const fmtF=c=>c>=1e-6?fmt(c*1e6,2)+' µF':c>=1e-9?fmt(c*1e9,2)+' nF':fmt(c*1e12,1)+' pF';
/* "4k7", "4,7k", "470", "2.2M", "100n", "10u" */
function parseNum(s){s=String(s).trim().replace(',','.').replace(/\s|Ω|ohm|F$/gi,'');const m=s.match(/^(\d*\.?\d*)([pnuµmkKM]?)(\d*)$/);if(!m||!(m[1]+m[3]))return NaN;
  const mult={p:1e-12,n:1e-9,u:1e-6,'µ':1e-6,m:1e-3,k:1e3,K:1e3,M:1e6,'':1}[m[2]];const num=m[3]?parseFloat((m[1]||'0')+'.'+m[3]):parseFloat(m[1]);return num*mult}
const BANDAS=[['preto',0x111111],['castanho',0x7b4a12],['vermelho',0xd42020],['laranja',0xff7f00],['amarelo',0xffd000],['verde',0x1f9a3a],['azul',0x2050d0],['violeta',0x7a3fb0],['cinzento',0x8a8a8a],['branco',0xf5f5f5]];
function bandas(v){if(!(v>0))return[];let e=Math.floor(Math.log10(v))-1,d=Math.round(v/10**e);if(d>=100){d=Math.round(d/10);e++}
  const mult=e===-1?['dourado',0xd4af37]:e===-2?['prateado',0xc0c0c0]:BANDAS[Math.max(0,Math.min(9,e))];return[BANDAS[Math.floor(d/10)],BANDAS[d%10],mult,['dourado (±5%)',0xd4af37]]}
function vfOf(c){return c.tipo==='led'?(LED_CORES[c.cor]||LED_CORES.vermelho).vf:c.tipo==='diodo'?(DIODOS[c.modelo]||DIODOS['1N4007']).vf:0}

/* valida e completa um circuito vindo de JSON. Devolve {circ, erros} */
function normalizar(j){const erros=[];
  if(!j||typeof j!=='object')return{erros:['O ficheiro não tem um objeto JSON.']};
  if(j.formato&&j.formato!==FORMATO)erros.push(`"formato" devia ser "${FORMATO}".`);
  const circ={formato:FORMATO,versao:VERSAO,nome:String(j.nome||'Circuito sem nome').slice(0,80),
    placa:{largura:+(j.placa&&j.placa.largura)||12.4,altura:+(j.placa&&j.placa.altura)||7.4,cor:PLACA_CORES[j.placa&&j.placa.cor]?j.placa.cor:'verde'},componentes:[],pistas:[],textos:[],testes:{}};
  (Array.isArray(j.textos)?j.textos:[]).forEach((t,n)=>{if(!t)return;circ.textos.push({id:String(t.id||'T'+(n+1)).slice(0,16),texto:String(t.texto==null?'Texto':t.texto).slice(0,60),x:+t.x||0,y:+t.y||0,rot:((+t.rot||0)%360+360)%360,tamanho:Math.max(.25,Math.min(2,+t.tamanho||.5))})});
  const ids=new Set();
  (Array.isArray(j.componentes)?j.componentes:[]).forEach((c,n)=>{
    if(!c||!TYPES[c.tipo]){erros.push(`Componente ${n+1}: tipo "${c&&c.tipo}" desconhecido.`);return}
    let id=String(c.id||'').replace(/[^\wÀ-ÿ-]/g,'').slice(0,16);if(!id||ids.has(id))id=novoId(circ,c.tipo);ids.add(id);
    const o={id,tipo:c.tipo,x:+c.x||0,y:+c.y||0,rot:((+c.rot||0)%360+360)%360,...TYPES[c.tipo].def};if(c.queimado===true)o.queimado=true;
    for(const k in TYPES[c.tipo].def)if(c[k]!==undefined)o[k]=typeof o[k]==='number'?(+c[k]||o[k]):typeof o[k]==='boolean'?!!c[k]:String(c[k]);
    if(c.tipo==='fio'&&!FIO_CORES[o.cor])o.cor='azul';if(c.tipo==='motor'){if(![3,6,12].includes(o.nominal))o.nominal=3;if(!['livre','roda','travado'].includes(o.carga))o.carga='livre'}if(c.tipo==='microfone'&&c.nivel!==undefined)o.nivel=Math.max(0,Math.min(100,+c.nivel||0));if(c.tipo==='microfone'&&!['grave','medio','agudo'].includes(o.tom))o.tom='medio';if(c.tipo==='pot'&&c.posicao!==undefined)o.posicao=Math.max(0,Math.min(100,+c.posicao||0));circ.componentes.push(o)});
  (Array.isArray(j.pistas)?j.pistas:[]).forEach((p,n)=>{
    const pts=(p&&Array.isArray(p.pontos)?p.pontos:[]).filter(q=>Array.isArray(q)&&q.length>=2).map(q=>[+q[0]||0,+q[1]||0]);
    if(pts.length<2){erros.push(`Pista ${n+1}: precisa de pelo menos 2 pontos.`);return}
    const tp=Object.fromEntries(circ.componentes.map(c=>[c.id,c]));const ref=r=>r&&tp[String(r.comp)]&&Number.isInteger(r.pino)&&r.pino>=0&&r.pino<npins(tp[String(r.comp)])?{comp:String(r.comp),pino:r.pino}:null;
    circ.pistas.push({id:String(p.id||'P'+(circ.pistas.length+1)).slice(0,16),pontos:pts,inicio:ref(p.inicio),fim:ref(p.fim)})});
  if(j.testes&&typeof j.testes==='object')for(const k in j.testes)if(ids.has(k)){const t=j.testes[k]||{};
    circ.testes[k]={chega:['sim','nao'].includes(t.chega)?t.chega:'',passa:['sim','nao'].includes(t.passa)?t.passa:'',nota:String(t.nota||'').slice(0,500)}}
  sincronizar(circ);return{circ,erros}}
function novoId(circ,tipo){const p=TYPES[tipo].pref;let n=1;const has=id=>circ.componentes.some(c=>c.id===id);while(has(p+n))n++;return p+n}
function sincronizar(circ){const by=Object.fromEntries(circ.componentes.map(c=>[c.id,c]));
  for(const t of circ.pistas)for(const [k,idx] of [['inicio',0],['fim',t.pontos.length-1]]){const r=t[k];
    if(r&&!by[r.comp]){t[k]=null;continue}if(r){const p=pinPos(by[r.comp],r.pino);t.pontos[idx]=[Math.round(p[0]*100)/100,Math.round(p[1]*100)/100]}}}

/* ---- simulação DC por análise nodal ---- */
function solve(A,b){const n=b.length;for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;
  if(p!==c){[A[p],A[c]]=[A[c],A[p]];[b[p],b[c]]=[b[c],b[p]]}const d=A[c][c];if(Math.abs(d)<1e-30)continue;
  for(let r=c+1;r<n;r++){const f=A[r][c]/d;if(!f)continue;const Ar=A[r],Ac=A[c];for(let k=c;k<n;k++)Ar[k]-=f*Ac[k];b[r]-=f*b[c]}}
  const x=new Float64Array(n);for(let r=n-1;r>=0;r--){let s=b[r];for(let k=r+1;k<n;k++)s-=A[r][k]*x[k];x[r]=Math.abs(A[r][r])<1e-30?0:s/A[r][r]}return x}
function simular(circ,opt={}){
  const key=(x,z)=>Math.round(x*100)+','+Math.round(z*100),map=new Map(),P=[];
  const node=(x,z)=>{const k=key(x,z);if(!map.has(k)){map.set(k,P.length);P.push([x,z])}return map.get(k)};
  const C=circ.componentes,pins={};for(const c of C)pins[c.id]=pinIdx(c).map(i=>{const p=pinPos(c,i);return node(p[0],p[1])});
  const cand=[];for(const c of C)for(const i of pinIdx(c))cand.push(pinPos(c,i));for(const t of circ.pistas)for(const q of t.pontos)cand.push(q);
  const segs=[];
  for(const t of circ.pistas)for(let i=1;i<t.pontos.length;i++){const a=t.pontos[i-1],b=t.pontos[i],dx=b[0]-a[0],dz=b[1]-a[1],L2=dx*dx+dz*dz;if(L2<1e-6)continue;
    const cut=[];for(const q of cand){const u=((q[0]-a[0])*dx+(q[1]-a[1])*dz)/L2;if(u<=.001||u>=.999)continue;const px=a[0]+u*dx,pz=a[1]+u*dz;if(Math.hypot(q[0]-px,q[1]-pz)<.03)cut.push([u,q])}
    cut.sort((m,n)=>m[0]-n[0]);const pts=[a,...cut.map(c=>c[1]),b];
    for(let k=1;k<pts.length;k++){const na=node(pts[k-1][0],pts[k-1][1]),nb=node(pts[k][0],pts[k][1]);if(na!==nb)segs.push({trace:t.id,na,nb,pa:pts[k-1],pb:pts[k]})}}
  const N=P.length,fontes=C.filter(c=>c.tipo==='fonte'),gnd=fontes.length?pins[fontes[0].id][1]:-1;
  const st={};for(const c of C){const p=opt.st&&opt.st[c.id];st[c.id]=p?{on:p.on,blown:false,ib:p.ib||0,sat:!!p.sat}:{on:false,blown:false,ib:0,sat:false}}const VBE=.65,GBE=1/100,GSAT=1/2,VSAT=.1;
  let V=new Float64Array(N);
  const gOf=c=>{const s=st[c.id];if(c.queimado&&c.tipo!=='fonte'&&c.tipo!=='fio')return OPEN;switch(c.tipo){
    case'resistencia':return 1/Math.max(1e-3,c.valor);case'lampada':return c.potencia/Math.max(.01,c.tensao*c.tensao);
    case'fonte':case'fio':return 1/RINT[c.tipo];case'interruptor':return c.ligado?1/RINT.interruptor:OPEN;case'botao':return c.premido?1/RINT.botao:OPEN;
    case'fusivel':return s.blown?OPEN:1/RINT.fusivel;case'condensador':return opt.dt?c.capacitancia/opt.dt:OPEN;
    case'led':return s.on?1/8:OPEN;case'microfone':return 1/2000;case'motor':{const p=MOTOR(c.nominal);return c.carga==='travado'||opt.dt?1/p.R:1/(p.R+p.k*p.k/(p.b*(c.carga==='roda'?4:1)))}case'altifalante':return 1/Math.max(.5,c.impedancia);case'diodo':return s.on?1/.3:OPEN}return OPEN};
  const micV=c=>{if(!opt.dt||c.queimado)return 0;const n=opt.mic&&opt.mic[c.id]!==undefined?opt.mic[c.id]:c.nivel;return n/100*.05*Math.sin(2*Math.PI*4*(opt.t||0))};
  const offOf=c=>c.tipo==='motor'?(opt.dt&&c.carga!=='travado'&&!c.queimado?MOTOR(c.nominal).k*((opt.vc&&opt.vc[c.id])||0):0):c.tipo==='microfone'?micV(c):c.tipo==='fonte'?c.tensao:c.tipo==='condensador'&&opt.dt?((opt.vc&&opt.vc[c.id])||0):(c.tipo==='led'||c.tipo==='diodo')&&st[c.id].on?vfOf(c):0;
  const potR=c=>{const p=Math.max(0,Math.min(100,c.posicao))/100;return[Math.max(1,c.valor*p),Math.max(1,c.valor*(1-p))]};
  const icOf=c=>{const s=st[c.id],[e,,k]=pins[c.id];if(c.queimado)return 0;return s.sat?GSAT*(V[k]-V[e]-VSAT):c.beta*s.ib};
  const cur=c=>{if(c.tipo==='npn')return icOf(c);const [a,b]=pins[c.id];return gOf(c)*(V[a]-V[b]-offOf(c))};
  for(let pass=0;pass<12&&N;pass++){
  for(let it=0;it<80;it++){
    const A=Array.from({length:N},()=>new Float64Array(N)),I=new Float64Array(N);
    const stamp=(a,b,g)=>{A[a][a]+=g;A[b][b]+=g;A[a][b]-=g;A[b][a]-=g};
    for(let k=0;k<N;k++)A[k][k]+=GMIN;if(gnd>=0)A[gnd][gnd]+=1e6;
    for(const s of segs)stamp(s.na,s.nb,G_PISTA);
    for(const c of C){if(c.tipo==='pot'){const [a,w,b]=pins[c.id],[ra,rb]=potR(c),q=c.queimado?OPEN:1;if(a!==w)stamp(a,w,c.queimado?OPEN:1/ra);if(w!==b)stamp(w,b,c.queimado?OPEN:1/rb);continue}
      if(c.tipo==='npn'){const s=st[c.id],[e,b,k]=pins[c.id];if(c.queimado)continue;
        if(b!==e&&s.on){stamp(b,e,GBE);I[b]+=GBE*VBE;I[e]-=GBE*VBE}else if(b!==e)stamp(b,e,OPEN);
        if(k!==e){if(s.sat){stamp(k,e,GSAT);I[k]+=GSAT*VSAT;I[e]-=GSAT*VSAT}else{stamp(k,e,1e-9);const ic=c.beta*s.ib;I[k]-=ic;I[e]+=ic}}continue}
      const [a,b]=pins[c.id];if(a===b)continue;const g=gOf(c),o=offOf(c);stamp(a,b,g);if(o){I[a]+=g*o;I[b]-=g*o}}
    V=solve(A,I);let changed=false;
    for(const c of C){const s=st[c.id],[a,b]=pins[c.id];
      if(c.tipo==='led'||c.tipo==='diodo'){const i=cur(c);if(s.on&&i< -1e-9){s.on=false;changed=true}else if(!s.on&&!s.lock&&V[a]-V[b]>vfOf(c)+1e-6){s.on=true;changed=true}}
      if(c.tipo==='fusivel'&&!s.blown&&Math.abs(cur(c))>c.corrente){s.blown=true;changed=true}
      if(c.tipo==='npn'&&!c.queimado){const [e,b,k]=pins[c.id],vbe=V[b]-V[e];
        if(s.on&&GBE*(vbe-VBE)< -1e-9){s.on=false;changed=true}else if(!s.on&&!s.lock&&vbe>VBE+1e-6){s.on=true;changed=true}
        const ib=s.on?Math.max(0,GBE*(vbe-VBE)):0;if(Math.abs(ib-s.ib)>1e-9+1e-4*ib){s.ib=it>40?(s.ib+ib)/2:ib;changed=true}
        if(!s.sat&&V[k]-V[e]<VSAT&&c.beta*s.ib>1e-9){s.sat=true;changed=true}else if(s.sat&&GSAT*(V[k]-V[e]-VSAT)>c.beta*s.ib+1e-9){s.sat=false;changed=true}}}
    if(!changed)break}
  /* díodo "ligado" mas sem corrente a sério (circuito aberto à frente): desliga-o e volta a calcular */
  let any=false;for(const c of C)if((c.tipo==='led'||c.tipo==='diodo')&&st[c.id].on&&Math.abs(cur(c))<1e-6){st[c.id].on=false;st[c.id].lock=true;any=true}
  for(const c of C)if(c.tipo==='npn'&&st[c.id].on&&st[c.id].ib<1e-9){st[c.id].on=false;st[c.id].lock=true;st[c.id].ib=0;any=true}
  if(!any)break}
  /* resultados */
  const uf=Array.from({length:N},(_,i)=>i),find=i=>{while(uf[i]!==i)i=uf[i]=uf[uf[i]];return i};for(const s of segs)uf[find(s.na)]=find(s.nb);
  /* nós "soltos": sem caminho condutor até ao − da fonte (a tensão deles é indefinida) */
  const u2=Array.from({length:N},(_,i)=>i),f2=i=>{while(u2[i]!==i)i=u2[i]=u2[u2[i]];return i},j2=(x,y)=>{u2[f2(x)]=f2(y)};
  for(const s of segs)j2(s.na,s.nb);for(const c of C){if(c.tipo==='pot'){const [a,w,b]=pins[c.id];if(!c.queimado){j2(a,w);j2(w,b)}continue}if(c.tipo==='npn'){const s=st[c.id],[e,b,k]=pins[c.id];if(s.on)j2(b,e);if(s.sat||s.ib>1e-9)j2(k,e);continue}const [x,y]=pins[c.id];if(x!==y&&gOf(c)>1e-6)j2(x,y)}
  const solto=n=>gnd<0||f2(n)!==f2(gnd);
  const comp={},avisos=[];
  for(const c of C){if(c.tipo==='pot'){const [a,wp,b]=pins[c.id],[ra,rb]=potR(c),w=[],va=V[a]||0,vw=V[wp]||0,vb=V[b]||0,ia=c.queimado?0:(va-vw)/ra,ib=c.queimado?0:(vw-vb)/rb;
      const r={va,vb,vw,i:ia,ia,ib,ra,rb,v:[va,vw,vb],nets:[find(a),find(b)],nets3:[find(a),find(wp),find(b)],nodes:[a,b],on:true,warn:w,p:ia*ia*ra+ib*ib*rb,solto:[solto(a),solto(b)]};
      if(r.p>c.potencia)w.push(`Dissipa ${fmt(r.p,2)} W, acima dos ${fmt(c.potencia,2)} W que aguenta. Cuidado com o cursor perto de uma ponta: a resistência que sobra fica muito pequena e passa muita corrente.`);
      r.queima=!c.queimado&&r.p>2*c.potencia;if(c.queimado){w.length=0;w.push('Queimado: dissipou demasiada potência. Põe uma resistência fixa em série com ele (ou afasta o cursor da ponta) e ele volta a funcionar sozinho.')}
      comp[c.id]=r;avisos.push(...w.map(t=>[c.id,t]));continue}
    if(c.tipo==='npn'){const s=st[c.id],[e,b,k]=pins[c.id],w=[],ic=c.queimado?0:icOf(c),vc=V[k]||0,ve=V[e]||0,vbb=V[b]||0;
      const r={va:vc,vb:ve,i:ic,ib:s.on?s.ib:0,v:[ve,vbb,vc],nets:[find(k),find(e)],nets3:[find(e),find(b),find(k)],nodes:[k,e],on:s.on,warn:w,p:Math.max(0,(vc-ve)*ic),
        solto:[solto(k),solto(e)],modo:c.queimado?'queimado':!s.on||s.ib<1e-9?'corte':s.sat?'saturação':'ativo'};
      if(ic>.1)w.push(`Passam ${fmtI(ic)} pelo coletor, acima dos 100 mA que um transístor pequeno (BC547) aguenta. Põe uma resistência maior no coletor.`);
      r.queima=!c.queimado&&ic>.2;if(c.queimado){w.length=0;w.push('Queimado: passou demasiada corrente pelo coletor. Diminui a corrente (resistência maior no coletor ou na base) e ele volta a funcionar sozinho.')}
      comp[c.id]=r;avisos.push(...w.map(t=>[c.id,t]));continue}
    const [a,b]=pins[c.id],i=a===b?0:cur(c),va=V[a]||0,vb=V[b]||0,w=[],s=st[c.id];
    const r={va,vb,i,nets:[find(a),find(b)],nodes:[a,b],on:s.on,blown:s.blown,warn:w,p:0,solto:[solto(a),solto(b)]};const fl=r.solto[0]||r.solto[1];
    if(a!==b&&find(a)===find(b)&&c.tipo!=='fio'){r.bypass=true;w.push(`As duas pernas estão ligadas pela mesma pista, que continua inteira por baixo. A corrente vai pelo cobre e não passa pelo ${c.id}: é como se ele não existisse. Na vida real terias de cortar a pista entre as pernas.`)}
    if(c.tipo==='fonte'){r.i=-i;r.p=-i*c.tensao;if(-i>3)w.push(`Curto-circuito! A fonte está a dar ${fmtI(-i)}. Na vida real aquece, derrete fios ou rebenta a pilha.`)}
    if(c.tipo==='resistencia'){r.p=i*i*c.valor;if(r.p>c.potencia)w.push(`Dissipa ${fmt(r.p,2)} W, acima dos ${fmt(c.potencia,2)} W que aguenta. Vai aquecer e pode queimar.`)}
    if(c.tipo==='microfone'){r.sinal=micV(c);r.p=0}
    if(c.tipo==='altifalante'){r.p=i*i*Math.max(.5,c.impedancia);if(r.p>c.potencia)w.push(`Recebe ${fmt(r.p,2)} W, acima dos ${fmt(c.potencia,2)} W que aguenta: a bobina aquece e pode queimar. Põe uma resistência em série ou usa menos tensão.`);
      else if(!opt.dt&&Math.abs(i)>.001)w.push(`Passam ${fmtI(i)} sempre iguais (corrente contínua). Assim não há som: a membrana é empurrada uma vez e fica parada. Liga o relógio da simulação para ouvir o estalo, ou alimenta-o com um sinal que varie.`)}
    if(c.tipo==='motor'){const q=MOTOR(c.nominal),bt=q.b*(c.carga==='roda'?4:1),w0=(opt.vc&&opt.vc[c.id])||0;let om;
      if(c.carga==='travado'||c.queimado)om=0;else if(opt.dt)om=w0+opt.dt/q.J*(q.k*i-bt*w0);else om=q.k*i/bt;
      r.omega=om;r.rpm=om*60/(2*Math.PI);r.fcem=c.carga==='travado'?0:q.k*om;r.p=i*i*q.R;const ps=c.nominal*c.nominal/q.R;
      if(!fl&&Math.abs(va-vb)>c.nominal*1.6)w.push(`Recebe ${fmtV(Math.abs(va-vb))}, muito acima dos ${c.nominal} V para que foi feito. Roda depressa de mais e aquece; dura muito menos.`);
      if(c.carga==='travado'&&Math.abs(i)>.01)w.push(`Travado: sem rodar, não gera tensão contra a pilha e passa a corrente máxima (${fmtI(i)}). A bobina aquece depressa: na vida real, desliga-o logo.`);
      else if(r.p>ps*.5)w.push(`A bobina está a aquecer (${fmt(r.p,2)} W).`);
      r.aquece=r.p>ps*.5;r.queimaM=r.p>ps*2}
    if(c.tipo==='lampada'){r.p=i*i/gOf(c);r.brilho=Math.min(1.5,r.p/c.potencia)}
    if(c.tipo==='led'){const vf=vfOf(c);if(i>.02)w.push(`Passam ${fmtI(i)}, acima dos 20 mA que um LED normal aguenta. Põe uma resistência maior em série.`);
      if(!fl&&va-vb< -.5)w.push('Está ao contrário em relação à corrente: só conduz do ânodo (+) para o cátodo (−), por isso não acende.');
      else if(!fl&&!s.on&&va-vb>.05)w.push(`Recebe só ${fmtV(va-vb)} e precisa de ~${fmt(vf)} V para acender. Isto não é avaria: a tensão não chega.`)}
    if(c.tipo==='diodo'&&!fl&&va-vb< -.5)w.push('Está a bloquear (ligado do cátodo para o ânodo). Se era para conduzir, está ao contrário.');
    if(c.tipo==='condensador'){const dv=va-vb;r.carga=dv;
      if(!fl&&c.variante==='eletrolitico'&&dv< -1)w.push('Eletrolítico ligado ao contrário (o − está na tensão mais alta). Na vida real aquece e pode rebentar!');
      if(!fl&&Math.abs(dv)>c.tensao_max)w.push(`Tem ${fmtV(Math.abs(dv))} aos terminais, acima dos ${fmt(c.tensao_max)} V que aguenta. Usa um condensador de tensão maior.`);
    }
    r.queima=!c.queimado&&((c.tipo==='fusivel'&&s.blown)||(c.tipo==='led'&&i>.05)||(c.tipo==='resistencia'&&r.p>2*c.potencia)||(c.tipo==='altifalante'&&r.p>2*c.potencia)||(c.tipo==='motor'&&r.queimaM));
    if(c.queimado){w.length=0;w.push(({fusivel:`Queimado: o circuito pediu mais do que ${fmtI(c.corrente)}. Quase sempre é um curto-circuito (uma pista ou fio que liga o lado do + diretamente ao lado do −). Corrige o curto e o fusível volta a funcionar sozinho.`,
      led:'Queimado: passou demasiada corrente. Põe uma resistência maior em série (ou uma fonte mais baixa) e ele volta a acender sozinho.',
      motor:'Queimado: a bobina aqueceu de mais (tensão a mais ou motor travado muito tempo). Baixa a tensão ou destrava o eixo e ele volta a funcionar sozinho.',
      altifalante:'Queimado: a bobina aqueceu de mais e abriu. Usa menos tensão ou uma resistência em série e ele volta a funcionar sozinho.',
      resistencia:`Queimada: teve de dissipar muito mais do que os ${fmt(c.potencia,2)} W que aguenta. Escolhe mais ohms, mais potência (W) ou menos tensão e ela volta a funcionar sozinha.`})[c.tipo]||'Queimado.')}
    comp[c.id]=r;avisos.push(...w.map(t=>[c.id,t]))}
  const tv={},tsolta={};for(const t of circ.pistas){const q=t.pontos[0];const n=map.get(key(q[0],q[1]));tv[t.id]=n===undefined?0:V[n];tsolta[t.id]=n===undefined||solto(n)}
  const stOut={};for(const c of C)stOut[c.id]={on:st[c.id].on,ib:st[c.id].ib,sat:st[c.id].sat};
  return{st:stOut,tsolta,P,V,segs:segs.map(s=>({...s,i:G_PISTA*(V[s.na]-V[s.nb]),net:find(s.na)})),comp,avisos,tv,pins,netOf:n=>find(n),gnd:gnd>=0?find(gnd):-1}}
/* ===== FIM MOTOR ===== */
