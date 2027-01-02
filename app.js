const PLAYLISTS=['https://iptv-org.github.io/iptv/index.m3u'];
const $=id=>document.getElementById(id);let channels=[],filter='all',hls=null;
function storageGet(key,fallback=''){try{const value=localStorage.getItem(key);return value===null?fallback:value;}catch(_){return fallback;}}
function storageSet(key,value){try{localStorage.setItem(key,value);return true;}catch(_){return false;}}
let favoriteData=[];try{const parsed=JSON.parse(storageGet('livetv-favorites','[]'));if(Array.isArray(parsed))favoriteData=parsed.filter(x=>typeof x==='string');}catch(_){}
const favorites=new Set(favoriteData);
function saveFavorites(){storageSet('livetv-favorites',JSON.stringify([...favorites]));}
window.liveTvApplyFavorites=urls=>{favorites.clear();(urls||[]).forEach(url=>{if(typeof url==='string')favorites.add(url)});saveFavorites();render();};
window.liveTvOnFavoriteChange=null;
const allowedThemes=new Set(['white','dark','forest','warm','sakura','japan-night','ocean','lavender','sunset','emerald','aurora','rose','arctic','golden']);
const storedTheme=storageGet('rbx-livetv-theme','dark');
const savedTheme=allowedThemes.has(storedTheme)?storedTheme:'dark';
function applyTheme(theme,persist=true){
 const next=allowedThemes.has(theme)?theme:'dark';
 document.documentElement.dataset.theme=next;
 const picker=$('themeSelect');
 if(picker&&picker.value!==next)picker.value=next;
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.content=next==='white'?'#FFFFFF':next==='forest'?'#123B36':next==='warm'?'#EBE2CC':next==='sakura'?'#F8DCE6':next==='japan-night'?'#11172B':next==='ocean'?'#082B3A':next==='lavender'?'#30264A':next==='sunset'?'#4A241F':next==='emerald'?'#12372C':next==='aurora'?'#102B46':next==='rose'?'#512B3B':next==='arctic'?'#EAF5FF':next==='golden'?'#49351B':'#2C2C2C';
 if(persist)storageSet('rbx-livetv-theme',next);
}
applyTheme(savedTheme,false);
$('themeSelect')?.addEventListener('change',event=>applyTheme(event.target.value));
$('footerAdmin')?.addEventListener('click',()=>{const open=$('accountOpen');if(!open){alert('Account panel is unavailable. Reload the page.');return;}open.click();const name=$('authUsername'),pass=$('authPassword');if(name)name.value='ahr';if(pass){pass.value='';pass.focus();}});

window.addEventListener('error',event=>{console.error('RB-ByTE Tv runtime error:',event.message,event.filename,event.lineno);});
window.addEventListener('unhandledrejection',event=>{console.error('RB-ByTE Tv async error:',event.reason);const status=$('status');if(status)status.textContent='A website action failed. Reload the page; if it continues, contact the Admin.';});
function attr(line,key){const m=line.match(new RegExp(key+'="([^"]*)"','i'));return m?m[1]:''}
function parseM3U(data){const lines=data.split(/\r?\n/);const out=[];let item=null;for(const line0 of lines){const line=line0.trim();if(line.startsWith('#EXTINF:')){const comma=line.lastIndexOf(',');item={name:comma>=0?line.slice(comma+1).trim():'Unknown channel',logo:attr(line,'tvg-logo'),group:attr(line,'group-title')||'Other',country:attr(line,'tvg-country'),url:''};}else if(line&&!line.startsWith('#')&&item){item.url=line;if(/^https?:\/\//i.test(line))out.push(item);item=null;}}return out}
async function load(){ $('status').textContent='Fetching the community playlist…';$('channels').innerHTML='<div class="empty">Loading channels…</div>';try{const res=await fetch(PLAYLISTS[0],{cache:'no-store'});if(!res.ok)throw Error('Playlist returned HTTP '+res.status);channels=parseM3U(await res.text());buildBrowseCategories();render();$('status').textContent=channels.length+' channels loaded. Some streams may be offline or blocked by their providers.';}catch(e){$('channels').innerHTML='<div class="empty">Could not load the playlist. Check your connection and try Refresh list.<br><small>'+e.message+'</small></div>';$('count').textContent='Unavailable';$('status').textContent='Playlist source: iptv-org GitHub Pages';}}
function category(c){return (c.group+' '+c.name).toLowerCase()}
function buildBrowseCategories(){
 const host=$('dynamicBrowseCategories');if(!host)return;
 const groups=[...new Set(channels.map(c=>(c.group||'Other').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 host.replaceChildren();
 groups.forEach(group=>{
  const b=document.createElement('button');b.type='button';b.className='nav';b.dataset.filter='group:'+group;b.textContent=group;
  b.addEventListener('click',()=>selectBrowseFilter(b.dataset.filter,b));host.append(b);
 });
}
function selectBrowseFilter(value,button){
 document.querySelectorAll('.nav,.favorites-header').forEach(x=>x.classList.remove('active'));
 button?.classList.add('active');filter=value;render();
 $('browseWrap').classList.remove('open');$('browseToggle').setAttribute('aria-expanded','false');
}
let renderLimit=60;
function render(loadNext=false){
 if(!loadNext)renderLimit=60;
 const q=$('search').value.trim().toLowerCase();
 const list=channels.filter(c=>{
  const text=(c.name+' '+c.group+' '+c.country).toLowerCase();
  if(q&&!text.includes(q))return false;
  if(filter==='favorites')return favorites.has(c.url);
  if(filter==='all')return true;
  if(filter==='anime')return /anime|animation|cartoon/i.test(c.group+' '+c.name);
  if(filter.startsWith('group:'))return (c.group||'Other').trim()===filter.slice(6);
  if(filter==='Bangladesh')return /bangladesh|\\bbd\\b/i.test(c.country+' '+c.group+' '+c.name);
  return category(c).includes(filter.toLowerCase());
 });
 $('listTitle').textContent=filter==='all'?'All channels':filter==='favorites'?'Your favorites':filter;
 $('count').textContent=list.length.toLocaleString()+' channels';
 const frag=document.createDocumentFragment();
 if(!list.length){$('channels').innerHTML='<div class="empty">No channels found. Try another search or category.</div>';return;}
 list.slice(0,renderLimit).forEach(c=>{
  const card=document.createElement('article');card.className='card';card.tabIndex=0;
  const logo=document.createElement('div');logo.className='logo';
  if(c.logo){
   const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.fetchPriority='low';img.src=c.logo;img.alt='';
   img.onerror=()=>{logo.innerHTML='<span class="fallback">'+escapeHtml(c.name.slice(0,1).toUpperCase())+'</span>'};logo.append(img);
  }else logo.innerHTML='<span class="fallback">'+escapeHtml(c.name.slice(0,1).toUpperCase())+'</span>';
  const name=document.createElement('div');name.className='cardname';name.textContent=c.name;
  const meta=document.createElement('div');meta.className='cardmeta';meta.textContent=c.group+(c.country?' · '+c.country:'');
  const fav=document.createElement('button');fav.type='button';fav.className='favorite-toggle';
  fav.textContent=favorites.has(c.url)?'★ Saved':'☆ Favorite';fav.setAttribute('aria-pressed',String(favorites.has(c.url)));
  fav.addEventListener('click',e=>{e.stopPropagation();if(favorites.has(c.url))favorites.delete(c.url);else favorites.add(c.url);saveFavorites();fav.textContent=favorites.has(c.url)?'★ Saved':'☆ Favorite';fav.setAttribute('aria-pressed',String(favorites.has(c.url)));if(filter==='favorites')render();if(typeof window.liveTvOnFavoriteChange==='function')window.liveTvOnFavoriteChange(c.url,favorites.has(c.url));});
  card.append(logo,name,meta,fav);card.addEventListener('click',()=>play(c));
  card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();play(c)}});
  frag.append(card);
 });
 if(list.length>renderLimit){
  const more=document.createElement('button');more.type='button';more.className='load-more-channels';more.textContent='Load more channels ('+(list.length-renderLimit)+' remaining)';
  more.addEventListener('click',()=>{renderLimit+=60;render(true);});frag.append(more);
 }
 $('channels').replaceChildren(frag);
}
function escapeHtml(s){return s.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
let playToken=0,playTimer=null,mediaRecorder=null,recordedChunks=[],recordingStartedAt=0;
function updateRecordingControls(){
 const v=$('video'),start=$('recordStart'),stop=$('recordStop');
 if(!start||!stop)return;
 const canCapture=!!(v&&(v.captureStream||v.mozCaptureStream)&&window.MediaRecorder);
 start.disabled=!canCapture||!v.srcObject&&!v.currentSrc||v.paused||v.readyState<2||!!mediaRecorder;
 stop.disabled=!mediaRecorder||mediaRecorder.state==='inactive';
}
function stopRecording(reason){
 if(!mediaRecorder||mediaRecorder.state==='inactive')return;
 if(reason&&$('recordingStatus'))$('recordingStatus').textContent=reason+' Saving recording…';
 try{mediaRecorder.stop();}catch(error){console.error('Could not stop recording:',error);}
}
function startRecording(){
 const v=$('video'),status=$('recordingStatus');
 if(!v||v.paused||v.readyState<2){status.textContent='Play a channel first, then start recording.';return;}
 if(!window.MediaRecorder){status.textContent='Recording is not supported by this browser.';return;}
 const capture=v.captureStream||v.mozCaptureStream;
 if(!capture){status.textContent='This browser cannot capture the playing stream. Try a supported desktop browser.';return;}
 try{
  const stream=capture.call(v);
  if(!stream.getVideoTracks().length){status.textContent='The stream is not ready to record yet. Wait a moment and retry.';return;}
  const types=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'];
  const mimeType=types.find(type=>MediaRecorder.isTypeSupported(type));
  const options=mimeType?{mimeType}:undefined;
  recordedChunks=[];
  mediaRecorder=new MediaRecorder(stream,options);
  recordingStartedAt=Date.now();
  mediaRecorder.ondataavailable=event=>{if(event.data&&event.data.size)recordedChunks.push(event.data);};
  mediaRecorder.onerror=event=>{console.error('Recording error:',event.error||event);status.textContent='Recording failed. The stream or browser may block capture.';mediaRecorder=null;updateRecordingControls();};
  mediaRecorder.onstop=()=>{
   const recorder=mediaRecorder;mediaRecorder=null;
   const type=recorder?.mimeType||mimeType||'video/webm';
   if(recordedChunks.length){
    const blob=new Blob(recordedChunks,{type});
    const extension=type.includes('mp4')?'mp4':'webm';
    const safeName=($('nowName').textContent||'live-channel').replace(/[^a-z0-9_-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,60)||'live-channel';
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='RB-ByTE-'+safeName+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+extension;
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    status.textContent='Recording saved as a download ('+(Math.max(1,Math.round((Date.now()-recordingStartedAt)/1000)))+' sec). Check Downloads / Files on your device.';
   }else status.textContent='No video data was captured. This stream may block recording.';
   recordedChunks=[];updateRecordingControls();
  };
  mediaRecorder.start(1000);
  status.textContent='Recording this channel. Keep this tab open; press Stop to save the video to your device.';
  updateRecordingControls();
 }catch(error){console.error('Could not start recording:',error);mediaRecorder=null;status.textContent='Could not start recording. This browser or stream may not support capture.';updateRecordingControls();}
}
function stopCurrent(){stopRecording('Channel playback changed.');if(playTimer)clearTimeout(playTimer);playTimer=null;if(hls){hls.destroy();hls=null;}}
async function play(c){if(window.liveTvGate && !(await window.liveTvGate()))return;const start=channels.indexOf(c);if(start<0)return;const token=++playToken;stopCurrent();$('emptyPlayer').style.display='none';$('video').style.display='block';tryChannel(start,token,0);}
function tryChannel(index,token,attempt){if(token!==playToken)return;const v=$('video');if(index>=channels.length||attempt>=3){$('nowMeta').textContent='No working stream found after 3 quick attempts. Choose another channel or refresh the list.';return;}const c=channels[index];stopCurrent();$('nowName').textContent=c.name;$('nowMeta').textContent='Checking stream '+(attempt+1)+' of up to 12…';v.pause();v.removeAttribute('src');v.load();let ready=false;const markReady=()=>{if(token!==playToken)return;ready=true;if(playTimer)clearTimeout(playTimer);playTimer=null;$('nowMeta').textContent=c.group+(c.country?' · '+c.country:'');};const fail=()=>{if(token!==playToken||ready)return;stopCurrent();$('nowMeta').textContent='Stream unavailable — trying next channel…';tryChannel(index+1,token,attempt+1);};v.addEventListener('playing',markReady,{once:true});v.addEventListener('error',fail,{once:true});const isHls=/\.m3u8($|\?)/i.test(c.url);if(isHls&&window.Hls&&Hls.isSupported()){hls=new Hls({enableWorker:true,manifestLoadingTimeOut:7000,fragLoadingTimeOut:8000});hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)fail();});hls.loadSource(c.url);hls.attachMedia(v);}else{v.src=c.url;}playTimer=setTimeout(()=>{if(!ready)fail();},8000);v.play().catch(()=>{if(!ready)fail();});}
document.querySelectorAll('.nav:not(#dynamicBrowseCategories .nav)').forEach(b=>b.addEventListener('click',()=>selectBrowseFilter(b.dataset.filter,b)));
document.querySelectorAll('.mobile-dock [data-scroll]').forEach(button=>button.addEventListener('click',()=>{let target=$(button.dataset.scroll);if(button.dataset.scroll==='membershipCard'&&target?.classList.contains('hidden'))target=$('adminArea');if(!target)return;target.scrollIntoView({behavior:'smooth',block:'start'});document.querySelectorAll('.mobile-dock button').forEach(x=>x.classList.toggle('dock-active',x===button));}));$('faqOpen')?.addEventListener('click',()=>$('faqModal').style.display='flex');$('faqClose')?.addEventListener('click',()=>$('faqModal').style.display='none');$('faqModal')?.addEventListener('click',e=>{if(e.target===$('faqModal'))$('faqModal').style.display='none';});
$('recordStart')?.addEventListener('click',startRecording);$('recordStop')?.addEventListener('click',()=>stopRecording());$('video')?.addEventListener('playing',updateRecordingControls);$('video')?.addEventListener('pause',updateRecordingControls);$('video')?.addEventListener('loadeddata',updateRecordingControls);$('favoritesHeader')?.addEventListener('click',()=>selectBrowseFilter('favorites',$('favoritesHeader')));$('browseToggle')?.addEventListener('click',()=>{const open=$('browseWrap').classList.toggle('open');$('browseToggle').setAttribute('aria-expanded',String(open));});document.addEventListener('click',e=>{if(!$('browseWrap').contains(e.target)){$('browseWrap').classList.remove('open');$('browseToggle').setAttribute('aria-expanded','false');}});let searchRenderTimer=null;$('search')?.addEventListener('input',()=>{clearTimeout(searchRenderTimer);searchRenderTimer=setTimeout(render,120);});$('reload')?.addEventListener('click',load);load();

 
/* Theme-specific falling leaves: create one lightweight overlay and show it only in Forest Mist. */
(function setupForestLeaves(){
 const layer=document.createElement('div');
 layer.className='forest-leaf-layer';
 layer.setAttribute('aria-hidden','true');
 const leaves=['🍃','🍂','🍃','🍁'];
 for(let i=0;i<10;i++){
  const leaf=document.createElement('span');
  leaf.className='forest-leaf';
  leaf.textContent=leaves[i%leaves.length];
  leaf.style.setProperty('--leaf-left',(3+(i*37)%94)+'%');
  leaf.style.setProperty('--leaf-size',(13+(i%4)*5)+'px');
  leaf.style.setProperty('--leaf-duration',(13+(i%7)*2)+'s');
  leaf.style.setProperty('--leaf-delay',(-((i*3)%19))+'s');
  leaf.style.setProperty('--leaf-drift',((i%2?1:-1)*(24+(i%5)*12))+'px');
  layer.appendChild(leaf);
 }
 document.body.appendChild(layer);
})();

/* Sakura theme falling petals */
(function setupSakuraPetals(){
 const layer=document.createElement('div');layer.className='sakura-petal-layer';layer.setAttribute('aria-hidden','true');
 for(let i=0;i<22;i++){const p=document.createElement('span');p.className='sakura-petal';p.textContent=['🌸','✿','❀'][i%3];
 p.style.setProperty('--petal-left',(2+(i*29)%96)+'%');p.style.setProperty('--petal-size',(12+(i%4)*4)+'px');
 p.style.setProperty('--petal-duration',(14+(i%8)*2)+'s');p.style.setProperty('--petal-delay',(-((i*5)%23))+'s');
 p.style.setProperty('--petal-drift',((i%2?1:-1)*(22+(i%6)*11))+'px');layer.appendChild(p);}
 document.body.appendChild(layer);
})();
