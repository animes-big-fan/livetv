/* RBX LiveTV account, membership, chat and admin UI */
(() => {
const SUPABASE_URL='https://ucengeccmnlfaznbbetk.supabase.co';
const SUPABASE_KEY='sb_publishable_C6MXhhhkCpZjm8jPL8oQqA_7Iio6ZgA';
const API=SUPABASE_URL+'/functions/v1/live-tv-account';
const $=id=>document.getElementById(id);
if(!window.supabase?.createClient){
 const open=$('accountOpen'),close=$('closeAuth'),modal=$('authModal');
 if(open)open.addEventListener('click',()=>{if(modal)modal.style.display='flex';const status=$('authStatus');if(status)status.textContent='Authentication service could not load. Check your connection and reload.';});
 if(close)close.addEventListener('click',()=>{if(modal)modal.style.display='none';});
 console.error('Supabase client failed to load from both CDN sources.');
 return;
}
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);

let user=null,profile=null,presence=null,presenceIdentity=null,chatTimer=null,editingPlanCode=null,adminMembers=[],onlineUserIds=new Set();
const email=u=>u.trim().toLowerCase()+'@users.rbxlive.invalid';
const say=(id,msg)=>{if($(id))$(id).textContent=msg};
function guardAdminAction(label,fn){return async function(...args){try{const {data:{user:current},error:authError}=await sb.auth.getUser();if(authError)throw authError;user=current;if(!isLiveTvAdmin()){say('adminStatus','Admin access required. Please sign in again.');return;}return await fn.apply(this,args);}catch(error){console.error('Admin action failed:',label,error);say('adminStatus',label+' failed: '+(error?.message||'Unknown error'));}}}
async function api(body){const {data:{session}}=await sb.auth.getSession();const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':'Bearer '+(session?.access_token||SUPABASE_KEY)},body:JSON.stringify(body)});let j={};try{j=await r.json();}catch(_){throw Error('Server returned an invalid response.');}if(!r.ok)throw Error(j.error||'Request failed ('+r.status+')');return j}

const mathChallenges=new Map();
function newMathChallenge(id){const box=$(id);if(!box)return;let x=1+Math.floor(Math.random()*20),y=1+Math.floor(Math.random()*20),op=Math.random()<.5?'+':'−';if(op==='−'&&x<y)[x,y]=[y,x];const answer=op==='+'?x+y:x-y;mathChallenges.set(id,{answer});box.replaceChildren();const label=document.createElement('label');label.className='muted';label.textContent='Quick math check: '+x+' '+op+' '+y+' = ?';const input=document.createElement('input');input.className='account-input';input.type='number';input.inputMode='numeric';input.autocomplete='off';input.placeholder='Your answer';input.setAttribute('aria-label','Math CAPTCHA answer');const refresh=document.createElement('button');refresh.type='button';refresh.className='account-action';refresh.textContent='New question';refresh.onclick=()=>newMathChallenge(id);box.append(label,input,refresh);}
function validMathChallenge(id){const box=$(id),input=box?.querySelector('input'),challenge=mathChallenges.get(id),raw=input?.value.trim()??'';const valid=!!challenge&&!!input&&/^-?\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))&&Number(raw)===challenge.answer;if(!valid){say(id==='signupMathCaptcha'?'authStatus':'paymentStatus','Incorrect math answer. Solve the question to continue.');input?.focus();return false;}mathChallenges.delete(id);newMathChallenge(id);return true;}
newMathChallenge('signupMathCaptcha');newMathChallenge('paymentMathCaptcha');
function openAuth(){ $('authModal').style.display='flex';say('authStatus','');}
function closeAuth(){ $('authModal').style.display='none';}
function formatRemainingTime(ms){if(!Number.isFinite(ms)||ms<=0)return 'Expired';let seconds=Math.ceil(ms/1000);const years=Math.floor(seconds/31536000);seconds%=31536000;const months=Math.floor(seconds/2592000);seconds%=2592000;const days=Math.floor(seconds/86400);seconds%=86400;const hours=Math.floor(seconds/3600);seconds%=3600;const minutes=Math.floor(seconds/60);const parts=[];if(years)parts.push(years+'y');if(months)parts.push(months+'mo');if(days)parts.push(days+'d');if(hours)parts.push(hours+'h');if(minutes||!parts.length)parts.push(minutes+'m');return parts.join(' ')}
function accessRemaining(until){const end=until?new Date(until):null;if(!end||Number.isNaN(end.getTime())||end.getTime()<=Date.now())return 'No active subscription';return formatRemainingTime(end.getTime()-Date.now())+' remaining · Ends '+end.toLocaleString()}
function durationDays(value,unit){const hours=Number(value)*({hour:1,day:24,week:168,month:720,year:8760}[String(unit||'').toLowerCase()]||0);return Number.isFinite(hours)&&hours>0?hours/24:null;}
function daysText(days){return days===null||days===undefined?'Not recorded':Number(days).toLocaleString('en-US',{maximumFractionDigits:2})+' days';}
function remainingDays(until){const end=until?new Date(until).getTime():NaN;return Number.isFinite(end)?Math.max(0,(end-Date.now())/86400000):null;}

async function loadUsernameChangeRequests(){
 const box=$('usernameChangeRequests');if(!box)return;box.replaceChildren();
 const {data,error}=await sb.rpc('admin_list_username_change_requests');
 if(error){box.textContent='Could not load username change requests: '+error.message;throw error;}
 const rows=data||[];
 if(!rows.length){box.textContent='No username change requests.';return;}
 const ids=[...new Set(rows.map(r=>r.user_id).filter(Boolean))];
 const {data:members,error:memberError}=ids.length?await sb.from('profiles').select('id,username,phone_e164').in('id',ids):{data:[],error:null};
 if(memberError)throw memberError;
 const memberMap=new Map((members||[]).map(m=>[m.id,m]));
 for(const r of rows){
  const member=memberMap.get(r.user_id);
  const row=document.createElement('div');row.className='plan admin-plan-row';
  const label=document.createElement('div');label.className='admin-member-info';
  const submitted=r.created_at?new Date(r.created_at).toLocaleString():'—';
  const reviewed=r.reviewed_at?new Date(r.reviewed_at).toLocaleString():'—';
  const details=[
   'Member: '+(member?.username||r.current_username||r.user_id),
   'Username: '+r.current_username+' → '+r.requested_username,
   'Amount: BDT '+Number(r.amount_bdt||500).toLocaleString('en-BD'),
   'Method: '+String(r.payment_method||'').toUpperCase(),
   'Sender: '+(r.sender_number||'Not provided'),
   'Crypto sender: '+(r.crypto_sender_account||'N/A'),
   'Transaction ID: '+(r.transaction_id||'—'),
   'Submitted: '+submitted,
   'Status: '+String(r.status||'unknown').toUpperCase()
  ];
  if(r.status!=='pending')details.push('Reviewed: '+reviewed);
  label.textContent=details.join(' · ');row.append(label);
  if(r.status==='pending'){
   const approve=document.createElement('button');approve.type='button';approve.className='account-action primary';approve.textContent='Approve';
   approve.onclick=guardAdminAction('Approve username change',async()=>{if(!confirm('Confirm that you verified the BDT 500 payment and want to change '+r.current_username+' to '+r.requested_username+'?'))return;approve.disabled=true;try{const {error:e}=await sb.rpc('review_username_change_request',{p_request_id:r.id,p_approve:true});if(e)throw e;say('adminStatus','Username changed to '+r.requested_username+'.');await refreshAdmin();}catch(e){say('adminStatus','Approve username change failed: '+e.message);approve.disabled=false;}});
   const reject=document.createElement('button');reject.type='button';reject.className='account-action danger-action';reject.textContent='Reject';
   reject.onclick=guardAdminAction('Reject username change',async()=>{if(!confirm('Reject the BDT 500 username change request from '+r.current_username+'?'))return;reject.disabled=true;try{const {error:e}=await sb.rpc('review_username_change_request',{p_request_id:r.id,p_approve:false});if(e)throw e;say('adminStatus','Username change request rejected.');await refreshAdmin();}catch(e){say('adminStatus','Reject username change failed: '+e.message);reject.disabled=false;}});
   row.append(approve,reject);
  }
  box.append(row);
 }
}
async function previewVipPrice(){
 const months=Number(document.querySelector('input[name="vipMonths"]:checked')?.value||1),code=$('vipCoupon').value.trim();
 const {data,error}=await sb.rpc('preview_live_tv_vip_discount',{p_months:months,p_coupon_code:code||null});
 if(error||!data?.length){say('vipPricePreview','Could not verify VIP price or coupon.');return;}
 const p=data[0];const msg='Original: BDT '+Number(p.original_amount).toLocaleString('en-BD')+' · Discount: BDT '+Number(p.discount_amount).toLocaleString('en-BD')+' · Pay: BDT '+Number(p.final_amount).toLocaleString('en-BD');
 say('vipPricePreview',p.coupon_status==='valid'?msg:(code?'Coupon '+p.coupon_status.replace('_',' ')+'. ':'')+'VIP price: BDT '+Number(p.original_amount).toLocaleString('en-BD'));
}
async function refreshProfile(){if(!user)return;if(isLiveTvAdmin()){profile=null;say('memberSummary','Admin account · Unlimited TV access · No membership plan or trial required.');say('profileUsername','Admin');say('profileMemberId','—');say('profileVerificationId','—');say('profilePhone','—');say('profileAccess','Unlimited access');say('profileSpend','—');say('profileVip','⭐ ADMIN · Unlimited TV access');$('vipEmoji').value='⭐';$('saveVipEmoji').classList.add('hidden');say('vipEmojiStatus','Admin account');if($('cryptoAccountId'))$('cryptoAccountId').textContent='—';return;}const {data,error}=await sb.from('profiles').select('*').eq('id',user.id).single();if(error)throw error;profile=data;const end=profile.subscription_until?new Date(profile.subscription_until):null;const trialEnd=new Date(new Date(profile.trial_started_at).getTime()+10*60*1000);const access=end&&end>new Date()?'Subscription: '+accessRemaining(profile.subscription_until):trialEnd>new Date()?'Free trial: '+formatRemainingTime(trialEnd.getTime()-Date.now())+' remaining':'Trial expired — choose a plan';let limit='Not recorded';const {data:ledger,error:ledgerError}=await sb.from('payment_ledger').select('plan_duration_value,plan_duration_unit,approved_at').eq('user_id',user.id).order('approved_at',{ascending:false}).limit(1).maybeSingle();if(!ledgerError&&ledger)limit=daysText(durationDays(ledger.plan_duration_value,ledger.plan_duration_unit));const remaining=remainingDays(profile.subscription_until);const admin=isLiveTvAdmin();const vipActive=admin||!!(profile.vip_until&&new Date(profile.vip_until)>new Date());
say('memberSummary','Signed in as '+profile.username+(vipActive?' · '+(profile.vip_emoji||'⭐')+' VIP':'')+' · '+access+' · Remaining access: '+daysText(remaining));
say('profileUsername',(profile.username||'—')+(vipActive?' '+(profile.vip_emoji||'⭐')+' VIP':''));say('profileMemberId',profile.member_code||'Not assigned');say('profileVerificationId',profile.verification_code||'Not assigned');say('profilePhone',profile.phone_e164||'Not provided');say('profileAccess',access);say('profileSpend','BDT '+Number(profile.lifetime_paid_total||0).toFixed(0));say('profileVip',admin?'⭐ VIP · ADMIN · Unlimited TV access':vipActive?(profile.vip_emoji||'⭐')+' VIP · Until '+new Date(profile.vip_until).toLocaleString():'Not active');$('vipEmoji').value=profile.vip_emoji||'⭐';$('saveVipEmoji').classList.toggle('hidden',!vipActive);say('vipEmojiStatus',vipActive?'Emoji changes remaining: '+Math.max(0,3-Number(profile.vip_emoji_changes||0))+' / 3':'Emoji selection will be saved when VIP is activated.');
if($('cryptoAccountId'))$('cryptoAccountId').textContent=user.id;}
async function loadCoupons(){const {data,error}=await sb.from('reward_coupons').select('coupon_code,status,created_at').eq('owner_user_id',user.id).order('created_at',{ascending:false});if(error)throw error;$('couponList').textContent=data.length?'Coupons: '+data.map(x=>x.coupon_code+' ('+x.status+')').join(' · '):'No reward coupons yet. Every ৳1000 approved lifetime spend earns 5 free months.';}
function isLiveTvAdmin(){return user?.id==='ab05a1cf-c280-4d67-a57d-88d529c18ee8';}
async function loadChat(){const {data,error}=await sb.from('chat_messages').select('id,user_id,username,body,created_at').order('created_at',{ascending:false}).limit(50);if(error)throw error;const ids=[...new Set((data||[]).map(m=>m.user_id).filter(Boolean))];const vipMap=new Map();if(ids.length){const {data:vipRows,error:vipError}=await sb.from('profiles').select('id,vip_until,vip_emoji').in('id',ids);if(!vipError)for(const v of vipRows||[])if(v.vip_until&&new Date(v.vip_until)>new Date())vipMap.set(v.id,v);}const box=$('chatLog');box.replaceChildren();data.reverse().forEach(m=>{const row=document.createElement('div');const adminMessage=m.user_id==='ab05a1cf-c280-4d67-a57d-88d529c18ee8';row.className='chat-line'+(adminMessage?' chat-line-admin':'');const head=document.createElement('div');head.className='chat-line-head';const name=document.createElement('b');name.textContent=m.username;head.append(name);const vip=vipMap.get(m.user_id);if(vip||adminMessage){const badge=document.createElement('span');badge.className='vip-badge';badge.textContent=(vip?.vip_emoji||'⭐')+' VIP';head.append(badge);}if(adminMessage){const badge=document.createElement('span');badge.className='chat-admin-badge';badge.textContent='ADMIN';head.append(badge);}row.append(head);const body=document.createElement('div');body.className='chat-message-body';body.textContent=m.body;row.append(body);if(isLiveTvAdmin()){const actions=document.createElement('div');actions.className='chat-admin-actions';const del=document.createElement('button');del.type='button';del.className='account-action danger-action';del.textContent='Delete message';del.onclick=guardAdminAction('Delete chat message',async()=>{if(!confirm('Delete this chat message?'))return;del.disabled=true;try{const {error:e}=await sb.from('chat_messages').delete().eq('id',m.id);if(e)throw e;say('chatStatus','Message deleted by Admin.');await loadChat();}catch(e){say('chatStatus','Delete failed: '+e.message);del.disabled=false;}});actions.append(del);row.append(actions);}box.append(row)});box.scrollTop=box.scrollHeight;}
function renderAdminMembers(){
 const box=$('memberList');if(!box)return;box.replaceChildren();
 const term=($('adminMemberSearch')?.value||'').trim().toLowerCase();
 const matches=adminMembers.filter(m=>m.id!=='ab05a1cf-c280-4d67-a57d-88d529c18ee8').filter(m=>!term||[m.username,m.member_code,m.verification_code,m.id].some(v=>String(v||'').toLowerCase().includes(term)));
 say('adminMemberShown',matches.length+' shown');
 if(!matches.length){box.textContent=term?'No users match that search.':'No members found.';return;}
 for(const m of matches){
  const row=document.createElement('div');row.className='plan admin-member-row';
  const info=document.createElement('span');info.className='admin-member-info';info.textContent=m.username+' · Unique ID: '+(m.member_code||'—')+' · Verification ID: '+(m.verification_code||'—')+' · '+(onlineUserIds.has(m.id)?'ONLINE':'Offline')+' · '+(m.is_banned?'BANNED':'Active')+' · Total plan limit: '+daysText(m.total_plan_days)+' · Remaining access: '+daysText(remainingDays(m.subscription_until))+' · Access: '+accessRemaining(m.subscription_until)+' · VIP: '+(m.vip_until&&new Date(m.vip_until)>new Date()?(m.vip_emoji||'⭐')+' until '+new Date(m.vip_until).toLocaleDateString():'Off')+' · BDT '+Number(m.lifetime_paid_total).toFixed(0);
  const isOwner=m.id==='ab05a1cf-c280-4d67-a57d-88d529c18ee8';
  if(isOwner){const protectedLabel=document.createElement('span');protectedLabel.className='muted';protectedLabel.textContent='Owner · Protected';row.append(info,protectedLabel);}
  else{
   const btn=document.createElement('button');btn.className='account-action';btn.textContent=m.is_banned?'Unban':'Ban';btn.onclick=async()=>{btn.disabled=true;try{const {data,error:e}=await sb.from('profiles').update({is_banned:!m.is_banned}).eq('id',m.id).select('id').maybeSingle();if(e)throw e;if(!data)throw Error('No profile was updated. Check Admin permission.');say('adminStatus',(m.is_banned?'Unbanned ':'Banned ')+m.username+'.');await loadMembers();}catch(e){say('adminStatus','Member update failed: '+e.message);btn.disabled=false;}};
   const remove=document.createElement('button');remove.className='account-action';remove.textContent='Delete';remove.title='Permanently delete this member account';remove.onclick=async()=>{if(!confirm('Permanently delete '+m.username+'? This cannot be undone.'))return;remove.disabled=true;try{await api({action:'admin-delete-user',targetUserId:m.id});say('adminStatus','Deleted member account: '+m.username);await loadMembers();}catch(err){say('adminStatus','Delete failed: '+err.message);remove.disabled=false;}};
   row.append(info,btn,remove);if(m.vip_until&&new Date(m.vip_until)>new Date()){const cancelVip=document.createElement('button');cancelVip.className='account-action danger-action';cancelVip.textContent='Cancel VIP';cancelVip.onclick=async()=>{if(!confirm('Cancel VIP for '+m.username+'?'))return;cancelVip.disabled=true;try{const {data,error:e}=await sb.from('profiles').update({vip_until:null,vip_emoji:null}).eq('id',m.id).select('id').maybeSingle();if(e)throw e;if(!data)throw Error('VIP could not be cancelled.');say('adminStatus','VIP cancelled for '+m.username+'.');await loadMembers();}catch(e){say('adminStatus','VIP cancellation failed: '+e.message);cancelVip.disabled=false;}};row.append(cancelVip);}
  }
  box.append(row);
 }
}
async function loadMembers(){
 const {data,error}=await sb.from('profiles').select('id,username,member_code,verification_code,is_banned,subscription_until,lifetime_paid_total,vip_until,vip_emoji').neq('id','ab05a1cf-c280-4d67-a57d-88d529c18ee8').order('created_at',{ascending:false}).limit(1000);
 const box=$('memberList');if(error){box.textContent=error.message;return;}
 adminMembers=data||[];if(adminMembers.length){const ids=adminMembers.map(x=>x.id);const {data:ledger,error:ledgerError}=await sb.from('payment_ledger').select('user_id,plan_duration_value,plan_duration_unit,approved_at').in('user_id',ids).order('approved_at',{ascending:false}).limit(5000);if(ledgerError)console.warn('Could not load member plan limits:',ledgerError);else{const latest=new Map();for(const item of ledger||[])if(!latest.has(item.user_id))latest.set(item.user_id,durationDays(item.plan_duration_value,item.plan_duration_unit));adminMembers.forEach(m=>m.total_plan_days=latest.get(m.id)??null);}}say('adminMemberCount',adminMembers.length);say('adminBannedCount',adminMembers.filter(x=>x.is_banned).length);
 const search=$('adminMemberSearch');if(search&&!search.dataset.bound){search.addEventListener('input',renderAdminMembers);search.dataset.bound='1';}
 renderAdminMembers();
}
function loadPaymentAttempts(){say('paymentAttemptsInfo','Payment submissions are limited to 3 every 24 hours. The limit is enforced securely by the server.');}
function downloadInvoice(p,member){
 const JsPDF=window.jspdf?.jsPDF;
 if(typeof JsPDF!=='function'){alert('PDF library is unavailable. Check your internet connection, reload the page and try again.');return;}
 try{
  const doc=new JsPDF({unit:'mm',format:'a4'}),W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight();
  const left=16,right=16,contentW=W-left-right;
  const username=member?.username||p.username||'Member',phone=member?.phone_e164||p.phone_e164||'Not provided';
  const uniqueId=member?.member_code||p.member_code||'Not available';
  const value=Number(p.plan_duration_value)||0,unit=String(p.plan_duration_unit||'').toLowerCase();
  const hours=value*({hour:1,day:24,week:168,month:720,year:8760}[unit]||0);
  const days=hours/24;
  const durationLabel=value>0?formatPlanDuration(value,unit):'Not recorded';
  const accessEnd=member?.subscription_until||p.subscription_until;
  const accessMs=accessEnd?new Date(accessEnd).getTime()-Date.now():NaN;
  const accessLabel=Number.isFinite(accessMs)&&accessMs>0?formatRemainingTime(accessMs)+' remaining':'No active access';
  const safeDate=v=>{if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleString('en-GB');};
  const money=v=>'BDT '+Number(v||0).toLocaleString('en-US',{maximumFractionDigits:2});
  let y=0;
  // Branded header
  doc.setFillColor(17,24,39);doc.rect(0,0,W,48,'F');
  doc.setFillColor(34,197,94);doc.roundedRect(left,12,11,11,2,2,'F');
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(19);doc.text('RB-ByTE Tv',left+16,21);
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(203,213,225);doc.text('MEMBERSHIP & PAYMENT RECORD',left+16,28);
  doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(255,255,255);doc.text('INVOICE',W-right,20,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(203,213,225);doc.text(String(p.status||'approved').toUpperCase(),W-right,28,{align:'right'});
  y=58;
  // Invoice reference and amount summary
  doc.setFillColor(243,246,250);doc.roundedRect(left,y,contentW,25,3,3,'F');
  doc.setTextColor(100,116,139);doc.setFont('helvetica','bold');doc.setFontSize(7);doc.text('TRACKING ID',left+5,y+8);
  doc.setTextColor(15,23,42);doc.setFontSize(10);doc.text(String(p.tracking_id||'—'),left+5,y+16);
  doc.setTextColor(100,116,139);doc.setFontSize(7);doc.text('AMOUNT PAID',W-right-5,y+8,{align:'right'});
  doc.setTextColor(22,163,74);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text(money(p.amount_bdt),W-right-5,y+17,{align:'right'});
  y+=34;
  const section=(title)=>{doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(15,23,42);doc.text(title,left,y);y+=5;doc.setDrawColor(226,232,240);doc.setLineWidth(.3);doc.line(left,y,W-right,y);y+=5;};
  const row=(label,val)=>{const text=String(val??'—');const lines=doc.splitTextToSize(text,contentW-48);const rh=Math.max(6,lines.length*4.2+2);if(y+rh>H-17){doc.addPage();y=18;}doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(100,116,139);doc.text(label,left,y);doc.setFont('helvetica','bold');doc.setTextColor(30,41,59);doc.text(lines,left+48,y);y+=rh;};
  section('MEMBER DETAILS');
  row('Username',username);row('Member unique ID',uniqueId);row('Phone number',phone);
  y+=3;section('MEMBERSHIP DETAILS');
  row('Plan name',p.plan_name||p.plan_code||'—');row('Season',p.plan_season_name||'—');row('Purchased plan duration',durationLabel);
  row('Total plan hours',hours>0?hours.toLocaleString('en-US',{maximumFractionDigits:2})+' hours':'—');
  row('Equivalent duration',hours>0?days.toLocaleString('en-US',{maximumFractionDigits:2})+' days (24 hours/day)':'—');
  row('Current access remaining',accessLabel);
  row('Access valid until',safeDate(accessEnd));
  y+=3;section('PAYMENT DETAILS');
  row('Payment method',String(p.payment_method||'').toUpperCase());row('Transaction ID / Hash',p.transaction_id||'—');
  row('Sender number',p.sender_number||'N/A');row('Crypto sending account',p.crypto_sender_account||'N/A');
  row('Original amount',money(p.original_amount_bdt??p.amount_bdt));row('Discount',money(p.discount_amount_bdt));
  row('Coupon code',p.discount_coupon_code||'—');row('Final amount paid',money(p.amount_bdt));
  row('Payment status',String(p.status||'approved').toUpperCase());row('Payment submitted',safeDate(p.created_at));row('Approved at',safeDate(p.reviewed_at));
  if(y>H-30){doc.addPage();y=18;}else y+=7;
  doc.setFillColor(243,246,250);doc.roundedRect(left,y,contentW,18,2,2,'F');
  doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(51,65,85);doc.text('Thank you for choosing RB-ByTE Tv.',left+5,y+7);
  doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(100,116,139);doc.text('Keep this invoice as your payment record. Access remaining reflects the account at the time this PDF is generated.',left+5,y+12);
  const tracking=String(p.tracking_id||'payment').replace(/[^A-Za-z0-9_-]/g,'-').slice(0,60);
  doc.save('RB-ByTE-Invoice-'+tracking+'.pdf');
 }catch(error){console.error('Invoice PDF generation failed:',error);alert('PDF generation failed: '+(error?.message||'Unknown error'));}
}
async function trackPaymentById(id,target){
 const trackingId=String(id||'').trim().toUpperCase();
 if(!trackingId){say(target,'Enter your Tracking ID first.');return;}
 const button=$('trackSearch');if(button)button.disabled=true;
 say(target,'Checking payment status…');
 try{
  const {data,error}=await sb.rpc('track_live_tv_payment',{p_tracking_id:trackingId});
  if(error)throw error;
  const payment=Array.isArray(data)?data[0]:data;
  if(!payment){say(target,'No payment found. Check the Tracking ID and try again.');return;}
  const reviewed=payment.reviewed_at?' · Reviewed '+new Date(payment.reviewed_at).toLocaleString():'';
  say(target,payment.tracking_id+' · '+String(payment.status).toUpperCase()+' · ৳'+payment.amount_bdt+' · '+(payment.plan_name||payment.plan_code)+' · '+String(payment.payment_method||'').toUpperCase()+' · Submitted '+new Date(payment.created_at).toLocaleString()+reviewed);
 }catch(error){console.error('Public payment tracking failed:',error);say(target,'Could not check payment right now. Please try again.');}
 finally{if(button)button.disabled=false;}
}
async function loadMyPaymentHistory(){
 const box=$('myPaymentsList');box.replaceChildren();say('myPaymentsStatus','Loading your payments…');
 if(!user){say('myPaymentsStatus','Sign in to view your payments.');return;}
 const {data,error}=await sb.from('payment_requests').select('id,tracking_id,plan_name,plan_code,plan_duration_value,plan_duration_unit,plan_season_name,amount_bdt,status,payment_method,transaction_id,sender_number,crypto_sender_account,discount_coupon_code,original_amount_bdt,discount_amount_bdt,created_at,reviewed_at,invoice_deleted_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100);
 if(error){say('myPaymentsStatus','Could not load payment history: '+error.message);return;}
 if(!data?.length){box.textContent='No payment records yet.';say('myPaymentsStatus','');return;}
 data.forEach(p=>{
  const row=document.createElement('div');row.className='admin-payment-row';
  const meta=document.createElement('div');meta.className='payment-meta';
  const title=document.createElement('strong');title.textContent=(p.tracking_id||'Payment')+' · '+String(p.status).toUpperCase();
  const detail=document.createElement('small');detail.textContent='BDT '+p.amount_bdt+' · '+(p.plan_name||p.plan_code)+' · '+formatPlanDuration(p.plan_duration_value,p.plan_duration_unit)+(p.plan_season_name?' · '+p.plan_season_name:'')+' · '+String(p.payment_method||'').toUpperCase()+' · '+new Date(p.created_at).toLocaleString()+(p.reviewed_at?' · Reviewed '+new Date(p.reviewed_at).toLocaleString():'');
  meta.append(title,detail);row.append(meta);
  const details=document.createElement('details');details.className='payment-detail-expand';const summary=document.createElement('summary');summary.textContent='Payment details';const body=document.createElement('div');body.className='payment-detail-body';
  const fields=[['Tracking ID',p.tracking_id],['Plan',p.plan_name||p.plan_code],['Season',p.plan_season_name||'—'],['Payment method',String(p.payment_method||'').toUpperCase()],['Transaction ID / Hash',p.transaction_id||'—'],['Sender number',p.sender_number||'N/A'],['Sending wallet',p.crypto_sender_account||'N/A'],['Original amount','BDT '+(p.original_amount_bdt??p.amount_bdt)],['Discount','BDT '+(p.discount_amount_bdt||0)],['Coupon',p.discount_coupon_code||'—'],['Paid amount','BDT '+p.amount_bdt],['Status',String(p.status).toUpperCase()],['Submitted',new Date(p.created_at).toLocaleString()],['Reviewed',p.reviewed_at?new Date(p.reviewed_at).toLocaleString():'—']];
  fields.forEach(([k,v])=>{const line=document.createElement('div');line.textContent=k+': '+(v??'—');body.append(line);});details.append(summary,body);row.append(details);
  if(p.status==='approved'){if(p.invoice_deleted_at){const unavailable=document.createElement('small');unavailable.textContent='Invoice removed by Admin';row.append(unavailable);}else{const invoice=document.createElement('button');invoice.className='account-action';invoice.textContent='Download Invoice PDF';invoice.onclick=()=>downloadInvoice({...p,username:profile?.username,phone_e164:profile?.phone_e164},profile);row.append(invoice);}}
  box.append(row);
 });
 say('myPaymentsStatus',data.length+' payment record(s).');
}
async function loadPublicAnnouncements(){
 const {data,error}=await sb.from('site_announcements').select('id,headline,message,announcement_type,coupon_code').eq('is_active',true).order('created_at',{ascending:false}).limit(5);
 const ticker=$('announcementTicker'),track=$('announcementTickerTrack');if(!ticker||!track)return;
 track.replaceChildren();if(error||!data?.length){ticker.classList.add('hidden');return;}
 data.forEach(a=>{const item=document.createElement('span');item.className='announcement-item';const type=document.createElement('b');type.textContent=({coupon:'COUPON',offer:'OFFER',maintenance:'NOTICE',notice:'UPDATE'})[a.announcement_type]||'UPDATE';const headline=document.createElement('strong');headline.textContent=a.headline;item.append(type,headline);if(a.message){const message=document.createElement('span');message.textContent=' — '+a.message;item.append(message);}if(a.coupon_code){const code=document.createElement('code');code.textContent=' '+a.coupon_code;item.append(code);}track.append(item);});
 ticker.classList.remove('hidden');
}
async function loadAdminAnnouncements(){
 const box=$('adminAnnouncementList');if(!box)return;box.replaceChildren();
 const {data,error}=await sb.from('site_announcements').select('*').order('created_at',{ascending:false}).limit(100);
 if(error){box.textContent=error.message;return;}if(!data?.length){box.textContent='No announcements created.';return;}
 data.forEach(a=>{const row=document.createElement('div');row.className='plan admin-plan-row';const label=document.createElement('span');label.textContent=a.headline+' · '+a.announcement_type+' · '+(a.is_active?'Published':'Hidden')+(a.coupon_code?' · '+a.coupon_code:'');const edit=document.createElement('button');edit.className='account-action';edit.textContent='Edit';edit.onclick=()=>{$('announcementHeadline').value=a.headline;$('announcementMessage').value=a.message||'';$('announcementType').value=a.announcement_type;$('announcementCoupon').value=a.coupon_code||'';$('saveAnnouncement').dataset.editId=a.id;$('saveAnnouncement').textContent='Update announcement';};const toggle=document.createElement('button');toggle.className='account-action';toggle.textContent=a.is_active?'Hide':'Publish';toggle.onclick=guardAdminAction('Announcement visibility',async()=>{toggle.disabled=true;try{const {data,error:e}=await sb.from('site_announcements').update({is_active:!a.is_active,updated_at:new Date().toISOString()}).eq('id',a.id).select('id').maybeSingle();if(e)throw e;if(!data)throw Error('No announcement was updated.');say('adminStatus','Announcement visibility updated.');await Promise.all([loadAdminAnnouncements(),loadPublicAnnouncements()]);}catch(e){say('adminStatus','Announcement update failed: '+e.message);toggle.disabled=false;}});const del=document.createElement('button');del.className='account-action danger-action';del.textContent='Delete';del.onclick=guardAdminAction('Delete announcement',async()=>{if(!confirm('Delete this announcement permanently?'))return;del.disabled=true;try{const {data,error:e}=await sb.from('site_announcements').delete().eq('id',a.id).select('id');if(e)throw e;if(!data?.length)throw Error('No announcement was deleted.');say('adminStatus','Announcement deleted.');await Promise.all([loadAdminAnnouncements(),loadPublicAnnouncements()]);}catch(e){say('adminStatus','Announcement delete failed: '+e.message);del.disabled=false;}});row.append(label,edit,toggle,del);box.append(row);});
}
function clearAnnouncementForm(){['announcementHeadline','announcementMessage','announcementCoupon'].forEach(id=>$(id).value='');$('announcementType').value='notice';delete $('saveAnnouncement').dataset.editId;$('saveAnnouncement').textContent='Publish announcement';}

async function loadAdminPaymentHistory(){
 const {data,error}=await sb.from('payment_requests').select('id,user_id,tracking_id,plan_code,plan_name,plan_duration_value,plan_duration_unit,plan_season_name,amount_bdt,status,payment_method,transaction_id,sender_number,crypto_sender_account,created_at,reviewed_at,original_amount_bdt,discount_amount_bdt,discount_coupon_code,invoice_deleted_at').order('created_at',{ascending:false}).limit(500);
 const box=$('adminPaymentHistory');box.replaceChildren();if(error){box.textContent=error.message;return;}
 const ids=[...new Set((data||[]).map(p=>p.user_id))];const {data:profiles}=ids.length?await sb.from('profiles').select('id,username,member_code,phone_e164,subscription_until').in('id',ids):{data:[]};const map=new Map((profiles||[]).map(x=>[x.id,x]));
 if(!data?.length){box.textContent='No payment history.';return;}
 data.forEach(p=>{const profileRow=map.get(p.user_id)||{};const row=document.createElement('div');row.className='admin-payment-row';const meta=document.createElement('div');meta.className='payment-meta';const title=document.createElement('strong');title.textContent=(profileRow.username||'Unknown')+' · '+p.tracking_id+' · '+p.status.toUpperCase();const detail=document.createElement('small');detail.textContent='৳'+p.amount_bdt+' · '+(p.plan_name||p.plan_code)+' · '+formatPlanDuration(p.plan_duration_value,p.plan_duration_unit)+(p.plan_season_name?' · '+p.plan_season_name:'')+' · '+String(p.payment_method).toUpperCase()+(p.crypto_sender_account?' · From: '+p.crypto_sender_account:'')+' · '+(profileRow.phone_e164||'No phone')+' · '+(p.transaction_id||'—')+(p.discount_coupon_code?' · Coupon '+p.discount_coupon_code+' · Discount ৳'+(p.discount_amount_bdt||0):'')+' · '+new Date(p.created_at).toLocaleString();meta.append(title,detail);row.append(meta);if(p.status==='approved'){if(!p.invoice_deleted_at){const b=document.createElement('button');b.className='account-action';b.textContent='Invoice PDF';b.onclick=()=>downloadInvoice({...p,username:profileRow.username,phone_e164:profileRow.phone_e164,subscription_until:profileRow.subscription_until},profileRow);row.append(b);}const del=document.createElement('button');del.className='account-action danger-action';del.textContent=p.invoice_deleted_at?'Restore invoice':'Delete invoice';del.onclick=guardAdminAction('Manage payment invoice',async()=>{const deleting=!p.invoice_deleted_at;if(!confirm((deleting?'Hide':'Restore')+' invoice '+p.tracking_id+'? Payment history and subscription will not be deleted.'))return;del.disabled=true;try{const {error:e}=await sb.rpc('admin_set_payment_invoice_deleted',{p_payment_id:p.id,p_deleted:deleting});if(e)throw e;say('adminStatus',deleting?'Invoice removed from user download history.':'Invoice restored.');await loadAdminPaymentHistory();}catch(e){say('adminStatus','Invoice action failed: '+e.message);del.disabled=false;}});row.append(del);}box.append(row);});
}
async function loadPendingPayments(){
 const {data,error}=await sb.from('payment_requests').select('id,user_id,tracking_id,plan_code,plan_name,plan_duration_value,plan_duration_unit,plan_season_name,amount_bdt,sender_number,crypto_sender_account,transaction_id,payment_method,discount_coupon_code,original_amount_bdt,discount_amount_bdt,created_at').eq('status','pending').order('created_at');
 const box=$('pendingPayments');box.replaceChildren();
 if(error){say('adminPendingCount','Unavailable');box.textContent='Could not load pending payments: '+error.message;throw error;}
 const rows=data||[];say('adminPendingCount',rows.length);
 const ids=[...new Set(rows.map(x=>x.user_id))];
 const {data:members,error:memberError}=ids.length?await sb.from('profiles').select('id,username').in('id',ids):{data:[],error:null};
 if(memberError)throw memberError;
 const names=new Map((members||[]).map(x=>[x.id,x.username]));
 if(!rows.length){box.textContent='No pending payments.';return;}
 for(const p of rows){
  const row=document.createElement('div');row.className='plan';
  const label=document.createElement('div');label.textContent=(names.get(p.user_id)||p.user_id)+' · '+p.tracking_id+' · ৳'+p.amount_bdt+' · '+(p.plan_name||p.plan_code)+' · '+formatPlanDuration(p.plan_duration_value,p.plan_duration_unit)+(p.plan_season_name?' · '+p.plan_season_name:'')+' · '+(p.payment_method||'bkash').toUpperCase()+' · '+(p.discount_coupon_code?('Coupon '+p.discount_coupon_code+' (−৳'+(p.discount_amount_bdt||0)+') · '):'')+(p.sender_number||'No sender number')+' · TrxID '+(p.transaction_id||'—');
  const approve=document.createElement('button');approve.type='button';approve.className='account-action primary';approve.textContent='Approve';
  approve.onclick=guardAdminAction('Approve payment',async()=>{if(!confirm('Confirm that the owner verified this '+(p.payment_method||'bkash').toUpperCase()+' payment?'))return;approve.disabled=true;try{const {error:e}=await sb.rpc('approve_live_tv_payment',{p_payment_id:p.id});if(e)throw e;say('adminStatus','Payment approved and membership updated.');await refreshAdmin();}catch(e){say('adminStatus','Approve failed: '+e.message);approve.disabled=false;}});
  const reject=document.createElement('button');reject.type='button';reject.className='account-action';reject.textContent='Reject';
  reject.onclick=guardAdminAction('Reject payment',async()=>{if(!confirm('Reject payment '+p.tracking_id+'?'))return;reject.disabled=true;try{const {error:e}=await sb.from('payment_requests').update({status:'rejected',reviewed_at:new Date().toISOString()}).eq('id',p.id);if(e)throw e;say('adminStatus','Payment rejected.');await refreshAdmin();}catch(e){say('adminStatus','Reject failed: '+e.message);reject.disabled=false;}});
  row.append(label,approve,reject);box.append(row);
 }
}
async function refreshAdmin(){
 const {data:{user:current},error:authError}=await sb.auth.getUser();if(authError)throw authError;user=current;
 if(!isLiveTvAdmin()){$('adminArea').classList.add('hidden');$('membershipCard').classList.remove('hidden');say('adminStatus','Admin permission is missing from this session. Sign out and sign in again.');return;}
 $('membershipCard').classList.add('hidden');$('adminArea').classList.remove('hidden');say('adminStatus','Refreshing Admin dashboard…');
 const jobs=[['Members',loadMembers],['Username change requests',loadUsernameChangeRequests],['Payment history',loadAdminPaymentHistory],['Finance',loadAdminFinance],['Chat filter',loadBlockedTerms],['Plans',loadAdminPlans],['Discount coupons',loadDiscountCoupons],['Announcements',loadAdminAnnouncements],['Pending payments',loadPendingPayments]];
 const results=await Promise.allSettled(jobs.map(([,fn])=>fn()));
 const failed=results.map((result,index)=>result.status==='rejected'?jobs[index][0]+': '+(result.reason?.message||result.reason):null).filter(Boolean);
 say('adminStatus',failed.length?'Dashboard loaded with errors — '+failed.join(' | '):'Admin dashboard refreshed successfully.');
}
async function loadAdminFinance(){
 const {data:ledger,error}=await sb.from('payment_ledger').select('user_id,username,plan_code,plan_name,plan_duration_value,plan_duration_unit,plan_season_name,amount_bdt,approved_at').order('approved_at',{ascending:false}).limit(5000);
 if(error){say('adminRevenueTotal','Unavailable');say('adminPlanTotals',error.message);return;}
 const total=ledger.reduce((n,x)=>n+Number(x.amount_bdt||0),0);
 say('adminRevenueTotal','৳'+total.toLocaleString('en-BD'));
 const planGroups=new Map();ledger.forEach(x=>{const key=x.plan_code;const item=planGroups.get(key)||{name:x.plan_name||x.plan_code,season:x.plan_season_name||'',duration:x.plan_duration_value?formatPlanDuration(x.plan_duration_value,x.plan_duration_unit):'',total:0};item.total+=Number(x.amount_bdt||0);planGroups.set(key,item);});
 const planBox=$('adminPlanTotals');planBox.replaceChildren();
 if(!planGroups.size)planBox.textContent='No plan revenue yet.';
 else [...planGroups.values()].sort((a,b)=>b.total-a.total).forEach(x=>{const row=document.createElement('div');row.className='plan';row.textContent=(x.season?x.season+' · ':'')+x.name+(x.duration?' · '+x.duration:'')+' · ৳'+x.total.toLocaleString('en-BD');planBox.append(row);});
 const byUser=new Map();ledger.forEach(x=>{const v=byUser.get(x.user_id)||{username:x.username,total:0,plans:{}};v.total+=Number(x.amount_bdt||0);v.plans[x.plan_code]=(v.plans[x.plan_code]||0)+1;byUser.set(x.user_id,v);});
 const spendBox=$('adminMemberSpend');spendBox.replaceChildren();
 if(!byUser.size){spendBox.textContent='No approved payments recorded yet.';}else [...byUser.values()].sort((a,b)=>b.total-a.total).forEach(x=>{const row=document.createElement('div');row.className='plan';row.textContent=x.username+' · Total ৳'+x.total.toLocaleString('en-BD')+' · '+Object.entries(x.plans).map(([k,n])=>k+': '+n).join(', ');spendBox.append(row);});
 const {data:coupons,error:couponError}=await sb.from('reward_coupons').select('coupon_code,status,months_free,owner_user_id,created_at').order('created_at',{ascending:false}).limit(500);
 const couponBox=$('adminCouponList');couponBox.replaceChildren();
 if(couponError){couponBox.textContent=couponError.message;return;}
 const ids=[...new Set((coupons||[]).map(x=>x.owner_user_id))];
 const {data:owners}=ids.length?await sb.from('profiles').select('id,username').in('id',ids):{data:[]};
 const ownerNames=new Map((owners||[]).map(x=>[x.id,x.username]));
 if(!coupons?.length)couponBox.textContent='No reward coupons issued yet.';
 else coupons.forEach(x=>{const row=document.createElement('div');row.className='plan';row.textContent=x.coupon_code+' · '+(ownerNames.get(x.owner_user_id)||'Member')+' · '+x.months_free+' months · '+x.status;couponBox.append(row);});
}
async function loadBlockedTerms(){
 const {data,error}=await sb.from('chat_blocked_terms').select('id,term').order('term');
 const box=$('blockedTermList');box.replaceChildren();if(error){box.textContent=error.message;return;}
 if(!data.length){box.textContent='No custom blocked terms. Links and spam are still filtered.';return;}
 data.forEach(x=>{const row=document.createElement('div');row.className='plan';const label=document.createElement('span');label.textContent=x.term;const btn=document.createElement('button');btn.className='account-action';btn.textContent='Remove';btn.type='button';btn.onclick=async()=>{btn.disabled=true;try{const {data,error:e}=await sb.from('chat_blocked_terms').delete().eq('id',x.id).select('id');if(e)throw e;if(!data?.length)throw Error('No blocked term was removed.');say('adminStatus','Blocked term removed.');await loadBlockedTerms();}catch(e){say('adminStatus','Remove term failed: '+e.message);btn.disabled=false;}};row.append(label,btn);box.append(row);});
}
function formatPlanDuration(value,unit){const names={hour:'hour',day:'day',week:'week',month:'month',year:'year'};const v=Number(value)||1;return v+' '+(names[unit]||'month')+(v===1?'':'s');}
function couponStatusText(status){return ({none:'',valid:'Coupon applied',expired:'Coupon expired',limit_reached:'Limit Reached — this coupon has been used the maximum number of times',disabled:'Coupon disabled by admin',not_found:'Coupon not found'})[status]||'';}
async function clearPlanForm(){['planNameInput','planSeasonInput','planDurationValueInput','planPriceInput'].forEach(id=>$(id).value='');editingPlanCode=null;$('planDurationUnitInput').value='month';}
async function loadPublicPlans(){
 const {data,error}=await sb.from('membership_plans').select('plan_code,plan_name,season_name,duration_value,duration_unit,price_bdt').eq('is_active',true).order('sort_order');
 if(error){say('publicPlanList','Could not load plans: '+error.message);return;}
 const list=$('publicPlanList'),select=$('payPlan');list.replaceChildren();select.replaceChildren();
 if(!data?.length){list.textContent='No active plans currently.';return;}
 data.forEach((p,i)=>{const card=document.createElement('button');card.type='button';card.className='plan-choice'+(i===0?' selected':'');card.dataset.code=p.plan_code;const b=document.createElement('strong');b.textContent='৳'+Number(p.price_bdt).toLocaleString('en-BD');const name=document.createElement('span');name.textContent=p.plan_name;const duration=document.createElement('small');duration.textContent=formatPlanDuration(p.duration_value,p.duration_unit)+(p.season_name?' · '+p.season_name:'');card.append(b,name,duration);card.onclick=()=>{select.value=p.plan_code;document.querySelectorAll('.plan-choice').forEach(x=>x.classList.toggle('selected',x===card));updatePaymentPreview();};list.append(card);
 const opt=document.createElement('option');opt.value=p.plan_code;opt.textContent='৳'+p.price_bdt+' — '+p.plan_name+' ('+formatPlanDuration(p.duration_value,p.duration_unit)+')';select.append(opt);if(i===0)select.value=p.plan_code;});
 updatePaymentPreview();
}
async function updatePaymentPreview(){
 const code=$('payPlan').value;if(!code)return;
 if(!user){const {data:plan}=await sb.from('membership_plans').select('price_bdt').eq('plan_code',code).maybeSingle();say('paymentPricePreview',plan?'৳'+Number(plan.price_bdt).toLocaleString('en-BD')+' · Sign in to apply a coupon and submit payment.':'Choose a plan to see its price.');return;}
 const {data,error}=await sb.rpc('preview_live_tv_discount',{p_plan_code:code,p_coupon_code:$('discountCouponInput').value.trim()||null});
 if(error||!data?.length){say('paymentPricePreview',error?.message||'Plan unavailable.');return;}
 const p=data[0];
 const couponNote=couponStatusText(p.coupon_status);say('paymentPricePreview',p.final_amount===0?'100% coupon applied · Free activation · No payment or Admin approval needed. Your access will be added immediately.':'৳'+Number(p.final_amount).toLocaleString('en-BD')+' to pay · Original ৳'+Number(p.original_amount).toLocaleString('en-BD')+' · Discount ৳'+Number(p.discount_amount).toLocaleString('en-BD')+(p.discount_percent?' ('+p.discount_percent+'%)':'')+(couponNote?' · '+couponNote:''));
}
async function loadAdminPlans(){
 const {data,error}=await sb.from('membership_plans').select('*').order('season_name').order('sort_order');
 const box=$('adminPlanManager');box.replaceChildren();if(error){box.textContent=error.message;return;}
 if(!data?.length){box.textContent='No plans created.';return;}
 data.forEach(p=>{const row=document.createElement('div');row.className='plan admin-plan-row';const label=document.createElement('span');label.textContent=(p.season_name||'Unassigned season')+' · '+p.plan_name+' · '+formatPlanDuration(p.duration_value,p.duration_unit)+' · ৳'+p.price_bdt+' · '+(p.is_active?'Active':'Hidden');const edit=document.createElement('button');edit.className='account-action';edit.textContent='Edit';edit.onclick=()=>{editingPlanCode=p.plan_code;$('planNameInput').value=p.plan_name;$('planSeasonInput').value=p.season_name||'';$('planDurationValueInput').value=p.duration_value;$('planDurationUnitInput').value=p.duration_unit;$('planPriceInput').value=p.price_bdt;};const toggle=document.createElement('button');toggle.className='account-action';toggle.textContent=p.is_active?'Hide':'Activate';toggle.type='button';toggle.onclick=async()=>{toggle.disabled=true;try{const {data,error:e}=await sb.from('membership_plans').update({is_active:!p.is_active,updated_at:new Date().toISOString()}).eq('plan_code',p.plan_code).select('plan_code').maybeSingle();if(e)throw e;if(!data)throw Error('No plan was updated.');say('adminStatus','Plan status updated.');await Promise.all([loadAdminPlans(),loadPublicPlans()]);}catch(e){say('adminStatus','Plan update failed: '+e.message);toggle.disabled=false;}};const del=document.createElement('button');del.className='account-action danger-action';del.textContent='Delete permanently';del.type='button';del.onclick=guardAdminAction('Delete membership plan',async()=>{if(!confirm('Permanently delete plan "'+p.plan_name+'"? Existing payment records will retain their saved plan details.'))return;del.disabled=true;try{const {data,error:e}=await sb.from('membership_plans').delete().eq('plan_code',p.plan_code).select('plan_code');if(e)throw e;if(!data?.length)throw Error('No plan was deleted.');say('adminStatus','Plan permanently deleted.');await clearPlanForm();await Promise.all([loadAdminPlans(),loadPublicPlans()]);}catch(e){say('adminStatus','Plan delete failed: '+e.message);del.disabled=false;}});row.append(label,edit,toggle,del);box.append(row);});
}
async function loadDiscountCoupons(){
 const {data,error}=await sb.from('discount_coupons').select('id,coupon_code,discount_percent,max_uses,uses_count,expires_at,is_active').order('created_at',{ascending:false}).limit(200);
 const box=$('adminDiscountCoupons');box.replaceChildren();if(error){box.textContent=error.message;return;}
 if(!data?.length){box.textContent='No discount coupons created.';return;}
 data.forEach(c=>{const row=document.createElement('div');row.className='plan admin-plan-row';const expired=!!(c.expires_at&&new Date(c.expires_at)<=new Date());const reached=Number(c.uses_count)>=Number(c.max_uses);const state=expired?'Expired':reached?'Limit Reached':!c.is_active?'Disabled':'Active';const label=document.createElement('span');label.textContent=c.coupon_code+' · '+c.discount_percent+'% · '+c.uses_count+'/'+c.max_uses+' uses · '+(c.expires_at?'Expires '+new Date(c.expires_at).toLocaleString():'No expiry')+' · '+state;const btn=document.createElement('button');btn.className='account-action';btn.textContent=c.is_active?'Disable':'Enable';btn.type='button';btn.onclick=async()=>{btn.disabled=true;try{const {data,error:e}=await sb.from('discount_coupons').update({is_active:!c.is_active}).eq('id',c.id).select('id').maybeSingle();if(e)throw e;if(!data)throw Error('No coupon was updated.');say('adminStatus','Coupon updated.');await loadDiscountCoupons();}catch(e){say('adminStatus','Coupon update failed: '+e.message);btn.disabled=false;}};const del=document.createElement('button');del.className='account-action danger-action';del.textContent='Delete';del.type='button';del.onclick=guardAdminAction('Delete discount coupon',async()=>{if(!confirm('Permanently delete coupon '+c.coupon_code+'?'))return;del.disabled=true;try{const {data,error:e}=await sb.from('discount_coupons').delete().eq('id',c.id).select('id');if(e)throw e;if(!data?.length)throw Error('No coupon was deleted.');say('adminStatus','Coupon deleted.');await loadDiscountCoupons();}catch(e){say('adminStatus','Coupon delete failed: '+e.message);del.disabled=false;}});row.append(label,btn,del);box.append(row);});
}
async function syncUserFavorites(){
 if(!user)return;
 const legacy=(()=>{try{const v=JSON.parse(localStorage.getItem('livetv-favorites')||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[]}catch(_){return[]}})();
 const {data,error}=await sb.from('user_channel_favorites').select('channel_url').eq('user_id',user.id);if(error)throw error;
 let urls=(data||[]).map(x=>x.channel_url);
 if(!urls.length&&legacy.length){const rows=[...new Set(legacy)].map(channel_url=>({user_id:user.id,channel_url}));const {error:saveError}=await sb.from('user_channel_favorites').upsert(rows,{onConflict:'user_id,channel_url'});if(saveError)throw saveError;urls=[...new Set(legacy)];}
 window.liveTvApplyFavorites?.(urls);
 window.liveTvOnFavoriteChange=async(url,added)=>{const q=added?sb.from('user_channel_favorites').upsert({user_id:user.id,channel_url:url},{onConflict:'user_id,channel_url'}):sb.from('user_channel_favorites').delete().eq('user_id',user.id).eq('channel_url',url);const {error:e}=await q;if(e)say('memberSummary','Favorite sync failed: '+e.message);};
}
async function afterLogin(){
 const {data:{user:u},error:authError}=await sb.auth.getUser();
 if(authError)throw authError;
 user=u;if(!user)return;
 profile=null;
 const admin=isLiveTvAdmin();
 $('membershipCard').classList.toggle('hidden',admin);
 $('profileOpen').classList.toggle('hidden',admin);
 $('accountOpen').classList.add('hidden');
 $('profileOpen').classList.remove('hidden');
 $('accountLogout').classList.remove('hidden');
 closeAuth();
 if(admin){
  $('adminArea').classList.remove('hidden');
  say('adminStatus','Admin authenticated. Loading dashboard…');
  await Promise.resolve().then(()=>refreshAdmin()).catch(error=>say('adminStatus','Admin dashboard failed: '+(error?.message||'Unknown error')));
 }else{
  $('adminArea').classList.add('hidden');
 }
 const failed=[];
 for(const [label,task] of [['Profile',refreshProfile],['Favorites',syncUserFavorites],['Coupons',loadCoupons],['Payment preview',updatePaymentPreview],['Community chat',loadChat]]){
  try{await task();}catch(error){console.error(label+' startup failed:',error);failed.push(label+': '+(error?.message||'Unknown error'));}
 }
 loadPaymentAttempts();
 startPresence();
 if(chatTimer)clearInterval(chatTimer);
 chatTimer=setInterval(()=>{Promise.resolve().then(()=>loadChat()).catch(error=>console.error('Chat refresh failed:',error));Promise.resolve().then(()=>refreshProfile()).catch(error=>console.error('Profile refresh failed:',error));loadPaymentAttempts();},15000);
 if(admin&&failed.length)say('adminStatus','Dashboard available; some member widgets failed: '+failed.join(' | '));
 else if(!admin&&failed.length)say('authStatus','Signed in, but some account widgets failed: '+failed.join(' | '));
}
function getGuestPresenceId(){try{let id=localStorage.getItem('rbbyte-presence-id');if(!id){id='guest-'+(crypto.randomUUID?.()||Math.random().toString(36).slice(2)+Date.now().toString(36));localStorage.setItem('rbbyte-presence-id',id)}return id}catch(_){return 'guest-'+Math.random().toString(36).slice(2)}}
function startPresence(){const key=user?.id||getGuestPresenceId();if(presence&&presenceIdentity===key)return;if(presence)sb.removeChannel(presence);presenceIdentity=key;presence=sb.channel('rbx-live-tv-online',{config:{presence:{key}}});presence.on('presence',{event:'sync'},()=>{const state=presence.presenceState();const ids=Object.keys(state);onlineUserIds=new Set(ids.filter(id=>!id.startsWith('guest-')));const count=ids.length;say('onlineCount',count+' online now');say('chatOnline','· '+count+' online now');if(isLiveTvAdmin())renderAdminMembers()}).subscribe(async status=>{if(status==='SUBSCRIBED')await presence.track({username:profile?.username||'Visitor',kind:user?'member':'visitor',online_at:new Date().toISOString()})});}
let liveTvGateCache={userId:null,allowed:false,until:0};window.liveTvGate=async()=>{if(!user){openAuth();say('authStatus','Login to watch channels.');return false;}if(isLiveTvAdmin())return true;const now=Date.now();if(liveTvGateCache.userId===user.id&&now<liveTvGateCache.until){if(!liveTvGateCache.allowed){alert('Your 10-minute trial has ended or your subscription expired. Select a plan and submit payment.');$('memberArea').scrollIntoView({behavior:'smooth'});}return liveTvGateCache.allowed;}const {data,error}=await sb.rpc('can_watch_live_tv');if(error){alert(error.message);return false;}liveTvGateCache={userId:user.id,allowed:!!data,until:now+10000};if(!data){alert('Your 10-minute trial has ended or your subscription expired. Select a plan and submit payment.');$('memberArea').scrollIntoView({behavior:'smooth'});return false;}return true;};
$('newUserOfferClose')?.addEventListener('click',()=>$('newUserOfferModal').style.display='none');$('newUserOfferModal')?.addEventListener('click',e=>{if(e.target===$('newUserOfferModal'))$('newUserOfferModal').style.display='none';});$('offerViewPlans')?.addEventListener('click',()=>{$('newUserOfferModal').style.display='none';const plan=$('payPlan');if(plan){plan.value='newuser5m';document.querySelectorAll('.plan-choice').forEach(card=>card.classList.toggle('selected',card.dataset.code==='newuser5m'));updatePaymentPreview();}$('memberArea').scrollIntoView({behavior:'smooth'});});
$('accountOpen').onclick=openAuth;$('profileOpen').onclick=()=>{$('profileModal').style.display='flex';if(profile)refreshProfile().catch(e=>console.error('Profile refresh failed:',e));};$('closeProfile').onclick=()=>$('profileModal').style.display='none';
$('openUsernameChange').onclick=()=>{$('usernameChangePanel').classList.toggle('hidden');$('vipPurchasePanel').classList.add('hidden');};
$('openVipPanel').onclick=()=>{$('vipPurchasePanel').classList.toggle('hidden');$('usernameChangePanel').classList.add('hidden');previewVipPrice();};
$('usernamePayMethod').onchange=()=>{const eth=$('usernamePayMethod').value==='ethereum';$('usernameSender').classList.toggle('hidden',eth);$('usernameCryptoSender').classList.toggle('hidden',!eth);$('usernameTrx').placeholder=eth?'Ethereum transaction hash':'Transaction ID';};
$('vipPayMethod').onchange=()=>{const eth=$('vipPayMethod').value==='ethereum';$('vipSender').classList.toggle('hidden',eth);$('vipCryptoSender').classList.toggle('hidden',!eth);$('vipTrx').placeholder=eth?'Ethereum transaction hash':'Transaction ID';};
document.querySelectorAll('input[name="vipMonths"]').forEach(x=>x.addEventListener('change',previewVipPrice));$('vipCoupon').addEventListener('input',()=>{clearTimeout(window.rbVipPreviewTimer);window.rbVipPreviewTimer=setTimeout(previewVipPrice,300);});
$('submitUsernameChange').onclick=async()=>{const b=$('submitUsernameChange');b.disabled=true;try{const {data,error}=await sb.rpc('submit_username_change_request',{p_username:$('requestedUsername').value.trim(),p_payment_method:$('usernamePayMethod').value,p_sender_number:$('usernameSender').value.trim(),p_transaction_id:$('usernameTrx').value.trim(),p_crypto_sender_account:$('usernameCryptoSender').value.trim()||null});if(error)throw error;say('usernameChangeStatus','Request submitted. Admin will verify your BDT 500 payment.');$('requestedUsername').value='';$('usernameTrx').value='';}catch(e){say('usernameChangeStatus',e.message);}finally{b.disabled=false;}};
$('submitVipPayment').onclick=async()=>{if(!validMathChallenge('paymentMathCaptcha'))return;const b=$('submitVipPayment');b.disabled=true;try{const months=Number(document.querySelector('input[name="vipMonths"]:checked')?.value||1),method=$('vipPayMethod').value;const {data,error}=await sb.rpc('submit_live_tv_vip_payment',{p_months:months,p_payment_method:method,p_sender_number:$('vipSender').value.trim(),p_transaction_id:$('vipTrx').value.trim(),p_coupon_code:$('vipCoupon').value.trim()||null,p_crypto_sender_account:$('vipCryptoSender').value.trim()||null,p_emoji:$('vipEmoji').value.trim()||'⭐'});if(error)throw error;say('vipPurchaseStatus','VIP payment submitted. Admin verification is pending unless a 100% coupon was applied.');$('vipTrx').value='';await refreshProfile();await loadMyPaymentHistory();}catch(e){say('vipPurchaseStatus',e.message);}finally{b.disabled=false;}};
$('saveVipEmoji').onclick=async()=>{const {error}=await sb.rpc('set_my_vip_emoji',{p_emoji:$('vipEmoji').value.trim()});say('vipEmojiStatus',error?error.message:'VIP badge emoji updated.');if(!error)await refreshProfile();};$('profileModal').addEventListener('click',e=>{if(e.target===$('profileModal'))$('profileModal').style.display='none';});$('closeAuth').onclick=closeAuth;$('authModal').addEventListener('click',e=>{if(e.target===$('authModal'))closeAuth()});
$('authForm').addEventListener('submit',async e=>{e.preventDefault();if(!validMathChallenge('signupMathCaptcha'))return;try{const u=$('authUsername').value.trim();const p=$('authPassword').value;const {error}=await sb.auth.signInWithPassword({email:email(u),password:p});if(error)throw error;await afterLogin();say('authStatus','')}catch(err){say('authStatus',err.message)}});
$('signupBtn').onclick=async()=>{try{if(!validMathChallenge('signupMathCaptcha'))return;say('authStatus','Creating account…');const u=$('authUsername').value.trim(),p=$('authPassword').value;const cc=$('phoneCountryCode').value,raw=$('authPhone').value.replace(/[^0-9]/g,'').replace(/^0+/,'');const phone=cc+raw;if(raw.length<6){say('authStatus','Enter a valid phone number.');return;}await api({action:'signup',username:u,password:p,phoneE164:phone});const {error}=await sb.auth.signInWithPassword({email:email(u),password:p});if(error)throw error;await afterLogin();say('authStatus','Account created. Your 10-minute trial has started.');$('newUserOfferModal').style.display='flex';}catch(err){say('authStatus',err.message)}};
$('accountLogout').onclick=async()=>{if(presence)await sb.removeChannel(presence);presence=null;presenceIdentity=null;await sb.auth.signOut();liveTvGateCache={userId:null,allowed:false,until:0};user=null;profile=null;window.liveTvOnFavoriteChange=null;$('membershipCard').classList.remove('hidden');$('accountOpen').classList.remove('hidden');$('profileOpen').classList.add('hidden');$('accountLogout').classList.add('hidden');$('adminArea').classList.add('hidden');say('memberSummary','Sign in to view your trial, subscription and rewards.');say('onlineCount','0 online');$('myPaymentsPanel')?.classList.add('hidden');if(chatTimer)clearInterval(chatTimer);startPresence();};
$('submitPayment').onclick=async()=>{if(!user){openAuth();return;}if(!validMathChallenge('paymentMathCaptcha'))return;const sender=$('senderNumber').value.trim(),cryptoSender=$('cryptoSenderAccount').value.trim(),trx=$('trxId').value.trim(),selectedMethod=document.querySelector('input[name="paymentMethod"]:checked')?.value||'bkash',plan=$('payPlan').value,coupon=$('discountCouponInput').value.trim();if(!plan){say('paymentStatus','Choose a membership plan first.');return;}const {data:preview,error:previewError}=await sb.rpc('preview_live_tv_discount',{p_plan_code:plan,p_coupon_code:coupon||null});if(previewError||!preview?.length){say('paymentStatus',previewError?.message||'Could not verify coupon and plan.');return;}const free=Number(preview[0].final_amount)===0;const method=free?'coupon':selectedMethod;if(!free&&(!trx||(method!=='ethereum'&&!sender)||(method==='ethereum'&&!cryptoSender))){say('paymentStatus',method==='ethereum'?'Enter the sending wallet address or exchange account ID and Ethereum transaction hash.':'Enter sender number and transaction ID.');return;}const {data,error}=await sb.rpc('submit_live_tv_payment',{p_plan_code:plan,p_payment_method:method,p_sender_number:free?null:(sender||null),p_transaction_id:free?'100% COUPON':trx,p_coupon_code:coupon||null,p_crypto_sender_account:free?null:(cryptoSender||null)});if(error){say('paymentStatus',error.message);await loadPaymentAttempts();return;}const {data:request}=await sb.rpc('get_my_live_tv_payment',{p_request_id:data,p_tracking_id:null});say('paymentStatus',free?'100% coupon accepted. Membership activated immediately; no Admin approval is required.':'Payment request submitted. Verification is pending.');say('lastTracking',request?.tracking_id?'Your Tracking ID: '+request.tracking_id:'Payment submitted.');$('trxId').value='';$('senderNumber').value='';$('cryptoSenderAccount').value='';$('discountCouponInput').value='';await updatePaymentPreview();await refreshProfile();if(!$('myPaymentsPanel').classList.contains('hidden'))await loadMyPaymentHistory();await loadPaymentAttempts();};

function containsChatLink(value){return /(?:https?:\/\/|www\.|ftp:\/\/|mailto:|t\.me\/|telegram\.me\/|discord\.gg\/|discordapp\.com\/invite|chat\.whatsapp\.com\/|wa\.me\/|bit\.ly\/|tinyurl\.com\/|t\.co\/|\b[a-z0-9-]+\.(?:com|net|org|io|gg|tv|me|app|site|xyz|info|biz|co|uk|bd|dev|link|live|online|shop)(?:[/?#\s]|$))/i.test(value);}
$('chatForm').onsubmit=async e=>{e.preventDefault();if(!user){openAuth();return;}const body=$('chatInput').value.trim();if(!body)return;const isAdmin=user.id==='ab05a1cf-c280-4d67-a57d-88d529c18ee8'&&user.app_metadata?.role==='admin';if(!isAdmin&&containsChatLink(body)){say('chatStatus','Links are not allowed in public chat. Only Admin may share links.');return;}const {error}=await sb.rpc('send_live_chat_message',{p_body:body});if(error)say('chatStatus',error.message);else{ $('chatInput').value='';say('chatStatus','Message sent.');await loadChat();}};
$('refreshAdmin').onclick=()=>Promise.resolve().then(()=>refreshAdmin()).catch(e=>say('adminStatus',e?.message||'Admin refresh failed'));
$('myPaymentsToggle').onclick=async()=>{const panel=$('myPaymentsPanel');panel.classList.toggle('hidden');if(!panel.classList.contains('hidden'))await loadMyPaymentHistory();};
$('saveAnnouncement').onclick=async()=>{const headline=$('announcementHeadline').value.trim(),message=$('announcementMessage').value.trim(),type=$('announcementType').value,coupon=$('announcementCoupon').value.trim(),editId=$('saveAnnouncement').dataset.editId;if(headline.length<3){say('adminStatus','Headline must contain at least 3 characters.');return;}const payload={headline,message,announcement_type:type,coupon_code:coupon||null,updated_at:new Date().toISOString()};const query=editId?sb.from('site_announcements').update(payload).eq('id',editId):sb.from('site_announcements').insert(payload);const {error}=await query;say('adminStatus',error?.message||'Announcement published.');if(!error){clearAnnouncementForm();await loadAdminAnnouncements();await loadPublicAnnouncements();}};
$('clearAnnouncement').onclick=clearAnnouncementForm;
$('savePlan').onclick=async()=>{const button=$('savePlan');if(button.disabled)return;button.disabled=true;try{const code=editingPlanCode||('p-'+Date.now().toString(36).slice(-8)),name=$('planNameInput').value.trim(),season=$('planSeasonInput').value.trim(),value=Number($('planDurationValueInput').value),unit=$('planDurationUnitInput').value,price=Number($('planPriceInput').value);if(!/^[a-z0-9_-]{2,20}$/.test(code)||name.length<2||name.length>50||season.length>60||!Number.isSafeInteger(value)||value<1||value>8760||!['hour','day','week','month','year'].includes(unit)||!Number.isSafeInteger(price)||price<1||price>1000000){say('adminStatus','Enter a valid plan name, season (max 60 characters), duration (1–8760), unit and price.');return;}const {data,error}=await sb.from('membership_plans').upsert({plan_code:code,plan_name:name,season_name:season||null,duration_value:value,duration_unit:unit,duration_months:unit==='month'?value:null,price_bdt:price,is_active:true,updated_at:new Date().toISOString()},{onConflict:'plan_code'}).select('plan_code').single();if(error)throw error;say('adminStatus','Plan saved successfully: '+data.plan_code);await clearPlanForm();await Promise.all([loadAdminPlans(),loadPublicPlans()]);}catch(error){say('adminStatus','Plan save failed: '+(error?.message||'Unknown error'));}finally{button.disabled=false;}};$('clearPlanForm').onclick=clearPlanForm;
$('generateDiscountCoupon').onclick=async()=>{const percent=Number($('discountPercentInput').value),uses=Number($('discountUsesInput').value||1),date=$('discountExpiryInput').value; if(!Number.isInteger(percent)||percent<1||percent>100||!Number.isInteger(uses)||uses<1){say('adminStatus','Discount must be 1–90% and uses must be at least 1.');return;}const expiry=date?new Date(date).toISOString():null;const {data,error}=await sb.rpc('create_live_tv_discount_coupon',{p_discount_percent:percent,p_max_uses:uses,p_expires_at:expiry});if(error)throw error;say('adminStatus','Generated coupon: '+data+' · Uses: '+uses+' · Expiry: '+(expiry?new Date(expiry).toLocaleString():'No expiry'));$('discountPercentInput').value='';$('discountUsesInput').value='1';$('discountExpiryInput').value='';await loadDiscountCoupons();};
$('payPlan').addEventListener('change',()=>{document.querySelectorAll('.plan-choice').forEach(x=>x.classList.toggle('selected',x.dataset.code===$('payPlan').value));updatePaymentPreview();});
document.querySelectorAll('input[name="paymentMethod"]').forEach(r=>r.addEventListener('change',()=>{const eth=r.value==='ethereum'&&r.checked;$('cryptoPaymentDetails').classList.toggle('hidden',!eth);$('mobilePaymentDetails').classList.toggle('hidden',eth);$('senderNumber').classList.toggle('hidden',eth);$('cryptoSenderAccount').classList.toggle('hidden',!eth);$('trxId').placeholder=eth?'Ethereum transaction hash (0x...)':'Transaction ID';}));
$('copyCryptoWallet').onclick=async()=>{await navigator.clipboard.writeText($('cryptoWallet').textContent);say('paymentStatus','Ethereum wallet address copied.');};$('copyCryptoAccount').onclick=async()=>{if(!user)return;await navigator.clipboard.writeText(user.id);say('paymentStatus','Account ID copied.');};
$('trackPaymentBtn').onclick=()=>{$('trackModal').style.display='flex';$('trackingSearchInput').value='';say('trackingSearchResult','Enter your Tracking ID to check payment status.');};
$('closeTrack').onclick=()=>$('trackModal').style.display='none';$('trackSearch').onclick=()=>trackPaymentById($('trackingSearchInput').value,'trackingSearchResult');$('discountCouponInput').addEventListener('input',()=>{clearTimeout(window.rbDiscountPreviewTimer);window.rbDiscountPreviewTimer=setTimeout(updatePaymentPreview,350);});

$('addBlockedTerm').onclick=async()=>{const term=$('blockedTermInput').value.trim().toLowerCase();if(term.length<2||term.length>60){say('adminStatus','Blocked term must be 2–60 characters.');return;}const button=$('addBlockedTerm');button.disabled=true;try{const {error}=await sb.from('chat_blocked_terms').insert({term});if(error)throw error;$('blockedTermInput').value='';say('adminStatus','Chat filter term added.');await loadBlockedTerms();}catch(e){say('adminStatus','Add term failed: '+e.message);}finally{button.disabled=false;}};
$('createMember').onclick=async()=>{try{const raw=$('newPhoneNumber').value.replace(/[^0-9]/g,'').replace(/^0+/,'');if(raw.length<6)throw Error('Enter a valid phone number.');const phoneE164=$('newPhoneCountryCode').value+raw;const button=$('createMember');button.disabled=true;const result=await api({action:'admin-create-user',targetUsername:$('newUsername').value.trim(),password:$('newPassword').value,phoneE164});say('adminStatus','Created '+result.username+'. Verification code is generated automatically.');$('newUsername').value='';$('newPassword').value='';$('newPhoneNumber').value='';await loadMembers();button.disabled=false;}catch(e){say('adminStatus','Create member failed: '+e.message);$('createMember').disabled=false}};
['refreshAdmin','createMember','saveAnnouncement','clearAnnouncement','savePlan','clearPlanForm','generateDiscountCoupon','addBlockedTerm'].forEach(id=>{const button=$(id);if(button&&typeof button.onclick==='function')button.onclick=guardAdminAction(id,button.onclick);});
(async()=>{await loadPublicPlans();await loadPublicAnnouncements();startPresence();const {data:{session}}=await sb.auth.getSession();if(session){try{await afterLogin();}catch(error){console.error('Existing session restore failed:',error);openAuth();say('authStatus','Session restore failed. Please log in again: '+(error?.message||'Unknown error'));}}sb.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){user=null;profile=null;}})})().catch(error=>{console.error('Account module startup failed:',error);say('authStatus','Account service startup failed: '+(error?.message||'Unknown error'));say('paymentStatus','Account service is temporarily unavailable. Reload the page.');});
})();