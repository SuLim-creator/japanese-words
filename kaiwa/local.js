// Claude 밖에서도 앱이 돌아가도록 대화와 기록을 이 브라우저(localStorage)에 저장한다.
// index.html은 window.claude.use('db')로 저장소를 쓰므로 같은 모양으로 만들어 준다.
{
  const KEY='kaiwa.db';
  let data={dialogs:{},prog:{}},ok=true;
  try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(d)data={dialogs:d.dialogs||{},prog:d.prog||{}};localStorage.setItem('kaiwa.test','1');localStorage.removeItem('kaiwa.test')}catch{ok=false}
  const subs={dialogs:[],prog:[]};
  const snap=k=>({docs:Object.entries(data[k]).map(([id,d])=>({id,exists:true,data:()=>d})),metadata:{fromCache:false}});
  const emit=k=>{for(const f of subs[k])f(snap(k))};
  const commit=next=>{localStorage.setItem(KEY,JSON.stringify(next));data=next};
  const kind=p=>p.startsWith('dialogs')?'dialogs':'prog';
  const put=(k,id,d)=>{const next={...data,[k]:{...data[k]}};if(d)next[k][id]=d;else delete next[k][id];commit(next);emit(k)};
  const db={
    collection(p){const k=kind(p),q={orderBy:()=>q,onSnapshot(f){subs[k].push(f);queueMicrotask(()=>f(snap(k)));return()=>{}}};return q},
    doc(p){const k=kind(p),id=p.split('/').at(-1);return{
      async set(d){put(k,id,d)},
      async update(d){const o=data[k][id]||{};put(k,id,{...o,...d,lines:{...o.lines,...d.lines}})},
      async delete(){put(k,id,null)}}}
  };
  const user={id:async()=>'me'};
  window.claude={use:async n=>n==='db'?(ok?db:null):n==='user'?user:null};
  window.kaiwaLocal={
    dump:()=>({type:'kaiwa',...data}),
    // 파일의 대화를 넣는다. 기록은 더 많이 외운 쪽을 남긴다.
    load(f){
      const D=f?.type==='kaiwa'&&f.dialogs;const ids=D?Object.keys(D).filter(i=>Array.isArray(D[i]?.lines)):[];
      if(!ids.length)throw new Error('not a kaiwa file');
      const next={dialogs:{...data.dialogs},prog:{...data.prog}};
      for(const i of ids)next.dialogs[i]=D[i];
      for(const[i,p]of Object.entries(f.prog||{})){const a={...next.prog[i]?.lines};
        for(const[l,v]of Object.entries(p?.lines||{}))if(Array.isArray(v)&&(!a[l]||v[0]>a[l][0]))a[l]=v;
        next.prog[i]={lines:a}}
      commit(next);emit('prog');emit('dialogs');navigator.storage?.persist?.().catch(()=>{});
      return ids.length}
  };
}
