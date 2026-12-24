import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Check, ImagePlus, LoaderCircle, Square, Wallet, Sparkles } from 'lucide-react';
import { api, unlock } from './api';
import { Cards, money, Photo } from './Products';

export function Workspace({children}) {
  const [state,setState] = useState('checking');
  const [error,setError] = useState('');
  async function check(){
    try {
      const response = await fetch('/api/session',{signal:AbortSignal.timeout(8000)});
      const { required } = await response.json();
      if (!required) setState('local');
      else if (sessionStorage.getItem('shopmate-token') && (await api('/api/chat/capabilities')).ok) setState('signed');
      else setState('locked');
    } catch { setState('offline'); }
  }
  useEffect(() => {
    check();
    const lock=()=>setState('locked');
    window.addEventListener('shopmate-locked',lock);
    return ()=>window.removeEventListener('shopmate-locked',lock);
  },[]);
  if (state==='local' || state==='signed') return React.cloneElement(children,{signed:state==='signed'});
  return <main className="entry">
    <form onSubmit={async e=>{
      e.preventDefault();
      setError('');
      try { await unlock(e.target.password.value);setState('signed'); }
      catch(e){setError(e.message);}
    }}>
      <img src="/images/mate.webp" alt="" width="88"/>
      <h2>ShopMate AI</h2>
      {state==='offline'? <><p>Unable to reach ShopMate.</p><button type="button" className="secondary" onClick={check}>Try again</button></> :
        state==='checking'? <p>Connecting…</p> : <>
          <label>Workspace password<input name="password" type="password" required autoComplete="current-password" autoFocus/></label>
          {error && <p role="alert">{error}</p>}
          <button className="primary">Sign in</button>
        </>}
    </form>
  </main>;
}

export function Activity({steps,live}){
  if(!steps?.length)return null;
  return <details className="activity" open={live || undefined}>
    <summary>{live?'Working on your request':'How I found these results'}</summary>
    {steps.map((step,i)=><div key={i}>{live && i===steps.length-1?<LoaderCircle className="spin"/>:<Check/>}{step}</div>)}
  </details>;
}

export function Bundle({plan,shop}){
  const [alternate,setAlternate]=useState(false);
  const ids=alternate?plan.alternative:plan.ids;
  const items=ids.map(id=>shop.items.find(p=>p.id===id)).filter(Boolean);
  const total=alternate?plan.alternativeTotal:plan.total;
  const changed=items.length!==ids.length || items.some(p=>!p.quantity) ||
    Math.abs(items.reduce((a,b)=>a+b.price,0)-total)>.001;
  const saved=ids.every(id=>shop.saved.includes(id));
  if(!ids.length)return null;
  return <section className="plan">
    <div className="plan-heading"><Wallet/><strong>{alternate?'Lower-cost option':'Suggested bundle'}</strong>
      <b>{money(total)}</b></div>
    {plan.budget!=null && <>
      <progress max={plan.budget} value={total} aria-label="Budget used"/>
      <div className="split"><span>Budget {money(plan.budget)}</span><strong>{money(plan.budget-total)} left</strong></div>
    </>}
    {changed && <p role="status">Inventory has changed. Ask for an updated plan before deciding.</p>}
    {items.map(p=><button className="line-item" key={p.id} onClick={()=>shop.inspect(p)}>
      <Photo item={p}/><span>{p.name}<small>{p.description}</small></span><strong>{money(p.price)}</strong>
    </button>)}
    <div className="bundle-actions">
      {!!plan.alternative.length && <button className="link" onClick={()=>setAlternate(!alternate)}>
        {alternate?'Show original':'Save '+money(plan.total-plan.alternativeTotal)+' with fewer items'}</button>}
      <button className="secondary" disabled={saved||changed} onClick={()=>shop.saveAll(ids)}>
        {saved?<><Check/>Saved</>:'Save all'}
      </button>
    </div>
  </section>;
}

export function VisualSearch({shop,enabled}){
  const [file,setFile]=useState(null);
  const [preview,setPreview]=useState('');
  const [state,setState]=useState('');
  const [matches,setMatches]=useState([]);
  const controller=useRef(null);
  useEffect(()=>{
    if(!file)return;
    const src=URL.createObjectURL(file);
    setPreview(src);
    return ()=>{URL.revokeObjectURL(src);controller.current?.abort();};
  },[file]);
  async function search(){
    controller.current=new AbortController();
    const data=new FormData();
    data.append('file',file);
    setState('Searching…');
    try {
      const response=await api('/api/products/visual',{method:'POST',body:data,
        signal:AbortSignal.any([controller.current.signal,AbortSignal.timeout(32000)])});
      if(!response.ok)throw new Error(response.status===400?'Use a JPEG or PNG up to 4 MB and 16 megapixels.':'Image matching needs an available vision model. Try a text search.');
      const results=await response.json();
      setMatches(results);
      setState(results.length?'In-stock matches':'No matching product in this catalog.');
    }catch(error){setState(error.message);}
  }
  return <section className="visual">
    <h2><ImagePlus/>Search by photo</h2>
    {enabled ? <>
      <p>Select a product photo. It goes to your configured AI provider only when you search.</p>
      <label className="upload">
        {file&&preview?<img src={preview} alt="Selected product"/>:<ImagePlus/>}
        {file?'Choose another photo':'Choose a JPEG or PNG · up to 4 MB'}
        <input type="file" accept="image/png,image/jpeg" disabled={state==='Searching…'} onChange={e=>{
          const next=e.target.files?.[0];
          if(!next)return;
          setMatches([]); setFile(null);setPreview('');
          if(next.size>4194304 || !['image/jpeg','image/png'].includes(next.type))setState('Use a JPEG or PNG up to 4 MB.');
          else {setFile(next);setState('');}
        }}/>
      </label>
      <button className="primary" disabled={!file||state==='Searching…'} onClick={search}><Sparkles/>Find matches</button>
      <p role="status">{state}</p>
      <Cards items={matches} shop={shop}/>
    </> : <p>Connect a vision-capable AI provider to search by photo.</p>}
  </section>;
}

export function ReadAloud({message,language}){
  const [playing,setPlaying]=useState(false);
  const current=useRef(null);
  useEffect(()=>()=>{ if(current.current) window.speechSynthesis?.cancel(); },[]);
  if(!window.speechSynthesis)return null;
  function read(){
    speechSynthesis.cancel();
    if(playing){setPlaying(false);current.current=null;return;}
    const speech=new SpeechSynthesisUtterance(message.text.replace(/[*#]/g,''));
    current.current=speech;
    speech.lang={Hindi:'hi-IN',Tamil:'ta-IN',English:'en-IN'}[message.language||language];
    speech.onend=speech.onerror=()=>{setPlaying(false);current.current=null;};
    setPlaying(true);
    speechSynthesis.speak(speech);
  }
  return <button className="icon" aria-label={playing?'Stop reading':'Read aloud'} title={playing?'Stop reading':'Read aloud'} onClick={read}>
    {playing?<Square/>:<AudioLines/>}
  </button>;
}
