import {Chess} from 'chess.js';
const rand=n=>Math.floor(Math.random()*n);
export const squares=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(8-Math.floor(i/8)));
const values={p:1,n:3,b:3,r:5,q:9};
const cores=[['r','r'],['rb','rn'],['b','b'],['',''],['q','q'],['n','n']];
export function material(g){const a={w:0,b:0};for(const p of g.board().flat().filter(Boolean))a[p.color]+=values[p.type]||0;return Math.sign(a.w-a.b)}
export function generate(t,used={},onUse=()=>{},balance=[-1,0,1][rand(3)],compact=false){
 for(let attempt=0;attempt<20000;attempt++){
  let [w,b]=cores[t];if(t===5&&rand(2))w='b';
  if(t===1&&rand(2))[w,b]=[b,w];
  const extra=['rp','rbnp','bp','p','qp','np'][t];
  const fill=core=>{let n=2+rand(compact?2:6);while(core.length<n){let x=extra[rand(extra.length)];if(x==='q'&&core.includes('q'))x='p';if(x!=='p'&&core.split(x).length>2)x='p';core+=x}return core};
  w=fill(w);b=fill(b);
  const score=s=>[...s].reduce((a,x)=>a+values[x],0);
  const delta=score(w)-score(b);const figures=s=>[...s].filter(x=>x!=='p').length;
  if(Math.sign(delta)!==balance||delta>2||delta< -2||figures(w)>figures(b)||figures(b)-figures(w)>1)continue;
  const g=new Chess();g.clear();
  for(const [color,men] of [['w','k'+w],['b','k'+b]])for(const x of men){
   const parity=s=>(s.charCodeAt(0)+Number(s[1]))%2;const bishops=g.board().flat().filter(p=>p?.color===color&&p.type==='b');const opts=squares.filter(s=>!g.get(s)&&(x!=='p'||!/[18]/.test(s))&&(x!=='b'||!bishops.some(p=>parity(p.square)===parity(s))));
   g.put({type:x,color},opts[rand(opts.length)]);
  }
  try{const a=new Chess(g.fen()),other=new Chess(g.fen().replace(' w ',' b '));if(a.isCheck()||other.isCheck()||a.isGameOver()||other.isGameOver())continue;
   const key=a.fen().split(' ').slice(0,4).join(' ');if(used[key])continue;used[key]=1;onUse(used);return a;
  }catch{}
 }
 throw Error('Nie znaleziono nowej pozycji');
}
