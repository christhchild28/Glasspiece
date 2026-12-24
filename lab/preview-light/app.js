
(function(){
"use strict";
var NY={n:"New York",lat:40.7128,lon:-74.006,tz:"America/New_York"};/* v4: the sky place. Only the sun and the moon read it. "Now" and "today" follow the device clock, and events keep their own clock times. */
var MON=["January","February","March","April","May","June","July","August","September","October","November","December"];
var DOW=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
var ACTS={
  sleep:{name:"Sleep",flow:.06},open:{name:"Open time",flow:.03},routine:{name:"Morning routine",flow:.30},commute:{name:"Commute",flow:.38},
  focus:{name:"Focus work",flow:.88},meet:{name:"Meetings",flow:.70},meal:{name:"Meals",flow:.34},
  move:{name:"Exercise",flow:1},chores:{name:"Chores and errands",flow:.55},social:{name:"Social",flow:.62},
  leisure:{name:"Leisure",flow:.25},learn:{name:"Learning",flow:.72}
};
var clamp=function(v,a,b){return Math.max(a,Math.min(b,v));};
var pad2=function(n){return String(n).padStart(2,"0");};
function tnow(){return new Date(Date.now());}
function devTz(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||"";}catch(e){return "";}}
var noonC={};
/* noon of a calendar day on the device clock, and the device offset from UTC in hours on that day */
function noonOf(y,m,d){var k=devTz()+"|"+y+"-"+m+"-"+d,v=noonC[k];if(!v){var ms=new Date(y,m,d,12).getTime();v=noonC[k]={ms:ms,off:-new Date(ms).getTimezoneOffset()/60};}return v;}
/* ---------- saved plans ---------- */
/* v5 writes only to its own key. It reads the v4 key (then v3, then v1) once, when its own key is empty, and never writes to them. */
var STORE_KEY="glassplanner.v10",OLD_KEYS=["glassplanner.v9","glassplanner.v8","glassplanner.v7","glassplanner.v6","glassplanner.v5","glassplanner.v4","glassplanner.v2","glassplanner.v1"],store={plans:{},acts:[],goals:{focus:20,move:3},events:[],series:[],egoals:[],intents:[],spans:[],loc:"New York",starter:true,rev:0},canSave=true,dupN=0;
function dateKey(dt){return dt.getFullYear()+"-"+pad2(dt.getMonth()+1)+"-"+pad2(dt.getDate());}
function loadStore(){
  try{
    var raw=localStorage.getItem(STORE_KEY),k0;for(k0=0;!raw&&k0<OLD_KEYS.length;k0++){raw=localStorage.getItem(OLD_KEYS[k0]);if(raw&&(OLD_KEYS[k0]==="glassplanner.v9"||OLD_KEYS[k0]==="glassplanner.v8"||OLD_KEYS[k0]==="glassplanner.v7"||OLD_KEYS[k0]==="glassplanner.v6"||OLD_KEYS[k0]==="glassplanner.v5"||OLD_KEYS[k0]==="glassplanner.v4")){try{if(localStorage.getItem(OLD_KEYS[k0]+".tour")==="1")localStorage.setItem("glassplanner.v10.tour","1");}catch(x){}}}
    if(raw)applyData(JSON.parse(raw));
    localStorage.setItem(STORE_KEY+".t","1");localStorage.removeItem(STORE_KEY+".t");
  }catch(e){canSave=false;}
  dupN=dedupe();if(dupN)saveLocal();
  var sn=document.getElementById("savenote");if(sn)sn.hidden=canSave;
}
function saveLocal(){
  try{localStorage.setItem(STORE_KEY,JSON.stringify(storeData()));}catch(e){canSave=false;var sn=document.getElementById("savenote");if(sn)sn.hidden=false;}
}
function saveStore(){store.rev=Date.now();saveLocal();queueSync();}
/* the saved shape; applyData accepts it from storage, sync, a backup file or the old v1 key */
function storeData(){return {legacy:store.legacy||{},egoals:store.egoals||[],intents:store.intents||[],spans:store.spans||[],plans:store.plans,acts:store.acts,goals:store.goals,events:store.events,series:store.series,loc:store.loc,place:store.place||null,starter:store.starter!==false,rev:store.rev||0};}
var KEYRE=/^\d{4}-\d\d-\d\d$/,REPSET={d:1,x:1,w:1,m:1,y:1};
function normEv0(ev){return ev&&KEYRE.test(ev.date)&&isFinite(ev.s)&&isFinite(ev.e)&&ev.e>ev.s?{id:String(ev.id||newId()).slice(0,40),date:ev.date,k:String(ev.k||"x_event").slice(0,60),label:String(ev.label||"Event").slice(0,80),f:clamp(+ev.f||.6,0,1),s:clamp(Math.round(ev.s),0,1440),e:clamp(Math.round(ev.e),0,1440),st:[0,1,2].indexOf(ev.st)>=0?ev.st:0,g:String(ev.g||"").slice(0,40),am:isFinite(ev.am)&&ev.am>0?clamp(Math.round(ev.am),1,1440):undefined,nt:ev.nt?String(ev.nt).slice(0,2000):undefined,ln:normLinks(ev.ln)}:null;}
function normSer0(sr){
  if(!sr||!REPSET[sr.rep]||!KEYRE.test(sr.from)||!isFinite(sr.s)||!isFinite(sr.e)||sr.e<=sr.s)return null;
  var st={};if(sr.st&&typeof sr.st==="object")Object.keys(sr.st).forEach(function(k){if(KEYRE.test(k)&&(sr.st[k]===1||sr.st[k]===2))st[k]=sr.st[k];});
  var am={};if(sr.am&&typeof sr.am==="object")Object.keys(sr.am).forEach(function(k){if(KEYRE.test(k)&&isFinite(sr.am[k])&&sr.am[k]>0)am[k]=clamp(Math.round(sr.am[k]),1,1440);});
  return {id:String(sr.id||newId()).slice(0,40),k:String(sr.k||"x_event").slice(0,60),label:String(sr.label||"Event").slice(0,80),f:clamp(+sr.f||.6,0,1),s:clamp(Math.round(sr.s),0,1440),e:clamp(Math.round(sr.e),0,1440),rep:sr.rep,from:sr.from,skip:(Array.isArray(sr.skip)?sr.skip:[]).filter(function(k){return KEYRE.test(k);}),st:st,am:am,g:String(sr.g||"").slice(0,40),nt:sr.nt?String(sr.nt).slice(0,2000):undefined,ln:normLinks(sr.ln)};
}
/* links on a block: http and https only, up to 6; "example.com" becomes https://example.com */
function cleanUrl(u){u=String(u||"").trim();if(!u)return "";if(!/^[a-z][a-z0-9+.-]*:/i.test(u))u="https://"+u;try{var x=new URL(u);if((x.protocol!=="http:"&&x.protocol!=="https:")||!x.hostname||x.hostname.indexOf(".")<0)return "";return x.href.slice(0,500);}catch(e){return "";}}
function normLinks(a){var o=(Array.isArray(a)?a:[]).map(cleanUrl).filter(Boolean).slice(0,6);return o.length?o:undefined;}
function linkText(u){try{var x=new URL(u);return (x.hostname.replace(/^www\./,"")+(x.pathname!=="/"?x.pathname:"")).slice(0,48);}catch(e){return u.slice(0,48);}}
/* intentions: up to 3 for a day, a week or a month. sc d|w|m; key is the date, the week's first date, or YYYY-MM.
   m: 1 met by hand, -1 not met by hand, 0 follows its link (a block marked done, or a goal's weekly hours reached) */
var IKEY={d:KEYRE,w:KEYRE,m:/^\d{4}-\d\d$/};
function normInt(it){
  if(!it||!IKEY[it.sc]||!IKEY[it.sc].test(it.key))return null;var t=String(it.t||"").trim().slice(0,80);if(!t)return null;
  var ln=null;if(it.ln&&typeof it.ln==="object"){if(it.ln.b&&KEYRE.test(it.ln.d))ln={b:String(it.ln.b).slice(0,44),d:it.ln.d};else if(it.ln.g)ln={g:String(it.ln.g).slice(0,60)};}
  return {id:String(it.id||newId()).slice(0,40),sc:it.sc,key:it.key,t:t,p:clamp(Math.round(+it.p||0),0,9),m:[1,-1].indexOf(it.m)>=0?it.m:0,mt:+it.mt||0,ln:ln};
}
function capInts(a){var n={};return a.slice().sort(function(x,y){return x.p-y.p;}).filter(function(it){var k=it.sc+"|"+it.key;n[k]=(n[k]||0)+1;return n[k]<=3;});}
var SPAN_MAX=1000;
function normSpan(s){
  if(!s||!KEYRE.test(s.a)||!KEYRE.test(s.b))return null;
  var a=s.a,b=s.b;if(b<a){var w=a;a=b;b=w;}
  var t=String(s.t||"").trim().slice(0,80);if(!t)return null;
  var last=dateKey(addDays(parseKey(a),730));if(b>last)b=last;
  var o={id:String(s.id||newId()).slice(0,48),a:a,b:b,t:t};
  if(s.g)o.g=String(s.g).slice(0,60);
  if(s.i)o.i=String(s.i).slice(0,44);
  if(s.src==="ics"){o.src="ics";if(s.cal)o.cal=String(s.cal).slice(0,30);}
  var nt=s.nt?String(s.nt).trim().slice(0,2000):"";if(nt)o.nt=nt;
  return o;
}
function applyActs(){
  Object.keys(ACTS).forEach(function(k){if(ACTS[k].custom)delete ACTS[k];});
  store.acts.forEach(function(a){ACTS[a.k]={name:a.name,flow:a.flow,dur:a.dur||1,custom:true};});
}
function applyData(o){
  o=o||{};
  store.plans=o.plans&&typeof o.plans==="object"?o.plans:{};
  store.acts=Array.isArray(o.acts)?o.acts.filter(function(a){return a&&a.k&&a.name;}):[];
  store.goals=o.goals&&typeof o.goals==="object"?o.goals:{focus:20,move:3};
  store.events=(Array.isArray(o.events)?o.events:[]).map(normEv).filter(Boolean);
  store.series=(Array.isArray(o.series)?o.series:[]).map(normSer).filter(Boolean);
  store.loc=o.loc||"New York";
  if(o.place&&isFinite(o.place.lat))store.place=o.place;else delete store.place;
  store.starter=o.starter!==false;store.rev=+o.rev||0;
  store.egoals=(Array.isArray(o.egoals)?o.egoals:[]).filter(function(g){return g&&g.id&&g.title;}).slice(0,12).map(function(g){return {id:String(g.id).slice(0,40),title:String(g.title).slice(0,60),target:clamp(Math.floor(+g.target||0),0,9999)};});
  store.legacy=o.legacy&&typeof o.legacy==="object"?o.legacy:{};
  store.intents=capInts((Array.isArray(o.intents)?o.intents:[]).map(normInt).filter(Boolean));
  store.spans=(Array.isArray(o.spans)?o.spans:[]).map(normSpan).filter(Boolean).slice(0,SPAN_MAX);
  applyActs();migratePlans();
}
/* v4 has one kind of planned time: blocks (timed events). Hour-by-hour plans from v3 become blocks here.
   Runs of the same activity become one block; open time and sleep are left empty; hours an event already covers are left to that event.
   The original hour plan is kept under legacy, so nothing is lost, and block ids are fixed per date and hour, so importing the same plan twice adds nothing. */
function migratePlans(){
  var keys=Object.keys(store.plans||{}),n=0;if(!keys.length)return 0;
  keys.forEach(function(key){
    var arr=store.plans[key];
    if(!KEYRE.test(key)||!Array.isArray(arr)||arr.length!==24){delete store.plans[key];return;}
    if(!store.legacy[key])store.legacy[key]=arr;
    var evs=eventsOn(key),cov=function(h){return evs.some(function(ev){return Math.min(ev.e,(h+1)*60)-Math.max(ev.s,h*60)>=15;});};
    var lab=function(x){return (x&&(x.label||nameOf(x.k)))||"";};
    for(var h=0;h<24;){
      var e=arr[h]||{},k=e.k,h2=h+1;
      if(!k||k==="open"||k==="sleep"||cov(h)){h++;continue;}
      while(h2<24&&arr[h2]&&arr[h2].k===k&&lab(arr[h2])===lab(e)&&!cov(h2))h2++;
      var sts=arr.slice(h,h2).map(function(x){return x.s||0;}),st=sts.every(function(v){return v===sts[0];})?sts[0]:0,id="p"+key.replace(/-/g,"")+"h"+h;
      if(!store.events.some(function(x){return x.id===id;})){store.events.push({id:id,date:key,k:k,label:String(lab(e)).slice(0,80),f:ACTS[k]?ACTS[k].flow:clamp(+e.f||.6,0,1),s:h*60,e:h2*60,st:[0,1,2].indexOf(st)>=0?st:0,g:""});n++;}
      h=h2;
    }
    delete store.plans[key];
  });
  return n;
}
/* duplicates: identical repeating events, and one-offs that a repeat already covers that day */
function evSig(x){return String(x.label).trim().toLowerCase()+"|"+x.s+"|"+x.e;}
function dedupe(){
  var n=0,seen={};
  store.series=store.series.filter(function(sr){var a=parseKey(sr.from),key=evSig(sr)+"|"+sr.rep+"|"+(sr.rep==="w"?a.getDay():sr.rep==="m"?a.getDate():sr.rep==="y"?sr.from.slice(5):"");if(seen[key]){n++;return false;}seen[key]=1;return true;});
  var have={};
  store.events=store.events.filter(function(ev){
    var key=ev.date+"|"+evSig(ev);if(have[key]){n++;return false;}
    if(store.series.some(function(sr){return occurs(sr,ev.date)&&evSig(sr)===evSig(ev);})){n++;return false;}
    have[key]=1;return true;
  });
  return n;
}
/* hours come only from your blocks. The starter routine is never ink: Day view draws it as dashed suggestions. */
function dayBase(dt){var p=store.plans[dateKey(dt)];return p?p:blankDay();}
/* a day with no blocks shows the starter routine as dashed suggestions, when the starter is on */
function isSuggested(dt){var key=dateKey(dt);return store.starter!==false&&!store.plans[key]&&!eventsOn(key).length;}
function blankDay(){var a=[];for(var h=0;h<24;h++)a.push({k:"open",label:"Open time",f:.03,s:0});return a;}
/* ---------- repeating events: stored once with a rule, a list of skipped dates and a done/skip mark per date ---------- */
var REPN={d:"Daily",x:"Weekdays",w:"Weekly",m:"Monthly",y:"Yearly"};
function parseKey(k){var p=k.split("-");return new Date(+p[0],+p[1]-1,+p[2]);}
function occurs(sr,key){
  if(key<sr.from||sr.skip.indexOf(key)>=0)return false;
  var a=parseKey(sr.from),b=parseKey(key);
  if(sr.rep==="d")return true;
  if(sr.rep==="x")return b.getDay()>0&&b.getDay()<6;
  if(sr.rep==="w")return a.getDay()===b.getDay();
  if(sr.rep==="m")return a.getDate()===b.getDate();
  if(sr.rep==="y")return a.getDate()===b.getDate()&&a.getMonth()===b.getMonth();
  return false;
}
function serOf(id){var sid=String(id).slice(2);return store.series.filter(function(x){return x.id===sid;})[0]||null;}
function isSer(id){return String(id).slice(0,2)==="s:";}

/* steps on a block: a short checklist. Plain blocks keep it in .sub; a repeating block keeps a template in .sub,
   ticks per date in .sd, steps moved away from one date in .sm, and one-off steps moved in to one date in .xs */
var SUBMAX=12;
function subClean(t){return String(t||"").replace(/\s+/g," ").trim().slice(0,80);}
function normSteps(a){if(!Array.isArray(a))return undefined;var o=[],seen={};a.forEach(function(x){if(!x||o.length>=SUBMAX)return;var t=subClean(x.t);if(!t)return;var id=String(x.id||newId()).slice(0,40);if(seen[id])return;seen[id]=1;var s={id:id,t:t};if(x.d)s.d=1;o.push(s);});return o.length?o:undefined;}
function normIdMap(m){var o={},any=false;if(m&&typeof m==="object")Object.keys(m).forEach(function(k){if(KEYRE.test(k)&&Array.isArray(m[k])){var a=m[k].map(function(i){return String(i).slice(0,40);}).slice(0,SUBMAX);if(a.length){o[k]=a;any=true;}}});return any?o:undefined;}
function normStepMap(m){var o={},any=false;if(m&&typeof m==="object")Object.keys(m).forEach(function(k){if(KEYRE.test(k)){var a=normSteps(m[k]);if(a){o[k]=a;any=true;}}});return any?o:undefined;}
function normEv(ev){var o=normEv0(ev);if(o){var s=normSteps(ev.sub);if(s)o.sub=s;}return o;}
function normSer(sr){var o=normSer0(sr);if(o){var s=normSteps(sr.sub&&sr.sub.map(function(x){return {id:x.id,t:x.t};}));if(s)o.sub=s;var d=normIdMap(sr.sd);if(d)o.sd=d;var m=normIdMap(sr.sm);if(m)o.sm=m;var x=normStepMap(sr.xs);if(x)o.xs=x;}return o;}
/* the steps one date of a block shows: [{id,t,d,x?}] */
function stepsFor(sr,key){var sm=(sr.sm&&sr.sm[key])||[],sd=(sr.sd&&sr.sd[key])||[],o=[];
  (sr.sub||[]).forEach(function(s){if(sm.indexOf(s.id)<0){var q={id:s.id,t:s.t};if(sd.indexOf(s.id)>=0)q.d=1;o.push(q);}});
  ((sr.xs&&sr.xs[key])||[]).forEach(function(s){var q={id:s.id,t:s.t,x:1};if(s.d)q.d=1;o.push(q);});return o;}
function subRef(id){if(isSer(id)){var sr=serOf(id);return sr?{sr:sr}:null;}var ev=null;store.events.forEach(function(x){if(x.id===id)ev=x;});return ev?{ev:ev}:null;}
function subList(key,id){var r=subRef(id);if(!r)return [];return r.ev?(r.ev.sub||[]).map(function(s){return {id:s.id,t:s.t,d:s.d};}):stepsFor(r.sr,key);}
function subAdd(key,id,t){t=subClean(t);if(!t)return false;var r=subRef(id);if(!r||subList(key,id).length>=SUBMAX)return false;var o=r.ev||r.sr;o.sub=o.sub||[];o.sub.push({id:newId(),t:t});return true;}
function subTog(key,id,sid){var r=subRef(id);if(!r)return;
  if(r.ev){(r.ev.sub||[]).forEach(function(s){if(s.id===sid){if(s.d)delete s.d;else s.d=1;}});return;}
  var sr=r.sr,x=((sr.xs&&sr.xs[key])||[]).filter(function(s){return s.id===sid;})[0];
  if(x){if(x.d)delete x.d;else x.d=1;return;}
  sr.sd=sr.sd||{};var a=sr.sd[key]||[],i=a.indexOf(sid);if(i>=0)a.splice(i,1);else a.push(sid);if(a.length)sr.sd[key]=a;else delete sr.sd[key];if(!Object.keys(sr.sd).length)delete sr.sd;}
function subDel(key,id,sid){var r=subRef(id);if(!r)return;
  if(r.ev){r.ev.sub=(r.ev.sub||[]).filter(function(s){return s.id!==sid;});if(!r.ev.sub.length)delete r.ev.sub;return;}
  var sr=r.sr;if(sr.xs&&sr.xs[key]&&sr.xs[key].some(function(s){return s.id===sid;})){sr.xs[key]=sr.xs[key].filter(function(s){return s.id!==sid;});if(!sr.xs[key].length)delete sr.xs[key];if(!Object.keys(sr.xs).length)delete sr.xs;return;}
  sr.sub=(sr.sub||[]).filter(function(s){return s.id!==sid;});if(!sr.sub.length)delete sr.sub;
  ["sd","sm"].forEach(function(f){if(!sr[f])return;Object.keys(sr[f]).forEach(function(k){sr[f][k]=sr[f][k].filter(function(i){return i!==sid;});if(!sr[f][k].length)delete sr[f][k];});if(!Object.keys(sr[f]).length)delete sr[f];});}
function subCount(ev){var l=ev.sub||[],n=l.length,d=0;l.forEach(function(s){if(s.d)d++;});return {n:n,d:d};}
/* the next block a leftover step can move to: the next repeat of a series, or the next block that is not skipped or sleep */
function nextBlockFor(key,id){var r=subRef(id);if(!r)return null;var d0=parseKey(key),i;
  if(r.sr){for(i=1;i<=400;i++){var k=dateKey(addDays(d0,i));if(occurs(r.sr,k))return {key:k,id:"s:"+r.sr.id,label:r.sr.label};}return null;}
  var src=findEv(key,id);if(!src)return null;
  for(i=0;i<=14;i++){var k2=dateKey(addDays(d0,i)),l=eventsOn(k2).filter(function(x){return x.id!==id&&x.st!==2&&x.k!=="sleep"&&(i>0||x.s>=src.e);}).sort(function(a,b){return a.s-b.s;});if(l.length)return {key:k2,id:l[0].id,label:l[0].label};}
  return null;}
function subMoveNext(key,id){var nb=nextBlockFor(key,id);if(!nb)return null;var open=subList(key,id).filter(function(s){return !s.d;});if(!open.length)return null;
  var room=SUBMAX-subList(nb.key,nb.id).length,mv=open.slice(0,Math.max(0,room));if(!mv.length)return {full:true,nb:nb};
  snapshot();var tr=subRef(nb.id),sr=subRef(id);
  mv.forEach(function(s){var n={id:newId(),t:s.t};if(tr.ev){tr.ev.sub=tr.ev.sub||[];tr.ev.sub.push(n);}else{tr.sr.xs=tr.sr.xs||{};(tr.sr.xs[nb.key]=tr.sr.xs[nb.key]||[]).push(n);}});
  mv.forEach(function(s){if(sr.ev){sr.ev.sub=(sr.ev.sub||[]).filter(function(x){return x.id!==s.id;});if(!sr.ev.sub.length)delete sr.ev.sub;}
    else if(s.x){sr.sr.xs[key]=sr.sr.xs[key].filter(function(x){return x.id!==s.id;});if(!sr.sr.xs[key].length)delete sr.sr.xs[key];if(!Object.keys(sr.sr.xs).length)delete sr.sr.xs;}
    else{sr.sr.sm=sr.sr.sm||{};(sr.sr.sm[key]=sr.sr.sm[key]||[]).push(s.id);}});
  saveStore();return {n:mv.length,left:open.length-mv.length,nb:nb};}
/* carry a block's steps when it changes shape */
function wsub(o,list,keepDone){var a=(list||[]).map(function(s){var q={id:newId(),t:s.t};if(keepDone&&s.d)q.d=1;return q;});if(a.length)o.sub=a;return o;}
function wser(o,list,key){var a=[],d=[];(list||[]).forEach(function(s){a.push({id:s.id,t:s.t});if(s.d)d.push(s.id);});if(a.length)o.sub=a;if(d.length)o.sd=(function(m){m[key]=d;return m;})({});return o;}
function seriesOn(key){return store.series.filter(function(sr){return occurs(sr,key);}).map(function(sr){return {id:"s:"+sr.id,sid:sr.id,date:key,k:sr.k,label:sr.label,f:sr.f,s:sr.s,e:sr.e,st:sr.st[key]||0,am:(sr.am||{})[key],rep:sr.rep,g:sr.g||"",nt:sr.nt,ln:sr.ln,sub:(function(l){return l.length?l:undefined;})(stepsFor(sr,key))};});}
function ownEvents(key){return store.events.filter(function(ev){return ev.date===key;});}
function eventsOn(key){return ownEvents(key).concat(seriesOn(key));}
function findEv(key,id){return eventsOn(key).filter(function(x){return x.id===id;})[0]||null;}
/* actual minutes, recorded when a block happened but not as planned */
function setEvAm(key,id,m){
  if(isSer(id)){var sr=serOf(id);if(sr){sr.am=sr.am||{};if(m)sr.am[key]=m;else delete sr.am[key];}}
  else store.events.forEach(function(ev){if(ev.id===id){if(m)ev.am=m;else delete ev.am;}});
}
function evMins(ev){return ev.st===1&&ev.am?ev.am:ev.e-ev.s;}
function setEvSt(key,id,st){
  if(isSer(id)){var sr=serOf(id);if(sr){if(st)sr.st[key]=st;else delete sr.st[key];}}
  else store.events.forEach(function(ev){if(ev.id===id)ev.st=st;});
}
function repText(rep,dt){return rep==="w"?"every "+DOW[dt.getDay()]:rep==="m"?"monthly on the "+dt.getDate()+ordSuf(dt.getDate()):rep==="y"?"every "+MON[dt.getMonth()].slice(0,3)+" "+dt.getDate():rep==="x"?"every weekday":"every day";}
function ordSuf(n){var v=n%100;return (v>10&&v<14)?"th":["th","st","nd","rd"][n%10]||"th";}
/* timed events sit on top of the hourly plan; an hour takes the event that covers most of it */
function effective(dt,base){
  var evs=eventsOn(dateKey(dt));if(!evs.length)return base;
  return base.map(function(b,h){
    var best=null,tot=0,bo=0;
    evs.forEach(function(ev){var o=Math.max(0,Math.min(ev.e,(h+1)*60)-Math.max(ev.s,h*60));if(o>0){tot+=o;if(o>bo){bo=o;best=ev;}}});
    if(!best||bo<15)return b;
    var c=Math.min(1,tot/60);
    return {k:best.k,label:best.label,f:b.f*(1-c)+best.f*c,s:best.st||0,ev:best.id,cov:c,bk:b.k,blabel:b.label,bs:b.s||0,es:best.s,ee:best.e};
  });
}
function dayHours(dt){return effective(dt,dayBase(dt));}
function hourParts(e){
  if(e.ev){var r=[[e.k,e.cov,e.s||0]];if(e.cov<1)r.push([e.bk,1-e.cov,e.bs||0]);return r;}
  return [[e.k,1,e.s||0]];
}
function esc(v){return String(v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function newId(){return "e"+Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);}
function fmtMin(m,ap){m=clamp(m,0,1440);var h=Math.floor(m/60)%24,mi=m%60;return (h%12||12)+(mi?":"+pad2(mi):"")+(ap?" "+(h>=12?"PM":"AM"):"");}
function fmtRange(s,e){var sp=s>=720,ep=(e%1440)>=720,same=sp===ep&&e<1440;return fmtMin(s,!same)+" – "+fmtMin(e,true);}
function fmtH(x){return String(+(Math.round(x*4)/4).toFixed(2));}


/* ---------- seeded sample day ---------- */
function rng(seed){var a=seed>>>0;return function(){a=(a+0x6D2B79F5)>>>0;var t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function buildDay(date){
  var y=date.getFullYear(),m=date.getMonth(),d=date.getDate(),dow=date.getDay(),we=dow===0||dow===6;
  var r=rng(y*10000+(m+1)*100+d);
  var ri=function(a,b){return a+Math.floor(r()*(b-a+1));};
  var wake=we?ri(7,9):ri(6,7), bed=ri(22,24), plan=[];
  var add=function(k,n,label){for(var i=0;i<n;i++)plan.push({k:k,label:label||ACTS[k].name});};
  if(!we){
    add("routine",1);add("commute",1);add("focus",ri(2,3));add("meet",ri(1,2));add("meal",1,"Lunch");
    add("focus",2);add("meet",1);if(r()<.5)add("move",1);add("commute",1);add("meal",1,"Dinner");
  }else{
    add("routine",1);add("meal",1,"Brunch");if(r()<.7)add("move",ri(1,2));else add("chores",1);
    add("chores",ri(1,2));add("meal",1,"Lunch");add("social",ri(1,3));add("leisure",1);add("meal",1,"Dinner");
  }
  var spare=bed-wake-plan.length;
  if(spare>0&&r()<.35){var s=Math.min(spare,ri(2,3));add("social",s);spare-=s;}
  if(spare>0&&r()<.45){add("learn",1);spare-=1;}
  var hours=[];
  for(var h=0;h<24;h++){
    var e;
    if(h<wake||h>=bed)e={k:"sleep",label:"Sleep"};
    else e=plan[h-wake]||{k:"leisure",label:"Leisure"};
    var j=(r()-.5)*(e.k==="sleep"?.05:.16);
    hours.push({k:e.k,label:e.label,f:clamp(ACTS[e.k].flow+j,.02,1),s:0});
  }
  return hours;
}
function flowsOf(date){return dayHours(date).map(function(x){return x.f;});}
function smoothFlow(a){
  var out=[],sg=1.0,w=[],j,h,tot=0;
  for(j=-3;j<=3;j++){var v=Math.exp(-j*j/(2*sg*sg));w.push(v);tot+=v;}
  for(h=0;h<24;h++){var sum=0;for(j=-3;j<=3;j++)sum+=a[clamp(h+j,0,23)]*w[j+3];out.push(sum/tot);}
  return out;
}
function flowAt(a,t){
  var x=t-.5,i=Math.floor(x),u=x-i;
  var g=function(j){return a[clamp(j,0,23)];};
  var p0=g(i-1),p1=g(i),p2=g(i+1),p3=g(i+2);
  var v=.5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u*u*u);
  return clamp(v,0,1);
}

/* ---------- moon and sun ---------- */
function moonOf(y,m,d){
  /* Moon minus Sun ecliptic longitude at local noon of the active place, main terms of the lunar series; good to well under an hour of phase */
  var jd=noonOf(y,m,d).ms/86400000+2440587.5,T=(jd-2451545)/36525,r=Math.PI/180,sn=Math.sin;
  var D=(297.8501921+445267.1114034*T)*r,M=(357.5291092+35999.0502909*T)*r,Mp=(134.9633964+477198.8675055*T)*r,F=(93.272095+483202.0175233*T)*r;
  var Lm=218.3164477+481267.88123421*T,Ls=280.46645+36000.76983*T;
  var lonM=Lm+6.288774*sn(Mp)+1.274027*sn(2*D-Mp)+0.658314*sn(2*D)+0.213618*sn(2*Mp)-0.185116*sn(M)-0.114332*sn(2*F)+0.058793*sn(2*D-2*Mp)+0.057066*sn(2*D-M-Mp)+0.053322*sn(2*D+Mp)+0.045758*sn(2*D-M)-0.040923*sn(M-Mp)-0.03472*sn(D)-0.030383*sn(M+Mp);
  var lonS=Ls+1.914602*sn(M)+0.019993*sn(2*M);
  var el=((lonM-lonS)%360+360)%360,p=el/360;
  var names=["New Moon","Waxing Crescent","First Quarter","Waxing Gibbous","Full Moon","Waning Gibbous","Last Quarter","Waning Crescent"];
  return {p:p,ill:(1-Math.cos(el*r))/2,name:names[Math.floor(p*8+.5)%8]};
}
function nyOffset(y,m,d){try{return noonOf(y,m,d).off;}catch(e){return 0;}}
function sunOf(y,m,d){
  var N=Math.round((Date.UTC(y,m,d)-Date.UTC(y,0,0))/86400000), rad=Math.PI/180, g=2*Math.PI/365*(N-1);
  var eot=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
  var decl=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
  var lat=NY.lat*rad;
  var cosH=(Math.cos(90.833*rad)-Math.sin(lat)*Math.sin(decl))/(Math.cos(lat)*Math.cos(decl));
  var H=Math.acos(clamp(cosH,-1,1))/rad, noon=12-NY.lon/15-eot/60, off=nyOffset(y,m,d);
  /* rise and set happen at the sky place; the hours are on the device clock, so a far-away place can wrap past midnight */
  var w=function(h){return ((h%24)+24)%24;},r=w(noon-H/15+off),st=w(noon+H/15+off);
  return {rise:r,set:st,wrap:st<r,day:2*H/15,polar:cosH>1?"night":cosH<-1?"day":""};
}
function fmtClock(h){
  var mm=Math.round(h*60),hh=Math.floor(mm/60)%24,mi=mm%60;
  return (hh%12||12)+":"+pad2(mi)+" "+(hh>=12?"PM":"AM");
}
function fmtHour(h){h=((h%24)+24)%24;return (h%12||12)+(h>=12?" PM":" AM");}
function axisHour(h){h=h%24;return (h%12||12)+(h>=12&&h<24?"p":"a");}
function fmtDur(h){var mm=Math.round(h*60);return Math.floor(mm/60)+"h "+pad2(mm%60)+"m";}
/* hours of the device day that are night at the sky place, as [from,to] pairs */
function nightBands(sun){if(sun.polar==="night")return [[0,24]];if(sun.polar==="day")return [];return sun.wrap?[[sun.set,sun.rise]]:[[0,sun.rise],[sun.set,24]];}
/* lenses: what the ink width shows. Intensity is the v3 drawing; Committed is events plus hours in a saved plan; Open is free waking time */
function lensF(dd){
  var L=state.lens;if(!L||L==="intensity")return dd.f;
  return dd.hours.map(function(e){
    var cov=e.ev?e.cov:0,bk=e.ev?e.bk:e.k,free=bk==="open"||bk==="leisure";
    if(L==="committed")return clamp(cov*.95+(1-cov)*.02,0,1);
    return clamp((1-cov)*(free?.95:.02),0,1);
  });
}
function lensOfDate(dt){var h=dayHours(dt);return lensF({date:dt,hours:h,f:h.map(function(e){return e.f;})});}

function moonLit(cx,cy,r,p){
  var k=Math.cos(2*Math.PI*p),rx=Math.abs(k)*r,waxing=p<.5,limb=waxing?1:0,term=waxing?(k>0?0:1):(k>0?1:0);
  return "M"+cx+" "+(cy-r)+"A"+r+" "+r+" 0 0 "+limb+" "+cx+" "+(cy+r)+"A"+rx.toFixed(2)+" "+r+" 0 0 "+term+" "+cx+" "+(cy-r)+"Z";
}
function moonSvg(size,p){
  var c=size/2,r=size/2-1.5;
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'" aria-hidden="true"><circle cx="'+c+'" cy="'+c+'" r="'+r+'" fill="#191a21" stroke="#141211" stroke-width="1"/><path d="'+moonLit(c,c,r,p)+'" fill="#fff"/></svg>';
}
function sunGlyph(kind){
  var rays="";for(var i=0;i<8;i++){var a=i*Math.PI/4;rays+='<line x1="'+(9+5.6*Math.cos(a)).toFixed(1)+'" y1="'+(9+5.6*Math.sin(a)).toFixed(1)+'" x2="'+(9+7.6*Math.cos(a)).toFixed(1)+'" y2="'+(9+7.6*Math.sin(a)).toFixed(1)+'"/>';}
  var disc=kind==="rise"?'<circle cx="9" cy="9" r="3.6" fill="#fbfbfe"/>':'<circle cx="9" cy="9" r="3.6" fill="#141211"/>';
  return '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" stroke="#141211" stroke-width="1.2" stroke-linecap="round">'+rays+disc+'</svg>';
}

/* ---------- state ---------- */
var now=tnow();
var state={tab:"glass",calView:"month",ySel:null,lens:"intensity",moving:null,q:"",dropD:null,view:"week",anchor:new Date(now.getFullYear(),now.getMonth(),now.getDate()),sel:1,hover:null,hs:{},cur:null,copyOpen:false,copyMode:"tomorrow",newAct:false,qa:false,qaText:"",toast:null,undo:null};
var days=[],prevF=[],nextF=[],geo=null;
state.spOpen={w:true,m:false};state.spPick=null;state.spDrag=null;state.spEd=null;try{var spo=JSON.parse(localStorage.getItem("glassplanner.v10.sp")||"null");if(spo&&typeof spo==="object"){state.spOpen={w:spo.w!==false,m:!!spo.m};}}catch(x){}
var svg=document.getElementById("svg"),wrap=document.getElementById("boardWrap");
var lg=document.getElementById("lgm"); if(lg)lg.setAttribute("d",moonLit(7,7,5,.28));

function addDays(dt,n){return new Date(dt.getFullYear(),dt.getMonth(),dt.getDate()+n);}
function loadRange(){
  var a=state.anchor,list=[],i;
  if(state.view==="month"||state.view==="year"){/* day view loads its whole week, so the week strip and the day share one list */
    var n=new Date(a.getFullYear(),a.getMonth()+1,0).getDate();
    for(i=1;i<=n;i++)list.push(new Date(a.getFullYear(),a.getMonth(),i));
  }else{
    var st=addDays(a,-a.getDay());
    for(i=0;i<7;i++)list.push(addDays(st,i));
  }
  days=list.map(function(dt){
    var y=dt.getFullYear(),m=dt.getMonth(),d=dt.getDate(),key=dateKey(dt),bs=dayBase(dt),hrs=effective(dt,bs);
    return {d:d,date:dt,base:bs,edited:!!store.plans[key]||ownEvents(key).length>0,hours:hrs,f:hrs.map(function(x){return x.f;}),sun:sunOf(y,m,d),moon:moonOf(y,m,d)};
  });
  prevF=flowsOf(addDays(list[0],-1));nextF=flowsOf(addDays(list[list.length-1],1));
  state.sel=a.getDate()-list[0].getDate()+1;
  if(state.view==="week"||state.view==="day"||state.sel<1)state.sel=days.findIndex(function(x){return x.date.getTime()===a.getTime();})+1;
  setTitle();
}
/* the headline stays on one line: it shrinks only when its row is too narrow */
function fitTitle(){var h=$("title");if(!h)return;var keep=h.innerHTML;h.style.fontSize="";
  /* one size for every view: fit the longest headline there can be, then show the real one at that size */
  h.innerHTML='<b class="t-m">September</b>';var fs=parseFloat(getComputedStyle(h).fontSize),n=0;
  while(h.scrollWidth>h.clientWidth+1&&fs>16&&n<30){fs-=1;h.style.fontSize=fs+"px";n++;}
  if(n){fs-=1;h.style.fontSize=fs+"px";}/* a little room for wider week labels */
  h.innerHTML=keep;}
/* the title is sized against its own letters, so size it again once they arrive */
if(document.fonts&&document.fonts.load)document.fonts.load('40px "Glasspiece Display"').then(function(){fitTitle();},function(){});
function setTitle(){
  var a=state.anchor,list=days.map(function(x){return x.date;}),f=list[0],l=list[list.length-1],t,unit,cr=[];
  var wk=weekOf(a),wl=MON[wk[0].getMonth()].slice(0,3)+" "+wk[0].getDate()+" – "+(wk[0].getMonth()!==wk[6].getMonth()?MON[wk[6].getMonth()].slice(0,3)+" ":"")+wk[6].getDate();
  if(state.tab==="reflect"){t=a.getFullYear()+" <span>Reflection</span>";unit="year";}
  else if(state.tab==="sky"){t="Sky <span>"+DOW[a.getDay()].slice(0,3)+" "+MON[a.getMonth()].slice(0,3)+" "+a.getDate()+"</span>";unit="day";}
  else if(state.view==="day"){t=DOW[a.getDay()].slice(0,3)+", "+MON[a.getMonth()].slice(0,3)+" "+a.getDate()+" <span>"+a.getFullYear()+"</span>";unit="day";cr=[["year",a.getFullYear()],["month",MON[a.getMonth()]],["week",wl]];}
  else if(state.view==="week"){t=wl+" <span>"+wk[6].getFullYear()+"</span>";unit="week";cr=[["year",a.getFullYear()],["month",MON[a.getMonth()]]];}
  else if(state.view==="month"){t=MON[a.getMonth()]+" <span>"+a.getFullYear()+"</span>";unit="month";cr=[["year",a.getFullYear()]];}
  else{t=String(a.getFullYear());unit="year";}
  if(state.tab==="glass"&&state.view!=="year"){var Y=a.getFullYear(),top=MON[a.getMonth()],sub=String(Y);
    if(state.view==="day")sub=DOW[a.getDay()]+" "+a.getDate()+" · "+Y;
    if(state.view==="week"){var x=wk[0],y=wk[6],two=x.getMonth()!==y.getMonth();top=two?MON[x.getMonth()].slice(0,3)+" – "+MON[y.getMonth()].slice(0,3):MON[x.getMonth()];
      sub=x.getDate()+" – "+y.getDate()+" · "+(x.getFullYear()!==y.getFullYear()?x.getFullYear()+"–"+String(y.getFullYear()).slice(2):y.getFullYear());}
    t='<b class="t-m">'+top+'</b> <span class="t-s">'+sub+'</span>';}
  else if(state.view==="year"&&state.tab==="glass")t='<b class="t-m">'+t+'</b>';
  document.getElementById("title").innerHTML=t;fitTitle();
  document.querySelectorAll(".lvseg [data-lv]").forEach(function(b){b.setAttribute("aria-pressed",String(state.tab==="glass"&&b.dataset.lv===state.view));});
  if(false)$("crumbs").innerHTML=cr.map(function(c,i){return (i?'<i aria-hidden="true">›</i>':'')+'<button type="button" data-lv="'+c[0]+'" aria-label="Zoom out to '+(c[0]==="week"?"the week of "+c[1]:c[1])+'">'+esc(String(c[1]))+'</button>';}).join("");
  document.getElementById("prev").setAttribute("aria-label","Previous "+unit);
  document.getElementById("next").setAttribute("aria-label","Next "+unit);
}
function sameDay(a,b){return a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();}
function isToday(i){var dd=days[i-1];return !!dd&&sameDay(dd.date,tnow());}

/* ---------- board drawing ---------- */
function drawBoard(){drawBoard0();renderSpans();}
function drawBoard0(){
  document.body.classList.toggle("yv",state.view==="year");
  document.body.classList.toggle("dv",state.view==="day");
  if(state.view==="year"){renderYear();return;}
  if(state.view==="day"){drawDay();return;}
  var W=Math.floor(wrap.clientWidth);if(W<200)return;
  var n=days.length,k0=clamp(W/390,.85,1.35),G=Math.round(38*k0),R=4,top=30,bot=Math.round(56*k0);
  var vh=window.innerHeight||800,H=Math.round(Math.min(W*1.12,Math.max(360,vh-200)));H=Math.max(H,300)+26;
  var slatH=H-top-bot,pitch=(W-G-R)/n,sw=pitch*.8;
  geo={W:W,H:H,G:G,top:top,slatH:slatH,pitch:pitch,sw:sw,n:n,k:k0};
  var o='<defs>'+
    ''+glassDefs()+'';
  var i,k;
  for(i=0;i<n;i++){
    var x0=G+i*pitch+(pitch-sw)/2;
    o+='<clipPath id="c'+i+'"><rect x="'+x0.toFixed(2)+'" y="'+top+'" width="'+sw.toFixed(2)+'" height="'+slatH+'" rx="'+(sw/2).toFixed(2)+'"/></clipPath>';
  }
  o+='</defs>';
  var dn=pitch>=30?["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]:["S","M","T","W","T","F","S"];
  for(i=0;i<n;i++){
    var dd=days[i],x=G+i*pitch+(pitch-sw)/2,cx=x+sw/2;
    var ink=inkShape(dayCurve(dd.date,state.view),x,sw,top,slatH,sideOf(i,n),2);
    var yr=top+dd.sun.rise/24*slatH,ys=top+dd.sun.set/24*slatH;
    var xs=x.toFixed(2),ws=sw.toFixed(2),rx=(sw/2).toFixed(2);
    o+='<g class="slat" data-i="'+i+'">';
    
    o+=shdw(xs,top,ws,slatH,rx,4,3,.035)+'<g><rect x="'+xs+'" y="'+top+'" width="'+ws+'" height="'+slatH+'" rx="'+rx+'" fill="#fff" fill-opacity=".8"/><rect x="'+xs+'" y="'+top+'" width="'+ws+'" height="'+slatH+'" rx="'+rx+'" fill="url(#glass)"/></g>';
    o+='<g clip-path="url(#c'+i+')">';
    nightBands(dd.sun).forEach(function(nb){o+='<rect x="'+xs+'" y="'+(top+nb[0]/24*slatH).toFixed(1)+'" width="'+ws+'" height="'+((nb[1]-nb[0])/24*slatH).toFixed(1)+'" style="fill:rgb(var(--edge,108,124,160))" opacity=".11"/>';});
    if(ink)o+='<path class="ink" d="'+ink+'" fill="#141211"/>';
    o+='<rect x="'+xs+'" y="'+top+'" width="'+ws+'" height="'+slatH+'" fill="url(#gloss)"/>';
    o+='</g>';
    o+='<rect x="'+xs+'" y="'+top+'" width="'+ws+'" height="'+slatH+'" rx="'+rx+'" fill="none" stroke="url(#rim)" stroke-width="1.3"/>';
    /* moon phase inset */
    var rm=Math.min(10,Math.max(2.4,sw*.34)),cym=top+sw/2+2;
    o+='<circle cx="'+cx.toFixed(2)+'" cy="'+cym.toFixed(2)+'" r="'+rm.toFixed(2)+'" fill="#191a21" stroke="#fff" stroke-width=".7"/>';
    o+='<path d="'+moonLit(+cx.toFixed(2),+cym.toFixed(2),+rm.toFixed(2),dd.moon.p)+'" fill="#fff"/>';
    /* sunrise and sunset insets */
    var rs=Math.min(7,Math.max(1.9,sw*.25));
    if(!dd.sun.polar){o+='<circle cx="'+cx.toFixed(2)+'" cy="'+yr.toFixed(1)+'" r="'+rs.toFixed(2)+'" fill="#fbfbfe" stroke="#141211" stroke-width=".8"/>';
    o+='<circle cx="'+cx.toFixed(2)+'" cy="'+ys.toFixed(1)+'" r="'+rs.toFixed(2)+'" fill="#141211" stroke="#e8e9f0" stroke-width=".9"/>';}
    o+='</g>';
    /* weekday initial and today dot */
    var wd=dd.date.getDay();
    o+='<text x="'+cx.toFixed(1)+'" y="'+(top+slatH+17*k0)+'" text-anchor="middle" class="svgt" font-size="'+(pitch<30?10.5:Math.max(11,10*k0)).toFixed(1)+'" font-weight="'+((wd===0||wd===6)?700:600)+'" fill="'+((wd===0||wd===6)?"#141211":"#44465a")+'">'+(pitch<30?"":dn[wd])+'</text>'+(pitch<30&&wd===1?'<rect x="'+(cx-.5).toFixed(1)+'" y="'+(top+slatH+7*k0).toFixed(1)+'" width="1" height="5" fill="#44465a" opacity=".5"/>':'');
    if(isToday(i+1))o+='<circle cx="'+cx.toFixed(1)+'" cy="'+(top+slatH+6*k0)+'" r="'+(1.9*k0).toFixed(1)+'" fill="#141211"/>';
  }
  o+='<g id="ov"></g>';
  svg.setAttribute("viewBox","0 0 "+W+" "+H);svg.setAttribute("height",H);svg.innerHTML=o;
  drawOverlay();
}

/* ---------- v4 day view: the week as small slats on top, then the chosen day as one wide glass spine beside a timeline. Spine and timeline share one true time axis, midnight to midnight. ---------- */
var dayQ=0;function queueDay(){if(dayQ)return;dayQ=requestAnimationFrame(function(){dayQ=0;if(state.view==="day")drawBoard();});}
function evCols(evs){
  /* side-by-side columns for events that overlap in time */
  var list=evs.slice().sort(function(a,b){return a.s-b.s||b.e-a.e;}),cols=[],grp=[],gEnd=-1,out=[];
  function flush(){grp.forEach(function(x){x.n=cols.length;});cols=[];grp=[];}
  list.forEach(function(ev){
    if(ev.s>=gEnd&&grp.length)flush();
    var c=0;while(cols[c]!=null&&cols[c]>ev.s)c++;cols[c]=ev.e;var it={ev:ev,c:c,n:1};grp.push(it);out.push(it);gEnd=Math.max(gEnd,ev.e);
  });
  flush();return out;
}
function drawDay(){
  var W=Math.floor(wrap.clientWidth);if(W<200)return;
  var dd=days[state.sel-1],k0=clamp(W/390,.85,1.35),G=Math.round(38*k0),vh=window.innerHeight||800;
  var stTop=20,stH=Math.round(58*k0),stPitch=(W-G-4)/7,stSw=Math.min(26,stPitch*.42);
  var sH=state.dayFull?0:dayStart(dd),top=stTop+stH+Math.round(44*k0),hp=clamp(Math.round((vh-200)/18),26,40),fullH=hp*24,slatH=hp*(24-sH),vTop=top-sH*hp,H=top+slatH+14;
  var sw=Math.round(clamp(W*.22,58,118)),sx=G,tx0=G+sw+12,tx1=W-4;
  geo={day:true,W:W,H:H,G:G,top:top,slatH:slatH,pitch:sw,sw:sw,n:7,k:k0,sx:sx,tx0:tx0,tx1:tx1,stTop:stTop,stH:stH,stPitch:stPitch,stSw:stSw,vTop:vTop,fullH:fullH,sH:sH};
  var nt=$("nightTog");if(nt){nt.hidden=!state.dayFull&&sH===0;nt.textContent=state.dayFull?"Hide the early hours":"Showing "+fmtHour(sH)+" – midnight · Show 12 AM – "+fmtHour(sH);nt.setAttribute("aria-pressed",String(!!state.dayFull));}
  var o='<defs>'+glassDefs()+''+
    '<clipPath id="cspine"><rect x="'+sx+'" y="'+top+'" width="'+sw+'" height="'+slatH+'" rx="'+(sw/2)+'"/></clipPath><clipPath id="ctl"><rect x="'+(tx0-2)+'" y="'+(top-1)+'" width="'+(tx1-tx0+4)+'" height="'+(slatH+2)+'"/></clipPath></defs>';
  /* the week strip: the same glass, small */
  var i,dn=["S","M","T","W","T","F","S"];
  for(i=0;i<7;i++){
    var wd=days[i],wx=G+i*stPitch+(stPitch-stSw)/2;
    o+='<g class="ws-slat" data-i="'+i+'"><rect x="'+wx.toFixed(1)+'" y="'+stTop+'" width="'+stSw.toFixed(1)+'" height="'+stH+'" rx="'+(stSw/2).toFixed(1)+'" fill="url(#glass)" stroke="url(#rim)" stroke-width="1.2"/>';
    var wi=inkShape(dayCurve(wd.date,"week"),wx,stSw,stTop,stH,sideOf(i,7),1);if(wi)o+='<path class="ink" d="'+wi+'" fill="#141211"/>';o+='</g>';
    o+='<text x="'+(wx+stSw/2).toFixed(1)+'" y="'+(stTop+stH+20*k0).toFixed(1)+'" text-anchor="middle" class="svgt" font-size="'+Math.max(11,10*k0).toFixed(1)+'" fill="#44465a" font-weight="'+(i===state.sel-1?700:400)+'">'+dn[i]+' '+wd.d+'</text>';
  }
  /* night on the timeline and the spine */
  var yOf=function(h){return vTop+h/24*fullH;};
  o+='<g clip-path="url(#ctl)">';
  var hpx=fullH/24;
  for(var h=sH;h<=24;h++){var gy=Math.round(yOf(h))-.5;
    o+='<line class="slot" x1="'+tx0+'" x2="'+tx1+'" y1="'+gy+'" y2="'+gy+'" style="stroke:rgb(var(--edge,108,124,160))" stroke-opacity=".24"/><line x1="'+tx0+'" x2="'+tx1+'" y1="'+(gy+1.2)+'" y2="'+(gy+1.2)+'" stroke="#fff" stroke-width="1.4"/>';}
  o+='</g><g class="spine">';
  o+=shdw(sx,top,sw,slatH,sw/2,4,3,.035)+'<g><rect x="'+sx+'" y="'+top+'" width="'+sw+'" height="'+slatH+'" rx="'+(sw/2)+'" fill="#fff" fill-opacity=".8"/><rect x="'+sx+'" y="'+top+'" width="'+sw+'" height="'+slatH+'" rx="'+(sw/2)+'" fill="url(#glass)"/></g><g clip-path="url(#cspine)">';
  nightBands(dd.sun).forEach(function(nb){o+='<rect x="'+sx+'" y="'+yOf(nb[0]).toFixed(1)+'" width="'+sw+'" height="'+((nb[1]-nb[0])/24*fullH).toFixed(1)+'" style="fill:rgb(var(--edge,108,124,160))" opacity=".11"/>';});
  var si=inkShape(dayCurve(dd.date,"day"),sx,sw,vTop,fullH,0,3,{top:top,h:slatH});if(si)o+='<path class="ink" d="'+si+'" fill="#141211"/>';o+='<rect x="'+sx+'" y="'+top+'" width="'+sw+'" height="'+slatH+'" fill="url(#gloss)"/></g>';
  o+='<rect x="'+sx+'" y="'+top+'" width="'+sw+'" height="'+slatH+'" rx="'+(sw/2)+'" fill="none" stroke="url(#rim)" stroke-width="1.3"/>';
  var cx=sx+sw/2,rm=Math.min(14,sw*.2),cym=top+sw/2+4,clear=function(hr){return dd.sun.polar||hr<sH||Math.abs(yOf(hr)-cym)>rm+12;};
  if(clear(dd.sun.rise)&&clear(dd.sun.set))o+='<circle cx="'+cx+'" cy="'+cym+'" r="'+rm+'" fill="#191a21" stroke="#fff" stroke-width=".8"/><path d="'+moonLit(cx,cym,rm,dd.moon.p)+'" fill="#fff"/>';
  if(!dd.sun.polar){if(dd.sun.rise>=sH)o+='<circle cx="'+cx+'" cy="'+yOf(dd.sun.rise).toFixed(1)+'" r="7" fill="#fbfbfe" stroke="#141211" stroke-width="1"/>';if(dd.sun.set>=sH)o+='<circle cx="'+cx+'" cy="'+yOf(dd.sun.set).toFixed(1)+'" r="7" fill="#141211" stroke="#e8e9f0" stroke-width="1"/>';}
  o+='</g>';
  /* plan runs (light) and timed events (solid) on the timeline */
  o+='<g clip-path="url(#ctl)">';
  var sugg=isSuggested(dd.date),nowM=(function(){var t=tnow();return sameDay(t,dd.date)?t.getHours()*60+t.getMinutes():(dd.date<t?1441:-1);})();
  var hrs=dd.hours,tw=tx1-tx0,lab=function(t,w){var n=Math.max(3,Math.floor(w/7));return t.length>n?t.slice(0,n-1)+"…":t;};
  (state.props||[]).filter(function(p){return p.date===dateKey(dd.date);}).forEach(function(p){var py=yOf(p.s/60)+1,ph=(p.e-p.s)/60/24*fullH-2;
    o+='<g class="tl-sug prop" data-s="'+p.s+'" data-e="'+p.e+'" data-k="'+esc(p.k)+'" data-l="'+esc(p.label)+'" data-p="'+p.id+'" role="button" aria-label="Suggested session: '+esc(p.label)+', '+fmtRange(p.s,p.e)+'. Double-tap to keep it."><rect x="'+(tx0+1)+'" y="'+py.toFixed(1)+'" width="'+(tw-2)+'" height="'+ph.toFixed(1)+'" rx="8" fill="#e5efe7" fill-opacity=".8" stroke="#2f7a55" stroke-width="1.4" stroke-dasharray="5 4"/><text x="'+(tx0+10)+'" y="'+(py+Math.min(ph/2+4,17)).toFixed(1)+'" class="svgt" font-size="13" font-weight="700" fill="#2f5c44" pointer-events="none">'+esc(lab(p.label+" · suggested for your goal",tw-20))+'</text></g>';});
  var rh=sugg?buildDay(dd.date):hrs;
  for(h=0;h<24;){
    var e=rh[h],k=e.ev?e.bk:e.k,l=e.ev?e.blabel:e.label,h2=h+1;
    while(h2<24&&(rh[h2].ev?rh[h2].bk:rh[h2].k)===k&&(rh[h2].ev?rh[h2].blabel:rh[h2].label)===l)h2++;
    if(k!=="open"&&k!=="sleep"&&sugg&&!e.ev){var py=yOf(h)+1,ph=(h2-h)/24*fullH-2;
      o+='<g class="tl-sug" data-s="'+h*60+'" data-e="'+h2*60+'" data-k="'+esc(k)+'" data-l="'+esc(l||nameOf(k))+'" role="button" aria-label="Suggested: '+esc(l||nameOf(k))+', '+fmtRange(h*60,h2*60)+'. Double-tap to add it."><rect x="'+(tx0+3)+'" y="'+(py+2).toFixed(1)+'" width="'+(tw-6)+'" height="'+(ph-4).toFixed(1)+'" rx="7" fill="#fff" fill-opacity=".35" stroke="#141211" stroke-opacity=".35" stroke-dasharray="4 4"/>';
      if(ph>=16)o+='<text x="'+(tx0+10)+'" y="'+(py+Math.min(ph/2+4,17)).toFixed(1)+'" class="svgt" font-size="12" fill="#62657a" pointer-events="none">'+esc(lab((l||nameOf(k))+" · suggested",tw-20))+'</text>';
      o+='</g>';}
    h=h2;
  }
  var ow=openWindow(hrs);
  if(ow&&!sugg)o+='<rect x="'+(tx0+1)+'" y="'+(yOf(ow[0])+1).toFixed(1)+'" width="'+(tw-2)+'" height="'+((ow[1]-ow[0]+1)/24*fullH-2).toFixed(1)+'" rx="8" fill="none" stroke="#2f7a55" stroke-width="1.6" stroke-dasharray="5 4"/><text x="'+(tx1-8)+'" y="'+(yOf(ow[0])+15).toFixed(1)+'" text-anchor="end" class="svgt" font-size="12" font-weight="700" fill="#2f7a55">Open '+fmtHour(ow[0]).replace(" ","")+'–'+fmtHour(ow[1]+1).replace(" ","")+'</text>';
  evCols(eventsOn(dateKey(dd.date))).forEach(function(it){
    var ev=it.ev,cw=tw/it.n-4,x=tx0+it.c*(tw/it.n)+2,y0=yOf(ev.s/60)+2,hh=Math.max(18,(ev.e-ev.s)/60/24*fullH-6),st=ev.st||0;
    o+='<g class="tl-ev" data-id="'+esc(ev.id)+'" role="button" aria-label="'+esc(ev.label)+', '+fmtRange(ev.s,ev.e)+'. Double-tap to edit."><rect x="'+(x+1).toFixed(1)+'" y="'+(y0+1).toFixed(1)+'" width="'+(cw-2).toFixed(1)+'" height="'+hh.toFixed(1)+'" rx="8" fill="'+(st===2?"#e6e7ee":"#141211")+'" stroke="#141211" stroke-width="1.2"'+(st===2?' stroke-dasharray="4 3"':'')+'/>';
    var tc=st===2?"#44465a":"#fff",txt=ev.label,ended=ev.e<=nowM,room=ended&&cw>=64?26:0;
    o+='<text x="'+(x+9).toFixed(1)+'" y="'+(y0+Math.min(hh/2+5,16)).toFixed(1)+'" class="svgt" font-size="13" font-weight="700" fill="'+tc+'" pointer-events="none"'+(st===2?' text-decoration="line-through"':'')+'>'+esc(lab(txt,cw-18-room))+'</text>';
    if(hh>=32)o+='<text x="'+(x+9).toFixed(1)+'" y="'+(y0+31).toFixed(1)+'" class="svgt" font-size="12" fill="'+tc+'" opacity=".85" pointer-events="none">'+esc(lab(fmtRange(ev.s,ev.e),cw-18-room))+'</text>';
    if(hh>=48)o+='<rect x="'+(x+cw/2-11).toFixed(1)+'" y="'+(y0+4).toFixed(1)+'" width="22" height="3" rx="1.5" fill="'+tc+'" opacity=".45" pointer-events="none"/><rect x="'+(x+cw/2-11).toFixed(1)+'" y="'+(y0+hh-5).toFixed(1)+'" width="22" height="3" rx="1.5" fill="'+tc+'" opacity=".45" pointer-events="none"/>';
    o+='</g>';
    if(room){var ccx=x+cw-15,ccy=y0+Math.min(hh/2+1,14);
      o+='<g class="tl-chk" data-id="'+esc(ev.id)+'" role="button" aria-label="'+esc(ev.label)+': '+(st===1?"done":st===2?"skipped":"did it happen? Tap to mark done")+'"><circle cx="'+ccx.toFixed(1)+'" cy="'+ccy.toFixed(1)+'" r="13" fill="transparent"/><circle cx="'+ccx.toFixed(1)+'" cy="'+ccy.toFixed(1)+'" r="8" fill="'+(st===1?"#fff":"none")+'" stroke="'+(st===2?"#44465a":"#fff")+'" stroke-width="1.5"'+(st===0?' stroke-dasharray="2.5 2"':'')+'/>'+
        (st===1?'<path d="M'+(ccx-3.6).toFixed(1)+' '+ccy.toFixed(1)+'l2.4 2.5l4.8-5" fill="none" stroke="#141211" stroke-width="1.7" stroke-linecap="round"/>':st===2?'<path d="M'+(ccx-4.5).toFixed(1)+' '+(ccy+4.5).toFixed(1)+'l9-9" stroke="#44465a" stroke-width="1.5"/>':'')+'</g>';}
  });
  o+='</g><g id="ov"></g>';
  svg.setAttribute("viewBox","0 0 "+W+" "+H);svg.setAttribute("height",H);svg.innerHTML=o;
  svg.setAttribute("aria-label","Day of "+dateLabel(dd)+": a glass column beside a timeline. Left and right arrows change day, up and down arrows change hour.");
  drawOverlay();
}
/* first hour the day view shows: 6 AM, or earlier when the plan or an event starts earlier */
function dayStart(dd){var s=6;dd.hours.forEach(function(e,h){if(h<s&&(e.ev||(e.k!=="sleep"&&e.k!=="open")))s=h;});eventsOn(dateKey(dd.date)).forEach(function(ev){if(ev.st!==2)s=Math.min(s,Math.floor(ev.s/60));});if(sameDay(dd.date,tnow()))s=Math.min(s,tnow().getHours());return clamp(s,0,6);}
/* the lifted block as an instrument: rules at the snapped start and end, a 15 minute ruler beside the glass, and two readouts that say where it will land and how far it has moved */
function durTxt(m){var h=Math.floor(m/60),mi=m%60;return h?h+"h"+(mi?" "+mi+"m":""):mi+"m";}
function dragGauge(g,b,yOf){
  var G="#2f7a55",sy=yOf(b.s/60),ey=yOf(b.e/60),x1=g.tx1,tg=g.tx0,o="",m,lo=Math.max(0,b.s-90),hi=Math.min(1440,b.e+90),yMax=g.top+g.slatH;
  for(m=Math.ceil(lo/15)*15;m<=hi;m+=15){var ty=yOf(m/60),on=m===b.s||m===b.e,ln=on?10:m%60===0?9:m%30===0?6:3.5;
    o+='<line x1="'+(tg-2-ln).toFixed(1)+'" x2="'+(tg-2)+'" y1="'+ty.toFixed(1)+'" y2="'+ty.toFixed(1)+'" stroke="'+G+'" stroke-width="'+(on?2.2:1)+'" stroke-opacity="'+(on?1:.5)+'" stroke-linecap="round"/>';}
  [sy,ey].forEach(function(y){o+='<line x1="'+(g.sx-4)+'" x2="'+x1+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="'+G+'" stroke-width="1" stroke-opacity=".85" stroke-dasharray="3 3"/>';});
  function dtx(d){var a=Math.abs(d),h=Math.floor(a/60),mi=a%60;return (d>0?"+":"\u2212")+(h?h+"h"+(mi?(mi<10?"0":"")+mi:""):mi+"m");}
  /* the readouts sit on the glass column, on the left: a thumb holding the pill on the right never covers them */
  function chip(y,lab,t,d,hot){var w=Math.max(76,g.sw-6),h=30,x=g.sx+(g.sw-w)/2,tt=fmtMin(t,true).split(" "),dt=d?dtx(d):"",ink=hot?"#fff":"#9fd7b8";
    return '<g><rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+w+'" height="'+h+'" rx="11" fill="'+(hot?G:"#141211")+'" fill-opacity=".95" stroke="'+(hot?"#fff":G)+'" stroke-opacity="'+(hot?.85:1)+'" stroke-width="1.3"/>'+
      '<text x="'+(x+9).toFixed(1)+'" y="'+(y+11.5).toFixed(1)+'" class="svgt" font-size="7.5" font-weight="700" letter-spacing=".14em" fill="'+ink+'" fill-opacity="'+(hot?.85:1)+'">'+lab+'</text>'+
      (dt?'<text x="'+(x+w-8).toFixed(1)+'" y="'+(y+11.5).toFixed(1)+'" text-anchor="end" class="svgt" font-size="9" font-weight="700" fill="'+ink+'" style="font-variant-numeric:tabular-nums">'+dt+'</text>':'')+
      '<text x="'+(x+9).toFixed(1)+'" y="'+(y+25).toFixed(1)+'" class="svgt" font-size="13" font-weight="700" fill="#fff" style="font-variant-numeric:tabular-nums">'+tt[0]+'<tspan font-size="9" dx="2" fill="'+ink+'">'+tt[1]+'</tspan></text></g>';}
  var cs=sy-33,ce=ey+3;if(cs<g.top-4)cs=sy+3;if(ce+30>yMax+4)ce=ey-33;
  o+='<g pointer-events="none">'+chip(cs,"START",b.s,b.mode==="bot"?0:b.s-b.s0,b.mode==="top")+chip(ce,"END",b.e,b.mode==="top"?0:b.e-b.e0,b.mode==="bot")+'</g>';
  return o;}
function drawOverlayDay(){
  var ov=$("ov"),g=geo,o="",K=g.k,hv=state.hover,yOf=function(h){return g.vTop+h/24*g.fullH;},i;
  var ws=g.G+(state.sel-1)*g.stPitch+(g.stPitch-g.stSw)/2;
  o+=haloSVG(ws,g.stTop,g.stSw,g.stH,1);
  for(i=1;i<=7;i++)if(isToday(i)){var xt=g.G+(i-1)*g.stPitch+g.stPitch/2;o+='<circle cx="'+xt.toFixed(1)+'" cy="'+(g.stTop+g.stH+28*K).toFixed(1)+'" r="'+(1.9*K).toFixed(1)+'" fill="#141211"/>';}
  if(hv&&hv.d!==state.sel&&hv.h==null){var xh=g.G+(hv.d-1)*g.stPitch+(g.stPitch-g.stSw)/2;o+='<rect x="'+(xh-2).toFixed(1)+'" y="'+(g.stTop-2)+'" width="'+(g.stSw+4).toFixed(1)+'" height="'+(g.stH+4)+'" rx="'+(g.stSw/2+2).toFixed(1)+'" fill="none" stroke="#141211" stroke-opacity=".4"/>';}
  if(bd&&bd.active){
    if(bd.to!=null){var tx=g.G+bd.to*g.stPitch+(g.stPitch-g.stSw)/2;o+='<rect x="'+(tx-3).toFixed(1)+'" y="'+(g.stTop-3)+'" width="'+(g.stSw+6).toFixed(1)+'" height="'+(g.stH+6)+'" rx="'+(g.stSw/2+3).toFixed(1)+'" fill="none" stroke="#2f7a55" stroke-width="2.4"/><text x="'+(tx+g.stSw/2).toFixed(1)+'" y="'+(g.stTop+g.stH+44*K).toFixed(1)+'" text-anchor="middle" class="svgt" font-size="13" font-weight="700" fill="#2f5c44">Move here</text>';}
    else{var rs=bd.rs!=null?bd.rs:bd.s,re=bd.re!=null?bd.re:bd.e,gy0=yOf(rs/60),gh=Math.max(18,(re-rs)/60/24*g.fullH),sy=yOf(bd.s/60);
      var tl=Math.max(3,Math.floor((g.tx1-g.tx0-96)/7)),lt=bd.label.length>tl?bd.label.slice(0,tl-1)+"…":bd.label;
      o+=dragGauge(g,bd,yOf);
      o+='<g pointer-events="none"><rect x="'+(g.tx0+1)+'" y="'+(gy0+1).toFixed(1)+'" width="'+(g.tx1-g.tx0-2)+'" height="'+(gh-2).toFixed(1)+'" rx="8" fill="#141211" fill-opacity=".86" stroke="#2f7a55" stroke-width="2"/><text x="'+(g.tx0+10)+'" y="'+(gy0+Math.min(gh/2+5,17)).toFixed(1)+'" class="svgt" font-size="13" font-weight="700" fill="#fff">'+esc(lt)+'</text><text x="'+(g.tx1-10)+'" y="'+(gy0+Math.min(gh/2+5,17)).toFixed(1)+'" text-anchor="end" class="svgt" font-size="12" font-weight="700" fill="#9fd7b8" style="font-variant-numeric:tabular-nums">'+durTxt(bd.e-bd.s)+'</text></g>';}
  }
  var ob=state.blk&&state.blk.mode==="edit"&&state.blk.orig===dateKey(days[state.sel-1].date)?findEv(state.blk.orig,state.blk.id):null;
  var pk=!ob&&state.pick?findEv(dateKey(days[state.sel-1].date),state.pick):(!ob&&state.pickSug&&state.pickSug.date===dateKey(days[state.sel-1].date)?state.pickSug:null);
  if(pk&&!(bd&&bd.active)){var py2=yOf(pk.s/60),ph2=Math.max(18,(pk.e-pk.s)/60/24*g.fullH);o+='<rect x="'+(g.tx0-1)+'" y="'+(py2-1).toFixed(1)+'" width="'+(g.tx1-g.tx0+2)+'" height="'+(ph2+2).toFixed(1)+'" rx="9" fill="none" stroke="#141211" stroke-width="2" stroke-dasharray="4 3" pointer-events="none"/><text x="'+(g.tx1-6)+'" y="'+(py2+ph2+15).toFixed(1)+'" text-anchor="end" class="svgt" font-size="12" font-weight="700" fill="#44465a" pointer-events="none">Tap again to open</text>';}
  if(ob&&!(bd&&bd.active)){var oy=yOf(ob.s/60),oh=Math.max(18,(ob.e-ob.s)/60/24*g.fullH);o+='<rect x="'+(g.tx0-1)+'" y="'+(oy-1).toFixed(1)+'" width="'+(g.tx1-g.tx0+2)+'" height="'+(oh+2).toFixed(1)+'" rx="9" fill="none" stroke="#2f7a55" stroke-width="2.4" pointer-events="none"/>';}
  var dr=state.draft;if(dr&&dr.date===dateKey(days[state.sel-1].date)){var dy0=yOf(dr.s/60),dh=Math.max(18,(dr.e-dr.s)/60/24*g.fullH);
    o+='<g pointer-events="none"'+(draftNew?' class="draftin"':'')+'><rect x="'+(g.tx0+1)+'" y="'+(dy0+1).toFixed(1)+'" width="'+(g.tx1-g.tx0-2)+'" height="'+(dh-2).toFixed(1)+'" rx="8" fill="#fff" fill-opacity=".85" stroke="#141211" stroke-width="1.6" stroke-dasharray="6 4"/><text x="'+(g.tx0+10)+'" y="'+(dy0+Math.min(dh/2+5,17)).toFixed(1)+'" class="svgt" font-size="13" font-weight="700" fill="#141211">New · '+fmtRange(dr.s,dr.e)+'</text></g>';}
  runsOf(selHours()).forEach(function(r){if(r[1]<g.sH)return;var y0=yOf(Math.max(r[0],g.sH)),hh=(r[1]-Math.max(r[0],g.sH)+1)/24*g.fullH;
    o+='<rect x="'+(g.sx-2)+'" y="'+y0.toFixed(1)+'" width="'+(g.tx1-g.sx+2)+'" height="'+hh.toFixed(1)+'" rx="6" fill="#fff" fill-opacity=".32" stroke="#141211" stroke-width="1.4" pointer-events="none"/>';});
  if(state.cur!=null&&state.cur>=g.sH)o+='<rect x="'+(g.sx-2)+'" y="'+yOf(state.cur).toFixed(1)+'" width="'+(g.tx1-g.sx+2)+'" height="'+(g.fullH/24).toFixed(1)+'" fill="none" stroke="#141211" stroke-dasharray="3 2" pointer-events="none"/>';
  if(hv&&hv.h!=null&&hv.d===state.sel){var yf=yOf(hv.h);o+='<rect x="'+(g.sx-1)+'" y="'+yf.toFixed(1)+'" width="'+(g.tx1-g.sx+1)+'" height="'+(g.fullH/24).toFixed(1)+'" fill="none" stroke="#141211" stroke-opacity=".5" pointer-events="none"/>';}
  var tn_=tnow(),nm_=tn_.getHours()*60+tn_.getMinutes(),x2_=eventsOn(dateKey(days[state.sel-1].date)).some(function(ev){return ev.s-6<=nm_&&nm_<ev.e;})?g.tx0:g.tx1;if(isToday(state.sel)&&tn_.getHours()+tn_.getMinutes()/60>=g.sH){var t=tn_,yn=yOf(t.getHours()+t.getMinutes()/60);
    o+='<line x1="'+(g.sx-4)+'" x2="'+x2_+'" y1="'+yn.toFixed(1)+'" y2="'+yn.toFixed(1)+'" stroke="#fff" stroke-width="3.6" stroke-linecap="round" pointer-events="none"/><line x1="'+(g.sx-4)+'" x2="'+x2_+'" y1="'+yn.toFixed(1)+'" y2="'+yn.toFixed(1)+'" stroke="#b4523c" stroke-width="1.6" stroke-linecap="round" pointer-events="none"/><circle cx="'+(g.sx-4)+'" cy="'+yn.toFixed(1)+'" r="3.4" fill="#b4523c"/>';}
  for(var ah=g.sH;ah<=24;ah+=(g.fullH>=700?2:3)){var ay=yOf(ah);
    o+='<text x="'+(g.G-9)+'" y="'+(ay+4).toFixed(1)+'" text-anchor="end" class="svgt" font-size="'+Math.max(11,10*K).toFixed(1)+'" fill="#44465a">'+axisHour(ah)+'</text>';}
  var dkey=dateKey(days[state.sel-1].date);
  if(!(bd&&bd.active)){var top=intsOf("d",dkey),first=true;
    top.forEach(function(it,n){var ev=it.ln&&it.ln.b?findEv(dkey,it.ln.b):null;if(!ev||ev.s/60<g.sH)return;var y=yOf(ev.s/60),h=Math.max(18,(ev.e-ev.s)/60/24*g.fullH);
      if(first&&!intMet(it)){o+=haloSVG(g.tx0+3,y+2,g.tx1-g.tx0-6,Math.max(14,h-4),1).replace(/ rx="[^"]*"/g,' rx="8"');first=false;}
      o+='<g pointer-events="none"><circle cx="'+(g.tx1-13)+'" cy="'+(y+11).toFixed(1)+'" r="8.5" fill="#fff" stroke="#141211" stroke-width="1.2"/><text x="'+(g.tx1-13)+'" y="'+(y+14.6).toFixed(1)+'" text-anchor="middle" font-size="10.5" font-weight="700" fill="#141211">'+(n+1)+'</text></g>';});
    if(tm&&tm.id&&tm.key===dkey){var te=findEv(dkey,tm.id);if(te&&te.s/60>=g.sH){var ty=yOf(te.s/60)+2,th=Math.max(14,(te.e-te.s)/60/24*g.fullH-4),f=1-tmLeft()/tm.total;
      o+='<g pointer-events="none"><rect x="'+(g.tx0-7)+'" y="'+ty.toFixed(1)+'" width="5" height="'+th.toFixed(1)+'" rx="2.5" fill="#141211" fill-opacity=".14"/><rect x="'+(g.tx0-7)+'" y="'+(ty+th*f).toFixed(1)+'" width="5" height="'+(th*(1-f)).toFixed(1)+'" rx="2.5" fill="#141211"/></g>';}}}
  ov.innerHTML=o;updateMoon();
}
/* the zoom: the chosen slat grows out of its place on the coarser board */
function zoomFrom(){
  if(state.view==="year"){var b=document.querySelector('#yearView .ym[data-m="'+(state.ySel!=null?state.ySel:state.anchor.getMonth())+'"]');if(!b)return null;var r=b.getBoundingClientRect(),w=$("yearView").getBoundingClientRect();return {fx:(r.left+r.width/2-w.left)/Math.max(1,w.width),fy:.2,s:.35};}
  var g=geo;if(!g||g.day)return null;var x=g.G+(state.sel-1)*g.pitch+g.pitch/2;return {fx:x/g.W,fy:0,s:Math.max(.12,g.sw/(Math.min(118,g.W*.22)))};
}
function animEl(){return state.view==="year"?$("yearView"):svg;}
function anim(el,cls){if(RM||!el)return;["zin","zout","slideL","slideR"].forEach(function(c){el.classList.remove(c);});void el.getBoundingClientRect();el.classList.add(cls);}
function playZoom(z){if(!z)return;var el=animEl();el.style.transformOrigin=(z.fx*100).toFixed(1)+"% "+((z.fy||0)*100)+"%";el.style.setProperty("--zs",Math.min(.9,z.s).toFixed(3));anim(el,"zin");}
function playOut(){var el=animEl(),g=geo,fx=.5;if(state.view==="year"){var b=document.querySelector('#yearView .ym.hl');if(b){var r=b.getBoundingClientRect(),w=$("yearView").getBoundingClientRect();fx=(r.left+r.width/2-w.left)/Math.max(1,w.width);}}else if(g&&!g.day)fx=(g.G+(state.sel-.5)*g.pitch)/g.W;el.style.transformOrigin=(fx*100).toFixed(1)+"% 0";anim(el,"zout");}
function playSlide(dir){anim(animEl(),dir>0?"slideL":"slideR");}
[svg,$("yearView")].forEach(function(el){el.addEventListener("animationend",function(){["zin","zout","slideL","slideR"].forEach(function(c){el.classList.remove(c);});});});

/* ---------- selection helpers ---------- */
function $(id){return document.getElementById(id);}
function selHours(){var a=[];for(var h=0;h<24;h++)if(state.hs[h])a.push(h);return a;}
function runsOf(a){var r=[],st=null,pv=null;a.forEach(function(h){if(st===null){st=h;pv=h;}else if(h===pv+1){pv=h;}else{r.push([st,pv]);st=h;pv=h;}});if(st!==null)r.push([st,pv]);return r;}
function rangeText(a){return runsOf(a).map(function(x){return fmtHour(x[0])+" – "+fmtHour(x[1]+1);}).join(", ");}
function clearSel(){state.hs={};state.cur=null;}
function nameOf(k,e){return ACTS[k]?ACTS[k].name:((e&&e.label)||"Activity");}
function cloneHours(a){return a.map(function(e){return {k:e.k,label:e.label,f:e.f,s:e.s||0};});}
function activeHours(dd){return dd.hours.filter(function(e){return e.f>=.5;}).length;}
function dateLabel(dd){return DOW[dd.date.getDay()].slice(0,3)+" "+dd.d+" "+MON[dd.date.getMonth()].slice(0,3);}

/* ---------- board overlay ---------- */
function drawOverlay(){
  var ov=$("ov"),g=geo;if(!ov||!g||state.view==="year")return;
  if(g.day){drawOverlayDay();return;}
  if(state.lift!=null&&!svg.querySelector(".slat.up"))liftSlat();
  var n=g.n,o="",i,K=g.k,sel=state.sel,hv=state.hover;
  var xOf=function(d){return g.G+(d-1)*g.pitch+(g.pitch-g.sw)/2;};
  var xs=xOf(sel);/* the only outline on the board is the lifted slat's own, and only after a tap */
  /* now marker */
  for(i=1;i<=n;i++)if(isToday(i)){
    var t=tnow(),yn=g.top+(t.getHours()+t.getMinutes()/60)/24*g.slatH,xn=xOf(i);
    o+='<line x1="'+(xn-1.5).toFixed(1)+'" x2="'+(xn+g.sw+1.5).toFixed(1)+'" y1="'+yn.toFixed(1)+'" y2="'+yn.toFixed(1)+'" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>';
    o+='<line x1="'+(xn-1.5).toFixed(1)+'" x2="'+(xn+g.sw+1.5).toFixed(1)+'" y1="'+yn.toFixed(1)+'" y2="'+yn.toFixed(1)+'" stroke="#141211" stroke-width="1.4" stroke-linecap="round"/>';
  }
  /* selected hours */
  runsOf(selHours()).forEach(function(r){
    var y0=g.top+r[0]/24*g.slatH,hh=(r[1]-r[0]+1)/24*g.slatH;
    o+='<rect x="'+(xs-1).toFixed(1)+'" y="'+y0.toFixed(1)+'" width="'+(g.sw+2).toFixed(1)+'" height="'+hh.toFixed(1)+'" fill="#fff" fill-opacity=".3" stroke="#141211" stroke-width="1.4"/>';
    o+='<rect x="'+xs.toFixed(1)+'" y="'+(y0+1.4).toFixed(1)+'" width="'+g.sw.toFixed(1)+'" height="'+Math.max(0,hh-2.8).toFixed(1)+'" fill="none" stroke="#fff" stroke-width="1"/>';
  });
  if(state.cur!=null){
    var yc=g.top+state.cur/24*g.slatH;
    o+='<rect x="'+(xs-1).toFixed(1)+'" y="'+yc.toFixed(1)+'" width="'+(g.sw+2).toFixed(1)+'" height="'+(g.slatH/24).toFixed(1)+'" fill="none" stroke="#141211" stroke-width="1" stroke-dasharray="3 2"/>';
  }
  var fo=(hv&&hv.h!=null)?{d:hv.d,h:hv.h}:null;
  if(fo){
    var xf=xOf(fo.d),yf=g.top+fo.h/24*g.slatH,hh2=g.slatH/24;
    o+='<rect x="'+(xf-1).toFixed(1)+'" y="'+yf.toFixed(1)+'" width="'+(g.sw+2).toFixed(1)+'" height="'+hh2.toFixed(1)+'" fill="none" stroke="#141211" stroke-width="1.2"/>';
    var ym=yf+hh2/2;
    o+='<rect x="1" y="'+(ym-8*K).toFixed(1)+'" width="'+(g.G-6)+'" height="'+(16*K).toFixed(1)+'" rx="'+(8*K).toFixed(1)+'" fill="#141211"/>';
    o+='<text x="'+(1+(g.G-6)/2)+'" y="'+(ym+3.4*K).toFixed(1)+'" text-anchor="middle" class="svgt" font-size="'+Math.max(11,10*K).toFixed(1)+'" font-weight="600" fill="#fff">'+axisHour(fo.h)+'</text>';
  }
  for(var ah=0;ah<=24;ah+=3){
    var ay=g.top+ah/24*g.slatH;
    o+='<line x1="'+(g.G-8)+'" x2="'+(g.G-3)+'" y1="'+ay.toFixed(1)+'" y2="'+ay.toFixed(1)+'" stroke="#54566a" stroke-width="1" opacity=".55"/>';
    if(fo&&Math.abs(ah-(fo.h+.5))<1.8)continue;
    o+='<text x="'+(g.G-9)+'" y="'+(ay+4).toFixed(1)+'" text-anchor="end" class="svgt" font-size="'+Math.max(11,10*K).toFixed(1)+'" fill="#44465a">'+axisHour(ah)+'</text>';
  }
  var wide=g.pitch>=17*K,yl=g.top+g.slatH+33*K;
  var order=[],taken=[],rank=function(d){return d===sel?0:isToday(d)?1:days[d-1].d===1?2:days[d-1].d%5===0?3:4;};
  for(i=1;i<=n;i++)order.push(i);
  order.sort(function(p,q){return rank(p)-rank(q)||p-q;});
  for(var oi=0;oi<order.length;oi++){i=order[oi];
    var dn_=days[i-1].d,cx=xOf(i)+g.sw/2,td=isToday(i),show=wide||i===sel||td||dn_===1||dn_%5===0;
    if(!show)continue;
    var fs=i===sel?Math.max(12,10.5*K):Math.max(11,10*K),hw=i===sel?Math.max(18*K,(String(dn_).length*7+8)*K)/2:String(dn_).length*fs*(td?.34:.31);
    if(taken.some(function(t){return Math.abs(cx-t[0])<hw+t[1]+2.5;}))continue;
    taken.push([cx,hw]);
    if(i===sel){
      var pw=Math.max(18*K,(String(dn_).length*7+8)*K);
      o+='<rect x="'+(cx-pw/2).toFixed(1)+'" y="'+(yl-11.5*K).toFixed(1)+'" width="'+pw.toFixed(1)+'" height="'+(16*K).toFixed(1)+'" rx="'+(8*K).toFixed(1)+'" fill="#141211"/>';
      o+='<text x="'+cx.toFixed(1)+'" y="'+(yl).toFixed(1)+'" text-anchor="middle" class="svgt" font-size="'+Math.max(12,10.5*K).toFixed(1)+'" font-weight="700" fill="#fff">'+dn_+'</text>';
    }else{
      o+='<text x="'+cx.toFixed(1)+'" y="'+yl+'" text-anchor="middle" class="svgt" font-size="'+Math.max(11,10*K).toFixed(1)+'" fill="'+(td?"#141211":"#44465a")+'" font-weight="'+(td?700:400)+'">'+dn_+'</text>';
    }
  }
  if(state.q){for(i=1;i<=n;i++){if(!dayMatches(days[i-1])){var xq=xOf(i);o+='<rect x="'+(xq-1.5).toFixed(1)+'" y="'+(g.top-1.5)+'" width="'+(g.sw+3).toFixed(1)+'" height="'+(g.slatH+3)+'" rx="'+(g.sw/2+1.5).toFixed(1)+'" style="fill:var(--paper)" fill-opacity=".8" pointer-events="none"/>';}}}
  if(state.dropD){var xd=xOf(state.dropD);o+='<rect x="'+(xd-3).toFixed(1)+'" y="'+(g.top-3)+'" width="'+(g.sw+6).toFixed(1)+'" height="'+(g.slatH+6)+'" rx="'+(g.sw/2+3).toFixed(1)+'" fill="none" stroke="#2f7a55" stroke-width="3" stroke-dasharray="6 4"/>';}
  ov.innerHTML=o;
  updateMoon();
}

/* ---------- readout ---------- */
function updateReadout(){
  var el=$("readout"),hv=state.hover,d=hv?hv.d:state.sel,dd=days[d-1];if(!dd)return;
  var s="<b>"+dateLabel(dd)+"</b>";
  if(hv&&hv.h!=null){var e=dd.hours[hv.h];s+=" <em>·</em> "+fmtHour(hv.h)+" <em>·</em> "+(e.ev?esc(e.label):nameOf(e.k,e));}
  else if(!hv&&selHours().length){var a=selHours();s+=" <em>·</em> "+a.length+(a.length===1?" hour":" hours")+" selected <em>·</em> "+rangeText(a);}
  else if(state.view==="day"){
    var evl=eventsOn(dateKey(dd.date)).filter(function(x){return x.st!==2;}).sort(function(a,b){return a.s-b.s;});
    if(isToday(d)){var tn=tnow(),nm=tn.getHours()*60+tn.getMinutes(),cur=null,nx=null;evl.forEach(function(x){if(x.s<=nm&&x.e>nm&&!cur)cur=x;if(x.s>nm&&!nx)nx=x;});
      var ce=dd.hours[tn.getHours()];s+=" <em>·</em> Now: "+esc(cur?cur.label:(ce.ev?ce.blabel:ce.label)||nameOf(ce.k,ce))+(nx?" <em>·</em> Next: "+esc(nx.label)+" at "+fmtMin(nx.s,true):"");}
    else{var ow=openWindow(dd.hours);s+=" <em>·</em> "+activeHours(dd)+" busy hours"+(ow?" <em>·</em> open "+fmtHour(ow[0])+" – "+fmtHour(ow[1]+1):"");}
  }
  else s+=" <em>·</em> "+activeHours(dd)+" busy hours<em class=\"rdtip\"> · Open day to plan</em>";
  el.innerHTML=s;
}

/* ---------- day detail ---------- */
var STI={
  0:'<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="8" fill="none" stroke="#141211" stroke-width="1.4" opacity=".55"/></svg>',
  1:'<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9" fill="#141211"/><path d="M6.6 11.4l3 3 5.8-6.4" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  2:'<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="8" fill="none" stroke="#141211" stroke-width="1.4" opacity=".55"/><path d="M6.5 15.5l9-9" stroke="#141211" stroke-width="1.4" opacity=".7"/></svg>'
};
var STN={0:"Planned",1:"Done",2:"Skipped"};
function weekOf(date){var st=addDays(date,-date.getDay()),r=[];for(var i=0;i<7;i++)r.push(addDays(st,i));return r;}
function weekTotals(date){
  var planned={},done={};
  weekOf(date).forEach(function(dt){dayHours(dt).forEach(function(e){hourParts(e).forEach(function(p){planned[p[0]]=(planned[p[0]]||0)+p[1];if(p[2]===1)done[p[0]]=(done[p[0]]||0)+p[1];});});});
  return {planned:planned,done:done};
}
function copyTargets(dd,mode){
  var b=dd.date,t=[],i;
  if(mode==="tomorrow")t.push(addDays(b,1));
  else if(mode==="week"){for(i=1;i<=6-b.getDay();i++)t.push(addDays(b,i));}
  else{var n=mode==="w4"?4:8;for(i=1;i<=n;i++)t.push(addDays(b,7*i));}
  return t;
}
var GRIP='<svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><g fill="currentColor"><circle cx="2.5" cy="3" r="1.4"/><circle cx="7.5" cy="3" r="1.4"/><circle cx="2.5" cy="8" r="1.4"/><circle cx="7.5" cy="8" r="1.4"/><circle cx="2.5" cy="13" r="1.4"/><circle cx="7.5" cy="13" r="1.4"/></g></svg>';
/* longest run of open hours between 8 AM and 10 PM: no event, and the plan says leisure or open */
function openWindow(hrs){var best=null,st=null;for(var h=8;h<=22;h++){var free=h<22&&!hrs[h].ev&&(hrs[h].k==="leisure"||hrs[h].k==="open");if(free){if(st===null)st=h;}else if(st!==null){if(!best||h-1-st>best[1]-best[0])best=[st,h-1];st=null;}}return best;}
var topStayed=false;
function topNote(){var s=topStayed?" · top 3 stayed behind, that day is full":"";topStayed=false;return s;}
function relink(oldId,oldDate,newId,newDate){
  topStayed=false;
  (store.intents||[]).slice().sort(function(x,y){return x.p-y.p;}).forEach(function(it){if(!it.ln||it.ln.b!==oldId||it.ln.d!==oldDate)return;it.ln={b:newId,d:newDate};
    if(it.sc!=="d"||it.key!==oldDate||oldDate===newDate)return;
    var there=intsOf("d",newDate);if(there.length>=3){topStayed=true;return;}
    it.key=newDate;it.p=there.length;setPri(intsOf("d",oldDate));});
  if(tm&&tm.id===oldId&&tm.key===oldDate){tm.was={id:oldId,key:oldDate};tm.id=newId;tm.key=newDate;tmSave();}}
/* one repeating date pulled out on its own keeps its steps, notes and links */
function detach(ev,date,s,e){var o=wsub({id:newId(),date:date,k:ev.k,label:ev.label,f:ev.f,s:s,e:e,st:0,g:ev.g||""},ev.sub,true);if(ev.nt)o.nt=ev.nt;if(ev.ln&&ev.ln.length)o.ln=ev.ln.slice();return o;}
function moveEv(fromKey,id,toKey){
  if(!KEYRE.test(toKey)||toKey===fromKey)return false;
  var ev=findEv(fromKey,id);if(!ev)return false;snapshot();
  if(ev.sid){var sr=serOf(id);sr.skip.push(fromKey);delete sr.st[fromKey];var one=detach(ev,toKey,ev.s,ev.e);store.events.push(one);relink(id,fromKey,one.id,toKey);}
  else{store.events.forEach(function(x){if(x.id===id){x.date=toKey;x.st=0;}});relink(id,fromKey,id,toKey);}
  saveStore();state.moving=null;var t=parseKey(toKey);state.anchor=t;reloadAll();toast("Moved "+esc(ev.label)+" to "+dl(t)+(ev.sid?" (this date only)":"")+topNote(),true);return true;
}
function hhmm(m){m=((m%1440)+1440)%1440;return pad2(Math.floor(m/60))+":"+pad2(m%60);}
function minOf(v){var p=String(v||"").split(":");return p.length>=2&&p[0]!==""&&p[1]!==""?(+p[0])*60+(+p[1]):NaN;}
function editForm(ev){
  var rid=esc(ev.id);
  return '<span class="evedit"><label class="vh" for="edt_'+rid+'">Title</label><input id="edt_'+rid+'" class="evin" data-f="t" type="text" maxlength="80" autocomplete="off" value="'+esc(ev.label)+'"><span class="evtimes"><label class="vh" for="eds_'+rid+'">Start</label><input id="eds_'+rid+'" class="evin" data-f="s" type="time" value="'+hhmm(ev.s)+'"><label class="vh" for="ede_'+rid+'">End</label><input id="ede_'+rid+'" class="evin" data-f="e" type="time" value="'+hhmm(ev.e)+'"></span>'+(ev.sid?'<small class="edmsg" style="color:var(--ink2)">Changes every repeat.</small>':'')+'<span class="arow"><button type="button" class="solid" data-act="edsave" data-id="'+rid+'">Save</button><button type="button" data-act="edcancel">Cancel</button></span><small class="edmsg" role="alert"></small></span>';
}
function kindOf(label){
  var low=label.toLowerCase(),k=null,i;
  store.acts.forEach(function(a){if(!k&&ACTS[a.k]&&low.indexOf(a.name.toLowerCase())>=0)k=a.k;});
  if(!k)for(i=0;i<KW.length;i++)if(KW[i][0].test(low)){k=KW[i][1];break;}
  return k||"x_"+(low.replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"event");
}
function saveEdit(key,id,box){
  var dd=days[state.sel-1],ev=findEv(key,id);if(!ev||!box)return;
  var lab=box.querySelector('[data-f="t"]').value.trim().slice(0,80),s0=minOf(box.querySelector('[data-f="s"]').value),e0=minOf(box.querySelector('[data-f="e"]').value),msg="";
  if(e0===0&&s0>0)e0=1440;
  if(!lab)msg="Add a title.";else if(!isFinite(s0)||!isFinite(e0))msg="Pick a start and an end time.";else if(e0<=s0)msg="The end has to be after the start.";
  if(msg){var m=box.querySelector(".edmsg[role]");if(m)m.textContent=msg;return;}
  snapshot();
  var k=ev.k,fl=ev.f;if(lab!==ev.label){k=kindOf(lab);fl=ACTS[k]?ACTS[k].flow:.6;}
  if(ev.sid){var sr=serOf(ev.id);sr.label=lab;sr.s=s0;sr.e=e0;sr.k=k;sr.f=fl;}
  else store.events.forEach(function(x){if(x.id===ev.id){x.label=lab;x.s=s0;x.e=e0;x.k=k;x.f=fl;}});
  state.editing=null;saveStore();reloadAll();toast("Saved "+esc(lab)+" · "+fmtRange(s0,e0),true);
}
function renderDetail(){
  renderSlate();
  if(state.tool)renderTool();
  if(state.view==="year"){renderYearDetail();renderMore();return;}
  var dd=days[state.sel-1],hrs=dd.hours,el=$("detail");
  var long=DOW[dd.date.getDay()]+", "+MON[dd.date.getMonth()]+" "+dd.d;
  var peak=0;hrs.forEach(function(e,i){if(e.f>hrs[peak].f)peak=i;});
  var done=0,planned=0;hrs.forEach(function(e){if(e.k!=="sleep"&&e.k!=="open"){planned++;if(e.s===1)done++;}});
  var tot={},order=[],firstOf={};
  hrs.forEach(function(e){hourParts(e).forEach(function(p){if(!(p[0] in tot)){tot[p[0]]=0;order.push(p[0]);firstOf[p[0]]={label:(p[0]===e.k?e.label:e.blabel)};}tot[p[0]]+=p[1];});});
  order.sort(function(a,b){return tot[b]-tot[a];});
  var mx=tot[order[0]];
  var wdN=DOW[dd.date.getDay()],mdN=MON[dd.date.getMonth()]+" "+dd.d,ddH='<h2><span class="dd-wd">'+wdN+'<i class="vh">, </i></span>'+mdN+'</h2>';
  var s='<div class="dh dd"><div class="dd-t">'+(state.view!=="day"?'<button type="button" class="open" data-act="openday" aria-label="Open '+long+'">'+ddH+'</button>':ddH)+'<p class="dd-m">'+moonSvg(16,dd.moon.p)+'<span>'+dd.moon.name+' · '+Math.round(dd.moon.ill*100)+'% lit</span></p></div>'+(state.view!=="day"?'<button type="button" class="dnext" data-act="nextday" aria-label="Next day">›</button>':'')+'</div>';
  s+='<div class="sun">'+(dd.sun.polar?'<span>'+(dd.sun.polar==="day"?"The sun stays up all day":"The sun stays down all day")+'</span>':'<span>'+sunGlyph("rise")+'Sunrise '+fmtClock(dd.sun.rise)+'</span><span>'+sunGlyph("set")+'Sunset '+fmtClock(dd.sun.set)+'</span><span>'+fmtDur(dd.sun.day)+' of daylight</span>')+'</div>'+placeNote();
  var key=dateKey(dd.date),evl=eventsOn(key).slice().sort(function(a,b){return a.s-b.s||a.e-b.e;}),sugg=isSuggested(dd.date);
  var endedN=0,doneN=0;evl.forEach(function(ev){if(blockEnded({date:key,e:ev.e})){endedN++;if(ev.st===1)doneN++;}});
  s+='<div class="tiles"><div class="tile"><b>'+activeHours(dd)+'</b><small>Busy hours</small></div><div class="tile"><b>'+evl.length+'</b><small>'+(evl.length===1?"Block":"Blocks")+'</small></div><div class="tile"><b>'+doneN+'<i>/'+endedN+'</i></b><small>Done so far</small></div></div>';
  var ow0=state.view==="day"?openWindow(hrs):null;
  if(ow0)s+='<div class="owcard art"><img class="ow-img" src="'+ART[artAt(dd.date)]+'" alt=""><button type="button" class="ow-next" data-act="artnext" aria-label="Show the next photo"></button><button type="button" class="ow-pics" aria-label="Choose or add photos">'+PICICO+'</button><div><small>Longest available window</small><b>'+fmtHour(ow0[0])+' – '+fmtHour(ow0[1]+1)+'</b><span>'+(ow0[1]+1-ow0[0])+'h · unallocated</span></div><button type="button" data-act="owin" data-a="'+ow0[0]+'" data-b="'+ow0[1]+'">Allocate +</button></div>';
  s+='<h3>Blocks</h3>';
  if(evl.length)s+='<ul class="blks">'+evl.map(function(ev){var st=ev.st||0,end=blockEnded({date:key,e:ev.e});
    return '<li><button type="button" class="blkrow'+(st===2?' skip':'')+'" data-act="bopen" data-id="'+esc(ev.id)+'"><span class="t">'+fmtRange(ev.s,ev.e)+'</span><span class="a">'+rankTag(key,ev.id)+esc(ev.label)+'<small>'+esc(nameOf(ev.k,ev))+(ev.rep?' · '+repText(ev.rep,dd.date):'')+(ev.sub?' · '+subCount(ev).d+'/'+ev.sub.length+' steps':'')+(ev.nt?' · notes':'')+(ev.ln?' · '+ev.ln.length+(ev.ln.length>1?' links':' link'):'')+(end?(st===1?' · done':st===2?' · skipped':' · did it happen?'):'')+'</small></span><span class="go" aria-hidden="true">›</span></button></li>';}).join("")+'</ul>';
  else s+='<p class="note">No blocks yet.'+(state.view!=="day"?' Double-tap the day to plan it.':'')+'</p>';
  if(evl.length)s+='<div class="arow"><button type="button" data-act="copy" aria-expanded="'+state.copyOpen+'">Copy this day</button><button type="button" data-act="reset">Clear this day</button></div>';
  if(state.copyOpen){
    var modes=[["tomorrow","Tomorrow"],["week","Rest of this week"],["w4","Every "+DOW[dd.date.getDay()]+", next 4 weeks"],["w8","Every "+DOW[dd.date.getDay()]+", next 8 weeks"]];
    var tg=copyTargets(dd,state.copyMode);
    s+='<div class="copy" role="group" aria-label="Copy this day to">'+modes.map(function(m){return '<button type="button" data-act="cmode" data-m="'+m[0]+'" aria-pressed="'+(state.copyMode===m[0])+'">'+m[1]+'</button>';}).join("")+
       '<p>'+(tg.length?'Adds this day’s blocks to '+tg.length+(tg.length===1?' day':' days')+'. Nothing already there is removed.':'No days left in this week after this one.')+'</p>'+
       '<div class="arow"><button type="button" class="solid" data-act="copydo"'+(tg.length?'':' disabled')+'>Copy</button><button type="button" data-act="copy">Cancel</button></div></div>';
  }
  var ow=openWindow(hrs);
  if(ow&&state.view!=="day")s+='<p class="note owin"><span>Longest open stretch: <b>'+fmtHour(ow[0])+' – '+fmtHour(ow[1]+1)+'</b></span><button type="button" data-act="owin" data-a="'+ow[0]+'" data-b="'+ow[1]+'">Plan it</button></p>';
  if(evl.length){
    var cv=dayCurve(dd.date,"day"),per=cv.length/24,busy=[],h,j;
    for(h=0;h<24;h++){var sm=0;for(j=0;j<per;j++)sm+=cv[Math.floor(h*per+j)]||0;busy.push(Math.min(1,sm/per));}
    var hst=[];for(h=0;h<24;h++){var best=null,bo=0;evl.forEach(function(ev){var o=Math.min(ev.e,(h+1)*60)-Math.max(ev.s,h*60);if(o>bo){bo=o;best=ev;}});hst.push(best?(best.st||0):"n");}
    s+='<h3>Day at a glance</h3><div class="strip" aria-hidden="true">'+busy.map(function(v,h){return '<i data-h="'+h+'" title="'+fmtHour(h)+'" style="opacity:'+(.07+v*.93).toFixed(2)+'"></i>';}).join("")+'</div>'+
       '<div class="strip2" aria-hidden="true">'+hst.map(function(st){return '<i class="p'+st+'"></i>';}).join("")+'</div>'+
       '<div class="ticks" aria-hidden="true"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>'+
       '<p class="note">Top: how busy each hour is. Bottom: filled is done, hatched is skipped, outlined is still open. Tap an hour on the strip to add something there.</p>';
  }
  if(evl.length)s+='<h3>Where the hours went</h3><ul class="acts">'+order.filter(function(k){return k!=="open"&&k!=="sleep";}).map(function(k){return '<li><span class="n">'+esc(nameOf(k,firstOf[k]))+'</span><span class="h">'+fmtH(tot[k])+' h</span><span class="bar"><span style="width:'+(tot[k]/mx*100).toFixed(0)+'%"></span></span></li>';}).join("")+'</ul>';
  var timed=evl.filter(function(ev){return ev.st===1&&ev.am;});if(timed.length)s+='<p class="note">Actual: '+timed.map(function(ev){return esc(ev.label)+" "+ev.am+" of "+(ev.e-ev.s)+" min";}).join(" · ")+'</p>';
  el.innerHTML=s;if(state.view==="day")queueDay();renderMore();
}
/* ---------- goals: a kind of time ("Focus work") or a name ("Portfolio"), hours per week ---------- */
function goalLabel(k){return String(k).indexOf("n:")===0?String(k).slice(2):nameOf(k);}
function goalMatch(k,ev){return String(k).indexOf("n:")===0?String(ev.label).toLowerCase().indexOf(String(k).slice(2).toLowerCase())>=0:ev.k===k;}
/* planned hours (not skipped) and done hours (done, at the actual time when one was recorded) for one week */
function goalWeek(k,date){
  var pl=0,dn=0,ended=0,edone=0;
  weekOf(date).forEach(function(dt){var key=dateKey(dt);eventsOn(key).forEach(function(ev){if(!goalMatch(k,ev))return;
    var h=(ev.e-ev.s)/60,end=blockEnded({date:key,e:ev.e});if(ev.st!==2)pl+=h;if(end){ended+=h;if(ev.st===1){edone+=h;dn+=evMins(ev)/60;}}});});
  return {pl:pl,dn:dn,ft:ended?edone/ended:null};
}
function goalTrend(k,date,tg){
  var w=[],i,mx=tg||1;for(i=11;i>=0;i--){var g=goalWeek(k,addDays(date,-7*i));w.push(g);mx=Math.max(mx,g.pl,g.dn);}
  var W=168,H=34,bw=W/12,o='<svg class="gtrend" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="Last 12 weeks: planned in light bars, done in dark bars, target as a line">';
  w.forEach(function(g,j){var x=j*bw+1.5,hp=g.pl/mx*(H-4),hd=g.dn/mx*(H-4);o+='<rect x="'+x.toFixed(1)+'" y="'+(H-hp).toFixed(1)+'" width="'+(bw-3).toFixed(1)+'" height="'+hp.toFixed(1)+'" rx="1.5" fill="#141211" opacity=".16"/><rect x="'+x.toFixed(1)+'" y="'+(H-hd).toFixed(1)+'" width="'+(bw-3).toFixed(1)+'" height="'+hd.toFixed(1)+'" rx="1.5" fill="#141211"/>';});
  if(tg){var ty=H-tg/mx*(H-4);o+='<line x1="0" x2="'+W+'" y1="'+ty.toFixed(1)+'" y2="'+ty.toFixed(1)+'" stroke="#2f7a55" stroke-dasharray="3 3"/>';}
  return o+'</svg>';
}
function weeklyGoalsHTML(date){
  var wk=weekOf(date),gk=Object.keys(store.goals),s="";
  s+='<h3>Weekly goals · '+MON[wk[0].getMonth()].slice(0,3)+' '+wk[0].getDate()+' – '+(wk[0].getMonth()!==wk[6].getMonth()?MON[wk[6].getMonth()].slice(0,3)+' ':'')+wk[6].getDate()+'</h3>';
  if(gk.length){
    s+='<ul class="goals">'+gk.map(function(k){
      var tg=store.goals[k],g=goalWeek(k,date),pl=+g.pl.toFixed(2),dn=+g.dn.toFixed(2),nm=esc(goalLabel(k));
      var props=(state.props||[]).filter(function(p){return p.goal===k;});
      var r='<li><span class="gn">'+nm+'</span><span class="gv"><b>'+fmtH(pl)+'</b> of '+tg+' h planned · <b>'+fmtH(dn)+'</b> done'+(g.ft!=null?' · '+Math.round(g.ft*100)+'% follow-through':'')+'</span>'+
        '<span class="gc"><button type="button" data-act="gdec" data-k="'+esc(k)+'" aria-label="Lower the '+nm+' goal">−</button><button type="button" data-act="ginc" data-k="'+esc(k)+'" aria-label="Raise the '+nm+' goal">+</button><button type="button" data-act="gdel" data-k="'+esc(k)+'" aria-label="Remove the '+nm+' goal">×</button></span>'+
        '<span class="gbar"><span class="gp" style="width:'+Math.min(100,pl/tg*100).toFixed(0)+'%"></span><span class="gd" style="width:'+Math.min(100,dn/tg*100).toFixed(0)+'%"></span></span>'+
        '<span class="gtr">'+goalTrend(k,date,tg)+'<small>12 weeks · light planned, dark done</small></span>';
      if(pl<tg&&!props.length)r+='<span class="gfind"><button type="button" class="solid" data-act="gfind" data-k="'+esc(k)+'">Find time for '+fmtH(tg-pl)+' h</button></span>';
      if(props.length)r+='<span class="gprops"><small>Suggested sessions. They show dashed on the glass until you keep them.</small>'+props.map(function(p){var d=parseKey(p.date);return '<span class="gp1"><span>'+DOW[d.getDay()].slice(0,3)+' '+MON[d.getMonth()].slice(0,3)+' '+d.getDate()+' · '+fmtRange(p.s,p.e)+'</span><button type="button" data-act="pkeep" data-id="'+p.id+'">Keep</button></span>';}).join("")+
        '<span class="arow"><button type="button" class="solid" data-act="pkeepall" data-k="'+esc(k)+'">Keep all</button><button type="button" data-act="pclear" data-k="'+esc(k)+'">Dismiss</button></span></span>';
      return r+'</li>';
    }).join("")+'</ul>';
  }else s+='<p class="note">No goals yet. Add one to see your week against a target.</p>';
  var kinds=Object.keys(ACTS).filter(function(k){return k!=="open"&&!(k in store.goals);});
  s+='<div class="goaladd2"><label for="goalName" class="vh">Goal: a kind of time or a name</label><input id="goalName" type="text" list="goalKinds" maxlength="40" placeholder="Portfolio, or Focus work" autocomplete="off"><datalist id="goalKinds">'+kinds.map(function(k){return '<option value="'+esc(ACTS[k].name)+'">';}).join("")+'</datalist><label for="goalH" class="vh">Hours a week</label><input id="goalH" type="number" min="1" max="80" step="1" value="5" inputmode="numeric"><span class="gh">h / week</span><button type="button" data-act="gadd">Add goal</button></div>';
  return s;
}
/* find time: free stretches in waking hours for the rest of the week, one session a day first, evenings on weekdays and mornings at weekends first */
function findTime(k){
  var tg=store.goals[k];if(!tg)return [];var base=days[state.sel-1].date,g=goalWeek(k,base),left=Math.round((tg-g.pl)*60),out=[],t=tnow(),today=new Date(t.getFullYear(),t.getMonth(),t.getDate());
  var nm=goalLabel(k),kk=String(k).indexOf("n:")===0?(function(){var x=kindOf(nm);return ACTS[x]?x:"focus";})():k;
  var dayList=weekOf(base).filter(function(d){return d>=today;});
  var tryDay=function(d){
    var key=dateKey(d),evs=eventsOn(key).filter(function(ev){return ev.st!==2;}).concat((state.props||[]).filter(function(p){return p.date===key;}));
    var earliest=sameDay(d,t)?Math.ceil((t.getHours()*60+t.getMinutes()+30)/30)*30:0,len=Math.min(left,120);if(len<30)return null;len=len<60?len:Math.round(len/30)*30;
    var we=d.getDay()===0||d.getDay()===6,ranges=we?[[540,780],[420,1320]]:[[1080,1320],[420,540],[420,1320]],r,st;
    for(r=0;r<ranges.length;r++)for(st=Math.max(ranges[r][0],earliest);st+len<=ranges[r][1];st+=30){
      var en=st+len;if(!evs.some(function(ev){return ev.s<en&&ev.e>st;}))return {date:key,s:st,e:en};
    }
    return null;
  };
  var pass,i;for(pass=0;pass<2&&left>=30;pass++)for(i=0;i<dayList.length&&left>=30;i++){
    if(pass===0&&out.some(function(p){return p.date===dateKey(dayList[i]);}))continue;
    var w=tryDay(dayList[i]);if(w){w.id=newId();w.goal=k;w.label=nm;w.k=kk;out.push(w);state.props=(state.props||[]).concat([w]);left-=w.e-w.s;}
  }
  return out;
}
function keepProp(p){store.events.push({id:newId(),date:p.date,k:p.k,label:p.label,f:ACTS[p.k]?ACTS[p.k].flow:.6,s:p.s,e:p.e,st:0,g:""});state.props=(state.props||[]).filter(function(x){return x.id!==p.id;});}
/* when the sky place is on a different clock than the device, say whose sky the sun and moon times describe */
function placeNote(){var t=Date.now(),dz=devTz();var diff=false;try{diff=dz&&tzOff(NY.tz,t)!==tzOff(dz,t);}catch(e){}return diff?'<p class="note pnote">Sun and moon for '+esc(NY.n)+', shown in your time. Your events keep their own times.</p>':'';}
function markRows(){
  document.querySelectorAll("#detail .hr").forEach(function(b){b.setAttribute("aria-pressed",String(!!state.hs[+b.dataset.h]));});
}

/* ---------- plan sheet ---------- */
var toastTimer=null;
function toast(msg,undo){
  state.toast={msg:msg,undo:!!undo};clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){state.toast=null;var tn=document.querySelector("#sheet .toast");if(tn&&(state.blk||state.intEd||state.spEd||state.newAct))tn.remove();else renderSheet();},7000);
  renderSheet();
}
/* swipe the toast (and its Undo) away sideways: when it is the only thing in the sheet, the whole sheet glides away with it */
(function(){
  var sw=null,EASE="cubic-bezier(.22,1,.36,1)";
  function solo(){return !(state.blk||state.intEd||state.spEd||state.newAct);}
  function endSw(cancel){
    if(!sw)return;var t=sw.el,box=sw.box,dx=sw.dx,fast=Math.abs(dx)/Math.max(1,Date.now()-sw.t0)>.5;sw=null;
    if(!t.isConnected)return;
    if(!cancel&&(Math.abs(dx)>70||(fast&&Math.abs(dx)>28))){
      t.style.transition="transform .6s "+EASE+",opacity .5s ease";t.style.transform="translateX("+(dx>0?"":"-")+"112%)";t.style.opacity="0";
      clearTimeout(toastTimer);state.toast=null;
      setTimeout(function(){
        if(box&&solo()){box.hidden=true;box.innerHTML="";box._lq=null;box.classList.remove("rise");document.body.classList.remove("has-sheet");t.style.cssText="";}
        else if(t.isConnected)t.remove();
      },620);
    }else{t.style.transition="transform .5s "+EASE+",opacity .4s ease";t.style.transform="";t.style.opacity="";}
  }
  document.addEventListener("pointerdown",function(e){
    var t=e.target.closest&&e.target.closest(".toast");if(!t||e.button>0)return;
    var box=document.getElementById("sheet"),w=solo()?box:t;
    sw={el:w,box:solo()?box:null,x:e.clientX,dx:0,t0:Date.now(),moved:false,id:e.pointerId};w.style.transition="none";
  },true);
  document.addEventListener("pointermove",function(e){
    if(!sw||e.pointerId!==sw.id)return;
    sw.dx=e.clientX-sw.x;if(Math.abs(sw.dx)>8)sw.moved=true;
    if(sw.moved){sw.el.style.transform="translateX("+sw.dx+"px)";sw.el.style.opacity=String(Math.max(.3,1-Math.abs(sw.dx)/300));}
  },true);
  document.addEventListener("pointerup",function(e){if(sw&&e.pointerId===sw.id){var m=sw.moved;endSw(false);if(m){var kill=function(ev){ev.stopPropagation();ev.preventDefault();};document.addEventListener("click",kill,{capture:true,once:true});setTimeout(function(){document.removeEventListener("click",kill,true);},350);}}},true);
  document.addEventListener("pointercancel",function(){endSw(true);},true);
})();

var lastBlk=null,blkGone=false;
var sheetOrig=null,ghostOff=false;
/* overlays grow out of the control you tapped and fold back into it. iOS does not focus a tapped button, so remember the tap */
var tapEl=null;
document.addEventListener("pointerdown",function(e){tapEl=e.target.closest?e.target.closest("button,[role=button],#moonbox"):null;},true);
document.addEventListener("keydown",function(){tapEl=null;},true);
function homeXf(card,el){var r=el&&el.isConnected&&el.getClientRects().length?el.getBoundingClientRect():null,c=card.getBoundingClientRect();
  if(!r||!r.width||r.bottom<0||r.top>innerHeight||!c.width)return "translateY(24px) scale(.96)";
  return "translate("+(r.left+r.width/2-c.left-c.width/2).toFixed(1)+"px,"+(r.top+r.height/2-c.top-c.height/2).toFixed(1)+"px) scale("+Math.max(.06,r.width/c.width).toFixed(3)+","+Math.max(.03,r.height/c.height).toFixed(3)+")";}
function stopAnims(ov){(ov._an||[]).forEach(function(x){x.cancel();});ov._an=[];clearTimeout(ov._t);ov._shut=false;ov.style.pointerEvents="";}
function reveal(ov){var card=ov.firstElementChild,was=!ov.hidden&&!ov._shut;stopAnims(ov);ov.hidden=false;if(was)return;
  var el=tapEl&&tapEl.isConnected?tapEl:document.activeElement;if(el&&el.closest&&el.closest("#more,#about"))el=$("moreBtn");ov._home=el===document.body?null:el;
  if(lqIsCard(ov)){lqShowCard(ov);return;}if(RM||!card.animate)return;var bg=getComputedStyle(ov).backgroundColor;
  ov._an=[card.animate([{transform:homeXf(card,ov._home),opacity:0},{opacity:1,offset:.45},{transform:"none",opacity:1}],{duration:380,easing:"cubic-bezier(.22,1,.36,1)"}),
    ov.animate([{backgroundColor:"rgba(20,18,17,0)"},{backgroundColor:bg}],{duration:260})];}
function shut(ov){var card=ov.firstElementChild;stopAnims(ov);if(lqIsCard(ov)){lqHideCard(ov);return;}if(RM||!card.animate){ov.hidden=true;return;}
  ov._shut=true;ov.style.pointerEvents="none";var bg=getComputedStyle(ov).backgroundColor,to=homeXf(card,ov._home);
  ov._an=[card.animate([{transform:"none",opacity:1},{opacity:.85,offset:.6},{transform:to,opacity:0}],{duration:320,easing:"cubic-bezier(.55,0,.2,1)",fill:"forwards"}),
    ov.animate([{backgroundColor:bg},{backgroundColor:"rgba(20,18,17,0)"}],{duration:320,fill:"forwards"})];
  ov._t=setTimeout(function(){ov.hidden=true;stopAnims(ov);},330);}
function setOrigin(el,sel){sheetOrig={el:el||null,sel:sel||null};}
function boardRect(L){var g=geo;if(!L||state.view!=="day"||!g||!g.day)return null;var dd=days[state.sel-1];if(!dd||dateKey(dd.date)!==L.date)return null;
  var r=svg.getBoundingClientRect(),sc=r.width/g.W,y0=r.top+(g.vTop+L.s/1440*g.fullH)*sc,y1=r.top+(g.vTop+L.e/1440*g.fullH)*sc,x0=r.left+g.tx0*sc,x1=r.left+g.tx1*sc;
  return {l:x0,t:y0,w:Math.max(40,x1-x0),h:Math.max(18,y1-y0),isNew:L.isNew};}
function elRect(o){var el=(o.sel&&document.querySelector(o.sel))||(o.el&&o.el.isConnected?o.el:null);if(!el)return null;var r=el.getBoundingClientRect();
  if(!(r.width>0&&r.height>0))return null;return {l:r.left,t:r.top,w:r.width,h:Math.max(18,r.height),isNew:true};}
/* where an open sheet came from, and where it should go back to: one rule for every surface */
function originRect(closing){var o=sheetOrig,T=null;
  if(o&&o.board){if(closing&&blkGone)return null;T=boardRect(closing?lastBlk:(state.blk?{date:state.blk.date,s:state.blk.s,e:state.blk.e,isNew:state.blk.mode==="new"}:null));if(T&&closing&&lastBlk)T.isNew=lastBlk.isNew;}
  else if(o)T=elRect(o);
  if(T&&(T.t+T.h<0||T.t>innerHeight||T.l+T.w<0||T.l>innerWidth))T=null;/* never fly to somewhere the user cannot see */
  return T;}
function growFrom(box){var R=originRect(false);if(!R)return;var W=box.offsetWidth,H=box.offsetHeight,L=box.offsetLeft,T=box.offsetTop;
  box.style.setProperty("--ox",Math.round(Math.max(-200,Math.min(W+200,R.l+R.w/2-L)))+"px");
  box.style.setProperty("--oy",Math.round(Math.max(-300,Math.min(H+120,R.t+R.h/2-T)))+"px");}
function sheetGhost(box,T){
  var rc=box.getBoundingClientRect(),gh=box.cloneNode(true);gh.removeAttribute("id");gh.hidden=false;gh.className="sheet ghost";gh.setAttribute("aria-hidden","true");gh.inert=true;
  gh.querySelectorAll("[id]").forEach(function(n){n.removeAttribute("id");});gh.querySelectorAll("input,textarea,select,button,a,summary").forEach(function(n){n.tabIndex=-1;});
  var done=function(){if(gh.parentNode)gh.parentNode.removeChild(gh);};
  if(!T||!gh.animate){document.body.appendChild(gh);setTimeout(done,320);return;}
  gh.style.cssText="position:fixed;left:"+rc.left+"px;top:"+rc.top+"px;width:"+rc.width+"px;height:"+rc.height+"px;bottom:auto;margin:0;max-height:none;transform-origin:0 0;animation:none";
  document.body.appendChild(gh);
  var dx=T.l-rc.left,dy=T.t-rc.top,sx=T.w/rc.width,sy=T.h/rc.height,tf="translate("+dx.toFixed(1)+"px,"+dy.toFixed(1)+"px) scale("+sx.toFixed(4)+","+sy.toFixed(4)+")",D=520;
  Array.prototype.forEach.call(gh.children,function(c){c.animate([{opacity:1},{opacity:0}],{duration:190,easing:"ease-out",fill:"forwards"});});
  var a=gh.animate([{transform:"none",opacity:1,backgroundColor:"rgba(250,250,253,.96)",offset:0},{transform:tf,opacity:1,backgroundColor:T.isNew?"rgba(250,250,253,.96)":"#141211",offset:.7},{transform:tf,opacity:0,backgroundColor:T.isNew?"rgba(250,250,253,.96)":"#141211",offset:1}],{duration:D,easing:"cubic-bezier(.55,0,.15,1)",fill:"forwards"});
  a.onfinish=done;setTimeout(done,D+250);}
var riseT=0;
/* New block is summoned from the + as a bead of liquid glass and poured back into it.
   The shape is driven by damped springs sampled into Web Animations keyframes (no library). */
var LQ={open:760,shut:680,n:46,from:null,live:[],R:26,Rb:0};
function lqSpring(ms,w,z){if(ms<=0)return 0;z=Math.min(z,.999);var t=ms/1000,wd=w*Math.sqrt(1-z*z);return 1-Math.exp(-z*w*t)*(Math.cos(wd*t)+z*w/wd*Math.sin(wd*t));}
function lqBead(){var bar=document.querySelector(".dock"),b=bar&&(bar.classList.contains("folded")?bar:$("dkAdd"));var r=b&&b.getBoundingClientRect();
  if(!r||!r.width)return {l:innerWidth/2-24,t:innerHeight-72,w:48,h:48};var s=Math.min(r.width,r.height);return {l:r.left+r.width/2-s/2,t:r.top+r.height/2-s/2,w:s,h:s};}
function lqGap(){return performance.now()-(LQ.outAt||-1e9)<80?110:0;}
function lqStop(){LQ.live.forEach(function(f){f();});LQ.live=[];}
/* the shape at time ms of a journey from the bead (p=0) to the sheet (p=1) */
function lqShape(A,B,ms,D,back){
  var k=back?1.08:1,py,ph,pw,pr,end=Math.min(1,Math.max(0,(ms-D*.82)/(D*.18)));
  py=lqSpring(ms*k,11.5,.86);ph=lqSpring((ms-(back?40:30))*k,10.5,.82);pw=lqSpring((ms-(back?0:85))*k,10,back?.9:.74);pr=lqSpring((ms-190)*k,8,1);
  py+=(1-py)*end;ph+=(1-ph)*end;pw+=(1-pw)*end;pr+=(1-pr)*end;
  if(back){py=1-lqSpring((ms-90),11.5,.88);ph=1-lqSpring((ms-20),11.5,.9);pw=1-lqSpring(ms,13,.92);pr=1-lqSpring(ms-40,12,1);py*=1-end;ph*=1-end;pw*=1-end;pr*=1-end;}
  var w=A.w+(B.w-A.w)*pw,h=A.h+(B.h-A.h)*ph,cx=A.l+A.w/2+(B.l+B.w/2-A.l-A.w/2)*pw,cy=A.t+A.h/2+(B.t+B.h/2-A.t-A.h/2)*py;
  var round=Math.min(w,h)/2,q=Math.max(0,Math.min(1,pr)),rad=round*(1-q)+LQ.R*q,low=rad*(1-q)+LQ.Rb*q*q,dome=1+.55*(1-q)*Math.min(1,Math.max(0,py*3));
  return {l:cx-w/2,t:cy-h/2,w:w,h:h,r:rad,rv:Math.min(rad*dome,h*.62),rb:low,bv:Math.min(low,h*.38)};}
function lqRound(S){var a=lqPx(S.r),b=lqPx(S.rb),c=lqPx(S.rv),d=lqPx(S.bv);return a+" "+a+" "+b+" "+b+" / "+c+" "+c+" "+d+" "+d;}
function lqPx(v){return v.toFixed(1)+"px";}
function lqClip(S,B){return "inset("+lqPx(S.t-B.t)+" "+lqPx(B.l+B.w-S.l-S.w)+" "+lqPx(B.t+B.h-S.t-S.h)+" "+lqPx(S.l-B.l)+" round "+lqRound(S)+")";}
function lqFrames(A,B,D,back){var drop=[],clip=[],i;
  for(i=0;i<=LQ.n;i++){var o=i/LQ.n,S=lqShape(A,B,o*D,D,back);
    drop.push({offset:o,left:lqPx(S.l),top:lqPx(S.t),width:lqPx(S.w),height:lqPx(S.h),borderRadius:lqRound(S)});
    clip.push({offset:o,clipPath:lqClip(S,B)});}
  return {drop:drop,clip:clip};}
function lqDrop(){var d=document.createElement("i");d.className="liq";d.setAttribute("aria-hidden","true");document.body.appendChild(d);return d;}
function lqPulse(){var b=$("dkAdd");if(b&&b.animate)b.animate([{transform:"scale(1)"},{transform:"scale(1.16)",offset:.35},{transform:"scale(.96)",offset:.7},{transform:"scale(1)"}],{duration:520,easing:"ease-in-out",composite:"add"});}
function lqWants(){return !!(state.blk&&state.blk.mode==="new")&&!RM&&!!Element.prototype.animate;}
function lqOpen(box){
  if(box.hidden||!state.blk)return;lqStop();LQ.R=26;LQ.Rb=0;
  var rc=box.getBoundingClientRect(),B={l:rc.left,t:rc.top,w:rc.width,h:rc.height},board=!!(sheetOrig&&sheetOrig.board),A=(board&&originRect(false))||lqBead(),D=LQ.open,F=lqFrames(A,B,D,false),drop=lqDrop(),an=[];
  var g=lqGap();box._lq={board:board};drop.style.zIndex=45;var z=setTimeout(function(){drop.style.zIndex=19;},140+g);
  an.push(drop.animate(F.drop,{duration:D,delay:g,fill:"both"}));
  an.push(drop.animate([{opacity:1,backgroundColor:"rgba(255,255,255,.98)"},{opacity:1,backgroundColor:"rgba(250,250,253,.42)",offset:.3},{opacity:1,offset:.62},{opacity:0,backgroundColor:"rgba(250,250,253,.9)"}],{duration:D,delay:g,fill:"both"}));
  an.push(box.animate(F.clip,{duration:D,delay:g,fill:"backwards"}));
  an.push(box.animate([{opacity:0},{opacity:0,offset:.16},{opacity:1,offset:.48},{opacity:1}],{duration:D,delay:g,fill:"backwards"}));
  [].forEach.call(box.children,function(c,i){an.push(c.animate([{opacity:0,transform:"translateY(16px)",filter:"blur(6px)"},{opacity:1,transform:"none",filter:"blur(0px)"}],{duration:460,delay:g+170+Math.min(i,6)*38,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"}));});
  lqPulse();
  var done=function(){clearTimeout(z);clearTimeout(t);drop.remove();an.forEach(function(x){x.cancel();});LQ.live=LQ.live.filter(function(f){return f!==done;});},t=setTimeout(done,D+120+g);
  LQ.live.push(done);}
function lqClose(box){
  lqStop();LQ.outAt=performance.now();LQ.R=26;LQ.Rb=0;
  var rc=box.getBoundingClientRect(),B={l:rc.left,t:rc.top,w:rc.width,h:rc.height},board=box._lq&&box._lq.board,A=(board&&originRect(true))||lqBead(),D=LQ.shut,F=lqFrames(A,B,D,true),sc=box.scrollTop;
  box._lq=null;
  var gh=box.cloneNode(true);gh.removeAttribute("id");gh.hidden=false;gh.className="sheet ghost lq";gh.setAttribute("aria-hidden","true");gh.inert=true;
  gh.querySelectorAll("[id]").forEach(function(n){n.removeAttribute("id");});gh.querySelectorAll("input,textarea,select,button,a,summary").forEach(function(n){n.tabIndex=-1;});
  var from=box.querySelectorAll("input,textarea"),to=gh.querySelectorAll("input,textarea");[].forEach.call(from,function(v,i){if(to[i])to[i].value=v.value;});
  gh.style.cssText="position:fixed;left:"+lqPx(rc.left)+";top:"+lqPx(rc.top)+";width:"+lqPx(rc.width)+";height:"+lqPx(rc.height)+";bottom:auto;margin:0;max-height:none;animation:none";
  var drop=lqDrop();drop.style.zIndex=19;document.body.appendChild(gh);gh.scrollTop=sc;
  [].forEach.call(gh.children,function(c){c.animate([{opacity:1,transform:"none",filter:"blur(0px)"},{opacity:0,transform:"translateY(10px)",filter:"blur(5px)"}],{duration:200,easing:"ease-in",fill:"forwards"});});
  drop.animate(F.drop,{duration:D,fill:"both"});
  drop.animate([{opacity:1,backgroundColor:"rgba(250,250,253,.9)"},{opacity:1,backgroundColor:"rgba(250,250,253,.42)",offset:.45},{opacity:1,backgroundColor:"rgba(255,255,255,.98)",offset:.84},{opacity:0,backgroundColor:"rgba(255,255,255,.98)"}],{duration:D,fill:"both"});
  gh.animate(F.clip,{duration:D,fill:"both"});
  gh.animate([{opacity:1},{opacity:1,offset:.2},{opacity:0,offset:.55},{opacity:0}],{duration:D,fill:"both"});
  var z=setTimeout(function(){drop.style.zIndex=45;},D*.62),p=setTimeout(lqPulse,D*.72);
  var done=function(){clearTimeout(z);clearTimeout(p);clearTimeout(t);drop.remove();gh.remove();LQ.live=LQ.live.filter(function(f){return f!==done;});},t=setTimeout(done,D+120);
  LQ.live.push(done);}

/* Sky, Reflection, Studio and Timer: the same bead, out of each one's own icon in the menu */
function lqIsCard(ov){return !RM&&!!Element.prototype.animate&&!!ov&&(ov.id==="tool"||(!!tmEl&&ov===tmEl));}
function lqIcon(sel){var bar=document.querySelector(".dock");if(!bar)return lqBead();
  var b=bar.classList.contains("folded")?bar:document.querySelector(sel);var r=b&&b.getBoundingClientRect();
  if(!r||!r.width||!r.height)return lqBead();var s=Math.min(r.width,r.height);return {l:r.left+r.width/2-s/2,t:r.top+r.height/2-s/2,w:s,h:s};}
function lqCardRect(card){var r=card.getBoundingClientRect(),c=getComputedStyle(card);LQ.R=parseFloat(c.borderTopLeftRadius)||24;LQ.Rb=parseFloat(c.borderBottomLeftRadius)||0;return {l:r.left,t:r.top,w:r.width,h:r.height};}
function lqRise(card,delay){return [].map.call(card.children,function(c,i){return c.animate([{opacity:0,transform:"translateY(16px)",filter:"blur(6px)"},{opacity:1,transform:"none",filter:"blur(0px)"}],{duration:460,delay:delay+Math.min(i,6)*38,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"});});}
function lqShowCard(ov,keepScrim){
  var card=ov.firstElementChild,sel=ov===tmEl?"#tmTab":'.dock [data-tool="'+state.tool+'"]';ov._bead=sel;card.style.visibility="hidden";
  var bg=getComputedStyle(ov).backgroundColor;ov._an=keepScrim?[]:[ov.animate([{backgroundColor:"rgba(20,18,17,0)"},{backgroundColor:bg}],{duration:520,easing:"ease-out"})];
  var A=lqIcon(sel);/* measured before the menu rearranges itself */
  Promise.resolve().then(function(){card.style.visibility="";if(ov.hidden||ov._shut)return;
    var g=lqGap(),B=lqCardRect(card),D=LQ.open,F=lqFrames(A,B,D,false),drop=document.createElement("i");drop.className="liq under";drop.setAttribute("aria-hidden","true");ov.appendChild(drop);
    var an=[drop.animate(F.drop,{duration:D,delay:g,fill:"both"}),
      drop.animate([{opacity:1,backgroundColor:"rgba(255,255,255,.98)"},{opacity:1,backgroundColor:"rgba(250,250,253,.42)",offset:.3},{opacity:1,offset:.62},{opacity:0,backgroundColor:"rgba(250,250,253,.9)"}],{duration:D,delay:g,fill:"both"}),
      card.animate(F.clip,{duration:D,delay:g,fill:"backwards"}),
      card.animate([{opacity:0},{opacity:0,offset:.16},{opacity:1,offset:.5},{opacity:1}],{duration:D,delay:g,fill:"backwards"})].concat(lqRise(card,170+g));
    var t=setTimeout(function(){drop.remove();},D+80+g);
    ov._an=ov._an.concat(an,[{cancel:function(){clearTimeout(t);drop.remove();}}]);});}
function lqHideCard(ov){
  LQ.outAt=performance.now();
  var card=ov.firstElementChild,bg=getComputedStyle(ov).backgroundColor,D=LQ.shut;ov._shut=true;ov.style.pointerEvents="none";
  var keep=ov.animate([{backgroundColor:bg},{backgroundColor:bg}],{duration:D,fill:"forwards"});ov._an=[keep];
  ov._t=setTimeout(function(){ov.hidden=true;stopAnims(ov);},D+90);
  Promise.resolve().then(function(){if(!ov._shut||ov.hidden)return;keep.cancel();
    var B=lqCardRect(card),pill=ov===tmEl&&tmPill&&!tmPill.hidden&&tmPill.getBoundingClientRect(),
      A=pill&&pill.width?{l:pill.left,t:pill.top,w:pill.width,h:pill.height}:lqIcon(ov._bead||"#dkAdd"),F=lqFrames(A,B,D,true),drop=document.createElement("i");
    drop.className="liq under";drop.setAttribute("aria-hidden","true");ov.appendChild(drop);
    var an=[drop.animate(F.drop,{duration:D,fill:"both"}),
      drop.animate([{opacity:1,backgroundColor:"rgba(250,250,253,.9)"},{opacity:1,backgroundColor:"rgba(250,250,253,.42)",offset:.45},{opacity:1,backgroundColor:"rgba(255,255,255,.98)",offset:.84},{opacity:0,backgroundColor:"rgba(255,255,255,.98)"}],{duration:D,fill:"both"}),
      card.animate(F.clip,{duration:D,fill:"both"}),
      card.animate([{opacity:1},{opacity:1,offset:.2},{opacity:0,offset:.55},{opacity:0}],{duration:D,fill:"both"}),
      ov.animate([{backgroundColor:bg},{backgroundColor:"rgba(20,18,17,0)"}],{duration:D,easing:"ease-in-out",fill:"both"})];
    [].forEach.call(card.children,function(c){an.push(c.animate([{opacity:1,transform:"none",filter:"blur(0px)"},{opacity:0,transform:"translateY(10px)",filter:"blur(5px)"}],{duration:200,easing:"ease-in",fill:"forwards"}));});
    ov._an=an.concat([{cancel:function(){drop.remove();}}]);});}

/* Sky, Reflection and Studio share one card. Changing between them leaves a copy of the old one behind to pour
   back into its icon. The copy sits after the real one in the page, so ids still find the real one first. */
function lqLeave(ov){
  if(!lqIsCard(ov))return null;
  var gh=ov.cloneNode(true),a=ov.querySelectorAll("*"),b=gh.querySelectorAll("*"),sc=[];
  [].forEach.call(a,function(n,i){if(n.scrollTop||n.scrollLeft)sc.push([b[i],n.scrollTop,n.scrollLeft]);if(n.tagName==="CANVAS"&&n.width&&n.height){try{b[i].getContext("2d").drawImage(n,0,0);}catch(x){}}});
  [].forEach.call(gh.querySelectorAll("i.liq"),function(n){n.remove();});
  gh.setAttribute("aria-hidden","true");gh.inert=true;gh.classList.add("lq-leave");gh._bead=ov._bead;
  return function(){
    document.body.appendChild(gh);sc.forEach(function(x){x[0].scrollTop=x[1];x[0].scrollLeft=x[2];});
    gh.style.zIndex=String((parseInt(getComputedStyle(ov).zIndex,10)||31)-1);gh.style.background="transparent";
    lqHideCard(gh);setTimeout(function(){gh.remove();},LQ.shut+160);
  };
}

function renderSheet(){
  var box=$("sheet"),a=selHours(),s="";
  var show=state.blk||state.newAct||state.toast||state.intEd||state.spEd;
  var was=!box.hidden,hadForm=was&&!!box.querySelector("form"),formOn=!!(state.blk||state.spEd||state.intEd||state.newAct);if(was&&!RM&&!ghostOff&&box.firstElementChild&&(!show||(hadForm&&!formOn))){if(box._lq&&!(state.blk||state.spEd||state.intEd||state.newAct))lqClose(box);else{box._lq=null;sheetGhost(box,hadForm&&!formOn?originRect(true):null);}}
  if(show&&state.blk)lastBlk={date:state.blk.date,s:state.blk.s,e:state.blk.e,isNew:state.blk.mode==="new"};
  box.hidden=!show;document.body.classList.toggle("has-sheet",!!show);
  if(show&&lqWants()&&(!was||!hadForm)){box.classList.remove("rise");Promise.resolve().then(function(){lqOpen(box);});}else if(show&&!was&&!RM){box.classList.remove("rise");void box.offsetWidth;box.classList.add("rise");clearTimeout(riseT);riseT=setTimeout(function(){box.classList.remove("rise");},900);}
  if(show&&!was&&performance.now()-touchUpAt<80)ghostAt=performance.now();/* opened by a touch: its follow-up click is coming */
  if(!show){box.innerHTML="";return;}
  if(state.toast)s+='<div class="toast" role="status"><span>'+state.toast.msg+'</span>'+(state.toast.undo&&state.undo?'<button type="button" data-sh="undo">Undo</button>':'')+'</div>';
  if(state.spEd){s+=spanForm();}
  else if(state.intEd){s+=intentForm();}
  else if(state.blk){s+=blockForm();}
  else if(state.newAct){
    s+='<form id="newForm" class="nform"><div class="sh-top"><b>New kind of time</b></div><label for="nName">Name</label><input id="nName" type="text" maxlength="24" required autocomplete="off" placeholder="Reading, Pottery, Call mum"><label for="nBusy">How busy it feels <output id="nOut">Medium</output></label><input id="nBusy" type="range" min="1" max="3" step="1" value="2"><div class="arow"><button type="submit" class="solid" id="nGo">Add</button><button type="button" data-sh="cancelnew">Cancel</button></div></form>';
  }
  box.innerHTML=s;if(show&&!was&&!RM)growFrom(box);
  if(state.spEd)wireSpan();else if(state.intEd)wireIntents();else if(state.blk)wireBlock();
  var nf=$("nBusy");if(nf){nf.addEventListener("input",function(){$("nOut").textContent=["","Light","Medium","Intense"][+nf.value];});setTimeout(function(){var ni=$("nName");if(ni)ni.focus({preventScroll:true});},30);}
}
/* ---------- intentions slate: the few things that matter for this day, week or month ---------- */
function perKey(sc,dt){return sc==="d"?dateKey(dt):sc==="w"?dateKey(weekOf(dt)[0]):dt.getFullYear()+"-"+pad2(dt.getMonth()+1);}
function slateScope(){return state.view==="day"?"d":state.view==="week"?"w":state.view==="month"?"m":null;}
function slateLabel(sc,dt){var t=tnow();
  if(sc==="d")return sameDay(dt,t)?"Today":DOW[dt.getDay()].slice(0,3)+", "+MON[dt.getMonth()].slice(0,3)+" "+dt.getDate();
  if(sc==="w"){var w0=weekOf(dt)[0];return sameDay(w0,weekOf(t)[0])?"This week":"Week of "+MON[w0.getMonth()].slice(0,3)+" "+w0.getDate();}
  return MON[dt.getMonth()]+(dt.getFullYear()!==t.getFullYear()?" "+dt.getFullYear():"");}
function intsOf(sc,key){return store.intents.filter(function(x){return x.sc===sc&&x.key===key;}).sort(function(a,b){return a.p-b.p;});}
function intBlock(it){return it.ln&&it.ln.b?findEv(it.ln.d,it.ln.b):null;}
function intGoal(it){if(!it.ln||!it.ln.g||!(it.ln.g in store.goals))return null;var dt=it.sc==="m"?null:parseKey(it.key);if(!dt)return null;var g=goalWeek(it.ln.g,dt);return {k:it.ln.g,dn:g.dn,tg:+store.goals[it.ln.g]||0};}
function intAuto(it){var ev=intBlock(it);if(ev)return ev.st===1;var g=intGoal(it);return !!(g&&g.tg>0&&g.dn>=g.tg);}
function intMet(it){return it.m===1||(it.m!==-1&&intAuto(it));}
function intSoon(it){var ev=intBlock(it),t=tnow();if(!ev||it.ln.d!==dateKey(t)||intMet(it))return null;var now=t.getHours()*60+t.getMinutes();return now>=ev.s-60&&now<ev.e?{now:now>=ev.s,ev:ev}:null;}
function slateOrder(list){
  var act=list.filter(function(x){return !intMet(x);}),met=list.filter(intMet).sort(function(a,b){return (a.mt||0)-(b.mt||0);});
  var soon=act.filter(intSoon).sort(function(a,b){return intSoon(a).ev.s-intSoon(b).ev.s;});
  return soon.concat(act.filter(function(x){return soon.indexOf(x)<0;}),met);
}
function renderSlate(){
  var el=$("slate");if(!el)return;var sc=slateScope(),dd=days[state.sel-1];
  if(!sc||!dd){el.hidden=true;return;}el.hidden=false;
  var key=perKey(sc,dd.date),list=intsOf(sc,key),lab=slateLabel(sc,dd.date),pk=sc+"|"+key;
  state.slate=state.slate||{};var S=state.slate[pk]||(state.slate[pk]={rot:0,sig:""});
  var ord=slateOrder(list),metN=list.filter(intMet).length,sig=list.filter(intMet).map(function(x){return x.id;}).join(",")+"/"+ord.map(function(x){return x.id;}).join(",");
  if(sig!==S.sig){S.sig=sig;S.rot=0;}/* when something is met or comes due, the stack settles back to its natural order */
  var n=ord.length,r=n?((S.rot%n)+n)%n:0;ord=ord.slice(r).concat(ord.slice(0,r));
  el.dataset.pk=pk;el.style.setProperty("--n",Math.max(1,n));
  var stk=el.querySelector(".sl-stack");if(!stk){el.innerHTML='<div class="sl-stack"></div>';stk=el.querySelector(".sl-stack");}
  var open=!!state.slateOpen&&n>0;el.classList.toggle("slim",!open);
  var hdr='<div class="sl-h"><span class="sl-sc">'+(sc==="d"?"Top 3 · ":"Intentions · ")+esc(lab)+'</span><span class="sl-n">'+(n?metN+' of '+n+' met':'')+'</span>'+(open?'<button type="button" class="sl-fold" data-sl="fold" aria-label="Fold the intentions">Less ▴</button>':'')+'</div>';
  if(!n){stk.innerHTML='<div class="sl-card sl-empty front" style="--i:0">'+hdr+'<p class="sl-p">Choose up to 3 things worth making time for.</p><div class="sl-f"><button type="button" class="sl-add" data-sl="edit">+ '+(open?'Add intention':'Set intentions for '+(sc==="d"?(lab==="Today"?"today":lab):sc==="w"?(lab==="This week"?"this week":lab):lab))+'</button>'+(sc==="d"&&leftOver(key).length?'<button type="button" class="sl-add" data-sl="carry">Carry over '+leftOver(key).length+'</button>':'')+'</div></div>';stk.style.setProperty("--n",1);slatePics();return;}
  stk.querySelectorAll(".sl-empty").forEach(function(x){x.remove();});
  var keep={};
  ord.forEach(function(it,i){
    keep[it.id]=1;var c=stk.querySelector('.sl-card[data-id="'+it.id+'"]');
    if(!c){c=document.createElement("div");c.className="sl-card";c.dataset.id=it.id;c.style.setProperty("--i",n);stk.appendChild(c);void c.offsetWidth;}
    var met=intMet(it),soon=intSoon(it),ev=intBlock(it),g=intGoal(it),meta="";
    if(met)meta=it.m===1?"Met":"Met · "+(ev?"its block is done":"goal reached");
    else if(soon)meta=(soon.now?"Now · "+esc(soon.ev.label)+" until "+fmtClock2(soon.ev.e):"Up next · "+esc(soon.ev.label)+" at "+fmtClock2(soon.ev.s));
    else if(ev)meta="Linked to "+esc(ev.label)+" · "+fmtRange(ev.s,ev.e);
    else if(g)meta=esc(goalLabel(g.k))+" · "+fmtH(+g.dn.toFixed(2))+" of "+g.tg+" h this week";
    else meta="Priority "+(list.indexOf(it)+1);
    c.className="sl-card"+(met?" met":"")+(soon?" soon":"")+(i===0?" front":"");
    c.setAttribute("aria-hidden",i===0?"false":"true");
    if(i===0&&!open){c.setAttribute("role","button");c.setAttribute("tabindex","0");c.setAttribute("aria-label",it.t+". "+meta.replace(/<[^>]+>/g,"")+". "+metN+" of "+n+" met. Open the intentions");}else{c.removeAttribute("role");c.removeAttribute("tabindex");c.removeAttribute("aria-label");}
    c.innerHTML=hdr+'<div class="sl-b"><button type="button" class="sl-chk" data-sl="met" data-id="'+it.id+'" aria-pressed="'+met+'" aria-label="'+(met?"Mark not met: ":"Mark met: ")+esc(it.t)+'"'+(i?' tabindex="-1"':'')+'><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9.5l3.2 3.2L14 5.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="sl-tx"><b>'+esc(it.t)+'</b><small>'+meta+'</small></div><span class="sl-cnt" aria-hidden="true">'+(soon?(soon.now?"Now":"Up next")+(n>1?" · ":" "):"")+(n>1?(i+1)+' of '+n+' ':'')+'›</span></div>'+
      '<div class="sl-f"><span class="sl-dots" aria-hidden="true">'+ord.map(function(x,j){return '<i class="'+(j===0?'on':'')+(intMet(x)?' m':'')+'"></i>';}).join("")+'</span>'+(n>1?'<span class="sl-hint">Swipe to shuffle</span>':'')+'<button type="button" data-sl="edit"'+(i?' tabindex="-1"':'')+'>'+(n<3?'Edit · add':'Edit')+'</button></div>';
    c.style.setProperty("--i",i);c.style.zIndex=String(10-i);c.style.transform="";c.classList.remove("fly","flyr");
  });
  stk.querySelectorAll(".sl-card[data-id]").forEach(function(x){if(!keep[x.dataset.id])x.remove();});
  stk.style.setProperty("--n",n);slatePics();
}
function fmtClock2(m){return fmtRange(m,m+1).split(/\s*[–-]\s*/)[0];}
function slateRot(d){var el=$("slate"),S=state.slate&&state.slate[el.dataset.pk];if(!S)return;var fr=el.querySelector(".sl-card.front");
  if(fr&&!RM&&d>0){fr.classList.add("fly");setTimeout(function(){S.rot+=d;renderSlate();},200);}else{S.rot+=d;renderSlate();}}
function toggleMet(id){var it=store.intents.filter(function(x){return x.id===id;})[0];if(!it)return;snapshot();
  if(intMet(it)){it.m=intAuto(it)?-1:0;}else{it.m=1;it.mt=Date.now();}
  saveStore();var met=intMet(it),fr=$("slate").querySelector(".sl-card.front");
  if(met&&fr&&!RM){fr.classList.add("met","fly");setTimeout(renderSlate,240);}else renderSlate();
  toast((met?"Met: ":"Not met yet: ")+esc(it.t),true);}
function openIntents(){var sc=slateScope(),dd=days[state.sel-1];if(!sc||!dd)return;var key=perKey(sc,dd.date);
  ghostOff=true;if(state.blk)closeBlock();ghostOff=false;state.spEd=null;setOrigin(null,'#slate .sl-card.front');
  state.intEd={sc:sc,key:key,label:slateLabel(sc,dd.date),list:intsOf(sc,key).map(function(x){return {id:x.id,t:x.t,ln:x.ln,m:x.m,mt:x.mt};})};
  if(!state.intEd.list.length)state.intEd.list.push({id:newId(),t:"",ln:null,m:0,mt:0});
  renderSheet();setTimeout(function(){var q=document.querySelector("#sheet .iin");if(q&&!q.value)q.focus({preventScroll:true});},40);}
function intLinkOpts(E){var o=[["","No link"]];
  if(E.sc==="d")eventsOn(E.key).slice().sort(function(a,b){return a.s-b.s;}).forEach(function(ev){o.push(["b:"+ev.id,"Block · "+ev.label+" · "+fmtRange(ev.s,ev.e)]);});
  if(E.sc!=="m")Object.keys(store.goals).forEach(function(k){o.push(["g:"+k,"Goal · "+goalLabel(k)+" ("+store.goals[k]+" h a week)"]);});
  return o;}
function intentForm(){var E=state.intEd,opts=intLinkOpts(E),s='';
  s+='<form id="intForm" class="nform" novalidate><div class="sh-top"><b>Intentions</b><span>'+esc(E.label)+' · up to 3, most important first</span><button type="button" class="xclose sm" data-sh="iclose" aria-label="Close">&times;</button></div>';
  s+='<ol class="ilist">'+E.list.map(function(it,i){var v=it.ln?(it.ln.b?"b:"+it.ln.b:"g:"+it.ln.g):"";
    return '<li data-i="'+i+'"><button type="button" class="igrip" data-i="'+i+'" aria-label="Priority '+(i+1)+'. Drag, or use the arrow keys, to move it">'+(i+1)+'</button><div class="ifl"><input class="iin" data-i="'+i+'" type="text" maxlength="80" autocomplete="off" autocapitalize="sentences" placeholder="e.g. Finish the portfolio draft" aria-label="Intention '+(i+1)+'" value="'+esc(it.t)+'">'+
      (opts.length>1?'<select class="isel" data-i="'+i+'" aria-label="Link intention '+(i+1)+'">'+opts.map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===v?' selected':'')+'>'+esc(o[1])+'</option>';}).join("")+'</select>':'')+'</div><button type="button" class="xclose sm" data-sh="idel" data-i="'+i+'" aria-label="Remove intention '+(i+1)+'">&times;</button></li>';}).join("")+'</ol>';
  if(E.list.length<3)s+='<button type="button" class="linkb" data-sh="iadd">+ Add intention</button>';
  s+='<p class="note">A linked intention is met when its block is marked done, or when the goal’s weekly hours are reached. You can always tick it yourself.</p><p class="note bmsg" id="iMsg" role="alert"></p><div class="arow"><button type="submit" class="solid">Save</button><button type="button" data-sh="iclose">Cancel</button></div></form>';
  return s;}
function wireIntents(){var E=state.intEd;
  document.querySelectorAll("#sheet .iin").forEach(function(inp){inp.addEventListener("input",function(){E.list[+inp.dataset.i].t=inp.value;});});
  document.querySelectorAll("#sheet .isel").forEach(function(se){se.addEventListener("change",function(){var v=se.value,it=E.list[+se.dataset.i];it.ln=!v?null:v[0]==="b"?{b:v.slice(2),d:E.key}:{g:v.slice(2)};if(it.m===-1)it.m=0;});});
  var moveIt=function(i,j){if(j<0||j>=E.list.length||i===j)return;var x=E.list.splice(i,1)[0];E.list.splice(j,0,x);renderSheet();var g=document.querySelector('#sheet .igrip[data-i="'+j+'"]');if(g)g.focus({preventScroll:true});};
  document.querySelectorAll("#sheet .igrip").forEach(function(gr){
    gr.addEventListener("keydown",function(e){var i=+gr.dataset.i;if(e.key==="ArrowUp"){e.preventDefault();moveIt(i,i-1);}else if(e.key==="ArrowDown"){e.preventDefault();moveIt(i,i+1);}});
    gr.addEventListener("pointerdown",function(e){var li=gr.closest("li"),i0=+gr.dataset.i,y0=e.clientY,h=li.offsetHeight+8,cur=i0;gr.setPointerCapture(e.pointerId);li.classList.add("dragging");
      var mv=function(ev){var dy=ev.clientY-y0;li.style.transform="translateY("+dy+"px)";cur=clamp(i0+Math.round(dy/h),0,E.list.length-1);};
      var up=function(){gr.removeEventListener("pointermove",mv);gr.removeEventListener("pointerup",up);gr.removeEventListener("pointercancel",up);li.classList.remove("dragging");li.style.transform="";if(cur!==i0)moveIt(i0,cur);};
      gr.addEventListener("pointermove",mv);gr.addEventListener("pointerup",up);gr.addEventListener("pointercancel",up);});
  });}
function saveIntents(){var E=state.intEd;if(!E)return;var keep=E.list.filter(function(x){return String(x.t||"").trim();}).slice(0,3);
  snapshot();store.intents=store.intents.filter(function(x){return !(x.sc===E.sc&&x.key===E.key);});
  keep.forEach(function(x,i){var it=normInt({id:x.id,sc:E.sc,key:E.key,t:x.t,p:i,m:x.m,mt:x.mt,ln:x.ln});if(it)store.intents.push(it);});
  saveStore();state.intEd=null;renderSheet();if(state.slate)delete state.slate[E.sc+"|"+E.key];renderSlate();
  toast(keep.length?"Saved "+keep.length+(keep.length===1?" intention":" intentions")+" for "+esc(E.label):"Cleared the intentions for "+esc(E.label),true);}
(function(){
  var el=$("slate");if(!el)return;
  var setOpen=function(v){state.slateOpen=v;renderSlate();};
  el.addEventListener("click",function(e){if(el.dataset.swiped)return;var b=e.target.closest("[data-sl]");
    if(!b){if(el.classList.contains("slim")&&e.target.closest(".sl-card.front[data-id]"))setOpen(true);return;}
    if(b.dataset.sl==="carry")carryOver(el.dataset.pk.slice(2));else if(b.dataset.sl==="edit")openIntents();else if(b.dataset.sl==="met")toggleMet(b.dataset.id);else if(b.dataset.sl==="fold")setOpen(false);});
  el.addEventListener("keydown",function(e){var c=e.target.closest(".sl-card.front[role=button]");if(c&&e.target===c&&(e.key==="Enter"||e.key===" ")){e.preventDefault();setOpen(true);}});
  /* pull down on the strip to open it, push up on the stack to fold it */
  var pt=null;
  el.addEventListener("touchstart",function(e){pt=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,done:false}:null;},{passive:true});
  el.addEventListener("touchmove",function(e){if(!pt||pt.done)return;var dx=e.touches[0].clientX-pt.x,dy=e.touches[0].clientY-pt.y;if(Math.abs(dx)>18)return;
    var slim=el.classList.contains("slim");if(slim&&dy>28&&el.querySelector(".sl-card[data-id]")){pt.done=true;setOpen(true);}else if(!slim&&dy<-36&&!e.target.closest(".sl-b")){pt.done=true;setOpen(false);}},{passive:true});
  var sw=null;
  el.addEventListener("pointerdown",function(e){var c=e.target.closest(".sl-card.front");if(!c||e.target.closest("button")||!c.dataset.id)return;if(+getComputedStyle(el).getPropertyValue("--n")<2)return;
    sw={x:e.clientX,y:e.clientY,c:c,id:e.pointerId,dx:0,on:false};});
  el.addEventListener("pointermove",function(e){if(!sw||e.pointerId!==sw.id)return;var dx=e.clientX-sw.x,dy=e.clientY-sw.y;
    if(!sw.on){if(Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.3){sw.on=true;try{sw.c.setPointerCapture(e.pointerId);}catch(x){}sw.c.classList.add("dragging");}else if(Math.abs(dy)>12){sw=null;return;}else return;}
    sw.dx=dx;sw.c.style.transform="translateX("+dx+"px) rotate("+(dx*.03).toFixed(2)+"deg)";});
  var end=function(e){if(!sw||e.pointerId!==sw.id)return;var s0=sw;sw=null;if(!s0.on)return;s0.c.classList.remove("dragging");el.dataset.swiped="1";setTimeout(function(){delete el.dataset.swiped;},60);
    if(Math.abs(s0.dx)>60){if(s0.dx<0)slateRot(1);else{s0.c.style.transform="";slateRot(-1);}}else s0.c.style.transform="";};
  el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end);
  /* time brings a linked intention forward: look again every minute */
  setInterval(function(){if(!document.hidden)renderSlate();},60000);
})();
/* ---------- the day's top 3: intentions, ranked, linked to blocks ---------- */
function rankOf(key,id){var l=intsOf("d",key),i;for(i=0;i<l.length;i++)if(l[i].ln&&l[i].ln.b===id)return i+1;return 0;}
function rankTag(key,id){var n=rankOf(key,id);return n?'<i class="rank" aria-label="Priority '+n+'">'+n+'</i>':'';}
function topRow(B){var d=parseKey(B.orig),n=rankOf(B.orig,B.id),full=intsOf("d",B.orig).length>=3,
    day=sameDay(d,tnow())?"today":DOW[d.getDay()].slice(0,3)+" "+MON[d.getMonth()].slice(0,3)+" "+d.getDate();
  if(n)return '<span class="toprow-t"><i class="rank">'+n+'</i> Priority '+n+' for '+esc(day)+'</span>'+(n>1?'<button type="button" class="chipb" data-top="up">Move up</button>':'')+'<button type="button" class="chipb" data-top="off">Remove</button>';
  return full?'<span class="toprow-t">The top 3 for '+esc(day)+' is full</span>':'<button type="button" class="chipb" data-top="on">★ Make it a top 3 for '+esc(day)+'</button>';}
function setPri(list){list.forEach(function(x,i){x.p=i;});}
document.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("#sheet [data-top]");if(!b||!state.blk)return;e.preventDefault();
  var B=state.blk,a=b.dataset.top,l=intsOf("d",B.orig),i=rankOf(B.orig,B.id)-1;
  if(a==="on"&&i<0&&l.length<3){var it=normInt({id:newId(),sc:"d",key:B.orig,t:B.text||"Block",p:l.length,ln:{b:B.id,d:B.orig}});if(it)store.intents.push(it);}
  else if(a==="off"&&i>=0){store.intents=store.intents.filter(function(x){return x!==l[i];});l.splice(i,1);setPri(l);}
  else if(a==="up"&&i>0){var m=l.splice(i,1)[0];l.splice(i-1,0,m);setPri(l);}
  saveStore();B.sdirty=true;var box=$("bTop");if(box)box.innerHTML=topRow(B);renderSlate();drawOverlay();});
function leftOver(key){var y=dateKey(addDays(parseKey(key),-1)),have=intsOf("d",key).map(function(x){return x.t.toLowerCase();});
  return intsOf("d",y).filter(function(x){return !intMet(x)&&have.indexOf(x.t.toLowerCase())<0;}).slice(0,Math.max(0,3-have.length));}
function carryOver(key){var l=leftOver(key),n=intsOf("d",key).length;if(!l.length)return;snapshot();
  l.forEach(function(x,i){var it=normInt({id:newId(),sc:"d",key:key,t:x.t,p:n+i,ln:x.ln&&x.ln.g?{g:x.ln.g}:null});if(it)store.intents.push(it);});
  saveStore();if(state.slate)delete state.slate["d|"+key];renderSlate();toast("Carried over "+l.length+" from the day before",true);}

/* ---------- timers: one at a time, kept on this device, timed by the clock so leaving the app loses nothing ---------- */
var TMKEY="glassplanner.v10.tm",tm=null,tmAc=null,tmLock=null,tmEl=null,tmPill=null,tmTick=0,tmMin=25,tmLast=0;
try{tm=JSON.parse(localStorage.getItem(TMKEY))||null;if(tm&&!(tm.total>0))tm=null;}catch(x){tm=null;}
function tmSave(){try{if(tm)localStorage.setItem(TMKEY,JSON.stringify(tm));else localStorage.removeItem(TMKEY);}catch(x){}}
function tmLeft(){return !tm?0:tm.end?Math.max(0,tm.end-Date.now()):tm.left;}
function tmSpent(){return tm?tm.total-tmLeft():0;}
function tmClock(ms){var s=Math.ceil(ms/1000),h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+":"+pad2(m):m)+":"+pad2(s%60);}
function tmSound(){try{var C=window.AudioContext||window.webkitAudioContext;if(C&&!tmAc)tmAc=new C();if(tmAc&&tmAc.state==="suspended")tmAc.resume();}catch(x){}}
function tmChime(){if(navigator.vibrate)navigator.vibrate([200,90,200]);if(!tmAc)return;
  [0,.28,.56].forEach(function(at,i){var o=tmAc.createOscillator(),g=tmAc.createGain(),t=tmAc.currentTime+at;o.frequency.value=[660,880,1320][i];g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.25,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.6);o.connect(g);g.connect(tmAc.destination);o.start(t);o.stop(t+.65);});}
function tmWake(){var want=tm&&tm.end&&!document.hidden;
  if(want&&!tmLock&&navigator.wakeLock){tmLock=true;navigator.wakeLock.request("screen").then(function(l){tmLock=l;l.addEventListener("release",function(){tmLock=null;});tmWake();},function(){tmLock=null;});}
  else if(!want&&tmLock&&tmLock.release){tmLock.release();tmLock=null;}}
function tmStart(o){tmSound();tm={label:o.label||"Timer",total:o.ms,end:Date.now()+o.ms,left:o.ms,key:o.key||null,id:o.id||null,done:false};tmSave();tmRun();tmPaint();}
function tmRun(){clearInterval(tmTick);tmTick=0;if(tm&&tm.end){tmTick=setInterval(tmBeat,500);}tmWake();}
function tmBeat(){if(!tm){tmRun();return;}
  if(tm.end&&Date.now()>=tm.end){tm.end=0;tm.left=0;tm.done=true;tmSave();tmRun();tmChime();tmOpen();return;}
  tmPaint(true);if(state.view==="day"&&tm.id&&Date.now()-tmLast>5000){tmLast=Date.now();drawOverlay();}}
function tmStop(){tmBusy="";tm=null;tmSave();tmRun();tmPaint();drawOverlay();}
/* time spent on a block is recorded as its actual time, which weekly goal hours already count */
var tmBusy="";
function tmAt(){if(!tm||!tm.id)return null;var p=[tm,tm.was],i,ev;for(i=0;i<2;i++)if(p[i]&&(ev=findEv(p[i].key,p[i].id)))return {ev:ev,key:p[i].key,id:p[i].id};return null;}
function tmLog(){var at=tmAt();if(!at){tmStop();tmClose();return;}var ev=at.ev,mins=Math.round(tmSpent()/60000);
  if(ev&&mins>0){snapshot();var tot=mins+(ev.st===1&&ev.am?ev.am:0);setEvAm(at.key,at.id,Math.min(1440,tot));setEvSt(at.key,at.id,1);saveStore();}
  var label=tm.label;tmStop();tmClose();reloadAll();if(ev&&mins>0)toast("Logged "+mins+" min on "+esc(label),true);}
function tmBody(){
  if(tm){var over=tm.done,f=1-tmLeft()/tm.total;
    return (tmBusy?'<p class="note" role="status">A timer is already running. Log or cancel it first, then start “'+esc(tmBusy)+'”.</p>':'')+'<div class="tmface'+(over?' over':'')+'"><div class="tmslat" aria-hidden="true"><i id="tmFill" style="height:'+((1-f)*100).toFixed(1)+'%"></i></div><div><b id="tmNum" role="timer">'+(over?"Time’s up":tmClock(tmLeft()))+'</b><span>'+esc(tm.label)+(tm.end||over?'':' · paused')+'</span></div></div>'+
      '<div class="arow">'+(over?'':'<button type="button" class="solid" data-tm="pause">'+(tm.end?'Pause':'Resume')+'</button>')+(tmAt()?'<button type="button"'+(over?' class="solid"':'')+' data-tm="log">Log it as done</button>':'')+'<button type="button" data-tm="add">+5 min</button><button type="button" data-tm="cancel">'+(over?'Dismiss':'Cancel')+'</button></div>'+
      '<p class="note">The chime only sounds while Glasspiece is open. The screen is kept awake where your phone allows it.</p>';}
  var t=tnow(),key=dateKey(t),now=t.getHours()*60+t.getMinutes(),evs=eventsOn(key).filter(function(ev){return ev.e>now&&!ev.st;}).sort(function(a,b){return a.s-b.s;}).slice(0,4);
  return '<p class="blab">Quick timer</p><div class="chips" role="group" aria-label="Minutes">'+[5,10,25,45].map(function(m){return '<button type="button" class="chipb" data-tm="pick" data-m="'+m+'" aria-pressed="'+(tmMin===m)+'">'+m+' min</button>';}).join("")+'</div>'+
    '<div class="tmrow"><label>Minutes<input id="tmM" type="number" inputmode="numeric" min="1" max="600" value="'+tmMin+'"></label><label class="grow">What for (optional)<input id="tmL" type="text" maxlength="60" autocomplete="off" placeholder="Stretch, tea, one email"></label></div>'+
    '<div class="arow"><button type="button" class="solid" data-tm="go">Start</button></div>'+
    (evs.length?'<p class="blab">Or time a block today</p><ul class="tmlist">'+evs.map(function(ev){return '<li><button type="button" data-tm="blk" data-id="'+esc(ev.id)+'"><span>'+rankTag(key,ev.id)+esc(ev.label)+'</span><small>'+fmtRange(ev.s,ev.e)+'</small></button></li>';}).join("")+'</ul>':'');}
function tmBlockMs(ev,key){var t=tnow(),now=t.getHours()*60+t.getMinutes();return ((key===dateKey(t)&&now>=ev.s&&now<ev.e)?ev.e-now:ev.e-ev.s)*60000;}
function tmPaint(beat){
  var shown=tmEl&&!tmEl.hidden&&!tmEl._shut;
  if(shown){if(beat&&tm){var n=$("tmNum"),f=$("tmFill");if(n&&!tm.done)n.textContent=tmClock(tmLeft());if(f)f.style.height=(tmLeft()/tm.total*100).toFixed(1)+"%";}else if(!beat)$("tmBody").innerHTML=tmBody();}
  document.body.classList.toggle("has-timer",!!tm);
  if(tmPill){tmPill.hidden=!tm||shown;if(tm){var tx=(tm.done?"Time’s up":tmClock(tmLeft())+(tm.end?"":" ❚❚"))+" · "+tm.label;if(tmPill.textContent!==tx)tmPill.textContent=tx;}}}
var dockSync=function(){};
function tmOpen(){if(!tmEl)return;closeMore();hidePeek();reveal(tmEl);$("tmBody").innerHTML=tmBody();if(tmPill)tmPill.hidden=true;$("tmClose").focus({preventScroll:true});dockSync();}
function tmClose(){tmBusy="";if(!tmEl||tmEl.hidden||tmEl._shut)return;if(tmPill&&tm){tmPill.hidden=false;tmEl._home=tmPill;}shut(tmEl);if(tmPill)tmPill.hidden=!tm;dockSync();}
(function(){
  tmEl=document.createElement("div");tmEl.id="timer";tmEl.className="more";tmEl.hidden=true;
  tmEl.innerHTML='<div class="more-card" role="dialog" aria-modal="true" aria-labelledby="tmT"><div class="fd-head"><h2 id="tmT">Timer</h2><button type="button" id="tmClose" class="xclose" aria-label="Close timer">&times;</button></div><div id="tmBody"></div></div>';
  document.body.appendChild(tmEl);
  tmPill=document.createElement("button");tmPill.type="button";tmPill.id="tmPill";tmPill.hidden=true;tmPill.setAttribute("aria-label","Open the running timer");document.body.appendChild(tmPill);
  var dock=document.querySelector(".dock"),b=document.createElement("button");b.type="button";b.id="tmTab";
  b.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 3h5"/></g></svg>Timer';
  dock.appendChild(b);
  b.addEventListener("click",function(){if(state.tool)closeTool();if(state.blk)closeBlock();if(tmEl&&!tmEl.hidden&&!tmEl._shut)tmClose();else tmOpen();});
  tmPill.addEventListener("click",tmOpen);$("tmClose").addEventListener("click",tmClose);
  (function(){
    var still=window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches;
    function el(t,c){var x=document.createElement(t);x.className=c;return x;}
    /* view switch: one thumb that slides, like an on/off control */
    var seg=document.querySelector(".lvseg"),thumb=el("i","lv-thumb");thumb.setAttribute("aria-hidden","true");seg.insertBefore(thumb,seg.firstChild);
    function place(){var b=seg.querySelector('[aria-pressed="true"]');thumb.style.opacity=b?1:0;if(!b||!b.offsetWidth)return;thumb.style.width=b.offsetWidth+"px";thumb.style.height=b.offsetHeight+"px";thumb.style.top=b.offsetTop+"px";thumb.style.transform="translateX("+b.offsetLeft+"px)";}
    new MutationObserver(place).observe(seg,{subtree:true,attributes:true,attributeFilter:["aria-pressed"]});
    (function(){var lw=innerWidth;window.addEventListener("resize",function(){if(innerWidth!==lw){lw=innerWidth;place();}});})();if(document.fonts)document.fonts.ready.then(place);place();requestAnimationFrame(function(){seg.classList.add("glide");});
    /* views and dates: the old one recedes, then the new one settles in */
    var col=document.querySelector(".board-col"),h1=document.querySelector("header h1"),run=null,pass=false;
    function stage(){return [].filter.call(col.children,function(x){return x!==seg&&!x.hidden;}).concat([document.getElementById("detail")||document.querySelector("section.detail"),$("agenda"),h1]).filter(Boolean);}
    function tween(list,frames,o){return list.map(function(x){return x.animate(frames,o);});}
    function go(btn,dx,s){
      if(run){var r=run;run=null;r.now();}
      var out=tween(stage(),[{opacity:1,transform:"none"},{opacity:0,transform:"translateX("+(-dx*.6)+"px) scale("+(2-s)+")"}],{duration:200,easing:"cubic-bezier(.4,0,1,1)",fill:"forwards"});
      var done=false;
      function swap(){if(done)return;done=true;pass=true;btn.click();pass=false;out.forEach(function(x){x.cancel();});tween(stage(),[{opacity:0,transform:"translateX("+dx+"px) scale("+s+")"},{opacity:1,transform:"none"}],{duration:620,easing:"cubic-bezier(.16,.84,.24,1)",fill:"backwards"});}
      var t=setTimeout(function(){run=null;swap();},200);run={now:function(){clearTimeout(t);swap();}};}
    var ORDER=["day","week","month","year"];
    document.addEventListener("click",function(e){
      if(pass||still||!col.animate||state.tool)return;var b=e.target.closest&&e.target.closest(".lvseg [data-lv],#prev,#next,#today");if(!b)return;
      if(b.dataset.lv){if(b.dataset.lv===state.view&&!run)return;var wider=ORDER.indexOf(b.dataset.lv)>ORDER.indexOf(state.view);
        e.stopPropagation();e.preventDefault();var x=b;thumb.style.transform="translateX("+x.offsetLeft+"px)";[].forEach.call(seg.querySelectorAll("button"),function(q){q.classList.toggle("lv-on",q===x);});seg.classList.add("moving");
        go(b,0,wider?1.035:.965);setTimeout(function(){seg.classList.remove("moving");place();},230);return;}
      e.stopPropagation();e.preventDefault();go(b,b.id==="prev"?-28:b.id==="next"?28:0,b.id==="today"?.975:1);},true);
    (function(){var acts=document.querySelector(".hact"),find=$("srchBtn"),row=document.querySelector(".hrow2"),nav=document.querySelector(".segrow .nav");
      if(acts&&find)acts.insertBefore(find,acts.lastElementChild);
      if(row&&nav){row.insertBefore(nav,$("moonbox"));var sr=find&&document.querySelector(".segrow");if(sr)sr.classList.add("moved");}
      if(typeof fitTitle==="function")fitTitle();
      /* swipe the month to move in time; the arrows stay for keyboard and screen readers only */
      var zone=row&&row.querySelector(".ttl"),h1=$("title");if(!zone||!nav)return;
      var x0=0,y0=0,id=null,axis=0,dx=0;
      function rest(){h1.style.transition="transform .42s cubic-bezier(.22,1,.36,1),opacity .3s";h1.style.transform="";h1.style.opacity="";}
      zone.addEventListener("pointerdown",function(e){if(id!==null||state.tool||(e.pointerType==="mouse"&&e.button))return;id=e.pointerId;x0=e.clientX;y0=e.clientY;axis=0;dx=0;h1.style.transition="none";});
      zone.addEventListener("pointermove",function(e){if(e.pointerId!==id)return;var mx=e.clientX-x0,my=e.clientY-y0;
        if(!axis){if(Math.abs(mx)<8&&Math.abs(my)<8)return;axis=Math.abs(mx)>Math.abs(my)?1:2;if(axis===1)try{zone.setPointerCapture(id);}catch(x){}}
        if(axis!==1)return;dx=mx;var pull=Math.sign(mx)*Math.min(56,Math.abs(mx)*.5);h1.style.transform="translateX("+pull+"px)";h1.style.opacity=String(1-Math.min(.45,Math.abs(mx)/300));});
      function end(e){if(e.pointerId!==id)return;id=null;var go=e.type==="pointerup"&&axis===1&&Math.abs(dx)>=44,to=dx<0?"next":"prev";rest();if(go)$(to).click();}
      zone.addEventListener("pointerup",end);zone.addEventListener("pointercancel",end);
      /* show the gesture once */
      try{if(!localStorage.getItem("glassplanner.v10.swipe")&&h1.animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){localStorage.setItem("glassplanner.v10.swipe","1");
        h1.animate([{transform:"none"},{transform:"translateX(-14px)",offset:.3},{transform:"translateX(8px)",offset:.65},{transform:"none"}],{duration:1100,delay:900,easing:"ease-in-out"});}}catch(x){}
      })();
    /* the menu: fixed order, one white pill that glides, and it rolls away */
    var bar=document.querySelector(".dock"),KEY="glassplanner.v10.dock";
    function ico(p){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';}
    var ICON={today:'<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/>',sky:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',reflect:'<path d="M5 20v-7M12 20V4M19 20v-10"/>',studio:'<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.9-.8 1.9-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.6" cy="12.4" r="1.25" fill="currentColor" stroke="none"/><circle cx="9.4" cy="8.2" r="1.25" fill="currentColor" stroke="none"/><circle cx="14" cy="7.5" r="1.25" fill="currentColor" stroke="none"/><circle cx="17" cy="11" r="1.25" fill="currentColor" stroke="none"/>',timer:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 3h5"/>'};
    var today=el("button","");today.type="button";today.id="dkToday";bar.insertBefore(today,bar.firstChild);
    var btns=[today,bar.querySelector('[data-tool="sky"]'),bar.querySelector('[data-tool="reflect"]'),bar.querySelector('[data-tool="studio"]'),$("tmTab")],names=["Today","Sky","Reflection","Studio","Timer"];
    ["today","sky","reflect","studio","timer"].forEach(function(k,i){btns[i].innerHTML=ico(ICON[k])+'<span>'+names[i]+'</span>';btns[i].setAttribute("aria-label",names[i]);});
    var pill=el("i","dk-pill"),sep=el("i","dk-sep"),plus=el("button","dk-plus"),fold=el("button","dk-fold");
    plus.type=fold.type="button";plus.id="dkAdd";plus.setAttribute("aria-label","Add an event");plus.innerHTML=ico('<path d="M12 5v14M5 12h14"/>');fold.innerHTML=ico('<path d="M15 5l-7 7 7 7"/>');
    bar.insertBefore(pill,bar.firstChild);bar.insertBefore(fold,pill.nextSibling);bar.appendChild(sep);bar.appendChild(plus);
    var open=true;try{open=localStorage.getItem(KEY)!=="folded";}catch(e){}
    function timerUp(){return !!tmEl&&!tmEl.hidden&&!tmEl._shut;}
    dockSync=function(){
      var sel=timerUp()?4:state.tool?Math.max(0,["today","sky","reflect","studio"].indexOf(state.tool)):0;
      document.body.classList.toggle("dk-timer",timerUp());
      var full=Math.min(372,window.innerWidth-16),small=full<340,pw=small?40:46,fw=small?26:30,label=btns[sel].querySelector("span");
      var sw=small?46:Math.ceil(label.scrollWidth)+50,room=full-12-fw-pw-9-sw,ow=room/4,x=6+fw;
      bar.style.width=(open?full:64)+"px";bar.style.setProperty("--dx",open?"0px":(-Math.max(0,(document.documentElement.clientWidth-64)/2-14))+"px");bar.classList.toggle("folded",!open);bar.classList.toggle("small",small);
      btns.forEach(function(b,i){var on=i===sel,w=on?sw:ow;b.style.left=x+"px";b.style.width=w+"px";if(on){b.setAttribute("aria-current","page");pill.style.left=x+"px";pill.style.width=w+"px";}else b.removeAttribute("aria-current");b.tabIndex=open?0:-1;x+=w;});
      sep.style.left=(x+4)+"px";plus.style.left=(full-6-pw)+"px";plus.style.width=plus.style.height=pw+"px";plus.tabIndex=open?0:-1;
      fold.style.width=(open?fw:52)+"px";fold.style.left=(open?4:6)+"px";fold.setAttribute("aria-label",open?"Roll the menu away":"Open the menu");fold.setAttribute("aria-expanded",String(open));};
    bar.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;if(b.dataset.tool&&timerUp())tmClose();if(b.dataset.tool||b.id==="tmTab"||b.id==="dkToday")sheetShut();},true);
    function sheetShut(){if(!sheetUp())return;var c=sheet.querySelector('[aria-label="Close"]')||sheet.querySelector(".xclose:not(.sm)");if(c)c.click();else closeBlock();}
    fold.addEventListener("click",function(){open=!open;try{localStorage.setItem(KEY,open?"open":"folded");}catch(e){}dockSync();});
    today.addEventListener("click",function(){if(state.blk)closeBlock();if(state.tool){closeTool();return;}if(timerUp()){tmClose();return;}$("today").click();dockSync();});
    var sheet=$("sheet");
    function sheetUp(){return !!sheet&&!sheet.hidden&&!!(state.blk||state.spEd||state.intEd||state.newAct);}
    function plusSync(){var on=sheetUp();plus.classList.toggle("x",on);plus.setAttribute("aria-label",on?"Close":"Add an event");plus.setAttribute("aria-expanded",String(on));}
    if(sheet){new MutationObserver(plusSync).observe(sheet,{attributes:true,attributeFilter:["hidden"],childList:true});plusSync();}
    plus.addEventListener("click",function(){if(sheetUp()){var c=sheet.querySelector('[aria-label="Close"]')||sheet.querySelector(".xclose:not(.sm)");if(c)c.click();else closeBlock();return;}if(state.tool)closeTool();if(timerUp())tmClose();if(state.blk)closeBlock();if(state.view==="year")setLevel("day",state.anchor,null);openBlock({from:plus});});
    (function(){var lw=innerWidth;window.addEventListener("resize",function(){if(innerWidth!==lw){lw=innerWidth;dockSync();}});})();dockSync();requestAnimationFrame(function(){bar.classList.add("glide");});if(document.fonts)document.fonts.ready.then(dockSync);
  })();
  tmEl.addEventListener("click",function(e){
    if(e.target===tmEl){tmClose();return;}
    var x=e.target.closest("[data-tm]");if(!x)return;var a=x.dataset.tm;
    if(a==="pick"){tmMin=+x.dataset.m;$("tmM").value=tmMin;tmEl.querySelectorAll('[data-tm="pick"]').forEach(function(c){c.setAttribute("aria-pressed",String(c===x));});return;}
    if(a==="go"){var m=Math.round(+$("tmM").value);if(!(m>=1&&m<=600)){$("tmM").focus();return;}tmMin=m;tmStart({ms:m*60000,label:$("tmL").value.trim()||m+" min timer"});return;}
    if(a==="blk"){var k=dateKey(tnow()),ev=findEv(k,x.dataset.id);if(ev){tmStart({ms:tmBlockMs(ev,k),label:ev.label,key:k,id:ev.id});drawOverlay();}return;}
    if(!tm)return;
    if(a==="pause"){tmSound();if(tm.end){tm.left=tmLeft();tm.end=0;}else tm.end=Date.now()+tm.left;}
    else if(a==="add"){tmSound();var left=tmLeft()+300000;tm.total+=300000;tm.left=left;if(tm.end||tm.done)tm.end=Date.now()+left;tm.done=false;}
    else if(a==="cancel"){tmStop();tmClose();return;}
    else if(a==="log"){tmLog();return;}
    tmSave();tmRun();tmPaint();});
  document.addEventListener("click",function(e){
    var s=e.target.closest&&e.target.closest('#sheet [data-tmstart]');if(!s||!state.blk)return;e.preventDefault();
    var B=state.blk,ev=findEv(B.orig,B.id);if(!ev)return;if(tm){tmBusy=(tm.id===ev.id&&tm.key===B.orig)?"":ev.label;ghostOff=true;closeBlock();ghostOff=false;tmOpen();return;}tmStart({ms:tmBlockMs(ev,B.orig),label:ev.label,key:B.orig,id:ev.id});ghostOff=true;closeBlock();ghostOff=false;tmOpen();});
  document.addEventListener("visibilitychange",function(){if(!document.hidden&&tm){tmBeat();}tmWake();});
  setTimeout(function(){if(!tm)return;if(tm.end&&Date.now()>=tm.end){tm.end=0;tm.left=0;tm.done=true;tmSave();}tmRun();tmPaint();if(tm.done)tmOpen();},0);
})();
/* ---------- blocks: the one way to plan time ---------- */
function blkKinds(){return Object.keys(ACTS).filter(function(k){return k!=="open";});}
function blockEnded(B){var t=tnow(),d=parseKey(B.date),now=t.getHours()*60+t.getMinutes();return d<new Date(t.getFullYear(),t.getMonth(),t.getDate())||(sameDay(d,t)&&B.e<=now);}
function nextSlot(dt){var n=tnow();return sameDay(dt,n)?Math.min(1380,Math.ceil((n.getHours()*60+n.getMinutes()+1)/30)*30):540;}
var draftNew=false;
function openBlock(o){blkGone=false;
  o=o||{};state.intEd=null;state.spEd=null;var dd=days[state.sel-1],key=dateKey(dd.date);
  if(o.id){var ev=findEv(key,o.id);if(!ev)return;
    state.blk={mode:"edit",id:ev.id,orig:key,date:key,s:ev.s,e:ev.e,k:ev.k,text:ev.label,rep:ev.rep||"",kSet:true,st:ev.st||0,am:ev.am||0,sid:ev.sid||null,g:ev.g||"",nt:ev.nt||"",ln:(ev.ln||[]).slice(),sub:[]};}
  else{var s0=o.s!=null?o.s:nextSlot(dd.date),e0=o.e!=null?o.e:Math.min(1440,s0+60);
    draftNew=true;setTimeout(function(){draftNew=false;},700);state.blk={mode:"new",date:key,s:s0,e:e0,k:o.k||"",text:o.label||"",rep:"",kSet:!!o.k,st:0,fresh:true,prop:o.prop||null,nt:"",ln:[],sub:[]};}
  setBlockOrigin(o);syncDraft();stopDict();state.newAct=false;renderSheet();drawOverlay();
  if(state.view!=="day")return;
}
function setBlockOrigin(o){if(o&&o.from){setOrigin(o.from,o.fromSel);return;}sheetOrig=state.view==='day'?{board:true}:null;}
function syncDraft(){var B=state.blk;state.draft=B&&B.mode==="new"?{date:B.date,s:B.s,e:B.e}:null;}
/* a re-render must not move the row under the finger: put the row back on the same screen line (iOS has no scroll anchoring, and the panel above the list changes height from day to day) */
function holdRow(sel,fn){var el=sel?document.querySelector(sel):null,t0=el?el.getBoundingClientRect().top:null;fn();
  if(t0==null)return;var e2=document.querySelector(sel);if(!e2)return;var d=e2.getBoundingClientRect().top-t0;if(Math.abs(d)>.5)window.scrollBy(0,d);}
function closeBlock(){var dirty=state.blk&&state.blk.sdirty,so=sheetOrig&&sheetOrig.sel;stopDict();state.blk=null;state.draft=null;renderSheet();drawOverlay();if(dirty)holdRow(so,reloadAll);}
function whenText(B){var d=parseKey(B.date);return dl(d)+" · "+(B.e>B.s?fmtRange(B.s,B.e):"pick an end after the start")+(B.rep?" · "+repText(B.rep,d):"");}

function stepsOf(B){return B.mode==="new"?(B.sub||[]):subList(B.orig,B.id);}
function stepsHtml(B){
  var l=stepsOf(B),n=l.length,d=l.filter(function(s){return s.d;}).length,h="";
  if(n)h+='<ul class="bstl">'+l.map(function(s){return '<li'+(s.d?' class="d"':'')+'><button type="button" class="stk" role="checkbox" aria-checked="'+(!!s.d)+'" data-st="tog" data-s="'+esc(s.id)+'" aria-label="'+esc(s.t)+'"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.4l3 3 6-6.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span class="stt">'+esc(s.t)+'</span><button type="button" class="xclose sm" data-st="del" data-s="'+esc(s.id)+'" aria-label="Remove step '+esc(s.t)+'">&times;</button></li>';}).join("")+'</ul>';
  if(B.mode==="edit"){
    if(n&&d===n&&B.st!==1)h+='<p class="bsug">All steps done. <button type="button" class="chipb" data-st="done">Mark the block done</button></p>';
    var open=n-d,ended=blockEnded(B);
    if(open&&(B.st===2||(ended&&B.st!==1))){var nb=nextBlockFor(B.orig,B.id);if(nb)h+='<button type="button" class="chipb bmv" data-st="move">Move '+open+(open===1?' open step':' open steps')+' to '+esc(nb.label.length>22?nb.label.slice(0,21)+"…":nb.label)+' · '+esc(dl(parseKey(nb.key)))+'</button>';}
  }
  if(n<SUBMAX)h+='<div class="qarow stadd"><input id="bStIn" type="text" maxlength="80" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Add a step" aria-label="Add a step"><button type="button" class="chipb" data-st="add">Add</button></div>';
  else h+='<p class="note">That is the most steps one block can hold ('+SUBMAX+').</p>';
  if(B.sid)h+='<p class="note">Steps repeat with every date. Ticks belong to this date only.</p>';
  return h;}
function stepsSum(B){var l=stepsOf(B),n=l.length,d=l.filter(function(s){return s.d;}).length;return n?d+" of "+n+" done":"none yet";}
function paintSteps(){var B=state.blk,box=$("bStepsBox");if(!B||!box)return;var hadF=document.activeElement&&document.activeElement.id==="bStIn",v=hadF?document.activeElement.value:"";
  box.innerHTML=stepsHtml(B);var s=$("bStepsSum");if(s)s.textContent=stepsSum(B);var i=$("bStIn");if(i&&hadF){i.value=v;i.focus({preventScroll:true});}}
function stepAddNow(quiet){var B=state.blk,i=$("bStIn");if(!B||!i)return true;var t=subClean(i.value);if(!t)return true;
  if(B.mode==="new"){B.sub=B.sub||[];if(B.sub.length>=SUBMAX)return false;B.sub.push({id:newId(),t:t});}
  else{if(!subAdd(B.orig,B.id,t))return false;saveStore();B.sdirty=true;}
  i.value="";if(!quiet)paintSteps();return true;}
document.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("#sheet [data-st]");if(!b||!state.blk)return;var B=state.blk,a=b.dataset.st,sid=b.dataset.s;e.preventDefault();
  if(a==="add"){stepAddNow();var i=$("bStIn");if(i)i.focus({preventScroll:true});return;}
  if(a==="tog"||a==="del"){
    if(B.mode==="new"){B.sub=B.sub||[];if(a==="del")B.sub=B.sub.filter(function(s){return s.id!==sid;});else B.sub.forEach(function(s){if(s.id===sid){if(s.d)delete s.d;else s.d=1;}});}
    else{if(a==="del")subDel(B.orig,B.id,sid);else subTog(B.orig,B.id,sid);saveStore();B.sdirty=true;}
    paintSteps();return;}
  if(a==="done"){if(B.mode!=="edit")return;snapshot();setEvSt(B.orig,B.id,1);saveStore();B.st=1;B.sdirty=true;var bd=document.querySelector("#blkForm .bdid");paintSteps();toast("Marked done",true);return;}
  if(a==="move"){var r=subMoveNext(B.orig,B.id);if(!r)return;if(r.full){var m=$("bMsg");if(m)m.textContent="The next block already has the most steps it can hold.";return;}
    state.blk=null;state.draft=null;reloadAll();toast("Moved "+r.n+(r.n===1?" step":" steps")+" to "+esc(r.nb.label)+" · "+dl(parseKey(r.nb.key)),true);return;}
});
document.addEventListener("keydown",function(e){if(e.key==="Enter"&&e.target&&e.target.id==="bStIn"){e.preventDefault();stepAddNow();}});
function goalsHtml(B){
  var h='<p class="blab">Linked goals</p>',eg=store.egoals||[];
  if(eg.length)h+='<select id="bG" aria-label="Year goal this block counts toward"><option value="">No year goal</option>'+eg.map(function(g){return '<option value="'+esc(g.id)+'"'+(B.g===g.id?' selected':'')+'>'+esc(g.title)+'</option>';}).join("")+'</select>';
  var rows=[];
  Object.keys(store.goals).forEach(function(k){if(goalMatch(k,{k:B.k,label:B.text}))rows.push(["Weekly hours",goalLabel(k)+" · "+store.goals[k]+" h a week"]);});
  (store.intents||[]).forEach(function(it){if(it.ln&&it.ln.b===B.id&&it.ln.d===B.orig)rows.push(["Intention",it.t]);});
  if(rows.length)h+='<ul class="bgl">'+rows.map(function(r){return '<li><small>'+r[0]+'</small><span>'+esc(r[1])+'</span></li>';}).join("")+'</ul>';
  if(!eg.length&&!rows.length)h+='<p class="note">Nothing linked yet. Add a year goal in Reflection, then pick it here.</p>';
  return h;}
document.addEventListener("change",function(e){if(e.target&&e.target.id==="bG"&&state.blk)state.blk.g=e.target.value;});
function blockForm(){
  var B=state.blk,d=parseKey(B.date),ended=B.mode==="edit"&&blockEnded(B),s="";
  var reps=[["","Doesn’t repeat"],["d","Every day"],["x","Every weekday"],["w","Every "+DOW[d.getDay()]],["m","Monthly on the "+d.getDate()+ordSuf(d.getDate())],["y","Every "+MON[d.getMonth()].slice(0,3)+" "+d.getDate()]];
  s+='<form id="blkForm" class="nform blk" novalidate><div class="sh-top"><b>'+(B.mode==="new"?"New block":"Block")+'</b><span id="blkWhen">'+esc(whenText(B))+'</span><button type="button" class="xclose sm" data-sh="bclose" aria-label="Close">&times;</button></div>';
  if(ended)s+='<div class="bdid"><p class="blab">Did it happen?</p><div class="stbtns" role="group" aria-label="Did it happen?"><button type="button" data-sh="bst1" aria-pressed="'+(B.st===1)+'">'+STI[1]+'Yes</button><button type="button" data-sh="bst1b" aria-pressed="'+(B.st===1&&!!B.am)+'">Yes, but…</button><button type="button" data-sh="bst2" aria-pressed="'+(B.st===2)+'">'+STI[2]+'No</button>'+'</div><div class="bam" id="bAmRow" hidden><label for="bAm">Hours actually spent</label><input id="bAm" type="number" min="0.25" max="24" step="0.25" inputmode="decimal" value="'+fmtH((B.am||B.e-B.s)/60)+'"><button type="button" class="solid" data-sh="bamsave">Save</button></div>'+(B.st?'<button type="button" class="linkb" data-sh="bst0">Clear the answer</button>':'')+'</div>';
  s+='<label for="qaIn" class="blab">What is it?</label><div class="qarow"><input id="qaIn" type="text" maxlength="120" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Lunch with Sam  ·  or “Gym 7am every Monday”" value="'+esc(B.text)+'"><button type="button" class="mic" id="qaMic" data-sh="mic" aria-label="Dictate"'+(dict?'':' hidden')+'><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div><p id="qaPv" class="qapv" aria-live="polite"></p>';
  if(B.mode==="edit"){s+='<div class="toprow" id="bTop">'+topRow(B)+'</div>';
    var tev=findEv(B.orig,B.id);if(tev&&B.orig===dateKey(tnow())&&!blockEnded({date:B.orig,e:tev.e}))s+='<button type="button" class="chipb tmgo" data-tmstart="1">▶ Start timer · '+Math.round(tmBlockMs(tev,B.orig)/60000)+' min</button>';}
  var inner="";
  var sN=stepsOf(B).length,stepOpen=!!(B.stOpen||sN||B.mode==="edit");
  inner+='<details class="bmore bsteps" id="bStepsD"'+(stepOpen?' open':'')+'><summary><span>Steps</span><small id="bStepsSum">'+stepsSum(B)+'</small></summary><div id="bStepsBox">'+stepsHtml(B)+'</div></details>';
  inner+='<label class="blab" for="bNt">Notes</label><textarea id="bNt" class="bnt" rows="3" maxlength="2000" placeholder="Agenda, address, what to bring">'+esc(B.nt||"")+'</textarea>';
  if(B.mode==="edit")inner+=goalsHtml(B);
  if(B.mode==="edit")s+=inner;
  s+='<div class="btime two"><label>Starts<input id="bS" type="time" step="900" value="'+hhmm(B.s)+'"></label><label>Ends<input id="bE" type="time" step="900" value="'+(B.e>=1440?"23:59":hhmm(B.e))+'"></label></div>';
  s+='<p class="blab">Kind of time <small>sets how busy it looks on the glass</small></p><div class="chips kinds" role="group" aria-label="Kind of time">'+blkKinds().map(function(k){return '<button type="button" class="chipb" data-bk="'+k+'" aria-pressed="'+(B.k===k)+'">'+esc(ACTS[k].name)+'</button>';}).join("")+'<button type="button" class="chipb plus" data-sh="newact">+ New kind</button></div>';
  if(B.mode!=="edit")s+=inner;
  var moreOpen=!!(B.more||(B.ln||[]).length||B.rep||B.date!==B.orig&&B.mode==="edit");
  s+='<details class="bmore"'+(moreOpen?' open':'')+'><summary><span>More</span><small>Day, repeats, links</small></summary><div class="btime"><label>Day<input id="bD" type="date" value="'+B.date+'"></label></div><div class="brow2"><label class="blab" for="bR">Repeats</label><select id="bR">'+reps.map(function(r){return '<option value="'+r[0]+'"'+(B.rep===r[0]?' selected':'')+'>'+r[1]+'</option>';}).join("")+'</select></div>';
  s+='<p class="blab">Links</p>'+((B.ln||[]).length?'<ul class="blinks">'+B.ln.map(function(u,i){return '<li><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(linkText(u))+'</a><button type="button" class="xclose sm" data-sh="lndel" data-i="'+i+'" aria-label="Remove link '+esc(linkText(u))+'">&times;</button></li>';}).join("")+'</ul>':'')+
     ((B.ln||[]).length<6?'<div class="qarow lnrow"><input id="bLn" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste a link" aria-label="Add a link"><button type="button" class="chipb" data-sh="lnadd">Add</button></div>':'');
  s+='</details>';
  if(B.sid)s+='<p class="note">Changes here apply to every repeat. To change one date only, move or remove that date.</p>';
  s+='<p class="note bmsg" id="bMsg" role="alert"></p><div class="arow"><button type="submit" class="solid" id="bGo">'+(B.mode==="new"?"Add block":"Save")+'</button>'+(B.mode==="edit"?'<button type="button" data-sh="bdel">'+(B.sid?"Remove this date":"Delete")+'</button>'+(B.sid?'<button type="button" data-sh="bdelall">Delete every repeat</button>':''):'<button type="button" data-sh="bclose">Cancel</button>')+'</div></form>';
  return s;
}
function wireBlock(){
  var qi=$("qaIn");if(!qi)return;
  qi.addEventListener("input",function(){state.blk.text=qi.value;blkParse();});
  qi.addEventListener("keydown",function(ev){if(ev.key==="Escape"){closeBlock();}});
  $("bS").addEventListener("change",function(){var v=minOf(this.value);if(isFinite(v)){var len=state.blk.e-state.blk.s;state.blk.s=v;if(state.blk.e<=v)state.blk.e=Math.min(1440,v+Math.max(15,len));$("bE").value=state.blk.e>=1440?"23:59":hhmm(state.blk.e);blkMeta();}});
  $("bE").addEventListener("change",function(){var v=minOf(this.value);if(isFinite(v)){state.blk.e=v===1439?1440:v;blkMeta();}});
  $("bD").addEventListener("change",function(){if(KEYRE.test(this.value)){state.blk.date=this.value;blkMeta();}});
  $("bR").addEventListener("change",function(){state.blk.rep=this.value;blkMeta();});
  var nt=$("bNt");if(nt)nt.addEventListener("input",function(){state.blk.nt=nt.value;});
  var ln=$("bLn");if(ln)ln.addEventListener("keydown",function(ev){if(ev.key==="Enter"){ev.preventDefault();addLink();}});
  if(state.blk.fresh){state.blk.fresh=false;if(!(window.matchMedia&&matchMedia("(pointer:coarse)").matches))setTimeout(function(){var q=$("qaIn");if(q&&!q.value)q.focus({preventScroll:true});},RM?40:460);}
  var kc=document.querySelector("#blkForm .kinds [aria-pressed=true]");if(kc){var kr=kc.parentNode;kr.scrollLeft=Math.max(0,kc.offsetLeft-kr.clientWidth/2+kc.offsetWidth/2);}
  var dm=document.querySelector("#blkForm .bmore:not(.bsteps)");if(dm)dm.addEventListener("toggle",function(){if(state.blk)state.blk.more=dm.open;});var ds=$("bStepsD");if(ds)ds.addEventListener("toggle",function(){if(state.blk){state.blk.stOpen=ds.open;if(ds.open&&state.blk.mode==="new"||ds.open&&!stepsOf(state.blk).length){var q=$("bStIn");if(q&&!(window.matchMedia&&matchMedia("(pointer:coarse)").matches))q.focus({preventScroll:true});}}});
}
function addLink(quiet){var B=state.blk,i=$("bLn");if(!B||!i)return true;var v=i.value.trim();if(!v)return true;var u=cleanUrl(v);
  if(!u){if(!quiet){$("bMsg").textContent="That doesn’t look like a web link.";i.focus();}return false;}
  B.ln=B.ln||[];if(B.ln.indexOf(u)<0&&B.ln.length<6)B.ln.push(u);if(!quiet){renderSheet();var n=$("bLn");if(n)n.focus({preventScroll:true});}return true;}
function blkExtra(o,B){if(B.mode==="edit")o.g=B.g||"";var t=String(B.nt||"").trim();if(t)o.nt=t.slice(0,2000);else delete o.nt;if(B.ln&&B.ln.length)o.ln=B.ln.slice(0,6);else delete o.ln;return o;}
function blkMeta(){var B=state.blk;if(!B)return;lastBlk={date:B.date,s:B.s,e:B.e,isNew:B.mode==="new"};var w=$("blkWhen");if(w)w.textContent=whenText(B);syncDraft();drawOverlay();}
/* typing plain words fills the time, day and repeat: "Pottery 2-4pm Saturday" */
function blkParse(){
  var B=state.blk,txt=B.text.trim(),pv=$("qaPv");if(!B)return;
  if(!txt){if(pv)pv.textContent="";return;}
  var r=parseQuick(txt,parseKey(B.date),null),got=[];
  if(r.hasTime){B.s=r.s;B.e=r.e;got.push(fmtRange(r.s,r.e));$("bS").value=hhmm(B.s);$("bE").value=B.e>=1440?"23:59":hhmm(B.e);}
  var nk=dateKey(r.date);if(nk!==B.date&&/\b(today|tomorrow|tonight|mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|in \d+|next|\d{1,2}(st|nd|rd|th))/i.test(txt)){B.date=nk;$("bD").value=nk;got.unshift(dl(r.date));}
  if(r.rep){B.rep=r.rep;$("bR").value=r.rep;got.push(repText(r.rep,r.date));}
  B.label=r.label&&r.label!=="Event"?r.label:txt;
  if(!B.kSet){var gk=kindOf(B.label);B.k=ACTS[gk]?gk:"";document.querySelectorAll("#sheet [data-bk]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.bk===B.k));});}
  if(pv)pv.innerHTML=got.length?'Got it: <b>'+esc(B.label)+'</b> · '+esc(got.join(" · ")):'';
  blkMeta();
}
function saveBlock(){
  var B=state.blk,msg=$("bMsg");if(!B)return;
  var label=String(B.label||B.text||"").trim()||(ACTS[B.k]?ACTS[B.k].name:"");
  if(!label){msg.textContent="Give it a name, or pick a kind of time.";$("qaIn").focus();return;}
  if(!(B.e>B.s)){msg.textContent="The end has to be after the start.";$("bE").focus();return;}
  if(!stepAddNow(true)){msg.textContent="That block already has the most steps it can hold.";return;}
  if(!addLink(true)){msg.textContent="That doesn’t look like a web link.";$("bLn").focus();return;}
  var k=B.k||kindOf(label),f=ACTS[k]?ACTS[k].flow:.6,d=parseKey(B.date);label=label.slice(0,80);
  snapshot();
  var made=null;
  if(B.mode==="new"){
    if(B.rep)store.series.push(blkExtra(wser({id:newId(),k:k,label:label,f:f,s:B.s,e:B.e,rep:B.rep,from:B.date,skip:[],st:{},g:""},B.sub,B.date),B));
    else store.events.push(blkExtra(wsub({id:newId(),date:B.date,k:k,label:label,f:f,s:B.s,e:B.e,st:0,g:""},B.sub,true),B));
  }else{
    var ev=findEv(B.orig,B.id);if(!ev){closeBlock();return;}
    if(ev.sid){
      var sr=serOf(ev.id);
      if(B.date!==B.orig&&!B.rep){sr.skip.push(B.orig);delete sr.st[B.orig];made=blkExtra(wsub({id:newId(),date:B.date,k:k,label:label,f:f,s:B.s,e:B.e,st:0,g:sr.g||""},ev.sub,true),B);store.events.push(made);relink(ev.id,B.orig,made.id,B.date);}
      else if(!B.rep){store.series=store.series.filter(function(x){return x!==sr;});made=blkExtra(wsub({id:newId(),date:B.orig,k:k,label:label,f:f,s:B.s,e:B.e,st:sr.st[B.orig]||0,g:sr.g||""},ev.sub,true),B);store.events.push(made);relink(ev.id,B.orig,made.id,B.orig);}
      else{sr.label=label;sr.k=k;sr.f=f;sr.s=B.s;sr.e=B.e;sr.rep=B.rep;blkExtra(sr,B);if(!occurs(sr,B.date))sr.from=B.date;}
    }else if(B.rep){
      store.events=store.events.filter(function(x){return x.id!==ev.id;});var st0={};if(ev.st)st0[B.date]=ev.st;
      made=blkExtra(wser({id:newId(),k:k,label:label,f:f,s:B.s,e:B.e,rep:B.rep,from:B.date,skip:[],st:st0,g:ev.g||""},ev.sub,B.date),B);store.series.push(made);relink(ev.id,B.orig,"s:"+made.id,B.date);
    }else store.events.forEach(function(x){if(x.id===ev.id){x.label=label;x.k=k;x.f=f;x.s=B.s;x.e=B.e;blkExtra(x,B);if(x.date!==B.date){x.date=B.date;x.st=0;relink(x.id,B.orig,x.id,B.date);}}});
  }
  if(B.prop)state.props=(state.props||[]).filter(function(x){return x.id!==B.prop;});
  saveStore();var was=B.mode;state.blk=null;state.draft=null;state.anchor=d;reloadAll();
  toast((was==="new"?"Added ":"Saved ")+esc(label)+" · "+dl(d)+" · "+fmtRange(B.s,B.e)+(B.rep?" · "+repText(B.rep,d):"")+topNote(),true);
}
function quickDone(id){
  var dd=days[state.sel-1],key=dateKey(dd.date),ev=findEv(key,id);if(!ev)return;
  if(ev.st){openBlock({id:id});return;}
  snapshot();setEvSt(key,id,1);refreshDay(dd);saveStore();repaint();toast("Marked "+esc(ev.label)+" as done",true);
}

/* ---------- editing ---------- */
function snapshot(){state.undo=JSON.stringify(storeData());}
function refreshDay(dd){
  var key=dateKey(dd.date);dd.base=dayBase(dd.date);dd.hours=effective(dd.date,dd.base);dd.f=dd.hours.map(function(e){return e.f;});
  dd.edited=!!store.plans[key]||ownEvents(key).length>0;
}
function commit(dd,arr){
  store.plans[dateKey(dd.date)]=arr;refreshDay(dd);saveStore();
}
/* remove the minutes inside the chosen hours from any timed events; keep leftovers of 15 min or more */
function trimEvents(key,hours){
  var set={},out=[];hours.forEach(function(h){set[h]=1;});
  seriesOn(key).forEach(function(oc){
    if(!hours.some(function(h){return oc.s<(h+1)*60&&oc.e>h*60;}))return;
    var sr=serOf(oc.id);sr.skip.push(key);delete sr.st[key];
    store.events.push({id:newId(),date:key,k:oc.k,label:oc.label,f:oc.f,s:oc.s,e:oc.e,st:oc.st,g:oc.g||""});
  });
  store.events.forEach(function(ev){
    if(ev.date!==key){out.push(ev);return;}
    var pieces=[],cs=null,cur=ev.s,h,nx;
    while(cur<ev.e){
      h=Math.floor(cur/60);nx=Math.min(ev.e,(h+1)*60);
      if(!set[h]){if(cs===null)cs=cur;}else if(cs!==null){pieces.push([cs,cur]);cs=null;}
      cur=nx;
    }
    if(cs!==null)pieces.push([cs,ev.e]);
    pieces.forEach(function(p,i){
      if(p[1]-p[0]<15)return;
      var c=Object.assign({},ev);c.s=p[0];c.e=p[1];if(i>0)c.id=newId();out.push(c);
    });
  });
  store.events=out;
}
function repaint(){drawBoard();renderDetail();renderSheet();updateReadout();renderAgenda();}
function assign(k,dur){
  var a=selHours(),dd=days[state.sel-1];if(!a.length||!ACTS[k])return;
  var n=dur||((a.length===1&&ACTS[k].dur>1)?ACTS[k].dur:0);
  if(n){var st0=runsOf(a)[0][0];a=[];for(var q=st0;q<Math.min(24,st0+n);q++)a.push(q);}
  snapshot();
  var arr=cloneHours(dd.base);a.forEach(function(h){arr[h]={k:k,label:ACTS[k].name,f:ACTS[k].flow,s:0};});
  trimEvents(dateKey(dd.date),a);
  commit(dd,arr);var cnt=a.length;clearSel();
  toast("Assigned "+cnt+(cnt===1?" hour":" hours")+" to "+ACTS[k].name,true);repaint();
}
function setStatus(hours,st,label){
  var dd=days[state.sel-1];if(!hours.length)return;
  snapshot();
  var arr=cloneHours(dd.base),ids={},touched=false;
  hours.forEach(function(h){var e=dd.hours[h];if(e.ev)ids[e.ev]=1;else{arr[h].s=st;touched=true;}});
  Object.keys(ids).forEach(function(id){setEvSt(dateKey(dd.date),id,st);});
  if(touched)commit(dd,arr);else{refreshDay(dd);saveStore();}
  return arr;
}
function undo(){
  if(!state.undo)return;
  var o=JSON.parse(state.undo),keep={loc:store.loc,place:store.place};applyData(o);store.loc=keep.loc;if(keep.place)store.place=keep.place;
  state.undo=null;saveStore();state.toast=null;reloadAll();
}
function afterSel(){drawOverlay();updateReadout();markRows();renderSheet();}
function select(d){
  if(d===state.sel){drawOverlay();return;}
  if(state.lift!=null&&state.lift!==d)hidePeek();
  state.pick=null;state.pickSug=null;
  state.sel=d;state.anchor=days[d-1].date;clearSel();state.copyOpen=false;state.moving=null;state.editing=null;
  setTitle();
  if(state.view==="day")drawBoard();
  renderDetail();renderSheet();drawOverlay();updateReadout();
}
function refresh(){drawOverlay();updateReadout();markRows();}

/* ---------- input ---------- */
function hit(e){
  var r=svg.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,g=geo;if(!g)return {i:null,h:null};
  if(g.day){
    if(y<g.top-8){var si=Math.floor((x-g.G)/g.stPitch);var ok=y<=g.stTop+g.stH+30&&si>=0&&si<7;return {i:ok?si:null,h:null,st:ok};}
    var hd=(y-g.vTop)/g.fullH*24,cl=function(sel){return e.target&&e.target.closest?e.target.closest(sel):null;},ck=cl(".tl-chk"),te=ck?null:cl(".tl-ev"),sg=cl(".tl-sug"),inT=hd>=g.sH&&hd<24;
    return {i:state.sel-1,x:x,h:inT?Math.floor(hd):null,m:inT?hd*60:null,ev:te?te.getAttribute("data-id"):null,chk:ck?ck.getAttribute("data-id"):null,sug:sg?{s:+sg.dataset.s,e:+sg.dataset.e,k:sg.dataset.k,label:sg.dataset.l,prop:sg.dataset.p||null}:null};
  }
  var i=Math.floor((x-g.G)/g.pitch),hh=(y-g.top)/g.slatH*24;
  return {i:(x>=g.G&&i>=0&&i<g.n)?i:null,h:(hh>=0&&hh<24)?Math.floor(hh):null};
}
var drag=null,tap=null;
var lastTap={d:0,t:0},zoomLock=0;
function pressAt(t,mouse){
  var d=t.i+1,now=performance.now();state.hover=null;
  if(now<zoomLock)return;/* a tap that lands just after a zoom belongs to the gesture, not to the new level */
  if(state.view!=="day"){
    var dbl=lastTap.d===d&&now-lastTap.t<400;lastTap={d:d,t:dbl?0:now};
    if(d!==state.sel)select(d);
    if(dbl){hidePeek();setLevel("day",days[d-1].date,"in");return;}
    if(state.view==="week"||state.view==="month"){state.lift=d;liftSlat();drawOverlay();}
    return;
  }
  if(t.st){/* the week strip above the day: a double tap on any of its slats goes back out to the week */
    var dbl2=lastTap.d===d&&now-lastTap.t<400;lastTap={d:d,t:dbl2?0:now};
    if(dbl2){hidePeek();setLevel("week",days[d-1].date,"out");var bd1=document.querySelector(".board-col");if(bd1)bd1.scrollIntoView({block:"start",behavior:RM?"auto":"smooth"});return;}
    if(d!==state.sel)select(d);return;
  }
  if(d!==state.sel){select(d);return;}
  if(t.chk){quickDone(t.chk);return;}
  if(t.ev){tapBlock(t.ev);return;}
  if(t.sug){tapSug(t.sug);return;}
  if(t.m==null)return;
  if(t.x!=null&&geo&&t.x<=geo.tx0){var sb=eventsOn(dateKey(days[state.sel-1].date)).filter(function(q){return q.s<=t.m&&t.m<q.e;})[0];if(sb){state.pick=null;state.pickSug=null;lastBlk={id:null,t:0};openBlock({id:sb.id});return;}}
  if(state.pick||state.pickSug){state.pick=null;state.pickSug=null;drawOverlay();return;}/* first tap away from a picked block only lets go of it */
  if(mouse){var a=Math.floor(t.m/15)*15,a30=Math.floor(t.m/30)*30;drag={mode:"new",a:a,s:a30,e:Math.min(1440,a30+60),moved:false};state.draft={date:dateKey(days[state.sel-1].date),s:drag.s,e:drag.e};drawOverlay();return;}
  var s0=Math.floor(t.m/30)*30;openBlock({s:s0,e:Math.min(1440,s0+60)});
}
var bub=$("bubble");
function showBubble(x,y,txt){
  bub.textContent=txt;bub.hidden=false;var w=bub.offsetWidth,h=bub.offsetHeight,vw=document.documentElement.clientWidth,vh=window.innerHeight;
  var L=clamp(x-w/2,8,Math.max(8,vw-w-8)),T=y-h-36;if(T<8)T=Math.min(vh-h-8,y+36);
  bub.style.left=L+"px";bub.style.top=T+"px";
}
function hideBubble(){bub.hidden=true;}
/* run a finger across the slats: the day under it is picked out and lifted, the moon turns to its phase */
var scrubEnd=0;
function scrubTo(i,x,y){var d=i+1;if(!days[i])return;if(d!==state.sel)select(d);
  if(state.lift!==d){state.lift=d;liftSlat();drawOverlay();}
  showBubble(x,y,dateLabel(days[i])+" · "+days[i].moon.name);}
/* touch and pen: nothing happens on press. A still release is a tap. A mostly sideways drag scrubs days. A mostly vertical drag is the page scrolling (the browser then cancels the pointer), so it never selects. */
svg.addEventListener("pointerdown",function(e){
  var t=hit(e);if(t.i==null)return;
  if(state.view==="day"&&t.ev&&!t.chk&&performance.now()>=zoomLock){
    bd=bdStart(t.ev,e);
    if(bd&&e.pointerType==="mouse"){bd.mouse=true;return;}
    if(bd){var my=bd;bd.timer=setTimeout(function(){if(bd===my&&tap&&!tap.moved){tap=null;bdActivate();}},380);}
  }
  if(e.pointerType!=="mouse"){tap={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false,scrub:false,t:t};
    if(state.view==="week"||state.view==="month"){var me=tap,cx=e.clientX,cy=e.clientY;/* press and hold, then slide: a quick swipe still moves in time */
      me.hold=setTimeout(function(){if(tap===me&&!me.moved&&performance.now()>=zoomLock){me.scrub=true;if(navigator.vibrate)try{navigator.vibrate(8);}catch(x){}scrubTo(me.t.i,cx,cy);}},320);}
    return;}
  pressAt(t,true);
  if(state.view==="week"||state.view==="month")drag={mode:"scrub",x0:e.clientX,on:false};
});
svg.addEventListener("pointermove",function(e){
  if(bd&&bd.mouse&&!e.buttons){var stale=bd;bd=null;clearTimeout(stale.timer);if(stale.active)bdEnd(false);}
  if(bd){if(bd.mouse&&!bd.active&&Math.abs(e.clientY-bd.y0)+Math.abs(e.clientX-bd.x0)>4)bdActivate();if(bd.active){bdMove(e);return;}}
  if(tap&&e.pointerId===tap.id){
    if(tap.scrub){var qs=hit(e);if(qs.i!=null)scrubTo(qs.i,e.clientX,e.clientY);return;}
    var dx=e.clientX-tap.x,dy=e.clientY-tap.y;
    if(!tap.moved&&Math.abs(dx)+Math.abs(dy)>8){tap.moved=true;clearTimeout(tap.hold);if(bd&&!bd.active){clearTimeout(bd.timer);bd=null;}}
    return;
  }
  var t=hit(e);
  if(drag&&drag.mode==="new"){
    if(t.m!=null){var q=Math.round(t.m/15)*15;if(Math.abs(q-drag.a)>=15)drag.moved=true;
      if(drag.moved){drag.s=Math.min(drag.a,q);drag.e=Math.max(drag.a,q);if(drag.e-drag.s<15)drag.e=drag.s+15;state.draft.s=drag.s;state.draft.e=drag.e;drawOverlay();}}
    return;
  }
  if(drag&&e.buttons){
    if(drag.mode==="scrub"){if(!drag.on&&Math.abs(e.clientX-drag.x0)>4)drag.on=true;if(drag.on&&t.i!=null)scrubTo(t.i,e.clientX,e.clientY);return;}
    if(t.i!=null&&t.i+1!==drag.d){drag={mode:"scrub"};select(t.i+1);return;}
    if(e.pointerType==="mouse"&&t.h!=null&&t.h!==drag.last){
      var a=Math.min(drag.last,t.h),b=Math.max(drag.last,t.h);
      for(var h=a;h<=b;h++){if(drag.paint)state.hs[h]=true;else delete state.hs[h];}
      drag.last=t.h;state.cur=t.h;afterSel();
    }
    return;
  }
  if(e.pointerType==="touch")return;
  state.hover=t.i!=null?{d:t.i+1,h:t.h}:null;refresh();
});
/* blocks: one tap picks a block out, a second tap opens it in the planner */
var lastBlk={id:null,t:0};
function tapBlock(id){
  var now=performance.now(),dbl=lastBlk.id===id&&now-lastBlk.t<450;lastBlk={id:id,t:dbl?0:now};
  if(dbl){state.pick=null;state.pickSug=null;openBlock({id:id});return;}
  if(state.blk&&state.blk.id!==id)closeBlock();/* one tap never leaves a planner open */
  state.pick=id;state.pickSug=null;drawOverlay();
}
function tapSug(sg){
  var id="sug:"+sg.s+"-"+sg.e+"-"+(sg.prop||sg.k||""),now=performance.now(),dbl=lastBlk.id===id&&now-lastBlk.t<450;lastBlk={id:id,t:dbl?0:now};
  if(dbl){state.pick=null;state.pickSug=null;openBlock(sg);return;}
  if(state.blk)closeBlock();
  state.pick=null;state.pickSug={s:sg.s,e:sg.e,date:dateKey(days[state.sel-1].date)};drawOverlay();
}
function endDrag(){var dg=drag;drag=null;if(dg&&dg.mode==="scrub")hideBubble();if(dg&&dg.mode==="new")openBlock({s:dg.s,e:dg.e});}
/* ---------- moving and resizing blocks in the day view ---------- */
var bd=null;
function bdStart(id,e){
  var g=geo,key=dateKey(days[state.sel-1].date),ev=findEv(key,id);if(!g||!g.day||!ev)return null;
  var r=svg.getBoundingClientRect(),y=e.clientY-r.top,top=g.vTop+ev.s/1440*g.fullH,bot=g.vTop+ev.e/1440*g.fullH,mode="move";
  if(bot-top>=30){if(y-top<11)mode="top";else if(bot-y<11)mode="bot";}
  return {id:id,key:key,label:ev.label,s0:ev.s,e0:ev.e,s:ev.s,e:ev.e,mode:mode,grab:(y-g.vTop)/g.fullH*1440-ev.s,x0:e.clientX,y0:e.clientY,active:false,to:null,timer:0};
}
function bdActivate(){if(!bd)return;bd.active=true;state.hover=null;if(navigator.vibrate)try{navigator.vibrate(12);}catch(x){}var el=svg.querySelector('.tl-ev[data-id="'+(window.CSS&&CSS.escape?CSS.escape(bd.id):bd.id)+'"]');if(el)el.classList.add("dragging");drawOverlay();}
function bdMove(e){
  var g=geo,r=svg.getBoundingClientRect(),y=e.clientY-r.top,x=e.clientX-r.left,m=(y-g.vTop)/g.fullH*1440,q=function(v){return Math.round(v/15)*15;};
  bd.to=null;
  if(bd.mode==="move"&&y<g.top-8){var si=Math.floor((x-g.G)/g.stPitch);if(si>=0&&si<7&&si!==state.sel-1)bd.to=si;}
  if(bd.to==null){
    if(bd.mode==="move"){var len=bd.e0-bd.s0,raw=clamp(m-bd.grab,0,1440-len);bd.rs=raw;bd.re=raw+len;bd.s=clamp(q(raw),0,1440-len);bd.e=bd.s+len;}
    else if(bd.mode==="top"){bd.rs=clamp(m,0,bd.e-15);bd.re=bd.e;bd.s=clamp(q(m),0,bd.e-15);}
    else{bd.re=clamp(m,bd.s+15,1440);bd.rs=bd.s;bd.e=clamp(q(m),bd.s+15,1440);}
  }
  if(bd.ls!==bd.s||bd.le!==bd.e){if(bd.ls!=null&&navigator.vibrate)try{navigator.vibrate(5);}catch(x){}bd.ls=bd.s;bd.le=bd.e;}/* a light tick each time it snaps to a new 15 minutes */
  if(e.clientY>innerHeight-110)window.scrollBy(0,10);else if(e.clientY<90)window.scrollBy(0,-10);
  if(!bdRaf)bdRaf=requestAnimationFrame(function(){bdRaf=0;drawOverlay();});
}
var bdRaf=0;
function bdEnd(commit){
  var b=bd;bd=null;if(!b)return;
  if(b.to!=null){b.s=b.s0;b.e=b.e0;}/* dropped on another day: it keeps its own times */
  var to=b.to!=null?dateKey(days[b.to].date):b.key,changed=to!==b.key||b.s!==b.s0||b.e!==b.e0;
  if(!commit||!changed){drawBoard();return;}
  var ev=findEv(b.key,b.id);if(!ev){drawBoard();return;}
  snapshot();
  if(ev.sid){var sr=serOf(ev.id);sr.skip.push(b.key);delete sr.st[b.key];if(sr.am)delete sr.am[b.key];var one=detach(ev,to,b.s,b.e);store.events.push(one);relink(ev.id,b.key,one.id,to);}
  else{store.events.forEach(function(x){if(x.id===ev.id){if(x.date!==to){x.date=to;x.st=0;delete x.am;}x.s=b.s;x.e=b.e;}});relink(ev.id,b.key,ev.id,to);}
  saveStore();reloadAll();
  var td=parseKey(to);toast((to!==b.key?"Moved "+esc(b.label)+" to "+DOW[td.getDay()].slice(0,3)+" "+td.getDate():(b.mode==="move"?"Moved ":"Resized ")+esc(b.label))+" · "+fmtRange(b.s,b.e)+(ev.sid?" (this date only)":"")+topNote(),true);
}
/* ---------- the lifted slat and its peek ---------- */
function liftSlat(){
  /* every other slat goes back exactly as it was: no outline, no lift, its own place in the drawing order */
  var want=(state.lift==null||!geo||geo.day||state.view==="year")?null:svg.querySelector('.slat[data-i="'+(state.lift-1)+'"]');
  svg.querySelectorAll(".slat").forEach(function(x){if(x===want)return;
    if(x.classList.contains("up"))x.classList.remove("up");
    x.querySelectorAll(".liftol").forEach(function(r){r.remove();});
    if(x.__home){if(x.__home.parentNode)x.__home.parentNode.replaceChild(x,x.__home);x.__home=null;}});
  var el=want;if(!el)return;
  var ov=$("ov");if(ov&&el.parentNode===ov.parentNode&&el.nextSibling!==ov){if(!el.__home){el.__home=document.createComment("slat");el.parentNode.insertBefore(el.__home,el);}ov.parentNode.insertBefore(el,ov);}
  /* the outline is part of the slat, so it rises and grows with it */
  if(!el.querySelector(".liftol")){var g=geo,x=g.G+(state.lift-1)*g.pitch+(g.pitch-g.sw)/2,NS="http://www.w3.org/2000/svg";
    el.insertAdjacentHTML("beforeend",'<g class="liftol">'+haloSVG(x,g.top,g.sw,g.slatH,1)+'</g>');el.insertAdjacentHTML("afterbegin",'<g class="liftol">'+shdw(x,g.top,g.sw,g.slatH,g.sw/2,7,8,.05)+'</g>');}
  void el.getBoundingClientRect();el.classList.add("up");
}
function showPeek(d){
  var dd=days[d-1];if(!dd)return;state.lift=d;liftSlat();
  var key=dateKey(dd.date),evl=eventsOn(key).slice().sort(function(a,b){return a.s-b.s;}),pk=$("peek"),busy=0;evl.forEach(function(ev){if(ev.st!==2&&ev.f>=.5)busy+=(ev.e-ev.s)/60;});
  pk.innerHTML='<h4>'+DOW[dd.date.getDay()]+', '+MON[dd.date.getMonth()].slice(0,3)+' '+dd.d+'</h4><p>'+(evl.length?evl.length+(evl.length===1?' block':' blocks')+' · '+fmtH(busy)+' busy hours':'Nothing planned')+' · '+dd.moon.name+'</p>'+
    (evl.length?'<ul>'+evl.slice(0,4).map(function(ev){return '<li><span>'+fmtRange(ev.s,ev.e)+'</span><b>'+esc(ev.label)+'</b></li>';}).join("")+(evl.length>4?'<li><span></span><b>+ '+(evl.length-4)+' more</b></li>':'')+'</ul>':'')+
    '<button type="button" class="solid" data-pk="open">Open '+DOW[dd.date.getDay()].slice(0,3)+' '+dd.d+'</button>';
  pk.hidden=false;
  var g=geo,r=svg.getBoundingClientRect(),cx=r.left+window.scrollX+g.G+(d-.5)*g.pitch,pw=pk.offsetWidth,ph=pk.offsetHeight,vw=document.documentElement.clientWidth;
  var right=(cx-window.scrollX)<vw/2,left=right?cx+g.pitch*.9+6:cx-g.pitch*.9-6-pw;
  left=clamp(left-window.scrollX,12,vw-12-pw)+window.scrollX;
  var top=r.top+window.scrollY+g.top+Math.min(40,g.slatH*.08),vt=window.scrollY+12,vb=window.scrollY+innerHeight-ph-90;top=clamp(top,vt,Math.max(vt,vb));
  pk.style.left=left.toFixed(0)+"px";pk.style.top=top.toFixed(0)+"px";
}
function hidePeek(){var pk=$("peek");if(pk&&!pk.hidden)pk.hidden=true;if(state.lift!=null){state.lift=null;liftSlat();}}
$("peek").addEventListener("click",function(e){var b=e.target.closest("[data-pk]");if(!b)return;var d=state.lift;hidePeek();if(d)setLevel("day",days[d-1].date,"in");});
document.addEventListener("pointerdown",function(e){var pk=$("peek");if(pk.hidden)return;if(pk.contains(e.target)||svg.contains(e.target))return;hidePeek();},true);
function openEdit(id){state.editing=id;state.moving=null;clearSel();afterSel();renderDetail();var f=$("detail").querySelector(".evedit");if(f){f.scrollIntoView({block:"center",behavior:RM?"auto":"smooth"});var ti=f.querySelector(".evin");if(ti)ti.focus({preventScroll:true});}}
svg.addEventListener("pointerup",function(e){
  if(e.pointerType!=="mouse")touchUpAt=performance.now();
  if(bd){var b0=bd;clearTimeout(b0.timer);if(b0.active){bdEnd(true);return;}bd=null;if(b0.mouse){tapBlock(b0.id);return;}}
  if(tap&&e.pointerId===tap.id){var tp=tap;tap=null;clearTimeout(tp.hold);hideBubble();if(tp.scrub){scrubEnd=performance.now();return;}if(!tp.moved)pressAt(tp.t);return;}
  endDrag();
});
svg.addEventListener("pointercancel",function(e){if(bd){clearTimeout(bd.timer);if(bd.active)bdEnd(false);bd=null;}if(tap&&e.pointerId===tap.id){clearTimeout(tap.hold);if(tap.scrub)scrubEnd=performance.now();tap=null;hideBubble();}endDrag();});
/* while a block is being dragged on a phone, the page must not scroll */
svg.addEventListener("touchmove",function(e){if((bd&&bd.active)||(tap&&tap.scrub))e.preventDefault();},{passive:false});
svg.addEventListener("contextmenu",function(e){if(state.view==="day")e.preventDefault();});
svg.addEventListener("pointerleave",function(){if(drag&&drag.mode==="new")return;if(drag&&drag.mode==="scrub")hideBubble();drag=null;if(state.hover){state.hover=null;refresh();}});
window.addEventListener("pointerup",function(e){if(drag&&(drag.mode==="new"||drag.mode==="scrub"))endDrag();if(bd&&!svg.contains(e.target)){clearTimeout(bd.timer);if(bd.active)bdEnd(true);else bd=null;}});
function stepDay(dlt){var n=days.length,d=state.sel+dlt;if(d<1){state.anchor=addDays(days[0].date,-1);reloadAll();return;}if(d>n){state.anchor=addDays(days[n-1].date,1);reloadAll();return;}select(d);}
$("placeBtn").addEventListener("click",function(){openFinder();fdPick(true);});
svg.addEventListener("keydown",function(e){
  var k=e.key,n=days.length,d=state.sel;
  if(k==="ArrowLeft"){if(d===1){e.preventDefault();state.anchor=addDays(days[0].date,-1);reloadAll();return;}d=d-1;}
  else if(k==="ArrowRight"){if(d===n){e.preventDefault();state.anchor=addDays(days[n-1].date,1);reloadAll();return;}d=d+1;}
  else if(k==="Home")d=1;else if(k==="End")d=n;
  else if(k===" "||k==="Enter"){
    e.preventDefault();if(state.view==="day")openBlock({});else zoomIn();return;
  }
  else return;
  e.preventDefault();select(d);
  if(state.view==="week"||state.view==="month"){state.lift=d;liftSlat();}
});
$("detail").addEventListener("click",detailClick);
function detailClick(e){
  var si=e.target.closest(".strip i");
  if(si&&si.dataset.h!=null){var h0=+si.dataset.h,hs0=h0*60,he0=hs0+60,ov0=eventsOn(dateKey(days[state.sel-1].date)).filter(function(q){return q.s<he0&&q.e>hs0;}).sort(function(x,y){return (Math.min(y.e,he0)-Math.max(y.s,hs0))-(Math.min(x.e,he0)-Math.max(x.s,hs0));})[0];if(!ov0&&parseFloat(si.style.opacity)>.2){var evq=eventsOn(dateKey(days[state.sel-1].date)),bd0=1e9;evq.forEach(function(q){var dd0=Math.max(q.s-he0,hs0-q.e,0);if(dd0<bd0&&dd0<=90){bd0=dd0;ov0=q;}});}if(ov0){openBlock({id:ov0.id,from:si,fromSel:'#detail .strip i[data-h="'+h0+'"]'});return;}openBlock({s:h0*60,e:Math.min(1440,h0*60+60),from:si,fromSel:'#detail .strip i[data-h="'+h0+'"]'});return;}

  var b=e.target.closest("button");if(!b)return;
  var dd=days[state.sel-1],act=b.dataset.act;
  if((state.view==="year"||state.tab==="sky"||state.tab==="reflect")&&!act)return;
  if(b.classList.contains("hr")){
    var h=+b.dataset.h;
    if(e.shiftKey&&state.cur!=null){for(var x=Math.min(h,state.cur);x<=Math.max(h,state.cur);x++)state.hs[x]=true;}
    else if(state.hs[h])delete state.hs[h];else state.hs[h]=true;
    state.cur=h;afterSel();return;
  }
  if(b.dataset.st!=null){
    var hh=+b.dataset.st,nx=((dd.hours[hh].s||0)+1)%3;setStatus([hh],nx);renderDetail();return;
  }
  if(!act)return;
  if(act==="selr"){
    clearSel();if(b.dataset.r){var p=b.dataset.r.split("-");for(var q=+p[0];q<=+p[1];q++)state.hs[q]=true;}
    afterSel();return;
  }
  if(act==="copy"){state.copyOpen=!state.copyOpen;renderDetail();return;}
  if(act==="cmode"){state.copyMode=b.dataset.m;renderDetail();return;}
  if(act==="copydo"){
    var tg=copyTargets(dd,state.copyMode);if(!tg.length)return;
    snapshot();
    var srcEv=eventsOn(dateKey(dd.date));
    tg.forEach(function(t){
      var key=dateKey(t),have=eventsOn(key).map(evSig);
      srcEv.forEach(function(ev){if(ev.sid&&occurs(serOf(ev.id),key))return;if(have.indexOf(evSig(ev))>=0)return;store.events.push(wsub({id:newId(),date:key,k:ev.k,label:ev.label,f:ev.f,s:ev.s,e:ev.e,st:0,g:ev.g||""},ev.sub,false));});
    });
    saveStore();state.copyOpen=false;state.hs={};reloadAll();toast("Copied to "+tg.length+(tg.length===1?" day":" days"),true);return;
  }
  if(act==="reset"){snapshot();var rk=dateKey(dd.date);delete store.plans[rk];store.events=store.events.filter(function(ev){return ev.date!==rk;});seriesOn(rk).forEach(function(oc){var sr=serOf(oc.id);sr.skip.push(rk);delete sr.st[rk];});saveStore();reloadAll();toast("Cleared "+dl(dd.date)+". Repeating blocks were removed from this date only.",true);return;}
  if(act==="bopen"){var bq=String(b.dataset.id).replace(/["\\]/g,"");openBlock({id:b.dataset.id,from:b,fromSel:'#detail .blkrow[data-id="'+bq+'"]'});return;}
  if(act==="badd"){openBlock({from:b,fromSel:'#detail [data-act="badd"]'});return;}
  if(act==="gdec"||act==="ginc"){var k=b.dataset.k;store.goals[k]=clamp((store.goals[k]||0)+(act==="ginc"?1:-1),1,168);saveStore();renderDetail();return;}
  if(act==="gdel"){snapshot();var gn=goalLabel(b.dataset.k);state.props=(state.props||[]).filter(function(x){return x.goal!==b.dataset.k;});delete store.goals[b.dataset.k];saveStore();renderDetail();toast("Removed the "+esc(gn)+" goal",true);return;}
  if(act==="gadd"){var gi=$("goalName"),gv=(gi&&gi.value||"").trim(),gh=clamp(Math.round(+($("goalH")||{}).value||5),1,80);if(!gv){if(gi)gi.focus();return;}
    var gk2=null;Object.keys(ACTS).forEach(function(k){if(ACTS[k].name.toLowerCase()===gv.toLowerCase())gk2=k;});if(!gk2)gk2="n:"+gv.slice(0,40);
    snapshot();store.goals[gk2]=gh;saveStore();renderDetail();toast("Goal added: "+esc(goalLabel(gk2))+", "+gh+" h a week",true);return;}
  if(act==="gfind"){var found=findTime(b.dataset.k);renderDetail();drawBoard();toast(found.length?"Found "+found.length+(found.length===1?" session":" sessions")+". They show dashed on the glass.":"No free time left this week for that goal.",false);return;}
  if(act==="pkeep"){var pp=(state.props||[]).filter(function(x){return x.id===b.dataset.id;})[0];if(!pp)return;snapshot();keepProp(pp);saveStore();reloadAll();toast("Kept "+esc(pp.label)+" · "+fmtRange(pp.s,pp.e),true);return;}
  if(act==="pkeepall"){var pk=(state.props||[]).filter(function(x){return x.goal===b.dataset.k;});if(!pk.length)return;snapshot();pk.forEach(keepProp);saveStore();reloadAll();toast("Kept "+pk.length+" sessions",true);return;}
  if(act==="pclear"){state.props=(state.props||[]).filter(function(x){return x.goal!==b.dataset.k;});reloadAll();return;}
  if(act==="adel"){
    snapshot();var ak=b.dataset.k,an=nameOf(ak);store.acts=store.acts.filter(function(a){return a.k!==ak;});delete store.goals[ak];delete ACTS[ak];saveStore();renderDetail();toast("Deleted "+esc(an),true);return;
  }
  if(act==="newact"){closeMore();setOrigin(null,"#moreBtn");state.newAct=true;renderSheet();return;}
  if(act==="qa"){openQA();return;}
  var dk=dateKey(dd.date);
  if(act==="evedit"){state.editing=state.editing===b.dataset.id?null:b.dataset.id;state.moving=null;renderDetail();var ti0=$("detail").querySelector(".evedit .evin");if(ti0)ti0.focus({preventScroll:true});return;}
  if(act==="edcancel"){state.editing=null;renderDetail();return;}
  if(act==="edsave"){saveEdit(dk,b.dataset.id,b.closest(".evedit"));return;}
  if(act==="evst"){
    var ev1=findEv(dk,b.dataset.id);if(!ev1)return;
    snapshot();setEvSt(dk,ev1.id,((ev1.st||0)+1)%3);refreshDay(dd);saveStore();renderDetail();return;
  }
  if(act==="evdel"){
    var ev2=findEv(dk,b.dataset.id);if(!ev2)return;snapshot();
    if(ev2.sid){var sr2=serOf(ev2.id);sr2.skip.push(dk);delete sr2.st[dk];}
    else store.events=store.events.filter(function(x){return x.id!==ev2.id;});
    refreshDay(dd);saveStore();toast((ev2.sid?"Skipped ":"Removed ")+esc(ev2.label)+(ev2.sid?" on "+dateLabel(dd):""),true);repaint();return;
  }
  if(act==="evdelall"){
    var sr3=serOf(b.dataset.id);if(!sr3)return;snapshot();
    store.series=store.series.filter(function(x){return x!==sr3;});saveStore();reloadAll();toast("Removed every "+esc(sr3.label),true);return;
  }
  if(act==="backup"){saveBackup();return;}
  if(act==="evmv"){state.editing=null;state.moving=state.moving===b.dataset.id?null:b.dataset.id;renderDetail();var mi=$("detail").querySelector(".evmove");if(mi){mi.focus();try{mi.showPicker&&mi.showPicker();}catch(x){}}return;}
  if(act==="artnext"){artNext(b.closest(".owcard"));return;}
  if(act==="owin"){openBlock({s:+b.dataset.a*60,e:(+b.dataset.b+1)*60,from:b,fromSel:'#detail [data-act="owin"]'});return;}
  if(act==="tour"){closeMore();startTour();return;}
  if(act==="pmonth"){savePoster("month");return;}
  if(act==="pyear"){savePoster("year");return;}
  if(act==="egadd"){var nm=($("egName").value||"").trim();if(!nm){$("egName").focus();return;}if(store.egoals.length>=12){toast("That’s the most goals for now (12).",false);return;}snapshot();store.egoals.push({id:"g"+newId(),title:nm.slice(0,60),target:clamp(Math.floor(+$("egN").value||0),0,9999)});saveStore();renderDetail();toast("Added the goal "+esc(nm)+". Link events to it from their Goal menu.",true);return;}
  if(act==="egdel"){var eg=store.egoals.filter(function(g){return g.id===b.dataset.id;})[0];if(!eg)return;snapshot();store.egoals=store.egoals.filter(function(g){return g!==eg;});store.events.forEach(function(x){if(x.g===eg.id)x.g="";});store.series.forEach(function(x){if(x.g===eg.id)x.g="";});saveStore();renderDetail();toast("Removed the goal "+esc(eg.title),true);return;}
  if(act==="import"){var fi=$("impFile");fi.value="";fi.click();return;}
  if(act==="ics"){var fc=$("icsFile");fc.value="";fc.click();return;}
  if(act==="spanadd"){closeMore();openSpan(null);return;}
  if(act==="about"){closeMore();openAbout();return;}
  if(act==="demo"){snapshot();var nd=addDemo(dd.date);saveStore();reloadAll();toast(nd?"Added "+nd+" sample items. Remove them from Your data.":"Sample events are already here",!!nd);return;}
  if(act==="demox"){snapshot();removeDemo();saveStore();reloadAll();toast("Sample events removed",true);return;}
  if(act==="starter"){snapshot();store.starter=store.starter===false;saveStore();reloadAll();toast(store.starter?"Starter plan shows on empty days":"Empty days start blank",true);return;}
  if(act==="toreflect"){openTool("reflect");return;}
  if(act==="tostudio"){openTool("studio");return;}
  if(act==="openday"){setLevel("day",null,"in");return;}
  if(act==="nextday"){var lifted=state.lift!=null;
    holdRow("#detail",function(){if(state.sel<days.length)select(state.sel+1);else{hidePeek();state.anchor=addDays(days[state.sel-1].date,1);reloadAll();playSlide(1);}});
    if(lifted){state.lift=state.sel;liftSlat();drawOverlay();}
    var nb=$("detail").querySelector('[data-act="nextday"]');if(nb)nb.focus({preventScroll:true});return;}
  if(act==="openmonth"){setLevel("month",new Date(state.anchor.getFullYear(),+b.dataset.m,1),"in");return;}
  if(act==="finder"){openFinder();return;}
  if(act==="place"){closeMore();openFinder();fdPick(true);return;}
}
$("detail").addEventListener("keydown",function(e){if(e.key==="Enter"&&(e.target.id==="egName"||e.target.id==="egN")){e.preventDefault();var b=$("detail").querySelector('[data-act="egadd"]');if(b)b.click();}});
$("detail").addEventListener("change",function(e){
  var t=e.target;
  if(t.classList.contains("evmove")){if(t.value)moveEv(dateKey(days[state.sel-1].date),t.dataset.id,t.value);return;}
  if(!t.classList.contains("evrep"))return;
  var dd=days[state.sel-1],key=dateKey(dd.date);
  if(t.classList.contains("evgoal")){
    var ev=findEv(key,t.dataset.id);if(!ev)return;snapshot();
    if(ev.sid)serOf(ev.id).g=t.value;else store.events.forEach(function(x){if(x.id===ev.id)x.g=t.value;});
    saveStore();renderDetail();var gg=store.egoals.filter(function(g){return g.id===t.value;})[0];
    toast(gg?esc(ev.label)+(ev.sid?" (every repeat)":"")+" counts toward "+esc(gg.title):esc(ev.label)+" is no longer linked to a goal",true);return;
  }
  setRep(key,t.dataset.id,t.value);
});
function setRep(key,id,r){
  var ev=findEv(key,id),sr=null;if(!ev)return;
  if(!ev.sid&&!r)return;
  snapshot();
  if(ev.sid){
    sr=serOf(id);
    if(r){sr.rep=r;if(!occurs(sr,key))sr.from=key;}
    else{store.series=store.series.filter(function(x){return x!==sr;});store.events.push(wsub({id:newId(),date:key,k:ev.k,label:ev.label,f:ev.f,s:ev.s,e:ev.e,st:ev.st,g:ev.g||""},ev.sub,true));sr=null;}
  }else{
    store.events=store.events.filter(function(x){return x.id!==id;});
    var st={};if(ev.st)st[key]=ev.st;
    sr=wser({id:newId(),k:ev.k,label:ev.label,f:ev.f,s:ev.s,e:ev.e,rep:r,from:key,skip:[],st:st,g:ev.g||""},ev.sub,key);store.series.push(sr);
  }
  saveStore();reloadAll();
  toast(sr?esc(ev.label)+" repeats "+repText(sr.rep,parseKey(sr.from)):esc(ev.label)+" no longer repeats",true);
}
/* the tap that opens a sheet must not also press whatever in the sheet now sits under the finger (the browser's follow-up click) */
var ghostAt=0,touchUpAt=-1e9;
["click","mousedown"].forEach(function(t){$("sheet").addEventListener(t,function(e){if(ghostAt&&performance.now()-ghostAt<600){e.preventDefault();e.stopPropagation();if(t==="click")ghostAt=0;}else if(t==="click")ghostAt=0;},true);});
$("sheet").addEventListener("click",function(e){
  var b=e.target.closest("button");if(!b)return;
  if(b.dataset.ex!=null){var qx=$("qaIn");if(qx){qx.value=b.dataset.ex;state.qaText=qx.value;qaPreview();qx.focus({preventScroll:true});}return;}
  if(b.dataset.bk&&state.blk){var B=state.blk;B.k=B.k===b.dataset.bk?"":b.dataset.bk;B.kSet=!!B.k;document.querySelectorAll("#sheet [data-bk]").forEach(function(x){x.setAttribute("aria-pressed",String(x.dataset.bk===B.k));});if(!String(B.text).trim()&&B.k){var qi=$("qaIn");}return;}
  var sh=b.dataset.sh;
  if(sh==="bclose"){closeBlock();return;}
  if(sh==="lnadd"){addLink();return;}
  if(sh==="lndel"&&state.blk){state.blk.ln.splice(+b.dataset.i,1);renderSheet();return;}
  if(sh==="iclose"){state.intEd=null;renderSheet();return;}
  if(sh==="iadd"&&state.intEd){if(state.intEd.list.length<3){state.intEd.list.push({id:newId(),t:"",ln:null,m:0,mt:0});renderSheet();var ins=document.querySelectorAll("#sheet .iin");if(ins.length)ins[ins.length-1].focus({preventScroll:true});}return;}
  if(sh==="idel"&&state.intEd){state.intEd.list.splice(+b.dataset.i,1);renderSheet();return;}
  if(sh==="bst1b"){var Bb=state.blk,fm=$("bAmRow");if(fm){fm.hidden=false;var ai=$("bAm");ai.focus();}return;}
  if(sh==="bamsave"){var Ba=state.blk,mv=Math.round(+$("bAm").value*60);if(!(mv>0)){$("bAm").focus();return;}snapshot();setEvSt(Ba.orig,Ba.id,1);setEvAm(Ba.orig,Ba.id,clamp(mv,1,1440));saveStore();state.blk=null;state.draft=null;reloadAll();toast("Recorded "+fmtH(mv/60)+" h actually worked",true);return;}
  if(sh==="bst0"||sh==="bst1"||sh==="bst2"){var Bs=state.blk,stv=+sh.slice(3);snapshot();setEvSt(Bs.orig,Bs.id,stv);setEvAm(Bs.orig,Bs.id,0);saveStore();state.blk=null;state.draft=null;reloadAll();toast(stv===1?"Marked done":stv===2?"Marked skipped":"Status cleared",true);return;}
  if(sh==="bdel"||sh==="bdelall"){blkGone=true;var Bd=state.blk,evd=findEv(Bd.orig,Bd.id);if(!evd){closeBlock();return;}snapshot();
    if(sh==="bdelall"){var srd=serOf(evd.id);store.series=store.series.filter(function(x){return x!==srd;});}
    else if(evd.sid){var srx=serOf(evd.id);srx.skip.push(Bd.orig);delete srx.st[Bd.orig];}
    else store.events=store.events.filter(function(x){return x.id!==evd.id;});
    saveStore();state.blk=null;state.draft=null;reloadAll();toast((sh==="bdelall"?"Deleted every ":evd.sid?"Removed this date of ":"Deleted ")+esc(evd.label),true);return;}

  if(sh==="mic"){
    if(!dict)return;if(dictOn){stopDict();return;}
    var qn=$("qaIn");dictBase=qn&&qn.value?qn.value.trim()+" ":"";
    var pr=dict.start();
    if(pr&&pr.catch)pr.catch(function(er){dictOn=false;var mb=$("qaMic");if(mb)mb.classList.remove("on");if(er&&er.code==="not_granted")toast("Microphone access was declined. You can still type.",false);});
    return;
  }
  if(sh==="clear"){clearSel();afterSel();}
  else if(sh==="undo")undo();
  else if(sh==="newact"){state.newAct=true;state.blkHold=state.blk;state.blk=null;renderSheet();}
  else if(sh==="cancelnew"){state.newAct=false;if(state.blkHold){state.blk=state.blkHold;state.blkHold=null;}renderSheet();}
  else if(sh==="s0"||sh==="s1"||sh==="s2"){
    var st=+sh.slice(1),a=selHours(),cnt=a.length;setStatus(a,st);clearSel();
    toast("Marked "+cnt+(cnt===1?" hour":" hours")+" as "+STN[st].toLowerCase(),true);renderDetail();renderSheet();drawOverlay();updateReadout();
  }
});
$("sheet").addEventListener("submit",function(e){
  e.preventDefault();
  if(e.target.id==="blkForm"){saveBlock();return;}
  if(e.target.id==="intForm"){saveIntents();return;}
  if(e.target.id==="spForm"){saveSpan();return;}
  var name=($("nName").value||"").trim(),lv=+$("nBusy").value;if(!name)return;
  var k="c_"+Date.now().toString(36),fl=[0,.3,.6,.9][lv]||.6;
  ACTS[k]={name:name,flow:fl,dur:1,custom:true};store.acts.push({k:k,name:name,flow:fl,dur:1});saveStore();
  state.newAct=false;
  if(state.blkHold){state.blk=state.blkHold;state.blkHold=null;state.blk.k=k;state.blk.kSet=true;}
  renderSheet();renderDetail();toast("Added the kind "+esc(name),false);
});
/* ---------- quick add ---------- */
var KW=[
  [/\b(gym|workout|run|running|yoga|swim|swimming|lift|lifting|exercise|walk|hike|pilates|cycling|bike)\b/,"move"],
  [/\b(breakfast|brunch|lunch|dinner|supper|meal|coffee)\b/,"meal"],
  [/\b(meeting|call|standup|sync|interview|review)\b/,"meet"],
  [/\b(focus|deep work|writing|coding|work)\b/,"focus"],
  [/\b(commute|drive)\b/,"commute"],
  [/\b(sleep|nap|bedtime)\b/,"sleep"],
  [/\b(study|class|course|lesson|learn|reading|read)\b/,"learn"],
  [/\b(errands?|chores?|groceries|laundry|cleaning|shopping)\b/,"chores"],
  [/\b(party|drinks|friends|social|hangout)\b/,"social"],
  [/\b(movie|netflix|relax|gaming|tv)\b/,"leisure"]
];
var WD={sunday:0,sun:0,monday:1,mon:1,tuesday:2,tues:2,tue:2,wednesday:3,wed:3,thursday:4,thurs:4,thur:4,thu:4,friday:5,fri:5,saturday:6,sat:6};
var MO={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,sept:8,oct:9,nov:10,dec:11};
function cut(o,re){var m=o.t.match(re);if(m)o.t=o.t.replace(re," ");return m;}
var pmHint=false;
function guessH(h){if(pmHint&&h>=1&&h<=11)return h+12;return (h>=13||h===0||h===12||h>=7)?h:h+12;}
function to24(h,m,a){if(a==="am")return (h%12)*60+m;if(a==="pm")return (h%12+12)*60+m;return guessH(h)*60+m;}
function okClock(h,m,a){return m<=59&&(a?(h>=1&&h<=12):h<=24);}
function resolveRange(h1,m1,a1,h2,m2,a2){
  var o1=a1?[a1]:(a2?[a2,a2==="am"?"pm":"am"]:[null]),o2=a2?[a2]:(a1?[a1,a1==="am"?"pm":"am"]:[null]),i,j,s,e;
  for(i=0;i<o1.length;i++)for(j=0;j<o2.length;j++){s=to24(h1,m1,o1[i]);e=to24(h2,m2,o2[j]);if(e>s)return [s,Math.min(e,1440)];}
  s=to24(h1,m1,o1[0]);return [s,(a1&&a2)?1440:Math.min(1440,s+60)];
}
function nextWeekday(base,wd,force){var d=(wd-base.getDay()+7)%7;if(d===0&&force)d=7;return addDays(base,d);}
function parseQuick(txt,base,selRun){
  pmHint=/\b(dinner|supper|tonight|evening|night)\b/i.test(String(txt));
  var o={t:" "+String(txt).replace(/\s+/g," ").trim()+" "},m,s=null,e=null,dur=null,date=base,rep=false,single=false,hasTime=false,fromSel=false,nowD=tnow(),today=new Date(nowD.getFullYear(),nowD.getMonth(),nowD.getDate());
  /* repeat rules: every Monday, weekdays, daily, weekly, monthly, yearly */
  m=cut(o,/\s(?:every|each)\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*(?=\s|,|$)/i);
  if(m){rep="w";date=nextWeekday(base,WD[m[1].toLowerCase()],false);}
  else if(cut(o,/\s(?:every\s+weekday|weekdays)(?=\s|,|$)/i))rep="x";
  else if(cut(o,/\s(?:every\s*day|daily|each\s+day)(?=\s|,|$)/i))rep="d";
  else if(cut(o,/\s(?:every\s+week|weekly|each\s+week)(?=\s|,|$)/i))rep="w";
  else if(cut(o,/\s(?:every\s+month|monthly|each\s+month)(?=\s|,|$)/i))rep="m";
  else if(cut(o,/\s(?:every\s+year|yearly|annually)(?=\s|,|$)/i))rep="y";
  /* length */
  m=cut(o,/\s(?:for\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)(?=\s|,|$)/i);
  if(m)dur=Math.round(parseFloat(m[1])*(/^h/i.test(m[2])?60:1));
  else if(cut(o,/\s(?:for\s+)?half\s+an\s+hour(?=\s|,|$)/i))dur=30;
  else if(cut(o,/\s(?:for\s+)?(?:an|one)\s+hour(?=\s|,|$)/i))dur=60;
  /* day */
  if(cut(o,/\s(?:the\s+)?day\s+after\s+tomorrow(?=\s|,|$)/i))date=addDays(today,2);
  else if((m=cut(o,/\s(?:in\s+)(a|an|one|two|three|four|five|six|\d{1,2})\s+(day|week|month)s?(?=\s|,|$)/i))){var nn={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6}[m[1].toLowerCase()]||+m[1];date=/month/i.test(m[2])?new Date(today.getFullYear(),today.getMonth()+nn,today.getDate()):addDays(today,nn*(/week/i.test(m[2])?7:1));}
  else if(cut(o,/\s(?:next\s+week)(?=\s|,|$)/i))date=addDays(today,7);
  else if(cut(o,/\s(?:today|tonight)(?=\s|,|$)/i))date=today;
  else if(cut(o,/\s(?:tomorrow|tmrw)(?=\s|,|$)/i))date=addDays(today,1);
  else if((m=cut(o,/\s(?:(next)\s+|on\s+|this\s+)?(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)(?=\s|,|$)/i))){
    date=nextWeekday(base,WD[m[2].toLowerCase()],!!m[1]);
  }else if((m=cut(o,/\s(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*(?=\s|,|$)/i))){
    var yr3=base.getFullYear(),d3=new Date(yr3,MO[m[2].toLowerCase()],+m[1]);if(d3<addDays(base,-60))d3=new Date(yr3+1,d3.getMonth(),d3.getDate());date=d3;
  }else if((m=cut(o,/\s(?:on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?:am|pm))/i))){
    var yr=base.getFullYear(),dt=new Date(yr,MO[m[1].toLowerCase()],+m[2]);if(dt<addDays(base,-60))dt=new Date(yr+1,dt.getMonth(),dt.getDate());date=dt;
  }else if((m=cut(o,/\s(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)(?=\s|,|$)/i))){
    var d4=new Date(base.getFullYear(),base.getMonth(),+m[1]);if(d4<today)d4=new Date(base.getFullYear(),base.getMonth()+1,+m[1]);date=d4;
  }else if((m=cut(o,/\s(?:on\s+)?(\d{1,2})\/(\d{1,2})(?=\s|,|$)/i))){
    var yr2=base.getFullYear(),d2=new Date(yr2,+m[1]-1,+m[2]);if(d2<addDays(base,-60))d2=new Date(yr2+1,d2.getMonth(),d2.getDate());date=d2;
  }
  /* time */
  m=cut(o,/\s(?:from\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|—|to|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?=\s|,|$)/i);
  if(m){
    var h1=+m[1],m1=+(m[2]||0),a1=m[3]&&m[3].toLowerCase(),h2=+m[4],m2=+(m[5]||0),a2=m[6]&&m[6].toLowerCase();
    if(okClock(h1,m1,a1)&&okClock(h2,m2,a2)){var rg=resolveRange(h1,m1,a1,h2,m2,a2);s=rg[0];e=rg[1];hasTime=e>s;}
  }else{
    m=cut(o,/\s(?:at\s+|@\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s|,|$)/i);
    if(m){var hh=+m[1],mm=+(m[2]||0),aa=m[3].toLowerCase();if(okClock(hh,mm,aa)){s=to24(hh,mm,aa);single=true;hasTime=true;}}
    else if((m=cut(o,/\s(noon|midnight)(?=\s|,|$)/i))){s=/noon/i.test(m[1])?720:0;single=true;hasTime=true;}
    else if((m=cut(o,/\s(\d{1,2}):(\d{2})(?=\s|,|$)/))||(m=cut(o,/\s(?:at\s+|@\s*)(\d{1,2})(?=\s|,|$)/i))){
      var h3=+m[1],m3=+(m[2]||0);if(okClock(h3,m3,null)&&h3<24){s=guessH(h3)*60+m3;single=true;hasTime=true;}
    }
  }
  if(!hasTime&&selRun){s=selRun[0]*60;e=(selRun[1]+1)*60;hasTime=true;fromSel=true;}
  var r=o.t.replace(/,/g," ").replace(/\s+/g," ").trim(),i;
  for(i=0;i<2;i++)r=r.replace(/^(?:at|on|from|for|to|every|each|this|next|@)\s+/i,"").replace(/\s+(?:at|on|from|for|to|every|each|this|next|with|@)$/i,"");
  r=r.trim();
  var low=r.toLowerCase(),k=null;
  store.acts.forEach(function(a){if(!k&&ACTS[a.k]&&low.indexOf(a.name.toLowerCase())>=0)k=a.k;});
  if(!k)for(i=0;i<KW.length;i++)if(KW[i][0].test(low)){k=KW[i][1];break;}
  var label=r?r.charAt(0).toUpperCase()+r.slice(1):(k?ACTS[k].name:"Event"),known=!!k;
  if(!k)k="x_"+(label.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"event");
  if(hasTime&&single){
    var dm=dur!=null?dur:((ACTS[k]&&ACTS[k].dur>1)?ACTS[k].dur*60:60);
    e=Math.min(1440,s+Math.max(15,dm));
    if(e<=s){s=Math.max(0,1440-Math.max(15,dm));e=1440;}
  }
  return {label:label,k:k,known:known,date:date,s:s,e:e,hasTime:hasTime,rep:rep,fromSel:fromSel};
}
function selRunOf(){var a=selHours();return a.length?runsOf(a)[0]:null;}
function dl(dt){return DOW[dt.getDay()].slice(0,3)+" "+MON[dt.getMonth()].slice(0,3)+" "+dt.getDate();}
function qaPreview(){
  var inp=$("qaIn"),pv=$("qaPv"),go=$("qaGo");if(!inp||!pv||!go)return;
  var txt=(inp.value||"").trim();
  if(!txt){pv.innerHTML='<small>Say what, when and for how long. Try 2-4pm, 7am for 1h, or noon.</small>';go.disabled=true;go.textContent="Add";return;}
  var r=parseQuick(txt,days[state.sel-1].date,selRunOf());
  if(!r.hasTime){pv.innerHTML='<b>'+esc(r.label)+'</b> · '+dl(r.date)+'<small>Add a time, like 2-4pm or 7am.</small>';go.disabled=true;go.textContent="Add";return;}
  var extra=[];
  if(r.known)extra.push("counts as "+esc(ACTS[r.k].name));
  if(r.fromSel)extra.push("using your selected hours");
  if(r.rep)extra.push("repeats "+repText(r.rep,r.date));
  pv.innerHTML='<b>'+esc(r.label)+'</b> · '+dl(r.date)+' · '+fmtRange(r.s,r.e)+(extra.length?'<small>'+extra.join(" · ")+'</small>':'');
  go.disabled=false;go.textContent="Add to "+dl(r.date);
}
function openQA(){openBlock({});}
var dict=null,dictOn=false,dictBase="";
function stopDict(){if(dict&&dictOn){try{dict.stop();}catch(x){}}dictOn=false;var mb=$("qaMic");if(mb)mb.classList.remove("on");}
function dictText(t){var qi=$("qaIn");if(!qi)return;qi.value=t;if(state.blk){state.blk.text=t;blkParse();}}
function addQuick(){stopDict();
  var txt=(($("qaIn")||{}).value||"").trim();if(!txt)return;
  var r=parseQuick(txt,days[state.sel-1].date,selRunOf());if(!r.hasTime)return;
  var key=dateKey(r.date);
  snapshot();
  var fl=ACTS[r.k]?ACTS[r.k].flow:.6;
  if(r.rep)store.series.push({id:newId(),k:r.k,label:r.label,f:fl,s:r.s,e:r.e,rep:r.rep,from:key,skip:[],st:{}});
  else store.events.push({id:newId(),date:key,k:r.k,label:r.label,f:fl,s:r.s,e:r.e,st:0});
  saveStore();state.qa=false;state.qaText="";state.anchor=new Date(r.date.getFullYear(),r.date.getMonth(),r.date.getDate());
  reloadAll();toast("Added "+esc(r.label)+" · "+(r.rep?repText(r.rep,r.date)+" from "+dl(r.date):dl(r.date))+" · "+fmtRange(r.s,r.e),true);
}
/* the next free hour on a day (used by Find time and the planner) */
function nextFree(dt){
  var evs=eventsOn(dateKey(dt)),n=tnow(),s0=sameDay(dt,n)?Math.ceil((n.getHours()*60+n.getMinutes()+1)/30)*30:540,t;
  var free=function(a,b){return !evs.some(function(ev){return ev.st!==2&&ev.s<b&&ev.e>a;});};
  for(t=s0;t+60<=1440;t+=30)if(free(t,t+60))return t;
  return Math.min(1380,s0);
}
/* ---------- astronomy: where the moon is, and how it is tilted ---------- */
var RAD=Math.PI/180;
function jdOf(ms){return ms/86400000+2440587.5;}
function eqOf(l,b,T,dist){var e=(23.4392911-0.0130042*T)*RAD;
  return {ra:Math.atan2(Math.sin(l)*Math.cos(e)-Math.tan(b)*Math.sin(e),Math.cos(l)),dec:Math.asin(Math.sin(b)*Math.cos(e)+Math.cos(b)*Math.sin(e)*Math.sin(l)),dist:dist};}
function moonEq(jd){
  var T=(jd-2451545)/36525,sn=Math.sin,cs=Math.cos;
  var D=(297.8501921+445267.1114034*T)*RAD,M=(357.5291092+35999.0502909*T)*RAD,Mp=(134.9633964+477198.8675055*T)*RAD,F=(93.272095+483202.0175233*T)*RAD;
  var lon=218.3164477+481267.88123421*T+6.288774*sn(Mp)+1.274027*sn(2*D-Mp)+0.658314*sn(2*D)+0.213618*sn(2*Mp)-0.185116*sn(M)-0.114332*sn(2*F)+0.058793*sn(2*D-2*Mp)+0.057066*sn(2*D-M-Mp)+0.053322*sn(2*D+Mp)+0.045758*sn(2*D-M)-0.040923*sn(M-Mp)-0.03472*sn(D)-0.030383*sn(M+Mp);
  var lat=5.128122*sn(F)+0.280602*sn(Mp+F)+0.277693*sn(Mp-F)+0.173237*sn(2*D-F)+0.055413*sn(2*D-Mp+F)+0.046271*sn(2*D-Mp-F)+0.032573*sn(2*D+F)+0.017198*sn(2*Mp+F)+0.009266*sn(2*D+Mp-F)+0.008822*sn(2*Mp-F)+0.008216*sn(2*D-M-F);
  var dist=385000.56-20905.355*cs(Mp)-3699.111*cs(2*D-Mp)-2955.968*cs(2*D)-569.925*cs(2*Mp)+48.888*cs(M)-3.149*cs(2*F)+246.158*cs(2*D-2*Mp)-152.138*cs(2*D-M-Mp)-170.733*cs(2*D+Mp)-204.586*cs(2*D-M)-129.62*cs(M-Mp)+108.743*cs(D)+104.755*cs(M+Mp);
  return eqOf(lon*RAD,lat*RAD,T,dist);
}
function sunEq(jd){var T=(jd-2451545)/36525,M=(357.52911+35999.05029*T)*RAD;
  return eqOf((280.46646+36000.76983*T+1.914602*Math.sin(M)+0.019993*Math.sin(2*M))*RAD,0,T,149597870);}
function horizon(eq,jd,latD,lonD){
  var phi=latD*RAD,H=(280.46061837+360.98564736629*(jd-2451545)+lonD)*RAD-eq.ra;
  var sd=Math.sin(eq.dec),cd=Math.cos(eq.dec),sp=Math.sin(phi),cp=Math.cos(phi);
  return {alt:Math.asin(sp*sd+cp*cd*Math.cos(H)),az:(Math.atan2(-cd*Math.sin(H),sd*cp-cd*sp*Math.cos(H))+2*Math.PI)%(2*Math.PI),q:Math.atan2(Math.sin(H),Math.tan(phi)*cd-sd*Math.cos(H))};
}
function skyAt(ms,lat,lon){
  var jd=jdOf(ms),m=moonEq(jd),sn=sunEq(jd),hm=horizon(m,jd,lat,lon),hs=horizon(sn,jd,lat,lon);
  var par=Math.asin(6378.14/m.dist),dRA=sn.ra-m.ra;
  var psi=Math.acos(clamp(Math.sin(m.dec)*Math.sin(sn.dec)+Math.cos(m.dec)*Math.cos(sn.dec)*Math.cos(dRA),-1,1));
  var chi=Math.atan2(Math.cos(sn.dec)*Math.sin(dRA),Math.sin(sn.dec)*Math.cos(m.dec)-Math.cos(sn.dec)*Math.sin(m.dec)*Math.cos(dRA));
  return {alt:hm.alt-par*Math.cos(hm.alt),geoAlt:hm.alt,az:hm.az,q:hm.q,psi:psi,chi:chi,ill:(1-Math.cos(psi))/2,dist:m.dist,sunAlt:hs.alt,sunAz:hs.az};
}
/* ---------- magnetic declination: phones report MAGNETIC north, the sky is laid out from TRUE north (World Magnetic Model 2025, valid 2025 to 2030) ---------- */
var WMM_C=[-29351.8,0,12,0,-1410.8,4545.4,9.7,-21.5,-2556.6,0,-11.6,0,2951.1,-3133.6,-5.2,-27.7,1649.3,-815.1,-8,-12.1,1361,0,-1.3,0,-2404.1,-56.6,-4.2,4,1243.8,237.5,0.4,-0.3,453.6,-549.5,-15.6,-4.1,895,0,-1.6,0,799.5,278.6,-2.4,-1.1,55.7,-133.9,-6,4.1,-281.1,212,5.6,1.6,12.1,-375.6,-7,-4.4,-233.2,0,0.6,0,368.9,45.4,1.4,-0.5,187.2,220.2,0,2.2,-138.7,-122.9,0.6,0.4,-142,43,2.2,1.7,20.9,106.1,0.9,1.9,64.4,0,-0.2,0,63.8,-18.4,-0.4,0.3,76.9,16.8,0.9,-1.6,-115.7,48.8,1.2,-0.4,-40.9,-59.8,-0.9,0.9,14.9,10.9,0.3,0.7,-60.7,72.7,0.9,0.9,79.5,0,-0,0,-77,-48.9,-0.1,0.6,-8.8,-14.4,-0.1,0.5,59.3,-1,0.5,-0.8,15.8,23.4,-0.1,0,2.5,-7.4,-0.8,-1,-11.1,-25.1,-0.8,0.6,14.2,-2.3,0.8,-0.2,23.2,0,-0.1,0,10.8,7.1,0.2,-0.2,-17.5,-12.6,0,0.5,2,11.4,0.5,-0.4,-21.7,-9.7,-0.1,0.4,16.9,12.7,0.3,-0.5,15,0.7,0.2,-0.6,-16.8,-5.2,-0,0.3,0.9,3.9,0.2,0.2,4.6,0,-0,0,7.8,-24.8,-0.1,-0.3,3,12.2,0.1,0.3,-0.2,8.3,0.3,-0.3,-2.5,-3.3,-0.3,0.3,-13.1,-5.2,0,0.2,2.4,7.2,0.3,-0.1,8.6,-0.6,-0.1,-0.2,-8.7,0.8,0.1,0.4,-12.9,10,-0.1,0.1,-1.3,0,0.1,0,-6.4,3.3,0,0,0.2,0,0.1,-0,2,2.4,0.1,-0.2,-1,5.3,-0,0.1,-0.6,-9.1,-0.3,-0.1,-0.9,0.4,0,0.1,1.5,-4.2,-0.1,0,0.9,-3.8,-0.1,-0.1,-2.7,0.9,-0,0.2,-3.9,-9.1,-0,-0,2.9,0,0,0,-1.5,0,-0,-0,-2.5,2.9,0,0.1,2.4,-0.6,0,-0,-0.6,0.2,0,0.1,-0.1,0.5,-0.1,-0,-0.6,-0.3,0,-0,-0.1,-1.2,-0,0.1,1.1,-1.7,-0.1,-0,-1,-2.9,-0.1,0,-0.2,-1.8,-0.1,0,2.6,-2.3,-0.1,0,-2,0,0,0,-0.2,-1.3,0,-0,0.3,0.7,-0,0,1.2,1,-0,-0.1,-1.3,-1.4,-0,0.1,0.6,-0,-0,-0,0.6,0.6,0.1,-0,0.5,-0.1,-0,-0,-0.1,0.8,0,0,-0.4,0.1,0,-0,-0.2,-1,-0.1,-0,-1.3,0.1,-0,0,-0.7,0.2,-0.1,-0.1];
function magDecl(latD,lonD,ms){
  var t=2025+(ms-Date.UTC(2025,0,1))/(365.25*86400000);if(t>2030.5)t=2030.5;if(t<2024.5)t=2024.5;t-=2025;
  var N=12,rd=Math.PI/180,A=6378.137,E2=0.0066943799901413165,A0=6371.2,ph=Math.max(-89.99,Math.min(89.99,latD))*rd,lam=lonD*rd,sp=Math.sin(ph),cp=Math.cos(ph);
  var rc=A/Math.sqrt(1-E2*sp*sp),p=rc*cp,z=rc*(1-E2)*sp,r=Math.sqrt(p*p+z*z),phc=Math.asin(z/r),th=Math.PI/2-phc,x=Math.cos(th),s=Math.sin(th);
  var P=[],dP=[],n,m,i;for(n=0;n<=N;n++){P.push([]);dP.push([]);for(m=0;m<=n;m++){P[n].push(0);dP[n].push(0);}}
  P[0][0]=1;
  for(n=1;n<=N;n++)for(m=0;m<=n;m++){
    if(n===m){var k=n===1?1:Math.sqrt((2*n-1)/(2*n));P[n][n]=k*s*P[n-1][n-1];dP[n][n]=k*(s*dP[n-1][n-1]+x*P[n-1][n-1]);}
    else{var a2=n>m+1?P[n-2][m]:0,d2=n>m+1?dP[n-2][m]:0,q=Math.sqrt((n-1)*(n-1)-m*m),w=Math.sqrt(n*n-m*m);
      P[n][m]=((2*n-1)*x*P[n-1][m]-q*a2)/w;dP[n][m]=((2*n-1)*(x*dP[n-1][m]-s*P[n-1][m])-q*d2)/w;}
  }
  var Bt=0,Bp=0,Br=0,idx=0,ar;
  for(n=1;n<=N;n++){ar=Math.pow(A0/r,n+2);
    for(m=0;m<=n;m++){var g=WMM_C[idx]+t*WMM_C[idx+2],h=WMM_C[idx+1]+t*WMM_C[idx+3];idx+=4;
      Br+=ar*(n+1)*(g*Math.cos(m*lam)+h*Math.sin(m*lam))*P[n][m];
      Bt-=ar*(g*Math.cos(m*lam)+h*Math.sin(m*lam))*dP[n][m];
      Bp+=ar*m*(g*Math.sin(m*lam)-h*Math.cos(m*lam))*P[n][m]/s;}}
  var dl=phc-ph,Xn=-Bt*Math.cos(dl)+Br*Math.sin(dl);/* rotate from geocentric to geodetic axes */
  return Math.atan2(Bp,Xn);
}
/* ---------- cities and time zones ---------- */
var CITIES=("New York|40.7128|-74.006|America/New_York;Los Angeles|34.0522|-118.2437|America/Los_Angeles;Chicago|41.8781|-87.6298|America/Chicago;Denver|39.7392|-104.9903|America/Denver;Miami|25.7617|-80.1918|America/New_York;Boston|42.3601|-71.0589|America/New_York;Washington|38.9072|-77.0369|America/New_York;Atlanta|33.749|-84.388|America/New_York;Seattle|47.6062|-122.3321|America/Los_Angeles;San Francisco|37.7749|-122.4194|America/Los_Angeles;Anchorage|61.2181|-149.9003|America/Anchorage;Honolulu|21.3069|-157.8583|Pacific/Honolulu;Toronto|43.6532|-79.3832|America/Toronto;Vancouver|49.2827|-123.1207|America/Vancouver;Mexico City|19.4326|-99.1332|America/Mexico_City;Port of Spain|10.6549|-61.5019|America/Port_of_Spain;Kingston|17.9712|-76.7936|America/Jamaica;Bridgetown|13.1132|-59.5988|America/Barbados;Nassau|25.0443|-77.3504|America/Nassau;Santo Domingo|18.4861|-69.9312|America/Santo_Domingo;San Juan|18.4655|-66.1057|America/Puerto_Rico;Havana|23.1136|-82.3666|America/Havana;Bogota|4.711|-74.0721|America/Bogota;Lima|-12.0464|-77.0428|America/Lima;Sao Paulo|-23.5505|-46.6333|America/Sao_Paulo;Buenos Aires|-34.6037|-58.3816|America/Argentina/Buenos_Aires;Santiago|-33.4489|-70.6693|America/Santiago;Reykjavik|64.1466|-21.9426|Atlantic/Reykjavik;London|51.5074|-0.1278|Europe/London;Dublin|53.3498|-6.2603|Europe/Dublin;Paris|48.8566|2.3522|Europe/Paris;Madrid|40.4168|-3.7038|Europe/Madrid;Lisbon|38.7223|-9.1393|Europe/Lisbon;Rome|41.9028|12.4964|Europe/Rome;Berlin|52.52|13.405|Europe/Berlin;Amsterdam|52.3676|4.9041|Europe/Amsterdam;Stockholm|59.3293|18.0686|Europe/Stockholm;Athens|37.9838|23.7275|Europe/Athens;Istanbul|41.0082|28.9784|Europe/Istanbul;Moscow|55.7558|37.6173|Europe/Moscow;Cairo|30.0444|31.2357|Africa/Cairo;Lagos|6.5244|3.3792|Africa/Lagos;Nairobi|-1.2921|36.8219|Africa/Nairobi;Johannesburg|-26.2041|28.0473|Africa/Johannesburg;Dubai|25.2048|55.2708|Asia/Dubai;Mumbai|19.076|72.8777|Asia/Kolkata;Delhi|28.6139|77.209|Asia/Kolkata;Bangkok|13.7563|100.5018|Asia/Bangkok;Singapore|1.3521|103.8198|Asia/Singapore;Hong Kong|22.3193|114.1694|Asia/Hong_Kong;Shanghai|31.2304|121.4737|Asia/Shanghai;Seoul|37.5665|126.978|Asia/Seoul;Tokyo|35.6762|139.6503|Asia/Tokyo;Sydney|-33.8688|151.2093|Australia/Sydney;Auckland|-36.8509|174.7645|Pacific/Auckland").split(";").map(function(r){var a=r.split("|");return {n:a[0],lat:+a[1],lon:+a[2],tz:a[3]};});
var tzFmt=tzFmt||{};
function tzParts(tz,ms){
  var f=(tzFmt||(tzFmt={}))[tz]||(tzFmt[tz]=new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"})),o={};
  f.formatToParts(new Date(ms)).forEach(function(p){o[p.type]=+p.value;});return o;
}
function tzOff(tz,ms){var o=tzParts(tz,ms);return (Date.UTC(o.year,o.month-1,o.day,o.hour,o.minute,o.second)-Math.floor(ms/1000)*1000)/60000;}
function localToMs(tz,y,m,d,min){var g=Date.UTC(y,m,d,0,min),ms=g-tzOff(tz,g)*60000;return g-tzOff(tz,ms)*60000;}
/* ---------- the moon renderer (WebGL): your photo wrapped on a sphere, lit by phase ---------- */
var VS="attribute vec2 a;varying vec2 v;void main(){v=a*1.04;gl_Position=vec4(a,0.0,1.0);}";
var FS="#ifdef BUMP\n#extension GL_OES_standard_derivatives : enable\n#endif\nprecision highp float;varying vec2 v;uniform sampler2D tex;uniform vec3 L;uniform vec2 rot;uniform float px;uniform float ill;uniform float roll;\n"+
"const float K=0.4736;\nvoid main(){\n"+
" float r2=dot(v,v),r=sqrt(r2);\n"+
" vec3 N=vec3(v,sqrt(max(0.0,1.0-r2)));\n"+
" float cr=cos(roll),sr=sin(roll);\n"+
" vec3 N0=vec3(cr*N.x-sr*N.y,sr*N.x+cr*N.y,N.z);\n"+
" float cy=cos(rot.x),sy=sin(rot.x),cx=cos(rot.y),sx=sin(rot.y);\n"+
" vec3 o=vec3(N0.x,cx*N0.y+sx*N0.z,-sx*N0.y+cx*N0.z);\n"+
" o=vec3(cy*o.x-sy*o.z,o.y,sy*o.x+cy*o.z);\n"+
" vec2 q=o.xy;if(o.z<0.0)q=q/max(length(q),0.0001)*0.999;\n"+
" vec3 c=texture2D(tex,vec2(0.5+q.x*K,0.5-q.y*K)).rgb;\n"+
" float h=dot(c,vec3(0.3,0.59,0.11));\n"+
" c=mix(vec3(h),c,0.3)*1.08;\n"+
" vec3 Np=N;\n"+
"#ifdef BUMP\n vec2 g=vec2(dFdx(h),dFdy(h));Np=normalize(N-vec3(clamp(g*1.4,-0.3,0.3),0.0));\n#endif\n"+
" float ndl=dot(N,L);\n"+
" float mu0=max(dot(Np,L),0.0);float mu=max(N.z,0.0);\n"+
" float ls=2.0*mu0/(mu0+mu+0.0001);\n"+
" float term=smoothstep(-0.01,0.09,ndl);\n"+
" vec3 lit=c*ls*term*1.06;\n"+
" float ef=0.25+0.75*(1.0-ill);\n"+
" vec3 earth=c*vec3(0.07,0.085,0.115)*ef*(1.0-term*0.9);\n"+
" float alpha=1.0-smoothstep(1.0-px,1.0+px,r);\n"+
" gl_FragColor=vec4((lit+earth)*alpha,alpha);\n}";
function MoonGL(c){
  this.c=c;this.ok=false;this.ready=false;this.raf=0;this.p={L:[0,0,-1],yaw:0,pitch:0,ill:0,roll:0};
  try{
    var gl=c.getContext("webgl",{premultipliedAlpha:true,antialias:false,alpha:true})||c.getContext("experimental-webgl");if(!gl)return;
    var ext=gl.getExtension("OES_standard_derivatives");
    var sh=function(t,src){var o=gl.createShader(t);gl.shaderSource(o,src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o;};
    var pr=gl.createProgram();
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,(ext?"#define BUMP\n":"")+FS));
    gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error("link");
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    var loc=gl.getAttribLocation(pr,"a");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    var u=this.u={};["L","rot","px","ill","roll","tex"].forEach(function(n){u[n]=gl.getUniformLocation(pr,n);});
    gl.uniform1i(u.tex,0);this.gl=gl;this.ok=true;
  }catch(err){this.ok=false;}
}
MoonGL.prototype.setTex=function(img){
  var gl=this.gl;if(!this.ok)return;
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  var an=gl.getExtension("EXT_texture_filter_anisotropic");if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,4);
  this.ready=true;
};
MoonGL.prototype.draw=function(){
  this.raf=0;if(!this.ok||!this.ready)return;
  var gl=this.gl,c=this.c,P=this.p,css=c.clientWidth||64,dpr=Math.min(window.devicePixelRatio||1,3),w=this.res||Math.round(css*dpr);
  if(c.width!==w||c.height!==w){c.width=w;c.height=w;}
  gl.viewport(0,0,w,w);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform3f(this.u.L,P.L[0],P.L[1],P.L[2]);gl.uniform2f(this.u.rot,P.yaw,P.pitch);gl.uniform1f(this.u.ill,P.ill);gl.uniform1f(this.u.roll,P.roll);
  gl.uniform1f(this.u.px,2.08/w*1.2);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
};
MoonGL.prototype.queue=function(){var me=this;if(!me.raf)me.raf=requestAnimationFrame(function(){me.draw();});};
/* ---------- header moon ---------- */
var mg={ready:false,yaw:0,pitch:0,p:0,pv:null,ms:null,ill:0,name:"",key:"",dragged:false},hm=new MoonGL($("moonc")),moonImg=new Image(),moonReady=false;
function hdraw(){var e=2*Math.PI*(mg.pv==null?mg.p:mg.pv),P=hm.p;P.L=[Math.sin(e),0,-Math.cos(e)];P.yaw=mg.yaw;P.pitch=mg.pitch;P.ill=(1-Math.cos(e))/2;P.roll=0;hm.draw();}
/* phase tween: the displayed phase mg.pv is unwrapped and glides to the new day, so the lit edge moves continuously and never snaps */
var mgTw=null,RM=false;try{RM=window.matchMedia("(prefers-reduced-motion: reduce)").matches;}catch(x){}
/* exponential follow: a new day only moves the target, so fast scrubbing never restarts from a standstill */
function mgFrame(now){
  var t=mgTw;if(!t)return;var dt=t.last==null?16:Math.min(64,now-t.last);t.last=now;
  mg.pv+=(t.b-mg.pv)*(1-Math.exp(-dt/45));
  if(Math.abs(t.b-mg.pv)<4e-4){mg.pv=t.b;mgTw=null;}
  paintMoon();if(mgTw)requestAnimationFrame(mgFrame);
}
function paintMoon(){if(mg.ready)hdraw();else{var q=((mg.pv%1)+1)%1;$("moonSvg").innerHTML=moonSvg(72,q);}}
function initMoon(){
  var c=$("moonc");
  moonImg.onload=function(){
    moonReady=true;
    if(hm.ok){hm.setTex(moonImg);mg.ready=true;c.hidden=false;$("moonSvg").style.display="none";hdraw();}
    if(fd.gl&&fd.gl.ok&&!fd.gl.ready){fd.gl.setTex(moonImg);if(fd.open)fdUpdate();}
    if(lv.gl&&lv.gl.ok&&!lv.gl.ready){lv.gl.setTex(moonImg);lvMoonPaint();}
  };
  moonImg.src=window.GLASS_MOON||"../../moon.jpg";
  if(!hm.ok)return;
  var dr=null,sx0=0,sy0=0;
  c.addEventListener("pointerdown",function(e){dr={x:e.clientX,y:e.clientY};sx0=e.clientX;sy0=e.clientY;mg.dragged=false;try{c.setPointerCapture(e.pointerId);}catch(x){}});
  c.addEventListener("pointermove",function(e){
    if(!dr)return;
    if(Math.abs(e.clientX-sx0)+Math.abs(e.clientY-sy0)>6)mg.dragged=true;
    mg.yaw=clamp(mg.yaw+(e.clientX-dr.x)*.006,-.2,.2);mg.pitch=clamp(mg.pitch-(e.clientY-dr.y)*.006,-.17,.17);dr={x:e.clientX,y:e.clientY};hdraw();
  });
  var ease=function(){mg.yaw*=.84;mg.pitch*=.84;if(Math.abs(mg.yaw)+Math.abs(mg.pitch)<.002){mg.yaw=0;mg.pitch=0;}hdraw();if(mg.yaw||mg.pitch)requestAnimationFrame(ease);};
  var end=function(){if(dr&&(mg.yaw||mg.pitch))requestAnimationFrame(ease);dr=null;};
  c.addEventListener("pointerup",end);c.addEventListener("pointercancel",end);
}
window.addEventListener("resize",function(){if(mg.ready)hdraw();if(fd.open)fdUpdate();});
function updateMoon(){
  var dd=days[state.sel-1];if(!dd)return;
  var m=dd.moon,key=dd.date.getTime()+"|"+m.p.toFixed(4);if(key===mg.key)return;
  var ms=dd.date.getTime(),first=mg.pv==null;
  mg.key=key;mg.p=m.p;mg.ill=m.ill;mg.name=m.name;
  if(first||RM){mgTw=null;mg.pv=m.p;}
  else{
    /* go the way time goes: a month ahead spins one full cycle forward, capped at one cycle for big jumps */
    var base=mgTw?mgTw.b:mg.pv,w=((m.p-base)%1+1.5)%1-.5,n=Math.round((ms-mg.ms)/86400000/29.530589-w);n=Math.max(-1,Math.min(1,n));
    var b=base+w+n;
    if(mgTw)mgTw.b=b;else if(Math.abs(b-mg.pv)<1e-4)mg.pv=b;else{mgTw={b:b,last:null};requestAnimationFrame(mgFrame);}
  }
  mg.ms=ms;
  $("moonCap").innerHTML=m.name+'<span class="lit"> · '+Math.round(m.ill*100)+'%</span> ›';
  $("moonbox").setAttribute("aria-label",m.name+", "+Math.round(m.ill*100)+"% lit, "+dateLabel(dd)+". Open the moon finder.");
  if(!mgTw)paintMoon();
  if(fd.open)fdUpdate();
}
/* ---------- moon finder ---------- */
var fd={city:0,min:1260,scan:null,scanKey:"",gl:null,open:false,prev:null,built:false};
var BN=["north","north-northeast","northeast","east-northeast","east","east-southeast","southeast","south-southeast","south","south-southwest","southwest","west-southwest","west","west-northwest","northwest","north-northwest"];
var BA=["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
function bi(az){return Math.round(az/RAD/22.5)%16;}
function fdDay(){var d=days[state.sel-1].date;return {y:d.getFullYear(),m:d.getMonth(),d:d.getDate()};}
function fdTime(ms){return new Intl.DateTimeFormat("en-US",{timeZone:CITIES[fd.city].tz,hour:"numeric",minute:"2-digit"}).format(ms);}
function fdDayKey(ms){return new Intl.DateTimeFormat("en-CA",{timeZone:CITIES[fd.city].tz}).format(ms);}
function fists(a){if(a>=82)return "almost straight overhead";var n=Math.round(a/10*2)/2;return n<1?"less than one fist up":"about "+n+(n===1?" fist":" fists")+" up, held at arm's length";}
function fdScan(){
  var c=CITIES[fd.city],t=fdDay(),key=c.n+"|"+t.y+"-"+t.m+"-"+t.d;if(fd.scanKey===key)return fd.scan;
  var m0=localToMs(c.tz,t.y,t.m,t.d,0),m1=localToMs(c.tz,t.y,t.m,t.d+1,0),pts=[],prev=null,rise=null,set=null,hi=null,h0=0.125*RAD,ms,sk,fr,x;
  for(ms=m0;ms<=m1;ms+=600000){
    sk=skyAt(ms,c.lat,c.lon);pts.push({ms:ms,alt:sk.alt,az:sk.az});
    if(!hi||sk.alt>hi.alt)hi={ms:ms,alt:sk.alt,az:sk.az};
    if(prev){
      if(prev.g<h0&&sk.geoAlt>=h0&&!rise){fr=(h0-prev.g)/(sk.geoAlt-prev.g);x=prev.ms+fr*600000;rise={ms:x,az:skyAt(x,c.lat,c.lon).az};}
      if(prev.g>=h0&&sk.geoAlt<h0&&!set){fr=(prev.g-h0)/(prev.g-sk.geoAlt);x=prev.ms+fr*600000;set={ms:x,az:skyAt(x,c.lat,c.lon).az};}
    }
    prev={ms:ms,g:sk.geoAlt};
  }
  fd.scanKey=key;fd.scan={pts:pts,rise:rise,set:set,hi:hi};return fd.scan;
}
function nextRise(ms){
  var c=CITIES[fd.city],h0=0.125*RAD,pg=skyAt(ms,c.lat,c.lon).geoAlt,i,t,g,fr,x;
  for(i=1;i<=240;i++){t=ms+i*600000;g=skyAt(t,c.lat,c.lon).geoAlt;
    if(pg<h0&&g>=h0){fr=(h0-pg)/(g-pg);x=t-600000+fr*600000;return {ms:x,az:skyAt(x,c.lat,c.lon).az};}
    pg=g;}
  return null;
}
function fdChart(s,sc){
  var cx=170,cy=170,R=122,o="",i,P=function(alt,az){var a=alt/RAD;if(a<0&&a>-0.9)a=0;var r=a>=0?R*(90-a)/90:R+Math.min(-a,30)/30*22;return [cx+r*Math.sin(az),cy-r*Math.cos(az)];};
  o+='<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="rgba(255,255,255,.55)" stroke="#141211" stroke-width="1.4"/>';
  o+='<circle cx="'+cx+'" cy="'+cy+'" r="'+(R*2/3)+'" fill="none" stroke="rgba(20,18,17,.22)"/><circle cx="'+cx+'" cy="'+cy+'" r="'+(R/3)+'" fill="none" stroke="rgba(20,18,17,.22)"/>';
  o+='<path d="M'+(cx-R)+' '+cy+'H'+(cx+R)+'M'+cx+' '+(cy-R)+'V'+(cy+R)+'" stroke="rgba(20,18,17,.18)"/>';
  for(i=0;i<8;i++){var a=i*Math.PI/4;o+='<line x1="'+(cx+(R-5)*Math.sin(a)).toFixed(1)+'" y1="'+(cy-(R-5)*Math.cos(a)).toFixed(1)+'" x2="'+(cx+R*Math.sin(a)).toFixed(1)+'" y2="'+(cy-R*Math.cos(a)).toFixed(1)+'" stroke="#141211" stroke-width="1.4"/>';}
  [["N",0],["E",90],["S",180],["W",270]].forEach(function(l){var a=l[1]*RAD;o+='<text class="cd" x="'+(cx+(R+19)*Math.sin(a)).toFixed(1)+'" y="'+(cy-(R+19)*Math.cos(a)+5).toFixed(1)+'" text-anchor="middle">'+l[0]+'</text>';});
  o+='<text x="'+(cx+4)+'" y="'+(cy-R*2/3+12)+'" font-size="10">30°</text><text x="'+(cx+4)+'" y="'+(cy-R/3+12)+'" font-size="10">60°</text>';
  var seg=[],cur=[];
  sc.pts.forEach(function(q){if(q.alt>=-0.9*RAD){var xy=P(q.alt,q.az);cur.push(xy[0].toFixed(1)+" "+xy[1].toFixed(1));}else if(cur.length){seg.push(cur);cur=[];}});
  if(cur.length)seg.push(cur);
  seg.forEach(function(sg){if(sg.length>1)o+='<path d="M'+sg.join("L")+'" fill="none" stroke="#141211" stroke-width="1.8" stroke-dasharray="2 5" stroke-linecap="round"/>';});
  [[sc.rise,"rise"],[sc.set,"set"]].forEach(function(e){if(!e[0])return;var xy=P(0,e[0].az),tx=cx+(R+13)*Math.sin(e[0].az),ty=cy-(R+13)*Math.cos(e[0].az);
    o+='<circle cx="'+xy[0].toFixed(1)+'" cy="'+xy[1].toFixed(1)+'" r="3.4" fill="#fff" stroke="#141211" stroke-width="1.4"/><text x="'+tx.toFixed(1)+'" y="'+(ty+4).toFixed(1)+'" text-anchor="middle" font-size="10.5" class="hl">'+e[1]+'</text>';});
  var sp=P(s.sunAlt,s.sunAz),sd=s.sunAlt<0;
  o+='<g transform="translate('+sp[0].toFixed(1)+' '+sp[1].toFixed(1)+')" stroke="#141211" stroke-width="1.3" stroke-linecap="round"'+(sd?' opacity=".5"':'')+'>';
  for(i=0;i<8;i++){var b=i*Math.PI/4;o+='<line x1="'+(6.5*Math.cos(b)).toFixed(1)+'" y1="'+(6.5*Math.sin(b)).toFixed(1)+'" x2="'+(9.5*Math.cos(b)).toFixed(1)+'" y2="'+(9.5*Math.sin(b)).toFixed(1)+'"/>';}
  o+='<circle r="4.4" fill="'+(sd?'none':'#141211')+'"/></g>';
  var mp=P(s.alt,s.az),upm=s.geoAlt>=0.125*RAD;
  if(upm)o+='<line x1="'+cx+'" y1="'+cy+'" x2="'+mp[0].toFixed(1)+'" y2="'+mp[1].toFixed(1)+'" stroke="#141211" stroke-width="1.2" opacity=".55"/>';
  o+='<circle cx="'+cx+'" cy="'+cy+'" r="4" fill="#141211"/>';
  o+='<g transform="translate('+(mp[0]-15).toFixed(1)+' '+(mp[1]-15).toFixed(1)+')"'+(!upm?' opacity=".55"':'')+'><circle cx="15" cy="15" r="16.5" fill="rgba(255,255,255,.92)" stroke="#141211" stroke-width="1.2"'+(!upm?' stroke-dasharray="3 3"':'')+'/><g transform="translate(3 3)">'+moonSvg(24,mg.p)+'</g></g>';
  $("fdSky").innerHTML=o;
  $("fdSky").setAttribute("aria-label","Sky chart seen from above. You are at the centre. The moon is toward "+BN[bi(s.az)]+(s.geoAlt>=0.125*RAD?", "+Math.round(Math.max(0,s.alt/RAD))+" degrees above the horizon.":", below the horizon."));
}
function fdUpdate(){
  var c=CITIES[fd.city],t=fdDay(),ms=localToMs(c.tz,t.y,t.m,t.d,fd.min),s=skyAt(ms,c.lat,c.lon),sc=fdScan(),alt=Math.max(0,s.alt/RAD),az=s.az/RAD,up=s.geoAlt>=0.125*RAD,i;
  $("fdDate").textContent=dateLabel(days[state.sel-1]);
  $("fdT").textContent=fdTime(ms);$("fdRange").value=fd.min;$("fdRange").setAttribute("aria-valuetext",fdTime(ms));
  if(up){
    $("fdBig").textContent="Face "+BN[bi(s.az)]+" ("+Math.round(az)+"°)";
    $("fdSub").textContent="Raise your phone "+Math.round(alt)+"° above the horizon, "+fists(alt)+". Turn until a compass app reads "+Math.round(az)+"° (true north) or "+Math.round(((az-magDecl(c.lat,c.lon,ms)/RAD)%360+360)%360)+"° (magnetic north).";
  }else{
    var nr=nextRise(ms);$("fdBig").textContent="Below the horizon";
    $("fdSub").textContent=nr?"Rises at "+fdTime(nr.ms)+(fdDayKey(nr.ms)!==fdDayKey(ms)?" the next day":"")+", toward "+BN[bi(nr.az)]+" ("+Math.round(nr.az/RAD)+"°).":"It does not rise in the next 40 hours.";
  }
  var sa=s.sunAlt/RAD;$("fdSun").textContent=sa>0?"Sun is up":sa>-6?"Twilight":sa>-18?"Sky is darkening":"Night sky";
  fdChart(s,sc);
  $("fdLeg").textContent="Top-down view: you are in the centre, the edge is the horizon, rings mark 30° and 60° up. Dotted line is the moon's path today.";
  var nowP=tzParts(c.tz,Date.now()),isToday=nowP.year===t.y&&nowP.month===t.m+1&&nowP.day===t.d;$("fdNow").hidden=!isToday;
  var tile=function(act,label,val,off){return '<li>'+(act?'<button type="button" data-fd="'+act+'"'+(off?' disabled':'')+'>':'<div>')+'<small>'+label+'</small><b>'+val+'</b>'+(act?'</button>':'</div>')+'</li>';};
  $("fdTiles").innerHTML=
    tile("rise","Moonrise",sc.rise?fdTime(sc.rise.ms)+" · "+BA[bi(sc.rise.az)]:"None today",!sc.rise)+
    tile("high","Highest",sc.hi&&sc.hi.alt>0?fdTime(sc.hi.ms)+" · "+Math.round(sc.hi.alt/RAD)+"°":"Stays down",!(sc.hi&&sc.hi.alt>0))+
    tile("set","Moonset",sc.set?fdTime(sc.set.ms)+" · "+BA[bi(sc.set.az)]:"None today",!sc.set)+
    tile("","Lit",Math.round(s.ill*100)+"%")+tile("","Phase",mg.name)+tile("","Distance",(Math.round(s.dist/100)*100).toLocaleString("en-US")+" km");
  $("fdNote").textContent="Calculated for "+c.n+" ("+c.lat.toFixed(1)+"°, "+c.lon.toFixed(1)+"°). The moon is drawn tilted the way it appears there at this time. Positions are accurate to a fraction of a degree."+(sameClock()?"":" Times here are "+c.n+" time.")+(APP?"":" Live camera and compass guidance is in the app version.");
  var g=fd.gl;
  if(g&&g.ok&&g.ready){
    var sp=Math.sin(s.psi),Lx=-Math.sin(s.chi)*sp,Ly=Math.cos(s.chi)*sp,cq=Math.cos(s.q),sq=Math.sin(s.q);
    g.p.L=[Lx*cq+Ly*sq,-Lx*sq+Ly*cq,-Math.cos(s.psi)];g.p.roll=s.q;g.p.ill=s.ill;g.draw();
  }
}
function placeSync(){
  var c=null,k;
  for(k=0;k<CITIES.length;k++)if(!CITIES[k].custom&&CITIES[k].n===store.loc)c=CITIES[k];
  if(!c&&store.place&&isFinite(store.place.lat)&&store.place.tz)c=store.place;
  if(!c)c=CITIES[0];
  try{new Intl.DateTimeFormat("en-US",{timeZone:c.tz});}catch(e){c=CITIES[0];}
  NY.n=c.n;NY.lat=+c.lat;NY.lon=+c.lon;NY.tz=c.tz;
  var pt=$("placeTxt");if(pt)pt.textContent=c.n;
}
function fdSetCity(i){fd.city=i;fd.scanKey="";store.loc=CITIES[i].n;if(!CITIES[i].custom)delete store.place;saveStore();$("fdPlaceName").textContent=CITIES[i].n;reloadAll();fdUpdate();}
/* ---------- place picker: every city is listed up front, grouped by region; the app version adds GPS and online search ---------- */
var APP=(function(){try{return !!window.isSecureContext;}catch(e){return false;}})();
var REG=[["Americas","America/"],["Europe","Europe/","Atlantic/"],["Africa","Africa/"],["Asia and the Middle East","Asia/"],["Oceania","Australia/","Pacific/"]];
function placeIdx(p){var k;for(k=0;k<CITIES.length;k++)if(CITIES[k].n===p.n)return k;CITIES.push({n:p.n,lat:+p.lat,lon:+p.lon,tz:p.tz,custom:true});return CITIES.length-1;}
function fdSetPlace(p){store.place={n:p.n,lat:+p.lat,lon:+p.lon,tz:p.tz};fdSetCity(placeIdx(p));fdPick(false);}
var fdq={t:0,seq:0,res:[],q:""};
function fdList(){
  var q=$("fdFilter").value.trim().toLowerCase(),o="",any=false,cur=CITIES[fd.city].n;
  var btn=function(i,sub){var c=CITIES[i];return '<li><button type="button" data-ci="'+i+'"'+(c.n===cur?' aria-current="true"':'')+'>'+esc(c.n)+(sub?'<small>'+esc(sub)+'</small>':'')+'</button></li>';};
  var cust=[],k;for(k=0;k<CITIES.length;k++)if(CITIES[k].custom&&(!q||CITIES[k].n.toLowerCase().indexOf(q)>=0))cust.push(k);
  if(cust.length){any=true;o+='<h3>Your places</h3><ul>'+cust.map(function(i){return btn(i,CITIES[i].lat.toFixed(2)+"°, "+CITIES[i].lon.toFixed(2)+"°");}).join("")+'</ul>';}
  REG.forEach(function(r){
    var ix=[];for(k=0;k<CITIES.length;k++){var c=CITIES[k];if(c.custom)continue;if(r.slice(1).some(function(pre){return c.tz.indexOf(pre)===0;})&&(!q||c.n.toLowerCase().indexOf(q)>=0))ix.push(k);}
    if(!ix.length)return;any=true;ix.sort(function(a,b){return CITIES[a].n.localeCompare(CITIES[b].n);});
    o+='<h3>'+r[0]+'</h3><ul>'+ix.map(function(i){return btn(i);}).join("")+'</ul>';
  });
  if(APP&&q.length>=2&&fdq.q===q&&fdq.res.length){any=true;o+='<h3>Search results</h3><ul>'+fdq.res.map(function(r,j){return '<li><button type="button" data-ri="'+j+'">'+esc(r.name)+'<small>'+esc([r.admin1,r.country].filter(Boolean).join(", "))+'</small></button></li>';}).join("")+'</ul>';}
  $("fdList").innerHTML=o;
  var msg=$("fdPickMsg"),t="";
  if(!any)t=APP?(q.length<2?"":"Searching…"):"No city in the list matches. Ask for it to be added, or use the app version to search any place.";
  if(APP&&fdq.err&&fdq.q===q)t=fdq.err;
  msg.textContent=t;msg.hidden=!t;
}
function fdSearch(){
  var q=$("fdFilter").value.trim();clearTimeout(fdq.t);fdq.err="";
  if(!APP||q.length<2){fdq.res=[];fdq.q=q.toLowerCase();fdList();return;}
  fdList();
  fdq.t=setTimeout(function(){
    var my=++fdq.seq;
    fetch("https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&format=json&name="+encodeURIComponent(q)).then(function(r){return r.json();}).then(function(j){
      if(my!==fdq.seq)return;fdq.q=q.toLowerCase();fdq.res=(j&&j.results||[]).filter(function(r){return r.timezone&&isFinite(r.latitude);});
      if(!fdq.res.length)fdq.err="No places found for “"+q+"”.";fdList();
    }).catch(function(){if(my!==fdq.seq)return;fdq.q=q.toLowerCase();fdq.res=[];fdq.err="Search needs an internet connection. The cities in the list still work offline.";fdList();});
  },350);
}
function fdPick(open){
  var pk=$("fdPick");if(open==null)open=pk.hidden;pk.hidden=!open;$("fdPlaceBtn").setAttribute("aria-expanded",open?"true":"false");
  if(open){$("fdFilter").value="";fdq.res=[];fdq.err="";fdList();var L=$("fdList"),a=L.querySelector('[aria-current="true"]');L.scrollTop=0;if(a){var ra=a.getBoundingClientRect(),rl=L.getBoundingClientRect();L.scrollTop=Math.max(0,ra.top-rl.top-L.clientHeight/2+ra.height/2);}}
}
/* the device zone when it fits the longitude (within 3.5 h of the sun), otherwise the zone of the nearest listed city */
function tzForCoords(lat,lon){
  var dev="";try{dev=Intl.DateTimeFormat().resolvedOptions().timeZone||"";}catch(e){}
  if(dev){try{var off=tzOff(dev,Date.now())/60,sol=lon/15,d=Math.abs(off-sol);d=Math.min(d,24-d);if(d<=3.5)return dev;}catch(e){}}
  var best=null,bd=1e9,k;
  for(k=0;k<CITIES.length;k++){var c=CITIES[k];if(c.custom)continue;var dl_=(c.lat-lat)*RAD,dn_=(c.lon-lon)*RAD,a=Math.sin(dl_/2)*Math.sin(dl_/2)+Math.cos(lat*RAD)*Math.cos(c.lat*RAD)*Math.sin(dn_/2)*Math.sin(dn_/2),dist=2*Math.asin(Math.sqrt(a));if(dist<bd){bd=dist;best=c;}}
  return best?best.tz:(dev||"UTC");
}
function fdGps(){
  var m=$("fdPickMsg");
  if(!navigator.geolocation){m.textContent="This device can’t share its location.";m.hidden=false;return;}
  m.textContent="Finding you…";m.hidden=false;
  navigator.geolocation.getCurrentPosition(function(pos){
    var tz=tzForCoords(pos.coords.latitude,pos.coords.longitude);
    var i;for(i=CITIES.length-1;i>=0;i--)if(CITIES[i].n==="My location")CITIES.splice(i,1);
    fdSetPlace({n:"My location",lat:pos.coords.latitude,lon:pos.coords.longitude,tz:tz});
  },function(err){m.textContent=err&&err.code===1?"Location access was turned off. You can allow it in your browser or phone settings, or pick a city.":"Couldn't get your location. Pick a city or try again.";m.hidden=false;},{enableHighAccuracy:false,timeout:15000,maximumAge:600000});
}
/* ---------- sky dome: the live view as a gyro-driven sky, with planets, stars, the Moon's road and tap-to-learn cards ---------- */
var SKY={s:[101.29,-16.72,-1.4,0.0,1,95.99,-52.7,-0.6,0.2,2,213.92,19.18,-0.1,1.2,3,219.9,-60.83,-0.0,0.7,4,279.23,38.78,0.0,-0.0,5,79.17,46.0,0.1,0.8,6,78.63,-8.2,0.2,-0.0,7,114.83,5.22,0.4,0.4,8,24.43,-57.24,0.5,-0.2,9,88.79,7.41,0.5,1.5,10,210.96,-60.37,0.6,-0.2,11,186.65,-63.1,0.8,-0.2,12,297.7,8.87,0.8,0.2,13,68.98,16.51,0.9,1.5,14,201.3,-11.16,1.0,-0.2,15,247.35,-26.43,1.1,1.9,16,116.33,28.03,1.2,1.0,17,191.93,-59.69,1.2,-0.2,18,310.36,45.28,1.2,0.1,19,344.41,-29.62,1.2,0.1,20,152.09,11.97,1.4,-0.1,21,219.9,-60.84,1.4,0.9,22,104.66,-28.97,1.5,-0.2,23,81.28,6.35,1.6,-0.2,24,81.57,28.61,1.6,-0.1,25,113.65,31.89,1.6,0.0,26,187.79,-57.11,1.6,1.6,27,263.4,-37.1,1.6,-0.2,28,84.05,-1.2,1.7,-0.2,29,85.19,-1.94,1.7,-0.2,30,138.3,-69.72,1.7,0.1,31,332.06,-46.96,1.7,-0.1,32,51.08,49.86,1.8,0.5,33,107.1,-26.39,1.8,0.7,34,122.38,-47.34,1.8,-0.1,35,165.93,61.75,1.8,1.1,36,193.51,55.96,1.8,-0.0,37,276.04,-34.38,1.8,-0.0,38,89.88,44.95,1.9,0.1,39,99.43,16.4,1.9,0.0,40,125.63,-59.51,1.9,1.2,41,131.18,-54.71,1.9,0.0,42,206.89,49.31,1.9,-0.1,43,252.17,-69.03,1.9,1.4,44,264.33,-43.0,1.9,0.4,45,306.41,-56.74,1.9,-0.1,46,10.9,-17.99,2.0,1.0,47,31.79,23.46,2.0,1.2,48,37.95,89.26,2.0,0.6,49,95.67,-17.96,2.0,-0.2,50,141.9,-8.66,2.0,1.4,51,154.99,19.84,2.0,1.1,52,283.82,-26.3,2.0,-0.1,53,2.1,29.09,2.1,-0.0,54,14.18,60.72,2.1,-0.0,55,17.43,35.62,2.1,1.6,56,30.97,42.33,2.1,1.4,57,47.04,40.96,2.1,-0.0,58,86.94,-9.67,2.1,-0.2,59,177.26,14.57,2.1,0.1,60,211.67,-36.37,2.1,1.0,61,222.68,74.16,2.1,1.5,62,263.73,12.56,2.1,0.2,63,340.67,-46.88,2.1,1.6,64,10.13,56.54,2.2,1.2,65,83.0,-0.3,2.2,-0.2,66,120.9,-40.0,2.2,-0.3,67,137.0,-43.43,2.2,1.7,68,139.27,-59.28,2.2,0.2,69,190.38,-48.96,2.2,-0.0,70,200.98,54.93,2.2,0.1,71,233.67,26.71,2.2,0.0,72,269.15,51.49,2.2,1.5,73,305.56,40.26,2.2,0.7,74,2.29,59.15,2.3,0.4,75,165.46,56.38,2.3,0.0,76,204.97,-53.47,2.3,-0.2,0,218.88,-42.16,2.3,-0.2,0,220.48,-47.39,2.3,-0.2,77,240.08,-22.62,2.3,-0.1,78,252.54,-34.29,2.3,1.1,79,6.57,-42.31,2.4,1.1,80,178.46,53.69,2.4,0.0,81,221.25,27.07,2.4,1.0,82,257.59,-15.72,2.4,0.1,83,265.62,-39.03,2.4,-0.2,84,326.05,9.88,2.4,1.5,85,345.94,28.08,2.4,1.7,86,45.57,4.09,2.5,1.6,87,111.02,-29.3,2.5,-0.1,88,140.53,-55.01,2.5,-0.1,89,208.88,-47.29,2.5,-0.2,90,249.29,-10.57,2.5,0.0,91,311.55,33.97,2.5,1.0,92,319.64,62.59,2.5,0.3,93,346.19,15.21,2.5,-0.0,94,28.66,20.81,2.6,0.2,95,83.18,-17.82,2.6,0.2,96,84.91,-34.07,2.6,-0.1,97,89.93,37.21,2.6,-0.1,98,168.53,20.52,2.6,0.1,99,182.09,-50.72,2.6,-0.1,0,183.95,-17.54,2.6,-0.1,100,188.6,-23.4,2.6,0.9,101,229.25,-9.38,2.6,-0.1,102,236.07,6.43,2.6,1.2,103,241.36,-19.81,2.6,-0.1,104,285.65,-29.88,2.6,0.1,105,21.45,60.24,2.7,0.2,106,74.25,33.17,2.7,1.5,107,109.29,-37.1,2.7,1.6,0,160.74,-64.39,2.7,-0.2,0,161.69,-49.42,2.7,0.9,0,189.3,-69.14,2.7,-0.2,0,190.42,-1.45,2.7,0.4,108,208.67,18.4,2.7,0.6,109,224.63,-43.13,2.7,-0.2,110,243.59,-3.69,2.7,1.6,111,246.0,61.51,2.7,0.9,112,262.69,-37.3,2.7,-0.2,113,275.25,-29.83,2.7,1.4,114,296.56,10.61,2.7,1.5,115,3.31,15.18,2.8,-0.2,116,6.44,-77.25,2.8,0.6,0,58.53,31.88,2.8,0.3,117,76.96,-5.09,2.8,0.2,118,82.06,-20.76,2.8,0.8,119,83.86,-5.91,2.8,-0.2,120,121.89,-24.3,2.8,0.5,121,183.79,-58.75,2.8,-0.2,122,200.15,-36.71,2.8,0.1,0,222.72,-16.04,2.8,0.1,123,233.79,-41.17,2.8,-0.2,0,238.79,-63.43,2.8,0.3,0,247.56,21.49,2.8,0.9,124,248.97,-28.22,2.8,-0.2,125,250.32,31.6,2.8,0.7,126,258.66,14.39,2.8,1.2,127,261.32,-55.53,2.8,1.5,0,262.61,52.3,2.8,1.0,128,262.96,-49.88,2.8,-0.1,129,265.87,4.57,2.8,1.2,130,276.99,-25.42,2.8,1.0,131,29.69,-61.57,2.9,0.3,0,44.57,-40.3,2.9,0.1,132,46.2,53.51,2.9,0.7,0,56.87,24.11,2.9,-0.1,133,59.46,40.01,2.9,-0.2,0,95.74,22.51,2.9,1.6,134,102.48,-50.61,2.9,1.2,0,111.79,8.29,2.9,-0.1,135,146.78,-65.07,2.9,0.3,0,187.47,-16.52,2.9,-0.0,136,194.01,38.32,2.9,-0.1,137,195.54,10.96,2.9,0.9,138,229.73,-68.68,2.9,0.0,0,239.71,-26.11,2.9,-0.2,139,245.3,-25.59,2.9,0.3,140,287.44,-21.02,2.9,0.4,141,296.24,45.13,2.9,-0.0,142,322.89,-5.57,2.9,0.8,143,326.76,-16.13,2.9,0.2,144,334.63,-60.26,2.9,1.4,0,340.75,30.22,2.9,0.9,145,32.39,34.99,3,0.1,146,55.73,47.79,3.0,-0.1,0,59.51,-13.51,3.0,1.6,147,75.49,43.82,3.0,0.5,148,84.41,21.14,3.0,-0.1,149,95.08,-30.06,3.0,-0.2,150,105.76,-23.83,3.0,-0.1,151,146.46,23.77,3.0,0.8,152,167.42,44.5,3,1.1,0,182.53,-22.62,3.0,1.3,153,191.57,-68.11,3.0,-0.2,0,199.73,-23.17,3.0,0.9,0,218.02,38.31,3.0,0.2,154,230.18,71.83,3,0.1,155,252.97,-38.05,3,-0.2,156,266.9,-40.13,3.0,0.5,157,271.45,-30.42,3.0,1.0,158,286.35,13.86,3.0,0.0,159,292.68,27.96,3.0,1.1,160,305.25,-14.78,3.0,0.8,161,328.48,-37.36,3,-0.1,162,331.45,-0.32,3.0,1.0,163,87.74,-35.77,3.1,1.1,164,100.98,25.13,3.1,1.4,165,133.85,5.95,3.1,1.0,0,134.8,48.04,3.1,0.2,166,140.26,34.39,3.1,1.6,0,155.58,41.5,3.1,1.6,167,162.41,-16.19,3.1,1.2,0,173.95,-63.02,3.1,-0.0,0,224.79,-42.1,3.1,-0.2,168,254.66,-55.99,3.1,1.6,0,258.76,24.84,3.1,0.1,169,274.41,-36.76,3.1,1.6,170,288.14,67.66,3.1,1.0,171,309.39,-47.29,3.1,1.0,172,72.46,6.96,3.2,0.5,173,76.37,-22.37,3.2,1.5,0,76.63,41.23,3.2,-0.1,174,99.44,-43.2,3.2,-0.1,0,102.05,-61.94,3.2,0.2,0,112.31,-43.3,3.2,1.5,0,142.81,-57.03,3.2,1.5,0,143.21,51.68,3.2,0.5,0,211.59,-26.68,3.2,1.1,0,220.63,-64.98,3.2,0.3,0,226.02,-25.28,3.2,1.7,175,230.34,-40.65,3.2,-0.2,0,244.58,-4.69,3.2,1.0,176,254.42,9.38,3.2,1.2,0,257.2,65.71,3.2,-0.1,177,258.76,36.81,3.2,1.4,0,267.46,-37.04,3.2,1.2,178,275.33,-2.9,3.2,0.9,0,281.41,-26.99,3.2,-0.1,179,284.74,32.69,3.2,-0.0,180,302.83,-0.82,3.2,-0.1,0,318.23,30.23,3.2,1.0,0,322.17,70.56,3.2,-0.2,181,354.84,77.63,3.2,1.0,182,9.83,30.86,3.3,1.3,0,16.52,-46.72,3.3,0.9,0,46.29,38.84,3.3,1.5,183,56.81,-74.24,3.3,1.6,0,63.61,-62.47,3.3,0.9,0,68.5,-55.05,3.3,-0.1,0,78.23,-16.21,3.3,-0.1,0,93.72,22.51,3.3,1.6,184,117.32,-24.86,3.3,1.2,185,153.43,-70.04,3.3,-0.1,0,158.01,-61.69,3.3,-0.1,0,168.56,15.43,3.3,-0.0,186,183.86,57.03,3.3,0.1,187,231.23,58.97,3.3,1.2,188,258.04,-43.24,3.3,0.4,0,260.5,-25.0,3.3,-0.2,189,261.35,-56.38,3.3,-0.1,0,269.76,-9.77,3.3,1.0,190,286.74,-27.67,3.3,1.2,0,343.66,-15.82,3.3,0.1,191,22.09,-43.32,3.4,1.5,0,28.27,29.58,3.4,0.5,192,28.6,63.67,3.4,-0.1,193,60.17,12.49,3.4,-0.1,0,67.17,15.87,3.4,0.2,194,81.12,-2.4,3.4,-0.2,195,83.78,9.93,3.4,-0.2,196,101.32,12.9,3.4,0.4,197,127.57,60.72,3.4,0.9,198,131.69,6.42,3.4,0.7,199,137.74,-58.97,3.4,-0.2,0,154.17,23.42,3.4,0.3,200,154.27,-61.33,3.4,1.5,0,193.9,3.4,3.4,1.6,201,203.67,-0.6,3.4,0.1,202,207.38,-41.69,3.4,-0.2,0,228.07,-52.1,3.4,0.9,0,230.67,-44.69,3.4,-0.2,0,240.03,-38.4,3.4,-0.2,0,266.61,27.72,3.4,0.8,0,286.56,-4.88,3.4,-0.1,203,291.37,3.11,3.4,0.3,204,311.24,-66.2,3.4,0.2,0,311.32,61.84,3.4,0.9,205,332.71,58.2,3.4,1.6,0,340.37,10.83,3.4,-0.1,206,12.28,57.82,3.5,0.6,207,17.15,-10.18,3.5,1.2,208,26.02,-15.94,3.5,0.7,0,40.83,3.24,3.5,0.1,209,55.81,-9.76,3.5,0.9,210,64.47,-33.8,3.5,-0.1,211,67.15,19.18,3.5,1.0,212,86.74,-14.82,3.5,0.1,0,102.46,-32.51,3.5,-0.1,0,105.43,-27.93,3.5,1.7,213,110.03,21.98,3.5,0.4,214,119.19,-52.98,3.5,-0.2,0,124.13,9.19,3.5,1.5,215,145.29,9.89,3.5,0.5,216,149.22,-54.57,3.5,-0.1,0,151.83,16.76,3.5,-0.0,217,154.27,42.91,3.5,0.0,218,169.62,33.09,3.5,1.4,219,173.25,-31.86,3.5,0.9,0,207.4,-42.47,3.5,-0.2,0,214.85,-46.06,3.5,-0.2,0,225.49,40.39,3.5,1.0,220,228.88,33.31,3.5,1.0,221,237.41,-3.43,3.5,-0.0,0,250.72,38.92,3.5,0.9,0,264.4,-15.4,3.5,0.3,0,275.26,72.73,3.5,0.5,222,276.74,-45.97,3.5,-0.2,0,282.52,33.36,3.5,0.0,223,284.43,-21.11,3.5,1.2,0,299.69,19.49,3.5,1.6,0,302.18,-66.18,3.5,0.8,0,332.55,6.2,3.5,0.1,224,342.14,-51.32,3.5,0.1,0,342.42,66.2,3.5,1.1,0,342.5,24.6,3.5,0.9,225,4.86,-8.82,3.6,1.2,226,21.01,-8.18,3.6,1.1,227,22.87,15.35,3.6,1.0,228,24.5,48.63,3.6,1.3,229,34.13,-51.51,3.6,-0.1,0,42.5,27.26,3.6,-0.1,230,51.2,9.03,3.6,0.9,0,57.29,24.05,3.6,-0.1,231,64.95,15.63,3.6,1.0,232,79.4,-6.84,3.6,-0.1,0,86.12,-22.45,3.6,0.5,233,103.2,33.96,3.6,0.1,0,109.52,16.54,3.6,0.1,0,116.11,24.4,3.6,0.9,0,116.31,-37.97,3.6,1.7,0,130.07,-52.92,3.6,-0.2,0,135.91,47.16,3.6,0.0,234,142.68,-40.47,3.6,0.4,0,142.88,63.06,3.6,0.4,0,152.65,-12.35,3.6,1.0,0,169.84,-14.78,3.6,1.1,235,176.4,-66.73,3.6,0.2,0,177.67,1.76,3.6,0.5,236,185.34,-60.4,3.6,1.4,237,195.57,-71.55,3.6,1.2,0,217.96,30.37,3.6,1.3,0,230.45,-36.26,3.6,1.5,0,234.26,-28.14,3.6,1.4,0,236.55,15.42,3.6,0.1,238,253.08,-38.02,3.6,-0.2,239,253.65,-42.36,3.6,1.4,240,262.77,-60.68,3.6,-0.1,0,266.43,-64.72,3.6,1.2,0,271.66,-50.09,3.6,-0.1,0,304.51,-12.54,3.6,0.9,241,309.39,14.6,3.6,0.4,242,337.21,-0.02,3.6,0.4,243,345.48,42.33,3.6,-0.1,0,9.24,53.9,3.7,-0.2,244,27.87,-10.34,3.7,1.1,245,28.99,-51.61,3.7,0.8,0,49.88,-21.76,3.7,1.6,246,51.79,9.73,3.7,-0.1,0,53.23,-9.46,3.7,0.9,247,56.22,24.11,3.7,-0.1,248,72.8,5.61,3.7,-0.2,0,73.56,2.44,3.7,-0.2,0,75.62,41.08,3.7,1.2,249,89.1,-14.17,3.7,0.3,0,89.88,54.28,3.7,1.0,0,118.05,-40.58,3.7,1.0,0,130.9,-33.19,3.7,-0.2,0,146.31,-62.51,3.7,1.0,0,176.51,47.78,3.7,1.2,250,211.1,64.38,3.7,-0.0,251,221.56,1.89,3.7,-0.0,0,231.96,29.11,3.7,0.3,252,234.66,-29.78,3.7,-0.2,0,237.7,4.48,3.7,0.1,0,245.48,19.15,3.7,0.3,0,268.38,56.87,3.7,1.2,253,269.44,29.25,3.7,0.9,0,271.84,9.56,3.7,0.2,0,296.85,18.53,3.7,1.3,0,298.83,6.41,3.7,0.9,254,313.7,-58.45,3.7,1.2,0,316.23,43.93,3.7,1.6,0,318.7,38.05,3.7,0.4,0,325.02,-16.66,3.7,0.3,255,325.37,-77.39,3.7,1.0,0,343.15,-7.58,3.7,1.6,256,347.36,-21.17,3.7,1.2,0,349.29,3.28,3.7,0.9,0,30.51,2.76,3.8,0.0,257,42.67,55.9,3.8,1.7,258,47.37,44.86,3.8,1.0,259,48.02,-28.99,3.8,0.5,260,56.05,-64.81,3.8,1.1,0,56.08,32.29,3.8,0.0,261,56.3,42.58,3.8,0.4,0,65.73,17.54,3.8,1.0,262,67.14,15.96,3.8,1.0,0,68.89,-30.56,3.8,1.0,263,83.41,-62.49,3.8,0.6,0,84.69,-2.6,3.8,-0.2,0,87.83,-20.88,3.8,1.0,264,97.2,-7.03,3.8,-0.1,0,107.19,-70.5,3.8,1.0,0,111.43,27.8,3.8,1.0,265,114.71,-26.8,3.8,-0.2,266,126.43,-66.14,3.8,1.1,0,130.16,-46.65,3.8,0.7,0,133.76,-60.64,3.8,-0.1,0,136.04,-47.1,3.8,1.2,0,139.71,36.8,3.8,0.1,0,147.75,59.04,3.8,0.3,0,156.52,-16.84,3.8,1.5,0,156.97,-58.74,3.8,0.3,0,158.2,9.31,3.8,-0.1,0,159.33,-48.23,3.8,0.3,0,163.33,34.21,3.8,1.0,267,163.37,-58.85,3.8,0.9,0,169.55,31.53,3.8,0.6,268,172.85,69.33,3.8,1.6,269,188.12,-72.13,3.8,-0.2,0,209.57,-42.1,3.8,-0.2,0,220.29,13.73,3.8,0.0,0,221.97,-79.04,3.8,1.4,0,233.7,10.54,3.8,0.3,270,235.69,26.3,3.8,0.0,0,247.73,1.98,3.8,0.0,271,252.45,-59.04,3.8,1.6,0,264.87,46.01,3.8,-0.2,0,266.97,2.71,3.8,0.0,272,271.89,28.76,3.8,-0.0,0,273.44,-21.06,3.8,0.2,273,286.17,-21.74,3.8,1.0,274,289.28,53.37,3.8,0.9,275,292.43,51.73,3.8,0.1,0,297.04,70.27,3.8,0.9,276,303.41,46.74,3.8,1.3,0,309.91,15.91,3.8,-0.1,277,311.92,-9.5,3.8,0.0,278,321.67,-22.41,3.8,1.0,279,331.75,25.35,3.8,0.4,0,337.82,50.28,3.8,0.0,0,354.39,46.46,3.8,1.0,0,2.35,-45.75,3.9,1.0,0,6.55,-43.68,3.9,0.2,0,14.19,38.5,3.9,0.1,0,17.1,-55.25,3.9,-0.1,280,22.81,-49.07,3.9,1.0,0,28.38,19.29,3.9,-0.0,281,43.56,52.76,3.9,0.8,0,44.11,-8.9,3.9,1.1,282,56.46,24.37,3.9,-0.1,283,60.79,5.99,3.9,0.0,0,63.5,-42.29,3.9,1.1,0,69.08,-3.35,3.9,-0.2,0,69.55,-14.3,3.9,1.1,284,82.8,-35.47,3.9,1.1,0,86.82,-51.07,3.9,0.2,0,95.53,-33.44,3.9,0.9,0,103.53,-24.18,3.9,1.7,285,115.31,-9.55,3.9,1.0,0,115.46,-72.61,3.9,1.0,0,115.95,-28.95,3.9,0.2,0,126.42,-3.91,3.9,-0.0,0,131.17,18.15,3.9,1.1,286,131.51,-46.04,3.9,0.0,0,138.59,2.31,3.9,-0.1,0,144.96,-1.14,3.9,1.3,287,148.19,26.01,3.9,1.2,288,153.68,-42.12,3.9,0.1,0,167.15,-58.98,3.9,1.2,0,170.25,-54.49,3.9,-0.2,0,184.98,-0.67,3.9,0.0,289,187.01,-50.23,3.9,-0.2,0,188.37,69.79,3.9,-0.1,0,189.43,-48.54,3.9,0.0,0,202.76,-39.41,3.9,1.2,0,209.67,-44.8,3.9,-0.2,0,220.77,-5.66,3.9,0.4,290,226.28,-47.05,3.9,-0.1,0,227.98,-48.74,3.9,-0.0,0,233.88,-14.79,3.9,1.0,291,239.11,15.66,3.9,0.5,0,239.22,-29.21,3.9,-0.2,292,241.7,-20.67,3.9,-0.0,293,243.86,-63.69,3.9,1.1,0,244.94,46.31,3.9,-0.2,0,248.36,-78.9,3.9,0.9,0,255.07,30.93,3.9,-0.0,0,269.06,37.25,3.9,1.4,0,270.16,2.93,3.9,0.0,0,275.92,21.77,3.9,1.2,0,278.8,-8.24,3.9,1.3,0,290.42,-17.85,3.9,0.2,0,298.12,1.01,3.9,0.6,294,299.08,35.08,3.9,1.0,0,314.29,41.17,3.9,0.0,0,318.96,5.25,3.9,0.5,295,335.41,-1.39,3.9,-0.1,296,347.59,-45.25,3.9,1.0,0,25.92,50.69,4.0,-0.1,0,30.0,-21.08,4.0,1.6,0,30.86,72.42,4.0,-0.0,0,34.33,33.85,4.0,0.0,0,47.27,49.61,4.0,0.6,0,59.74,35.79,4.0,0.0,297,62.17,47.71,4.0,-0.0,298,62.97,-6.84,4.0,0.3,299,66.01,-34.02,4.0,1.5,300,71.38,-3.25,4.0,-0.1,0,75.85,60.44,4.0,0.9,0,87.87,39.15,4.0,1.1,0,89.79,-42.82,4.0,1.1,0,93.71,-6.27,4.0,1.3,0,99.17,-19.26,4.0,1.0,0,106.03,20.57,4.0,0.9,301,108.7,-26.77,4.0,-0.1,0,109.21,-67.96,4.0,0.8,0,124.63,-76.92,4.0,0.4,0,130.03,-35.31,4.0,0.9,0,131.1,-42.65,4.0,0.9,0,131.67,28.76,4.0,1.0,302,132.63,-27.71,4.0,1.3,0,135.16,41.78,4.0,0.5,0,135.61,-66.4,4,0.1,0,137.82,-62.32,4.0,-0.2,0,156.1,-74.03,4.0,0.4,0,170.28,6.03,4.0,-0.1,0,170.98,10.53,4,0.4,0,176.46,6.53,4.0,1.5,0,182.1,-24.73,4.0,0.3,303,182.91,-52.37,4.0,-0.2,0,193.65,-57.18,4.0,-0.2,0,201.31,54.99,4.0,0.2,304,207.37,15.8,4.0,1.5,0,215.14,-37.89,4.0,-0.0,0,216.3,51.85,4.0,0.5,305,219.47,-49.43,4.0,-0.2,0,220.49,-37.79,4.0,-0.2,0,237.74,-33.63,4.0,-0.0,0,240.47,58.57,4.0,0.5,0,243.0,-19.46,4,0.1,306,244.96,-50.16,4.0,1.1,0,271.36,2.5,4.0,0.9,0,280.76,-71.43,4.0,1.1,0,284.91,15.07,4.0,1.1,307,285.42,-5.74,4.0,1.1,0,290.66,-44.46,4.0,-0.1,308,290.97,-40.62,4.0,-0.1,309,300.15,-72.91,4.0,-0.0,0,303.87,47.71,4.0,1.5,0,307.35,30.37,4.0,0.4,0,308.3,11.3,4.0,-0.1,310,323.5,45.59,4.0,0.9,0,337.32,-43.5,4.0,1.0,0,338.84,-0.12,4.0,-0.1,0,341.63,23.57,4.0,1.1,311,342.4,-13.59,4.0,1.6,0,349.36,-58.24,4.0,0.4,0,350.74,-20.1,4.0,1.1,0,359.83,6.86,4.0,0.4,0,11.83,24.27,4.1,1.1,0,24.2,41.41,4.1,0.5,312,35.44,-68.66,4.1,0.0,0,39.87,0.33,4.1,-0.2,0,39.9,-68.27,4.1,-0.1,0,40.17,-39.86,4.1,1.0,0,41.05,49.23,4.1,0.5,0,45.6,-23.62,4.1,0.2,0,52.72,12.94,4.1,1.1,0,56.58,23.95,4.1,-0.1,313,63.72,48.41,4.1,0.9,0,74.09,13.51,4.1,1.2,0,80.99,-7.81,4.1,0.9,0,84.23,9.29,4.1,1.0,0,90.6,9.65,4.1,0.2,0,97.24,20.21,4.1,-0.1,314,103.55,-12.04,4.1,1.4,0,105.94,-15.63,4.1,-0.1,315,113.98,26.9,4.1,1.5,0,117.31,-46.37,4.1,-0.2,0,129.41,-42.99,4.1,0.1,0,129.41,5.7,4.1,0.0,316,143.61,-59.23,4.1,-0.0,0,147.87,-14.85,4.1,0.9,317,158.87,-78.61,4.1,1.6,0,164.94,-18.3,4.1,1.1,318,171.22,-17.68,4.1,0.2,0,176.63,-61.18,4.1,0.9,0,181.3,8.73,4.1,1.0,0,181.72,-64.61,4.1,0.4,0,184.39,-67.96,4.1,1.6,0,184.61,-64.0,4.1,-0.2,0,214.0,-6.0,4.1,0.5,319,220.91,-35.17,4.1,1.4,0,227.21,-45.28,4.1,-0.2,0,229.38,-58.8,4.1,0.1,0,233.23,31.36,4.1,-0.1,0,234.18,-66.32,4.1,1.2,0,237.18,18.14,4.1,1.6,320,238.46,-16.73,4.1,1.0,0,239.4,26.88,4.1,1.2,0,254.9,-53.16,4.1,1.5,0,277.21,-49.07,4.1,1.0,0,283.83,43.95,4.1,1.4,0,287.37,-37.9,4.1,0.0,321,287.51,-39.34,4.1,1.2,0,298.82,-41.87,4.1,1.1,0,311.52,-25.27,4.1,0.4,322,312.96,-26.92,4.1,1.6,0,316.49,-17.23,4.1,-0.0,0,320.52,19.8,4.1,1.1,0,326.16,25.64,4.1,0.4,0,333.99,37.75,4.1,1.4,0,337.29,58.42,4.1,0.8,0,337.44,-43.75,4.1,1.6,0,341.51,-81.38,4.1,0.2,0,345.22,-52.75,4.1,1.0,0,354.99,5.63,4.1,0.5,0,5.02,-64.87,4.2,0.6,0,8.25,62.93,4.2,0.1,0,17.19,86.26,4.2,1.2,0,18.94,-68.88,4.2,0.5,0,36.75,-47.7,4.2,-0.1,0,41.03,-13.86,4.2,-0.1,0,42.65,38.32,4.2,0.3,0,52.27,59.94,4.2,0.4,0,56.71,-23.25,4.2,0.4,0,57.36,-36.2,4.2,0.9,0,61.65,50.35,4.2,-0.0,0,66.34,22.29,4.2,0.1,0,68.91,10.16,4.2,0.2,0,69.17,41.26,4.2,1.2,0,77.29,-8.75,4.2,-0.2,0,82.7,5.95,4.2,-0.1,0,91.03,23.26,4.2,0.8,323,107.97,-0.49,4.2,-0.0,0,112.28,31.78,4.2,0.3,0,115.83,28.88,4.2,1.1,0,118.33,-48.1,4.2,-0.1,0,119.21,-22.88,4.2,0.7,0,125.71,43.19,4.2,1.6,324,156.97,36.71,4.2,0.9,0,184.59,-79.31,4.2,-0.1,0,188.44,41.36,4.2,0.6,325,193.36,-40.18,4.2,0.2,0,197.97,27.88,4.2,0.6,0,206.42,-33.04,4.2,0.4,0,207.36,-34.45,4.2,1.5,0,210.41,1.54,4.2,0.1,0,213.22,-10.27,4.2,1.3,326,214.1,46.09,4.2,0.1,327,216.88,75.7,4.2,1.4,0,241.09,-11.37,4.2,0.5,328,241.65,-36.8,4.2,-0.2,0,242.19,44.93,4.2,-0.0,0,246.76,-18.46,4.2,0.2,0,247.85,-34.7,4.2,-0.2,0,248.53,42.44,4.2,-0.0,0,249.09,-35.26,4.2,1.5,0,250.77,-77.52,4.2,1.1,0,251.49,82.04,4.2,0.9,329,260.92,37.15,4.2,-0.0,0,261.59,-24.18,4.2,0.3,0,265.35,-12.88,4.2,0.1,0,275.19,71.34,4.2,-0.1,330,281.42,20.55,4.2,0.5,0,281.79,-4.75,4.2,1.1,0,283.05,-62.19,4.2,-0.1,0,283.63,36.9,4.2,1.6,0,286.6,-37.06,4.2,0.5,0,307.4,62.99,4.2,0.2,331,311.42,30.72,4.2,1.1,0,319.35,39.39,4.2,0.1,0,321.61,-65.37,4.2,0.5,0,325.88,58.78,4.2,2.2,332,326.36,61.12,4.2,0.5,333,326.7,49.31,4.2,-0.1,0,333.76,57.04,4.2,0.3,0,334.21,-7.78,4.2,1.0,334,340.16,-27.04,4.2,-0.1,0,341.67,12.17,4.2,0.5,335,343.99,-32.54,4.2,1.0,0,348.58,-6.05,4.2,1.5,0,348.97,-9.09,4.2,1.1,0,355.1,44.33,4.2,-0.1,0,9.22,33.72,4.3,-0.1,0,9.64,29.31,4.3,0.9,0,14.65,-29.36,4.3,-0.2,0,15.74,7.89,4.3,1.0,0,17.38,47.24,4.3,0.0,0,17.78,55.15,4.3,0.2,336,26.35,9.16,4.3,0.9,337,37.04,8.46,4.3,-0.1,0,41.24,10.11,4.3,0.3,0,47.91,19.73,4.3,1.0,338,49.98,-43.07,4.3,0.7,0,53.45,-21.63,4.3,-0.1,0,54.12,48.19,4.3,-0.1,0,54.22,0.4,4.3,0.6,0,56.3,24.47,4.3,-0.1,339,57.15,-37.62,4.3,-0.0,0,63.88,8.89,4.3,-0.1,0,64.01,-51.49,4.3,0.3,0,66.37,17.93,4.3,0.0,0,66.58,22.81,4.3,0.3,0,69.54,12.51,4.3,0.1,0,70.11,-19.67,4.3,1.6,0,70.56,22.96,4.3,-0.1,0,72.65,8.9,4.3,0.0,340,73.51,66.34,4.3,-0.0,0,79.89,-13.18,4.3,-0.2,0,83.05,18.59,4.3,2.1,341,86.19,-65.74,4.3,0.2,0,89.98,45.94,4.3,1.7,0,93.84,29.5,4.3,1.0,0,97.96,-23.42,4.3,-0.2,0,98.74,-52.98,4.3,-0.0,0,104.32,58.42,4.3,0.8,0,112.04,8.93,4.3,1.4,0,121.98,-68.62,4.3,-0.1,0,125.16,-77.48,4.3,1.2,0,130.15,-59.76,4.3,-0.1,0,130.81,3.4,4.3,-0.2,0,131.59,-13.55,4.3,0.9,0,132.11,5.84,4.3,-0.0,0,134.62,11.86,4.3,0.1,342,139.05,-57.54,4.3,1.6,0,142.93,22.97,4.3,1.5,343,144.21,-49.35,4.3,0.2,0,144.27,81.33,4.3,1.5,0,156.79,-31.07,4.3,1.4,0,159.83,-55.6,4.3,1.0,0,163.9,24.75,4.3,0.0,0,174.24,-0.82,4.3,1.0,0,177.42,-63.79,4.3,-0.1,0,178.23,-33.91,4.3,-0.1,0,180.76,-63.31,4.3,0.3,0,186.73,28.27,4.3,1.1,344,188.02,-16.2,4.3,0.4,0,193.28,-48.94,4.3,1.3,0,196.73,-49.91,4.3,-0.2,0,197.5,17.53,4.3,0.5,345,207.96,-32.99,4.3,-0.1,0,210.43,-45.6,4.3,0.6,0,215.08,-56.39,4.3,0.1,0,216.55,-45.38,4.3,0.4,0,216.73,-83.67,4.3,1.3,0,222.91,-43.58,4.3,-0.2,0,229.46,-30.15,4.3,1.1,0,229.63,-47.88,4.3,-0.1,0,231.12,37.38,4.3,0.3,346,234.51,-42.57,4.3,1.4,0,236.01,77.79,4.3,0.0,347,241.85,-20.87,4.3,0.8,0,247.78,-16.61,4.3,0.9,0,258.84,-26.6,4.3,0.9,348,260.21,-12.85,4.3,0.0,0,261.63,4.14,4.3,1.5,0,261.84,-29.87,4.3,0.4,0,263.05,86.59,4.3,0.0,349,264.14,-38.64,4.3,1.1,0,270.38,21.6,4.3,0.4,0,272.15,-63.67,4.3,0.2,0,274.97,36.06,4.3,1.2,0,275.81,-61.49,4.3,1.5,0,281.19,37.61,4.3,0.2,350,281.76,18.18,4.3,0.1,0,289.09,38.13,4.3,1.3,0,290.8,-44.8,4.3,0.3,351,303.35,56.57,4.3,0.1,0,304.41,-12.51,4.3,0.9,352,309.58,-1.11,4.3,0.9,0,311.66,16.12,4.3,1.0,353,320.56,-16.83,4.3,0.9,0,326.13,17.35,4.3,1.2,0,326.24,-33.03,4.3,-0.1,0,330.95,64.63,4.3,0.4,354,331.61,-13.87,4.3,-0.1,0,332.5,33.18,4.3,0.5,0,337.38,47.71,4.3,1.7,0,337.88,-32.35,4.3,0.0,355,346.72,-43.52,4.3,0.4,0,351.99,6.38,4.3,1.1,0,354.53,43.27,4.3,-0.1,0,0.49,-6.01,4.4,1.6,0,7.89,-62.96,4.4,-0.1,0,10.84,-57.46,4.4,0.0,0,14.3,23.42,4.4,0.9,0,28.41,-46.3,4.4,1.6,0,33.25,8.85,4.4,0.9,356,52.64,48.0,4.4,1.4,0,57.38,65.53,4.4,1.9,0,61.17,22.08,4.4,1.1,0,73.22,-5.45,4.4,0.3,0,78.31,-12.94,4.4,-0.1,0,83.71,9.49,4.4,-0.2,357,88.6,20.28,4.4,0.6,0,89.38,-35.28,4.4,-0.2,0,94.14,-35.14,4.4,1.0,0,95.94,4.59,4.4,0.2,0,104.03,-17.05,4.4,-0.1,0,109.68,-24.95,4.4,-0.1,0,117.02,-25.94,4.4,-0.1,0,120.57,2.33,4.4,1.3,0,122.15,-2.98,4.4,1.0,0,122.26,-19.25,4.4,-0.2,0,151.98,10.0,4.4,1.4,0,165.04,-42.23,4.4,0.1,0,197.49,-5.54,4.4,-0.0,358,211.51,-41.18,4.4,-0.2,0,225.73,2.09,4.4,1.0,0,253.5,10.17,4.4,-0.1,0,260.25,-21.11,4.4,0.4,359,272.19,20.81,4.4,-0.2,0,284.24,-67.23,4.4,0.5,0,294.18,-1.29,4.4,-0.1,360,295.02,18.01,4.4,0.8,361,295.26,17.48,4.4,1.0,0,299.93,-35.28,4.4,-0.1,0,302.22,77.71,4.4,-0.0,362,319.97,-53.45,4.4,0.2,0,329.48,-54.99,4.4,0.3,0,351.51,-20.64,4.4,1.5,0,353.24,-37.82,4.4,-0.1,0],n:[["Sirius","CMa"],["Canopus","Car"],["Arcturus","Boo"],["Rigil Kentaurus","Cen"],["Vega","Lyr"],["Capella","Aur"],["Rigel","Ori"],["Procyon","CMi"],["Achernar","Eri"],["Betelgeuse","Ori"],["Hadar","Cen"],["Acrux","Cru"],["Altair","Aql"],["Aldebaran","Tau"],["Spica","Vir"],["Antares","Sco"],["Pollux","Gem"],["Mimosa","Cru"],["Deneb","Cyg"],["Fomalhaut","PsA"],["Regulus","Leo"],["Toliman","Cen"],["Adhara","CMa"],["Bellatrix","Ori"],["Elnath","Tau"],["Castor","Gem"],["Gacrux","Cru"],["Shaula","Sco"],["Alnilam","Ori"],["Alnitak","Ori"],["Miaplacidus","Car"],["Alnair","Gru"],["Mirfak","Per"],["Wezen","CMa"],["Regor","Vel"],["Dubhe","UMa"],["Alioth","UMa"],["Kaus Australis","Sgr"],["Menkalinan","Aur"],["Alhena","Gem"],["Avior","Car"],["Alsephina","Vel"],["Alkaid","UMa"],["Atria","TrA"],["Sargas","Sco"],["Peacock","Pav"],["Diphda","Cet"],["Hamal","Ari"],["Polaris","UMi"],["Mirzam","CMa"],["Alphard","Hya"],["Algieba","Leo"],["Nunki","Sgr"],["Alpheratz","And"],["Navi","Cas"],["Mirach","And"],["Almach","And"],["Algol","Per"],["Saiph","Ori"],["Denebola","Leo"],["Menkent","Cen"],["Kochab","UMi"],["Rasalhague","Oph"],["Tiaki","Gru"],["Shedar","Cas"],["Mintaka","Ori"],["Naos","Pup"],["Suhail","Vel"],["Aspidiske","Car"],["Muhlifain","Cen"],["Mizar","UMa"],["Alphecca","CrB"],["Eltanin","Dra"],["Sadr","Cyg"],["Caph","Cas"],["Merak","UMa"],["Men","Lup"],["Dschubba","Sco"],["Larawag","Sco"],["Ankaa","Phe"],["Phecda","UMa"],["Izar","Boo"],["Sabik","Oph"],["Mula","Sco"],["Enif","Peg"],["Scheat","Peg"],["Menkar","Cet"],["Aludra","CMa"],["Markeb","Vel"],["Alnair","Cen"],["Saik","Oph"],["Aljanah","Cyg"],["Alderamin","Cep"],["Markab","Peg"],["Sheratan","Ari"],["Arneb","Lep"],["Phact","Col"],["Mahasim","Aur"],["Zosma","Leo"],["Gienah","Crv"],["Kraz","Crv"],["Zubeneschamali","Lib"],["Unukalhai","Ser"],["Acrab","Sco"],["Ascella","Sgr"],["Ruchbah","Cas"],["Hassaleh","Aur"],["Porrima","Vir"],["Muphrid","Boo"],["KeKouan","Lup"],["Yed Prior","Oph"],["Athebyne","Dra"],["Lesath","Sco"],["Kaus Media","Sgr"],["Tarazed","Aql"],["Algenib","Peg"],["Atik","Per"],["Cursa","Eri"],["Nihal","Lep"],["Hatysa","Ori"],["Tureis","Pup"],["Imai","Cru"],["Zubenelgenubi","Lib"],["Kornephoros","Her"],["Paikauhale","Sco"],["Rutilicus","Her"],["Rasalgethi","Her"],["Rastaban","Dra"],["Choo","Ara"],["Cebalrai","Oph"],["Kaus Borealis","Sgr"],["Acamar","Eri"],["Alcyone","Tau"],["Tejat","Gem"],["Gomeisa","CMi"],["Algorab","Crv"],["Cor Caroli","CVn"],["Vindemiatrix","Vir"],["Fang","Sco"],["Alniyat","Sco"],["Albaldah","Sgr"],["Fawaris","Cyg"],["Sadalsuud","Aqr"],["Deneb Algedi","Cap"],["Matar","Peg"],["Mizan","Tri"],["Zaurak","Eri"],["Almaaz","Aur"],["Tianguan","Tau"],["Furud","CMa"],["Al Zara","CMa"],["Algenubi","Leo"],["Minkar","Crv"],["Seginus","Boo"],["Pherkad","UMi"],["Xamidimura","Sco"],["Girtab","Sco"],["Alnasl","Sgr"],["Okab","Aql"],["Albireo","Cyg"],["Dabih","Cap"],["Aldhanab","Gru"],["Sadalmelik","Aqr"],["Wazn","Col"],["Mebsuta","Gem"],["Talitha","UMa"],["Tania Australis","UMa"],["Ke Kwan","Cen"],["Sarin","Her"],["Hamalwarid","Sgr"],["Altais","Dra"],["Persian","Ind"],["Tabit","Ori"],["Haedus","Aur"],["Brachium","Lib"],["Yed Posterior","Oph"],["Aldhibah","Dra"],["Fuyue","Sco"],["Namalsadirah","Sgr"],["Sulafat","Lyr"],["Alfirk","Cep"],["Errai","Cep"],["Gorgonea Tertia","Per"],["Propus","Gem"],["Azmidi","Pup"],["Chertan","Leo"],["Megrez","UMa"],["Edasich","Dra"],["Garafsa","Oph"],["Sinistra","Oph"],["Skat","Aqr"],["Mothallah","Tri"],["Segin","Cas"],["Chamukuy","Tau"],["Saif al Jabbar","Ori"],["Meissa","Ori"],["Alzirr","Gem"],["Muscida","UMa"],["Ashlesha","Hya"],["Adhafera","Leo"],["Minelauva","Vir"],["Heze","Vir"],["Al Thalimain Prior","Aql"],["Almizan","Aql"],["Kabalfird","Cep"],["Homam","Peg"],["Achird","Cas"],["Dheneb","Cet"],["Kaffaljidhma","Cet"],["Rana","Eri"],["Beemim","Eri"],["Ain","Tau"],["Unurgunite","CMa"],["Wasat","Gem"],["Tarf","Cnc"],["Subra","Leo"],["Al Jabhah","Leo"],["Tania Borealis","UMa"],["Alula Borealis","UMa"],["Nekkar","Boo"],["Thiba","Boo"],["Alahakan","Dra"],["Sheliak","Lyr"],["Biham","Peg"],["Sadalbari","Peg"],["Deneb Kaitos Shemali","Cet"],["Al Naymat","Cet"],["Alpherg","Psc"],["Nembus","And"],["Bharani","Ari"],["Atlas","Tau"],["Prima Hyadum","Tau"],["Kursi al Jabbar","Lep"],["Alkaphrah","UMa"],["Labr","Crt"],["Zavijava","Vir"],["Ginan","Cru"],["Nasak Shamiya","Ser"],["Pipirima","Sco"],["Grafias","Sco"],["Algedi","Cap"],["Rotanev","Del"],["Sadaltager","Aqr"],["Fulu","Cas"],["Baten Kaitos","Cet"],["Angetenar","Eri"],["Ran","Eri"],["Electra","Tau"],["Saclateni","Aur"],["Taiyangshou","UMa"],["Thuban","Dra"],["Nusakan","CrB"],["Grumium","Dra"],["Alshain","Aql"],["Nashira","Cap"],["Hydor","Aqr"],["Alrescha","Psc"],["Miram","Per"],["Misam","Per"],["Dalim","For"],["Atik","Per"],["Secunda Hyadum","Tau"],["Theemin","Eri"],["Arsh al Jauzah","Lep"],["Propus","Gem"],["Markab","Pup"],["Praecipua","LMi"],["Alula Australis","UMa"],["Giausar","Dra"],["Nasak Yamani","Ser"],["Marfik","Oph"],["Muliphen","Oph"],["Polis","Sgr"],["Manubrij","Sgr"],["Fawaris","Cyg"],["Tyl","Dra"],["Sualocin","Del"],["Albali","Aqr"],["Yen","Cap"],["Wurren","Phe"],["Mesarthim","Ari"],["Azha","Eri"],["Maia","Tau"],["Sceptrum","Eri"],["Udra","CMa"],["Asellus Australis","Cnc"],["Ukdah","Hya"],["Rasalas","Leo"],["Zaniah","Vir"],["Rijl al Awwa","Vir"],["Zubenelhakrabi","Lib"],["Iklil","Sco"],["Jabhat Acrabi","Sco"],["Tarazed","Aql"],["Kitalpha","Equ"],["Sadachbia","Aqr"],["Menkib","Per"],["Nembus","Per"],["Beid","Eri"],["Beemim","Eri"],["Mekbuda","Gem"],["Zubanah","Cnc"],["Alchiba","Crv"],["Alcor","UMa"],["Asellus Primus","Boo"],["Jabbah","Sco"],["Deneb al Okab Borealis","Aql"],["Arkab Prior","Sgr"],["Rukbat","Sgr"],["Aldulfin","Del"],["Sadalnazi","Peg"],["Titawin","And"],["Merope","Tau"],["Nucatai","Gem"],["Muliphein","CMa"],["Minazal","Hya"],["Zhang","Hya"],["Alkes","Crt"],["Syrma","Vir"],["Gudja","Ser"],["Meridiana","CrA"],["Wei","Cap"],["Propus","Gem"],["Alsciaukat","Lyn"],["Chara","CVn"],["Kang","Vir"],["Xuange","Boo"],["Grafias",""],["Circitores","UMi"],["Aldhiba","Dra"],["Al Kidr","Cep"],["The Garnet Star","Cep"],["Castula","Cep"],["Ancha","Aqr"],["Suudalnujum","Peg"],["Marfak","Cas"],["Torcular","Psc"],["Botein","Ari"],["Taygeta","Tau"],["Al Taj","Ori"],["The Ruby Star","Tau"],["Acubens","Cnc"],["Alterf","Leo"],["Al Dafirah","Com"],["Diadem","Com"],["Alkalurops","Boo"],["Akfa Farkadain","UMi"],["Guniibuu","Oph"],["Yildun","UMi"],["Nasr Alwaki","Lyr"],["Arkab Posterior","Sgr"],["Prima Giedi","Cap"],["Al Salib","Del"],["Kurhah","Cep"],["Fum al Hui","PsA"],["Al Kaff al Jidhmah","Cet"],["Heka","Ori"],["Apami-Atsa","Vir"],["Aggia","Oph"],["Al Thalimain Posterior","Aql"],["Sham","Sge"],["Al Aghnam","Cep"]],l:[4,31.0,42.3,17.4,35.6,9.8,30.9,2.1,29.1,7,14.3,23.4,11.8,24.3,9.6,29.3,9.8,30.9,9.2,33.7,354.5,43.3,345.5,42.3,3,354.5,43.3,355.1,44.3,354.4,46.5,5,17.4,35.6,14.2,38.5,12.5,41.1,17.4,47.2,24.5,48.6,2,355.1,44.3,356.5,46.4,3,142.3,-36.0,156.8,-31.1,164.2,-37.1,4,222.0,-79.0,245.1,-78.7,250.8,-77.5,248.4,-78.9,10,311.9,-9.5,313.2,-9.0,322.9,-5.6,331.4,-0.3,335.4,-1.4,337.2,-0.0,338.8,-0.1,343.2,-7.6,349.5,-9.2,347.4,-21.2,2,322.9,-5.6,331.6,-13.9,2,331.4,-0.3,334.2,-7.8,2,337.2,-0.0,336.3,1.4,3,350.7,-20.1,349.5,-9.2,355.4,-17.8,10,296.6,10.6,297.7,8.9,298.8,6.4,302.8,-0.8,298.1,1.0,291.4,3.1,286.4,13.9,297.7,8.9,291.4,3.1,286.6,-4.9,7,261.3,-56.4,262.8,-60.7,252.4,-59.0,254.7,-56.0,254.9,-53.2,263.0,-49.9,261.3,-55.5,4,42.5,27.3,31.8,23.5,28.7,20.8,28.4,19.3,11,89.9,44.9,79.2,46.0,76.6,41.2,74.2,33.2,81.6,28.6,89.9,37.2,89.9,44.9,89.9,54.3,79.2,46.0,75.5,43.8,75.6,41.1,10,206.8,17.5,208.7,18.4,213.9,19.2,218.0,30.4,218.0,38.3,225.5,40.4,228.9,33.3,221.2,27.1,213.9,19.2,220.3,13.7,5,218.0,38.3,214.1,46.1,213.4,51.8,216.3,51.9,214.1,46.1,4,67.7,-45.0,70.1,-41.9,70.5,-37.1,76.1,-35.5,6,74.3,53.8,75.9,60.4,73.5,66.3,57.6,71.3,57.4,65.5,52.3,59.9,3,73.5,66.3,94.7,69.3,105.0,77.0,4,134.6,11.9,131.2,18.2,130.8,21.5,131.7,28.8,2,131.2,18.2,124.1,9.2,2,194.0,38.3,188.4,41.4,7,95.7,-18.0,101.3,-16.7,105.8,-23.8,107.1,-26.4,105.4,-27.9,104.7,-29.0,95.1,-30.1,2,111.0,-29.3,107.1,-26.4,5,101.3,-16.7,104.0,-17.1,105.9,-15.6,103.5,-12.0,104.0,-17.1,2,114.8,5.2,111.8,8.3,11,304.4,-12.5,305.3,-14.8,307.2,-17.8,311.5,-25.3,313.0,-26.9,321.7,-22.4,326.8,-16.1,325.0,-16.7,320.6,-16.8,316.5,-17.2,304.4,-12.5,13,99.4,-43.2,96.0,-52.7,138.3,-69.7,153.4,-70.0,160.7,-64.4,158.0,-61.7,154.3,-61.3,139.3,-59.3,125.6,-59.5,119.2,-53.0,122.4,-47.3,131.2,-54.7,139.3,-59.3,7,160.7,-64.4,166.6,-62.4,167.1,-61.9,168.2,-60.3,167.1,-59.0,163.4,-58.9,158.0,-61.7,5,28.6,63.7,21.5,60.2,14.2,60.7,10.1,56.5,2.3,59.1,11,170.3,-54.5,182.1,-50.7,187.0,-50.2,190.4,-49.0,205.0,-53.5,208.9,-47.3,207.4,-42.5,207.4,-41.7,211.7,-36.4,218.9,-42.2,224.8,-42.1,2,207.4,-41.7,200.1,-36.7,3,219.9,-60.8,205.0,-53.5,211.0,-60.4,3,187.0,-50.2,182.9,-52.4,172.9,-59.4,11,307.4,63.0,311.3,61.8,319.6,62.6,325.9,58.8,333.8,57.0,332.7,58.2,337.3,58.4,342.4,66.2,354.8,77.6,322.2,70.6,319.6,62.6,2,322.2,70.6,342.4,66.2,16,40.8,3.2,39.0,5.6,37.0,8.5,41.2,10.1,44.9,8.9,45.6,4.1,40.8,3.2,39.9,0.3,34.8,-3.0,27.9,-10.3,26.0,-15.9,10.9,-18.0,4.9,-8.8,17.1,-10.2,21.0,-8.2,27.9,-10.3,6,124.6,-76.9,158.9,-78.6,161.3,-80.5,184.6,-79.3,179.9,-78.2,158.9,-78.6,3,229.4,-58.8,220.6,-65.0,230.8,-59.3,4,95.5,-33.4,87.7,-35.8,84.9,-34.1,82.8,-35.5,2,87.7,-35.8,89.8,-42.8,3,197.5,17.5,198.0,27.9,186.7,28.3,8,284.7,-37.1,286.6,-37.1,287.4,-37.9,287.5,-39.3,287.1,-40.5,285.8,-42.1,282.4,-43.4,278.4,-42.3,7,233.2,31.4,232.0,29.1,233.7,26.7,235.7,26.3,237.4,26.1,239.4,26.9,240.4,29.9,6,182.1,-24.7,182.5,-22.6,184.0,-17.5,187.5,-16.5,188.6,-23.4,182.5,-22.6,9,174.2,-9.8,171.2,-10.9,169.8,-14.8,164.9,-18.3,167.9,-22.8,170.8,-18.8,171.2,-17.7,176.2,-18.4,179.0,-17.2,2,169.8,-14.8,171.2,-17.7,2,191.9,-59.7,183.8,-58.7,2,186.6,-63.1,187.8,-57.1,6,318.2,30.2,311.6,34.0,305.6,40.3,296.2,45.1,292.4,51.7,289.3,53.4,4,310.4,45.3,305.6,40.3,299.1,35.1,292.7,28.0,6,308.3,11.3,309.4,14.6,309.9,15.9,311.7,16.1,310.9,15.1,309.4,14.6,8,64.0,-51.5,68.5,-55.0,83.4,-62.5,86.2,-65.7,88.5,-63.1,83.4,-62.5,76.4,-57.5,68.5,-55.0,14,268.4,56.9,269.2,51.5,262.6,52.3,263.1,55.2,268.4,56.9,288.1,67.7,275.2,71.3,257.2,65.7,246.0,61.5,240.5,58.6,231.2,59.0,211.1,64.4,188.4,69.8,172.9,69.3,2,275.2,71.3,275.3,72.7,2,288.1,67.7,297.0,70.3,3,319.0,5.2,318.6,10.0,317.6,10.1,27,77.0,-5.1,71.4,-3.3,69.1,-3.4,63.0,-6.8,59.5,-13.5,56.5,-12.1,55.8,-9.8,53.2,-9.5,44.1,-8.9,41.0,-13.9,41.3,-18.6,45.6,-23.6,49.9,-21.8,53.4,-21.6,56.7,-23.2,68.9,-30.6,66.0,-34.0,64.5,-33.8,57.4,-36.2,54.3,-40.3,50.0,-43.1,44.6,-40.3,40.2,-39.9,36.7,-47.7,34.1,-51.5,29.0,-51.6,24.4,-57.2,3,48.0,-29.0,42.3,-32.4,31.1,-29.3,11,93.7,22.5,95.7,22.5,101.0,25.1,107.8,30.2,113.6,31.9,116.3,28.0,114.0,26.9,110.0,22.0,106.0,20.6,99.4,16.4,101.3,12.9,2,110.0,22.0,109.5,16.5,6,345.2,-52.8,342.1,-51.3,340.7,-46.9,337.4,-43.7,332.1,-47.0,340.7,-46.9,4,337.3,-43.5,333.9,-41.3,331.5,-39.5,328.5,-37.4,8,245.5,19.2,247.6,21.5,250.3,31.6,250.7,38.9,248.5,42.4,244.9,46.3,242.2,44.9,238.2,42.5,2,250.3,31.6,255.1,30.9,2,250.7,38.9,258.8,36.8,8,269.1,37.3,260.9,37.1,258.8,36.8,255.1,30.9,258.8,24.8,266.6,27.7,269.4,29.2,271.9,28.8,2,258.7,14.4,247.6,21.5,6,63.5,-42.3,40.6,-50.8,39.4,-52.5,40.2,-54.5,45.9,-59.7,44.7,-64.1,19,131.7,6.4,132.1,5.8,130.8,3.4,129.7,3.3,129.4,5.7,131.7,6.4,133.8,5.9,138.6,2.3,145.0,-1.1,141.9,-8.7,147.9,-14.8,152.6,-12.4,156.5,-16.8,162.4,-16.2,173.3,-31.9,178.2,-33.9,199.7,-23.2,211.6,-26.7,222.6,-28.0,6,6.4,-77.3,56.8,-74.2,39.9,-68.3,35.4,-68.7,28.7,-67.6,29.7,-61.6,6,309.4,-47.3,311.0,-51.9,313.7,-58.5,329.5,-55.0,320.0,-53.4,309.4,-47.3,9,335.9,52.2,337.8,50.3,337.4,47.7,335.3,46.5,337.6,43.1,340.1,44.3,337.4,47.7,336.1,49.5,335.9,52.2,3,337.6,43.1,333.5,39.7,334.0,37.7,7,152.1,12.0,151.8,16.8,155.0,19.8,168.5,20.5,177.3,14.6,168.6,15.4,152.1,12.0,4,155.0,19.8,154.2,23.4,148.2,26.0,146.5,23.8,6,151.9,35.2,156.5,33.8,163.3,34.2,157.0,36.7,151.9,35.2,143.6,36.4,9,91.5,-14.9,89.1,-14.2,86.7,-14.8,83.2,-17.8,78.2,-16.2,76.4,-22.4,82.1,-20.8,86.1,-22.4,87.8,-20.9,3,78.3,-12.9,78.2,-16.2,79.9,-13.2,6,226.0,-25.3,222.7,-16.0,229.3,-9.4,233.9,-14.8,234.3,-28.1,234.7,-29.8,2,222.7,-16.0,233.9,-14.8,12,237.7,-33.6,234.9,-34.4,230.5,-36.3,230.3,-40.6,224.6,-43.1,220.5,-47.4,228.1,-52.1,229.6,-47.9,230.7,-44.7,233.8,-41.2,240.0,-38.4,241.6,-36.8,2,230.3,-40.6,233.8,-41.2,7,94.9,59.0,104.3,58.4,111.7,49.2,125.7,43.2,135.2,41.8,139.7,36.8,140.3,34.4,8,281.2,37.6,281.1,39.6,279.2,38.8,281.2,37.6,283.6,36.9,284.7,32.7,282.5,33.4,281.2,37.6,4,92.6,-74.8,83.0,-76.3,73.8,-74.9,75.7,-71.3,6,312.5,-33.8,312.1,-44.0,320.2,-40.8,319.5,-32.2,315.3,-32.3,312.5,-33.8,5,115.3,-9.6,122.1,-3.0,108.0,-0.5,97.2,-7.0,93.7,-6.3,5,108.0,-0.5,102.0,2.4,95.9,4.6,98.2,7.3,100.2,9.9,7,176.4,-66.7,184.4,-68.0,189.3,-69.1,191.6,-68.1,195.6,-71.5,188.1,-72.1,189.3,-69.1,5,241.6,-45.2,246.8,-47.6,245.0,-50.2,240.8,-49.2,241.6,-45.2,4,216.7,-83.7,341.5,-81.4,325.4,-77.4,216.7,-83.7,10,269.8,-9.8,267.0,2.7,265.9,4.6,263.7,12.6,254.4,9.4,247.7,2.0,243.6,-3.7,244.6,-4.7,249.3,-10.6,257.6,-15.7,6,254.4,9.4,249.3,-10.6,247.8,-16.6,246.8,-18.5,246.0,-20.0,246.4,-23.4,4,265.9,4.6,257.6,-15.7,260.5,-25.0,261.8,-29.9,8,91.9,14.8,88.6,20.3,91.0,20.1,93.0,14.2,90.6,9.6,88.8,7.4,81.3,6.3,73.7,10.2,9,74.6,1.7,73.6,2.4,72.8,5.6,72.5,7.0,72.7,8.9,73.7,10.2,74.1,13.5,76.1,15.4,77.4,15.6,8,78.6,-8.2,81.1,-2.4,83.0,-0.3,81.3,6.3,83.8,9.9,88.8,7.4,85.2,-1.9,86.9,-9.7,3,85.2,-1.9,84.1,-1.2,83.0,-0.3,11,306.4,-56.7,311.2,-66.2,302.2,-66.2,283.1,-62.2,275.8,-61.5,272.1,-63.7,266.4,-64.7,280.8,-71.4,300.1,-72.9,311.2,-66.2,321.6,-65.4,10,332.5,33.2,340.8,30.2,345.9,28.1,2.1,29.1,3.3,15.2,346.2,15.2,341.7,12.2,340.4,10.8,332.5,6.2,326.0,9.9,6,346.2,15.2,345.9,28.1,342.5,24.6,341.6,23.6,331.8,25.3,326.2,25.6,19,56.1,32.3,58.5,31.9,59.7,35.8,59.5,40.0,56.3,42.6,55.7,47.8,54.1,48.2,51.1,49.9,46.2,53.5,42.7,55.9,43.6,52.8,47.3,49.6,47.4,44.9,47.0,41.0,47.8,39.6,46.3,38.8,44.7,39.7,44.9,41.0,47.0,41.0,4,61.6,50.4,63.7,48.4,62.2,47.7,55.7,47.8,3,47.3,49.6,41.0,49.2,25.9,50.7,8,6.6,-42.3,16.5,-46.7,22.1,-43.3,22.8,-49.1,17.1,-55.2,16.5,-46.7,2.4,-45.7,6.6,-42.3,3,102.0,-61.9,87.5,-56.2,86.8,-51.1,23,18.4,24.6,17.9,30.1,19.9,27.3,18.4,24.6,17.9,21.0,22.9,15.3,26.3,9.2,30.5,2.8,28.4,3.2,25.4,5.5,22.5,6.1,18.4,7.6,15.7,7.9,12.2,7.6,359.8,6.9,355.0,5.6,352.0,6.4,350.1,5.4,349.3,3.3,351.7,1.3,355.5,1.8,356.6,3.5,355.0,5.6,2,349.3,3.3,346.0,3.8,10,340.2,-27.0,344.4,-29.6,344.0,-32.5,343.1,-32.9,337.9,-32.3,332.1,-33.0,326.2,-33.0,326.9,-30.9,332.1,-33.0,340.2,-27.0,9,99.4,-43.2,109.3,-37.1,113.8,-28.4,114.7,-26.8,117.3,-24.9,119.2,-22.9,121.9,-24.3,120.9,-40.0,122.4,-47.3,4,117.3,-24.9,117.0,-25.9,116.0,-29.0,113.8,-28.4,4,120.9,-40.0,130.0,-35.3,130.9,-33.2,132.6,-27.7,5,63.6,-62.5,64.1,-59.3,59.7,-61.4,56.0,-64.8,63.6,-62.5,3,295.0,18.0,296.8,18.5,299.7,19.5,2,295.3,17.5,296.8,18.5,5,274.4,-36.8,276.0,-34.4,275.2,-29.8,277.0,-25.4,273.4,-21.1,5,290.7,-44.5,291.0,-40.6,285.7,-29.9,281.4,-27.0,277.0,-25.4,19,298.8,-41.9,299.9,-35.3,299.0,-26.3,294.2,-24.9,291.3,-24.5,288.9,-25.3,283.8,-26.3,281.4,-27.0,275.2,-29.8,271.5,-30.4,276.0,-34.4,285.7,-29.9,286.7,-27.7,283.8,-26.3,286.2,-21.7,287.4,-21.0,289.4,-19.0,290.4,-17.8,290.4,-16.0,4,286.2,-21.7,284.4,-21.1,283.5,-22.7,283.8,-26.3,3,239.7,-26.1,240.1,-22.6,241.4,-19.8,12,240.1,-22.6,245.3,-25.6,247.4,-26.4,249.0,-28.2,252.5,-34.3,253.0,-38.0,253.6,-42.4,258.0,-43.2,264.3,-43.0,266.9,-40.1,265.6,-39.0,263.4,-37.1,4,14.7,-29.4,357.2,-28.1,349.7,-32.5,353.2,-37.8,5,278.8,-8.2,281.8,-4.7,280.6,-9.1,277.3,-14.6,278.8,-8.2,9,236.5,15.4,235.4,19.7,237.2,18.1,239.1,15.7,236.5,15.4,233.7,10.5,236.1,6.4,237.7,4.5,243.6,-3.7,6,257.6,-15.7,264.4,-15.4,269.8,-9.8,270.8,-8.2,275.3,-2.9,284.1,4.2,4,152.0,-0.4,148.1,-8.1,157.4,-2.7,157.6,-0.6,7,84.4,21.1,69.0,16.5,67.2,15.9,64.9,15.6,65.7,17.5,67.2,19.2,81.6,28.6,4,64.9,15.6,60.2,12.5,51.8,9.7,60.8,6.0,3,51.8,9.7,51.2,9.0,54.2,0.4,3,272.8,-46.0,276.7,-46.0,277.2,-49.1,4,28.3,29.6,32.4,35.0,34.3,33.8,28.3,29.6,4,252.2,-69.0,238.8,-63.4,229.7,-68.7,252.2,-69.0,7,334.6,-60.3,349.4,-58.2,7.9,-63.0,5.0,-64.9,360.0,-65.6,336.8,-65.0,334.6,-60.3,8,183.9,57.0,165.9,61.8,165.5,56.4,178.5,53.7,183.9,57.0,193.5,56.0,201.0,54.9,206.9,49.3,4,178.5,53.7,176.5,47.8,169.6,33.1,169.5,31.5,3,176.5,47.8,167.4,44.5,155.6,41.5,2,167.4,44.5,154.3,42.9,5,165.9,61.8,142.9,63.1,127.6,60.7,147.7,59.0,165.5,56.4,4,165.5,56.4,148.0,54.1,143.2,51.7,134.8,48.0,2,135.9,47.2,143.2,51.7,8,236.0,77.8,244.4,75.8,230.2,71.8,222.7,74.2,236.0,77.8,251.5,82.0,263.1,86.6,38.0,89.3,8,131.2,-54.7,140.5,-55.0,149.2,-54.6,161.7,-49.4,153.7,-42.1,142.7,-40.5,137.0,-43.4,122.4,-47.3,8,176.5,6.5,177.7,1.8,185.0,-0.7,190.4,-1.4,197.5,-5.5,201.3,-11.2,214.0,-6.0,220.8,-5.7,3,195.5,11.0,193.9,3.4,190.4,-1.4,4,197.5,-5.5,203.7,-0.6,210.4,1.5,221.6,1.9,7,135.6,-66.4,126.4,-66.1,122.0,-68.6,109.2,-68.0,107.2,-70.5,122.0,-68.6,135.6,-66.4,5,289.1,21.4,292.2,24.7,298.4,24.1,300.3,27.8,303.9,27.8],c:[["And","Andromeda",0.8,43],["Ant","Air Pump",156,-36],["Aps","Bird of Paradise",240,-74],["Aqr","Aquarius",337.5,-5],["Aql","Eagle",291,8],["Ara","Altar",258,-56],["Ari","Ram",42,22],["Aur","Charioteer",82.5,37],["Boo","Herdsman",223.5,35],["Cae","Graving tool",73.5,-42],["Cam","Giraffe",84,72],["Cnc","Crab",128.2,27],["CVn","Hunting Dogs",192,43],["CMa","Great Dog",97.5,-26],["CMi","Little Dog",109.5,5],["Cap","Capricorn",315,-22],["Car","Keel",144,-66],["Cas","Cassiopeia",354,55.5],["Cen","Centaur",199.5,-40],["Cep","Cepheus",337.5,71],["Cet","Whale",28.5,-5],["Cha","Chamaeleon",189,-81],["Cir","Compass",217.5,-67],["Col","Dove",85.5,-39],["Com","Berenice's Hair",193.5,24],["CrA","Southern Crown",282,-40],["CrB","Northern Crown",238.5,32],["Crv","Crow",186,-19.5],["Crt","Cup",174.8,-15],["Cru","Cross",193.5,-62],["Cyg","Swan",307.5,50],["Del","Dolphin",309,6],["Dor","Goldfish",76.5,-64],["Dra","Dragon",268.5,64],["Equ","Colt",320.2,11.5],["Eri","Eridanus",52.5,-18],["For","Furnace",40.5,-28],["Gem","Twins",107.2,23.5],["Gru","Crane",342,-41.5],["Her","Hercules",253.5,35],["Hor","Clock",51,-52],["Hya","Sea Serpent",150,-22],["Hyi","Hydrus",34.5,-72],["Ind","Indian",318,-55.5],["Lac","Lizard",342,47],["Leo","Lion",159,15],["LMi","Little Lion",157.5,30],["Lep","Hare",88.5,-25],["Lib","Balance",231,-26],["Lup","Wolf",228.8,-35],["Lyn","Lynx",121.5,49],["Lyr","Lyre",279,30],["Men","Mensa",82.5,-80],["Mic","Microscope",316.5,-37],["Mon","Unicorn",114.8,-6],["Mus","Fly",195,-73],["Nor","Level",243,-52],["Oct","Octant",300,-80],["Oph","Ophiuchus",258,3],["Ori","Orion",84,13],["Pav","Peacock",297,-62],["Peg","Pegasus",334.5,16],["Per","Perseus",66,45],["Phe","Phoenix",16.5,-43],["Pic","Painter",82.5,-50],["Psc","Fishes",19.5,15],["PsA","Southern Fish",333,-29],["Pup","Poop Deck",111,-46],["Pyx","Compass",132,-24],["Ret","Net",55.5,-61],["Sge","Arrow",291,18],["Sgr","Archer",292.5,-34],["Sco","Scorpion",249,-38],["Scl","Sculptor",1.5,-33],["Sct","Shield",282,-12.5],["Ser","Serpent",232.5,5],["Ser","Serpent",280.5,3],["Sex","Sextant",157.5,-7],["Tau","Bull",54,15],["Tel","Telescope",277.5,-54],["Tri","Triangle",27,34],["TrA","Southern Triangle",240,-67.5],["Tuc","Toucan",348,-64],["UMa","Big Dipper",165,48],["UMi","Little Dipper",226.5,68],["Vel","Sails",143.2,-46],["Vir","Virgin",199.5,-4],["Vol","Flying Fish",111,-73],["Vul","Little Fox",295.5,21]]};
var PLN={
  mer:{n:"Mercury",N:[48.3313,3.24587e-5],i:[7.0047,5e-8],w:[29.1241,1.01444e-5],a:0.387098,e:[0.205635,5.59e-10],M:[168.6562,4.0923344368],R:2440,col:"#b9b3ad"},
  ven:{n:"Venus",N:[76.6799,2.4659e-5],i:[3.3946,2.75e-8],w:[54.891,1.38374e-5],a:0.72333,e:[0.006773,-1.302e-9],M:[48.0052,1.6021302244],R:6052,col:"#f3e6b8"},
  mar:{n:"Mars",N:[49.5574,2.11081e-5],i:[1.8497,-1.78e-8],w:[286.5016,2.92961e-5],a:1.523688,e:[0.093405,2.516e-9],M:[18.6021,0.5240207766],R:3390,col:"#e4825a"},
  jup:{n:"Jupiter",N:[100.4542,2.76854e-5],i:[1.303,-1.557e-7],w:[273.8777,1.64505e-5],a:5.20256,e:[0.048498,4.469e-9],M:[19.895,0.0830853001],R:69911,col:"#e8cfa6"},
  sat:{n:"Saturn",N:[113.6634,2.3898e-5],i:[2.4886,-1.081e-7],w:[339.3939,2.97661e-5],a:9.55475,e:[0.055546,-9.499e-9],M:[316.967,0.0334442282],R:58232,col:"#ead9a0"}
};
var PLK=["mer","ven","mar","jup","sat"];
function plHelio(p,d){
  var N=(p.N[0]+p.N[1]*d)*RAD,i=(p.i[0]+p.i[1]*d)*RAD,w=(p.w[0]+p.w[1]*d)*RAD,a=p.a,e=p.e[0]+p.e[1]*d,M=(((p.M[0]+p.M[1]*d)%360)+360)%360*RAD,E=M+e*Math.sin(M)*(1+e*Math.cos(M)),k;
  for(k=0;k<6;k++)E=E-(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  var xv=a*(Math.cos(E)-e),yv=a*Math.sqrt(1-e*e)*Math.sin(E),r=Math.hypot(xv,yv),vw=Math.atan2(yv,xv)+w,cN=Math.cos(N),sN=Math.sin(N);
  return {x:r*(cN*Math.cos(vw)-sN*Math.sin(vw)*Math.cos(i)),y:r*(sN*Math.cos(vw)+cN*Math.sin(vw)*Math.cos(i)),z:r*Math.sin(vw)*Math.sin(i),r:r};
}
function plEq(id,jd){
  var d=jd-2451543.5,p=PLN[id],h=plHelio(p,d),r=h.r;
  if(id==="jup"||id==="sat"){
    var Mj=((19.895+0.0830853001*d)%360)*RAD,Ms=((316.967+0.0334442282*d)%360)*RAD,lon=Math.atan2(h.y,h.x),lat=Math.atan2(h.z,Math.hypot(h.x,h.y)),s=Math.sin,c=Math.cos;
    if(id==="jup")lon+=(-0.332*s(2*Mj-5*Ms-67.6*RAD)-0.056*s(2*Mj-2*Ms+21*RAD)+0.042*s(3*Mj-5*Ms+21*RAD)-0.036*s(Mj-2*Ms)+0.022*c(Mj-Ms)+0.023*s(2*Mj-3*Ms+52*RAD)-0.016*s(Mj-5*Ms-69*RAD))*RAD;
    else{lon+=(0.812*s(2*Mj-5*Ms-67.6*RAD)-0.229*c(2*Mj-4*Ms-2*RAD)+0.119*s(Mj-2*Ms-3*RAD)+0.046*s(2*Mj-6*Ms-69*RAD)+0.014*s(Mj-3*Ms+32*RAD))*RAD;lat+=(-0.02*c(2*Mj-4*Ms-2*RAD)+0.018*s(2*Mj-6*Ms-49*RAD))*RAD;}
    h={x:r*Math.cos(lat)*Math.cos(lon),y:r*Math.cos(lat)*Math.sin(lon),z:r*Math.sin(lat),r:r};
  }
  var ws=(282.9404+4.70935e-5*d)*RAD,es=0.016709-1.151e-9*d,Ms2=((356.047+0.9856002585*d)%360)*RAD,Es=Ms2+es*Math.sin(Ms2)*(1+es*Math.cos(Ms2)),k;
  for(k=0;k<6;k++)Es=Es-(Es-es*Math.sin(Es)-Ms2)/(1-es*Math.cos(Es));
  var xs=Math.cos(Es)-es,ys=Math.sqrt(1-es*es)*Math.sin(Es),R=Math.hypot(xs,ys),ls=Math.atan2(ys,xs)+ws,
  xg=h.x+R*Math.cos(ls),yg=h.y+R*Math.sin(ls),zg=h.z,ec=(23.4393-3.563e-7*d)*RAD,
  xe=xg,ye=yg*Math.cos(ec)-zg*Math.sin(ec),ze=yg*Math.sin(ec)+zg*Math.cos(ec),D=Math.hypot(xg,yg,zg),
  FV=Math.acos(clamp((r*r+D*D-R*R)/(2*r*D),-1,1))/RAD,lg=5*Math.log(r*D)/Math.LN10,mag;
  if(id==="mer")mag=-0.36+lg+0.027*FV+2.2e-13*Math.pow(FV,6);
  else if(id==="ven")mag=-4.34+lg+0.013*FV+4.2e-7*Math.pow(FV,3);
  else if(id==="mar")mag=-1.51+lg+0.016*FV;
  else if(id==="jup")mag=-9.25+lg+0.014*FV;
  else mag=-9+lg+0.044*FV;
  return {ra:(Math.atan2(ye,xe)+2*Math.PI)%(2*Math.PI),dec:Math.atan2(ze,Math.hypot(xe,ye)),dist:D,sun:R,mag:mag,lit:(1+Math.cos(FV*RAD))/2,elong:Math.acos(clamp((D*D+R*R-r*r)/(2*D*R),-1,1))/RAD};
}
SKY.mw=[0,1260,1,78,0,24,1,78,2,76,1,2,0,24,1,3,2,75,3,74,2,2,1,2,0,24,1,4,2,16,3,130,2,2,1,2,0,17,1,4,0,9,1,16,2,3,3,126,2,1,1,3,0,16,1,1,2,3,3,2,2,3,1,11,0,4,1,1,0,5,1,4,2,1,3,54,5,67,4,3,3,2,2,3,1,7,2,3,1,2,0,3,1,1,3,2,4,2,5,3,4,1,3,7,2,7,1,1,2,2,1,2,2,2,1,1,2,4,3,1,4,3,5,51,6,68,5,2,4,3,3,3,2,3,3,2,4,3,3,2,2,1,1,3,2,2,3,1,4,1,5,1,6,1,7,1,6,1,5,1,4,1,3,2,4,3,3,3,2,2,3,5,2,2,3,7,4,2,5,2,6,119,5,2,4,3,3,2,2,3,3,2,4,1,5,4,4,1,3,2,2,7,3,1,4,1,5,2,4,1,3,1,2,2,3,3,2,1,3,1,2,1,1,2,2,1,3,3,2,3,3,3,2,2,3,1,4,4,5,2,6,51,5,66,4,1,3,2,2,5,1,3,2,1,3,1,4,1,5,3,4,1,3,2,2,2,1,8,2,1,3,1,2,2,1,2,2,3,1,1,2,2,1,3,2,1,3,1,2,2,1,3,2,1,3,1,2,2,3,4,2,1,3,1,4,1,5,51,4,65,3,1,2,1,1,7,0,2,1,1,2,1,3,6,2,2,1,8,0,2,1,4,0,2,1,6,0,2,1,2,2,3,1,3,3,4,4,1,3,2,2,2,1,1,2,1,3,1,4,50,3,64,2,1,1,1,0,2,1,1,2,2,1,1,0,5,1,1,2,3,1,6,0,6,1,8,0,2,1,4,0,5,1,5,2,2,3,1,4,1,5,1,6,1,5,1,4,1,3,1,2,1,1,2,2,1,3,113,2,1,1,1,0,2,1,2,2,2,1,1,0,6,1,2,0,10,1,3,2,8,1,3,2,3,1,1,0,5,1,3,2,4,4,1,6,1,7,1,6,1,4,1,3,1,2,1,1,2,2,5,3,46,2,58,3,5,2,1,1,5,2,1,1,18,0,2,1,2,2,10,1,1,2,3,1,2,0,1,1,5,2,2,3,1,2,3,3,1,5,3,4,1,3,2,2,7,3,2,2,44,1,58,2,1,3,8,2,12,1,9,0,2,1,17,0,2,1,2,2,4,3,3,2,3,3,1,4,5,3,2,4,2,3,5,2,1,1,43,0,57,1,1,2,1,3,4,4,2,5,1,4,1,3,8,2,3,1,10,0,21,1,2,2,2,3,5,2,2,3,2,4,2,5,2,4,1,3,1,4,1,5,1,6,1,5,1,4,1,3,3,2,1,1,2,0,98,1,1,2,1,3,4,4,4,3,6,2,2,1,3,0,33,1,2,2,4,3,6,4,4,3,2,4,1,6,2,5,1,4,1,3,3,2,2,1,1,0,97,1,1,3,1,4,2,3,7,4,1,3,2,2,2,1,2,0,38,1,4,2,1,3,1,2,4,3,1,4,3,3,1,2,1,4,1,5,1,6,2,5,2,4,1,3,3,2,1,1,1,0,96,1,1,3,2,4,1,3,9,2,1,1,2,0,44,1,6,2,1,3,1,4,2,3,1,2,1,3,1,5,1,6,1,7,1,8,1,7,1,6,1,4,1,3,3,2,1,1,1,0,94,1,1,2,1,3,3,4,2,3,6,2,1,1,1,0,52,1,1,3,1,4,2,3,3,4,1,5,1,8,1,10,1,9,1,8,1,6,1,4,1,3,3,2,1,1,1,0,93,1,1,2,1,3,2,4,1,5,2,4,2,3,2,2,2,1,1,0,52,1,2,3,2,4,2,3,3,4,1,8,1,11,1,12,1,11,1,9,1,6,1,4,1,3,3,2,1,1,1,0,91,1,2,2,1,3,2,4,1,5,1,6,1,5,1,4,1,3,1,2,1,1,2,0,52,1,1,2,2,3,1,4,1,5,1,6,1,5,1,3,1,2,1,4,1,7,1,11,1,13,2,11,1,8,1,6,1,4,1,3,3,2,1,1,1,0,89,1,1,2,1,3,2,4,2,5,1,6,2,5,1,4,1,3,1,1,1,0,53,1,1,2,1,3,3,5,1,7,1,8,1,7,1,4,1,3,2,6,1,10,1,12,1,13,1,12,1,10,1,7,1,5,1,4,1,3,2,2,1,1,1,0,88,1,1,2,1,3,1,4,1,5,3,6,2,5,1,4,1,3,1,2,1,1,1,0,53,1,1,2,1,3,2,4,1,6,1,8,1,9,2,6,1,4,2,5,1,9,1,12,1,14,1,13,1,11,1,9,1,6,1,4,1,3,2,2,1,1,1,0,88,1,1,3,1,4,1,5,2,6,3,5,1,4,1,3,2,2,1,1,1,0,52,1,1,2,1,3,3,4,1,6,1,8,1,10,1,9,1,7,1,6,1,5,2,8,1,12,1,14,2,12,1,10,1,7,1,5,1,4,1,3,1,2,1,1,1,0,87,1,1,2,1,3,1,4,2,6,4,5,1,4,1,3,2,2,1,1,1,0,52,1,1,2,1,3,3,4,1,5,1,8,2,7,1,6,1,5,1,4,1,5,1,7,1,10,1,12,1,14,1,13,1,10,1,7,1,5,1,4,1,3,2,2,1,1,1,0,85,1,1,2,1,3,1,4,3,6,3,5,1,4,1,3,2,2,1,1,1,0,53,1,1,2,1,3,4,4,1,6,1,7,1,6,1,5,1,4,2,5,1,6,1,8,1,10,1,12,1,13,1,11,1,8,1,6,1,4,1,3,2,2,1,1,1,0,84,1,1,2,1,3,2,4,3,5,1,6,1,5,1,4,1,3,2,2,1,1,1,0,55,1,1,2,1,3,4,4,1,5,1,6,2,5,1,6,1,7,3,8,1,10,1,12,1,11,1,8,1,6,1,5,1,4,1,3,1,2,1,1,1,0,84,1,1,2,1,3,3,4,2,5,1,4,2,3,2,2,1,1,1,0,57,1,1,2,2,3,2,4,1,5,2,6,2,8,2,7,1,6,2,9,1,10,1,9,1,8,1,7,1,5,1,4,1,3,1,2,1,1,1,0,84,1,1,2,1,3,3,4,3,3,2,2,2,1,1,0,59,1,2,2,1,3,2,4,1,5,1,6,1,7,1,9,2,8,1,6,2,7,1,8,3,7,1,5,1,4,1,3,2,1,1,0,85,1,1,2,1,3,6,2,1,1,2,0,62,1,1,2,2,3,1,4,1,5,1,7,1,9,2,8,1,7,1,6,2,7,1,8,2,6,1,5,1,4,1,3,1,2,1,1,1,0,85,1,1,2,1,3,5,2,1,1,1,0,65,1,3,2,1,4,1,6,1,8,3,7,1,5,2,6,1,7,2,5,1,4,2,3,1,2,1,1,1,0,84,1,1,2,1,3,5,2,1,1,1,0,69,1,1,2,1,4,1,5,1,6,3,4,2,5,1,6,1,5,3,4,1,3,2,2,1,1,1,0,83,1,1,2,1,3,5,2,1,1,1,0,70,1,1,2,1,3,1,4,4,3,1,4,2,5,1,6,1,7,1,5,1,4,1,3,1,2,1,1,1,0,81,1,2,2,1,3,5,2,1,1,1,0,73,1,2,2,1,3,4,4,1,6,1,9,2,7,1,4,1,3,1,1,1,0,81,1,1,2,2,3,6,2,1,1,1,0,75,1,2,2,1,3,2,4,1,7,1,9,1,10,1,7,1,4,1,2,1,1,1,0,80,1,1,2,1,3,7,2,1,1,1,0,78,1,1,2,2,4,1,6,1,8,2,6,1,4,1,3,1,1,1,0,80,1,1,2,1,3,7,2,1,1,1,0,78,1,2,2,1,3,1,4,1,5,1,6,2,5,1,4,1,3,1,1,1,0,79,1,1,2,1,3,7,2,1,1,1,0,77,1,1,2,2,1,1,2,1,3,1,4,1,5,1,6,3,4,1,2,1,1,1,0,78,1,1,2,1,3,6,2,1,1,1,0,77,1,1,2,1,3,2,2,3,3,1,4,1,5,1,6,2,5,1,3,1,1,1,0,78,1,1,2,1,3,6,2,1,1,1,0,77,1,1,2,1,3,6,2,1,4,1,6,3,5,1,3,1,1,1,0,76,1,1,2,1,3,7,2,1,1,1,0,77,1,1,2,1,3,1,4,1,3,2,4,1,3,1,2,1,3,1,4,1,5,1,6,2,3,1,1,1,0,75,1,1,2,1,3,7,2,1,1,1,0,79,1,1,2,1,3,2,4,3,3,1,2,1,3,1,4,1,6,1,7,1,5,1,3,1,1,2,0,72,1,1,2,1,3,8,2,1,1,1,0,80,1,1,2,1,3,1,4,4,3,2,4,1,6,1,7,1,6,1,4,1,3,1,2,1,1,1,0,70,1,1,2,1,3,8,2,1,1,1,0,82,1,1,2,1,3,1,4,1,5,2,4,1,3,2,5,1,7,1,6,1,5,1,3,2,2,1,1,1,0,68,1,1,2,1,3,9,2,1,1,1,0,83,1,2,3,1,4,1,5,1,4,2,3,1,4,1,6,1,7,1,6,1,4,1,3,2,2,1,1,1,0,66,1,1,2,1,3,10,2,1,1,1,0,85,2,1,3,1,4,3,3,2,5,1,7,2,5,1,4,1,3,1,2,1,1,1,0,66,1,1,2,1,3,10,2,1,1,1,0,85,1,1,2,1,3,1,4,1,3,2,2,1,4,1,6,1,7,1,6,1,4,1,3,2,2,1,1,1,0,65,1,1,2,1,3,10,2,1,1,1,0,85,1,1,3,5,2,1,3,1,5,1,6,2,4,1,3,3,2,1,1,1,0,64,1,1,2,1,3,11,2,1,1,1,0,84,1,1,2,1,3,4,2,2,4,1,5,2,4,1,3,4,2,1,1,1,0,63,1,1,2,1,3,11,2,1,1,1,0,84,1,1,2,1,3,7,4,2,3,5,2,1,1,1,0,63,1,1,2,1,3,11,2,1,1,1,0,85,1,1,2,1,3,2,4,4,3,8,2,1,1,1,0,61,1,1,2,1,3,11,2,1,1,1,0,87,1,1,2,1,3,1,4,1,5,1,6,2,5,1,3,8,2,1,1,1,0,60,1,1,2,1,3,10,2,1,1,1,0,88,1,1,2,1,3,1,4,1,6,1,8,1,9,1,7,1,4,1,3,8,2,1,1,1,0,58,1,1,2,1,3,11,2,1,1,1,0,88,1,1,2,1,3,1,4,1,6,1,8,1,9,1,8,1,6,1,4,1,3,8,2,1,1,1,0,57,1,1,3,10,2,2,1,1,0,89,1,1,2,1,3,2,5,1,7,1,9,2,7,1,5,1,4,1,3,3,4,2,3,2,2,1,1,1,0,56,1,1,2,1,3,8,2,2,1,2,0,91,1,1,2,1,3,1,4,1,6,1,8,3,7,1,5,1,3,3,4,3,3,2,2,1,1,2,0,53,1,1,2,1,3,7,2,2,1,2,0,94,1,1,2,1,3,1,4,1,6,1,8,3,6,1,4,1,3,2,4,4,3,2,2,2,1,2,0,44,1,7,2,1,3,6,2,2,1,2,0,96,1,1,2,1,3,1,4,1,5,1,7,1,8,2,6,1,5,1,3,3,4,3,3,4,2,2,1,1,0,40,1,3,2,6,3,2,4,2,3,3,2,1,1,2,0,99,1,1,2,1,3,1,4,1,6,1,7,2,5,1,4,1,3,5,4,3,3,3,2,1,1,1,0,37,1,3,2,3,3,8,4,1,3,3,2,1,1,1,0,102,1,1,2,1,3,1,4,1,5,2,4,6,5,4,4,3,3,1,2,1,1,1,0,33,1,3,2,3,3,2,2,2,3,2,2,9,1,1,0,103,1,1,2,1,3,1,4,5,5,3,6,1,7,2,6,3,5,2,4,1,3,1,2,1,1,12,0,1,1,1,0,16,1,3,2,4,3,3,2,1,1,2,2,3,1,8,0,105,1,1,2,1,3,2,4,1,3,1,4,1,5,2,6,3,7,1,6,2,7,1,6,3,5,1,4,1,3,2,2,10,1,1,2,1,1,2,0,9,1,5,2,5,1,2,2,3,1,1,0,1,1,1,2,3,1,1,0,113,1,1,2,1,3,2,4,2,5,3,4,2,5,2,6,1,7,1,8,2,7,2,6,2,5,1,4,2,3,8,2,1,3,1,2,2,1,1,0,5,1,3,2,5,3,3,2,1,1,1,0,2,1,3,0,3,1,4,0,114,1,1,2,1,3,1,4,1,5,3,4,1,3,4,5,1,7,1,8,6,7,1,6,1,5,1,4,2,3,10,2,1,1,5,2,3,3,7,2,1,1,1,0,128,1,1,2,1,3,1,5,3,4,1,3,1,2,1,1,1,2,1,4,1,6,1,7,2,8,2,9,1,8,2,7,1,6,1,5,2,4,2,3,9,2,5,3,10,2,1,1,1,0,129,1,1,2,1,3,1,4,2,3,1,2,1,1,2,2,1,3,1,4,1,5,2,6,1,7,1,8,3,7,1,6,2,5,1,4,3,3,20,4,2,3,2,2,1,1,6,0,124,1,1,2,2,3,1,2,2,1,2,2,1,3,1,4,3,5,2,6,2,7,2,6,2,5,1,4,3,3,25,2,5,1,1,0,125,1,5,0,1,1,1,2,1,3,2,4,13,3,5,4,2,3,22,2,2,1,1,0,132,1,1,2,1,3,7,2,4,3,7,4,4,3,2,2,3,3,9,2,7,1,2,0,133,1,1,2,3,3,5,2,2,1,4,2,4,3,1,4,1,2,1,3,1,2,2,1,3,2,10,1,7,0,136,1,3,2,7,1,1,0,4,1,4,2,1,1,4,0,3,1,10,0,146,1,8,0,1989];
var SK={ready:false,mw:null,dust:null,dso:null,pole:{},met:[],metT:0,cu:{},sm:null,pvb:null,pf:0,spd:0,vb:null,stars:[],lines:[],cons:[],pl:{},bodies:[],road:[],arc:[],enc:[],encT:0,hits:[],cv:null,cx:null,dpr:1,tmp:0,card:null,w:0,wT:0,z:1,insAz:0,insAlt:0,tOff:0,sunV:null,moonV:null,pan:null,vb:null};
function eqVec(ra,dec){return [Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)];}
function skInit(){
  if(SK.ready)return;SK.ready=true;
  var T=(jdOf(Date.now())-2451545)/36525,sec=RAD/3600,ze=(2306.2181*T+0.30188*T*T)*sec,zz=(2306.2181*T+1.09468*T*T)*sec,th=(2004.3109*T-0.42665*T*T)*sec,
  cz=Math.cos(ze),sz=Math.sin(ze),cZ=Math.cos(zz),sZ=Math.sin(zz),ct=Math.cos(th),st=Math.sin(th);
  /* J2000 equatorial to the equator of date */
  var P=[[cZ*ct*cz-sZ*sz,-cZ*ct*sz-sZ*cz,-cZ*st],[sZ*ct*cz+cZ*sz,-sZ*ct*sz+cZ*cz,-sZ*st],[st*cz,-st*sz,ct]];
  var pr=function(v){return [P[0][0]*v[0]+P[0][1]*v[1]+P[0][2]*v[2],P[1][0]*v[0]+P[1][1]*v[1]+P[1][2]*v[2],P[2][0]*v[0]+P[2][1]*v[1]+P[2][2]*v[2]];};
  var s=SKY.s,i;
  for(i=0;i<s.length;i+=5){var nm=s[i+4]?SKY.n[s[i+4]-1]:null,e=pr(eqVec(s[i]*RAD,s[i+1]*RAD));
    SK.stars.push({e:e,ra:Math.atan2(e[1],e[0]),dec:Math.asin(e[2]),mag:s[i+2],bv:s[i+3],name:nm?nm[0]:"",con:nm?nm[1]:"",v:[0,0,0]});}
  var l=SKY.l,j=0;
  while(j<l.length){var n=l[j++],pl=[],k;for(k=0;k<n;k++){pl.push({e:pr(eqVec(l[j]*RAD,l[j+1]*RAD)),v:[0,0,0]});j+=2;}SK.lines.push(pl);}
  SKY.c.forEach(function(c){SK.cons.push({ab:c[0],name:c[1],e:pr(eqVec(c[2]*RAD,c[3]*RAD)),v:[0,0,0]});});
  SK.dso=SKD.map(function(d){var e=pr(eqVec(d.ra*RAD,d.dec*RAD));return {d:d,e:e,ra:Math.atan2(e[1],e[0]),dec:Math.asin(e[2]),v:[0,0,0]};});
  /* the Milky Way: a grid of soft puffs from outline data, plus faint star dust */
  var rl=SKY.mw,gi=0,r2=rng(11),gc=eqVec(266.4*RAD,-28.9*RAD),q2,z,pp;SK.mw=[];SK.dust=[];
  for(q2=0;q2<rl.length;q2+=2){var val=rl[q2],len=rl[q2+1];
    for(z=0;z<len;z++,gi++){if(!val)continue;
      var ra=((gi%180)+.5)*2*RAD,dec=(-90+(Math.floor(gi/180)+.5)*2)*RAD,ev=eqVec(ra,dec),warm=lvDot(ev,gc)>.7?1:0;
      SK.mw.push({e:pr(ev),v:[0,0,0],a:val/15*.12*(.75+.5*r2()),w:warm,s:.85+.3*r2()});
      if(val>=4){var np=val-2;for(pp=0;pp<np;pp++){SK.dust.push({e:pr(eqVec(ra+(r2()-.5)*2*RAD,dec+(r2()-.5)*2*RAD)),v:[0,0,0],b:.12+.55*r2()*r2()*val/10});}}
    }}
}
function skLoc(jd,c){
  var th=(280.46061837+360.98564736629*(jd-2451545)+c.lon)*RAD,ph=c.lat*RAD,sp=Math.sin(ph),cp=Math.cos(ph),ct=Math.cos(th),st=Math.sin(th);
  return function(x,y,z){var xp=x*ct+y*st,yp=-x*st+y*ct;return [yp,z*cp-xp*sp,z*sp+xp*cp];};
}
function skAA(v){return {az:(Math.atan2(v[0],v[1])+2*Math.PI)%(2*Math.PI),alt:Math.asin(clamp(v[2],-1,1))};}
/* Moon position as seen from the place (parallax lowers it by up to a degree) */
function skMoonV(loc,t){var jd=jdOf(t),m=moonEq(jd),v=loc.apply(null,eqVec(m.ra,m.dec)),a=skAA(v),par=Math.asin(6378.14/m.dist);return lvVec(a.az,a.alt-par*Math.cos(a.alt));}
function skRefresh(tv,c){
  skInit();var jd=jdOf(tv),loc=skLoc(jd,c),i,j;SK.loc=loc;SK.jd=jd;
  SK.stars.forEach(function(s){s.v=loc(s.e[0],s.e[1],s.e[2]);});
  SK.lines.forEach(function(pl){pl.forEach(function(p){p.v=loc(p.e[0],p.e[1],p.e[2]);});});
  SK.cons.forEach(function(q){q.v=loc(q.e[0],q.e[1],q.e[2]);});
  [SK.mw,SK.dust,SK.dso].forEach(function(l){l.forEach(function(m){m.v=loc(m.e[0],m.e[1],m.e[2]);});});
  PLK.forEach(function(id){var q=plEq(id,jd);q.id=id;q.name=PLN[id].n;q.v=loc.apply(null,eqVec(q.ra,q.dec));SK.pl[id]=q;});
  PLK.forEach(function(id){SK.pole[id]=loc.apply(null,eqVec(SKP[id].ra*RAD,SKP[id].dec*RAD));});
  var sk=lv.sky;SK.sunV=lvVec(sk.sunAz,sk.sunAlt);SK.moonV=lvVec(sk.az,sk.alt);SK.sunAlt=sk.sunAlt;
  /* the Moon's road among the stars, from a day and a half ago to a week ahead, and tonight's arc across the local sky */
  SK.road=[];for(i=-36;i<=168;i+=3){SK.road.push({k:i,v:skMoonV(loc,tv+i*3600000)});}
  SK.arc=[];var h0=Math.floor(tv/3600000)*3600000;
  for(i=-24;i<=24;i++){var t=h0+i*1800000;SK.arc.push({t:t,v:skMoonV(skLoc(jdOf(t),c),t),hr:(i%2===0)});}
  if(SK.card)skCardLive();
}
function skStarCol(bv){return bv<0?"#a9c4ff":bv<0.45?"#eef2ff":bv<0.9?"#fff3d4":bv<1.3?"#ffd7a3":"#ffb58a";}
function skStarWord(bv){return bv<0?"blue-white":bv<0.45?"white":bv<0.9?"yellow-white":bv<1.3?"orange":"red-orange";}
function skMix(a,b,t){return [Math.round(a[0]+(b[0]-a[0])*t),Math.round(a[1]+(b[1]-a[1])*t),Math.round(a[2]+(b[2]-a[2])*t)];}
function skSkyCols(sa){
  var d=sa/RAD,stops=[[-18,[5,8,20],[13,22,46]],[-12,[10,16,40],[44,38,82]],[-6,[28,44,92],[214,128,96]],[0,[70,120,200],[246,176,120]],[10,[78,142,214],[170,206,238]]],i;
  if(d<=stops[0][0])return [stops[0][1],stops[0][2]];if(d>=stops[4][0])return [stops[4][1],stops[4][2]];
  for(i=0;i<4;i++)if(d<=stops[i+1][0]){var t=(d-stops[i][0])/(stops[i+1][0]-stops[i][0]);return [skMix(stops[i][1],stops[i+1][1],t),skMix(stops[i][2],stops[i+1][2],t)];}
}
/* the view basis in the TRUE-north frame */
function skBasisAA(az,alt){var Fv=lvVec(az,alt),X=[Math.cos(az),-Math.sin(az),0],Y=[X[1]*Fv[2]-X[2]*Fv[1],X[2]*Fv[0]-X[0]*Fv[2],X[0]*Fv[1]-X[1]*Fv[0]];return {X:X,Y:Y,F:Fv};}
function skRotZ(v,th){var c=Math.cos(th),s=Math.sin(th);return [v[0]*c+v[1]*s,v[1]*c-v[0]*s,v[2]];}
function skNorm(v){var l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];}
function skBlend(a,b,t){
  var F=skNorm([a.F[0]+(b.F[0]-a.F[0])*t,a.F[1]+(b.F[1]-a.F[1])*t,a.F[2]+(b.F[2]-a.F[2])*t]),X=[a.X[0]+(b.X[0]-a.X[0])*t,a.X[1]+(b.X[1]-a.X[1])*t,a.X[2]+(b.X[2]-a.X[2])*t],
  dd=lvDot(X,F);X=skNorm([X[0]-dd*F[0],X[1]-dd*F[1],X[2]-dd*F[2]]);
  return {F:F,X:X,Y:[X[1]*F[2]-X[2]*F[1],X[2]*F[0]-X[0]*F[2],X[0]*F[1]-X[1]*F[0]]};
}
function skSz(mag,k){return Math.max(.7,(3.1-mag*.5))*k;}
/* ---- realism: noise, sprites, bodies, deep sky ---- */
function skH(x,y,z){var h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(z|0,1274126177);h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return (h>>>0)/4294967296;}
function skVN(x,y,z){
  var xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z),xf=x-xi,yf=y-yi,zf=z-zi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf),w=zf*zf*(3-2*zf),
  a=skH(xi,yi,zi),b=skH(xi+1,yi,zi),c=skH(xi,yi+1,zi),d=skH(xi+1,yi+1,zi),e=skH(xi,yi,zi+1),f=skH(xi+1,yi,zi+1),g=skH(xi,yi+1,zi+1),h=skH(xi+1,yi+1,zi+1),
  x00=a+(b-a)*u,x10=c+(d-c)*u,x01=e+(f-e)*u,x11=g+(h-g)*u,y0=x00+(x10-x00)*v,y1=x01+(x11-x01)*v;
  return y0+(y1-y0)*w;
}
function skFbm(x,y,z,o){var s=0,a=.5,i;for(i=0;i<o;i++){s+=a*skVN(x,y,z);x*=2.03;y*=2.03;z*=2.03;a*=.5;}return s;}
function skSm(a,b,x){x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);}
function skRGB(h){return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];}
function skCss(c,a){return "rgba("+c[0]+","+c[1]+","+c[2]+","+(a==null?1:a)+")";}
function skMk(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c;}
/* soft round glow in one colour, cached */
SK.gl={};
function skGlow(col){
  var k=col.join(",");if(SK.gl[k])return SK.gl[k];
  var c=skMk(64,64),x=c.getContext("2d"),g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,skCss(col,1));g.addColorStop(.12,skCss(col,.8));g.addColorStop(.35,skCss(col,.22));g.addColorStop(.7,skCss(col,.05));g.addColorStop(1,skCss(col,0));
  x.fillStyle=g;x.fillRect(0,0,64,64);return SK.gl[k]=c;
}
/* a star: white core, coloured halo */
function skStarSpr(col){
  var k="s"+col.join(",");if(SK.gl[k])return SK.gl[k];
  var c=skMk(64,64),x=c.getContext("2d"),g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.1,"rgba(255,255,255,.95)");g.addColorStop(.17,skCss(col,.8));g.addColorStop(.45,skCss(col,.16));g.addColorStop(1,skCss(col,0));
  x.fillStyle=g;x.fillRect(0,0,64,64);return SK.gl[k]=c;
}
/* the Milky Way: one cloud puff, in two tints */
function skMwSpr(warm){
  var k="m"+warm;if(SK.gl[k])return SK.gl[k];
  var c=skMk(64,64),x=c.getContext("2d"),g=x.createRadialGradient(32,32,0,32,32,32),col=warm?[255,236,205]:[190,208,255];
  g.addColorStop(0,skCss(col,.9));g.addColorStop(.4,skCss(col,.4));g.addColorStop(.75,skCss(col,.1));g.addColorStop(1,skCss(col,0));
  x.fillStyle=g;x.fillRect(0,0,64,64);return SK.gl[k]=c;
}
/* planets: poles (J2000) and spin, and the picture of each */
var SKP={mer:{ra:281.01,dec:61.45,ru:.40,per:1407.6},ven:{ra:272.76,dec:67.16,ru:.40,per:-5832.5},mar:{ra:317.68,dec:52.89,ru:.40,per:24.62},jup:{ra:268.06,dec:64.5,ru:.40,per:9.925},sat:{ra:40.59,dec:83.54,ru:.19,per:10.56}};
var SKCR=(function(){var r=rng(77),a=[],i;for(i=0;i<70;i++){var z=r()*2-1,t=r()*6.2832,s=Math.sqrt(1-z*z),rad=.05+Math.pow(r(),2.2)*.22;a.push([s*Math.cos(t),z,s*Math.sin(t),rad,Math.cos(rad*1.4)]);}return a;})();
function skBodyCol(id,X3,Y3,Z3,sl,lon){
  var lat=Math.asin(clamp(sl,-1,1)),c,w,b,n;
  if(id==="jup"){
    w=skFbm(X3*2.4,Y3*8,Z3*2.4,4);b=Math.sin(lat*13+(w-.4)*3.4);var zone=skSm(-.3,.5,b);
    c=skMix([148,98,62],[236,218,188],zone);
    var eq=skSm(.2,0,Math.abs(lat)),fine=(skFbm(X3*12,Y3*34,Z3*12,3)-.35)*70;
    c=skMix(c,[214,156,104],eq*.55);
    var pol=skSm(.95,1.35,Math.abs(lat));c=skMix(c,[128,120,116],pol*.7);
    c=[c[0]+fine,c[1]+fine*.9,c[2]+fine*.8];
    var dl=Math.atan2(Math.sin(lon-1.1),Math.cos(lon-1.1)),e=(dl/.46)*(dl/.46)+((lat+.40)/.14)*((lat+.40)/.14);
    if(e<2.2){var ring=skSm(2.2,1.0,e);c=skMix(c,[236,224,204],ring*.55);if(e<1){c=skMix(c,[190,78,52],skSm(1,.25,e)*.92+.08);}}
    return c;
  }
  if(id==="sat"){
    w=skFbm(X3*2,Y3*6,Z3*2,3);b=Math.sin(lat*9+(w-.4)*1.8)*.5+.5;
    c=skMix([196,170,120],[238,222,178],b);c=skMix(c,[150,158,170],skSm(1.05,1.45,Math.abs(lat))*.55);
    var f2=(skFbm(X3*8,Y3*26,Z3*8,2)-.3)*30;return [c[0]+f2,c[1]+f2,c[2]+f2*.8];
  }
  if(id==="mar"){
    n=skFbm(X3*2.4+3,Y3*2.4,Z3*2.4,4);var dk=skSm(.5,.68,n)*(1-skSm(1.0,1.2,Math.abs(lat)));
    c=skMix([208,122,76],[118,68,50],dk*.85);var br=skSm(.55,.4,skFbm(X3*1.3,Y3*1.3+5,Z3*1.3,3));c=skMix(c,[226,160,104],br*.5);
    var cap=skSm(1.16,1.3,Math.abs(lat));return skMix(c,[246,242,238],cap);
  }
  if(id==="ven"){
    var wa=skFbm(X3*3,Y3*3,Z3*3,3);w=skFbm(X3*2.2+wa*1.6,Y3*5,Z3*2.2+wa,4);var s=Math.sin(lat*7+w*6)*.5+.5;
    c=skMix([238,222,172],[214,186,128],s*.7);var k=.88+.3*w;return [c[0]*k,c[1]*k,c[2]*k];
  }
  n=skFbm(X3*5,Y3*5,Z3*5,4);var m=.66+.7*n,i,q;
  for(i=0;i<SKCR.length;i++){q=SKCR[i];var dp=X3*q[0]+Y3*q[1]+Z3*q[2];if(dp>q[4]){var an=Math.acos(Math.min(1,dp))/q[3];if(an<1)m*=.86+.1*an*an;else if(an<1.45)m*=1+.2*(1.45-an)/.45;}}
  return [150*m,145*m,139*m];
}
function skBodySprite(id,S,P){
  var cv=skMk(S,S),c=cv.getContext("2d"),pc=skMk(S,S),pcx=pc.getContext("2d"),im=pcx.createImageData(S,S),d=im.data,
  ru=SKP[id].ru*S,h=S/2,Lx=Math.cos(P.th)*Math.sin(P.i),Ly=Math.sin(P.th)*Math.sin(P.i),Lz=Math.cos(P.i),
  cd=Math.cos(P.de),sd=Math.sin(P.de),cB=Math.cos(P.B),sB=Math.sin(P.B),px,py,o=0,ven=id==="ven";
  for(py=0;py<S;py++)for(px=0;px<S;px++,o+=4){
    var x=(px+.5-h)/ru,y=-(py+.5-h)/ru,r2=x*x+y*y;if(r2>1.1)continue;
    var cov=Math.min(1,(1-Math.sqrt(r2))*ru+.5);if(cov<=0)continue;
    var z=Math.sqrt(Math.max(0,1-r2)),nl=x*Lx+y*Ly+z*Lz,xb=x*cd+y*sd,yb=-x*sd+y*cd,sl=clamp(yb*cB+z*sB,-1,1),lon=Math.atan2(xb,z*cB-yb*sB)+P.lon0,cl=Math.sqrt(1-sl*sl),
    col=skBodyCol(id,cl*Math.cos(lon),sl,cl*Math.sin(lon),sl,lon),
    st=ven?skSm(-.35,.5,nl):skSm(-.03,.2,nl),sh=st*(ven?.7+.3*Math.max(0,nl):.5+.5*Math.max(0,nl)),ld=.58+.42*Math.pow(z,.45),k=sh*ld+.012;
    d[o]=clamp(col[0]*k,0,255);d[o+1]=clamp(col[1]*k,0,255);d[o+2]=clamp(col[2]*k,0,255);d[o+3]=cov*255;
  }
  pcx.putImageData(im,0,0);
  if(id==="sat"){
    var sBr=Math.max(Math.abs(Math.sin(P.B)),.014),near=P.B>=0?[0,Math.PI]:[Math.PI,2*Math.PI],far=P.B>=0?[Math.PI,2*Math.PI]:[0,Math.PI];
    var bands=[[1.24,1.52,[118,104,86],.38],[1.52,1.95,[226,206,162],.94],[2.03,2.27,[204,184,146],.8]];
    var ring=function(a0,a1){c.save();c.translate(h,h);c.rotate(-P.de);bands.forEach(function(bd){
      c.fillStyle=skCss(bd[2],bd[3]);c.beginPath();c.ellipse(0,0,bd[1]*ru,bd[1]*ru*sBr,0,a0,a1,false);c.ellipse(0,0,bd[0]*ru,bd[0]*ru*sBr,0,a1,a0,true);c.closePath();c.fill();});c.restore();};
    ring(far[0],far[1]);c.drawImage(pc,0,0);ring(near[0],near[1]);
  }else c.drawImage(pc,0,0);
  return cv;
}
function skSunSprite(S){
  var cv=skMk(S,S),c=cv.getContext("2d"),h=S/2,ru=S*.3,r=rng(5),i;
  var g=c.createRadialGradient(h,h,ru*.9,h,h,h);g.addColorStop(0,"rgba(255,214,120,.55)");g.addColorStop(.25,"rgba(255,170,70,.18)");g.addColorStop(1,"rgba(255,150,50,0)");c.fillStyle=g;c.fillRect(0,0,S,S);
  c.globalCompositeOperation="lighter";c.lineCap="round";
  for(i=0;i<70;i++){var a=r()*6.2832,l=ru*(1.05+r()*.9),w=1+r()*2.4;c.strokeStyle="rgba(255,200,120,"+(.05+r()*.07).toFixed(3)+")";c.lineWidth=w;c.beginPath();c.moveTo(h+Math.cos(a)*ru*.97,h+Math.sin(a)*ru*.97);c.lineTo(h+Math.cos(a)*l,h+Math.sin(a)*l);c.stroke();}
  c.globalCompositeOperation="source-over";
  var pc=skMk(S,S),pcx=pc.getContext("2d"),im=pcx.createImageData(S,S),d=im.data,px,py,o=0,sp=[[.35,.1,.075],[-.22,-.3,.055],[.05,-.42,.04]];
  for(py=0;py<S;py++)for(px=0;px<S;px++,o+=4){
    var x=(px+.5-h)/ru,y=-(py+.5-h)/ru,r2=x*x+y*y;if(r2>1.1)continue;var cov=Math.min(1,(1-Math.sqrt(r2))*ru+.5);if(cov<=0)continue;
    var z=Math.sqrt(Math.max(0,1-r2)),mu=Math.pow(z,.55),gr=skFbm(x*16,y*16,3,3)-.35,fac=skSm(.7,1,Math.sqrt(r2))*(skFbm(x*6,y*6,9,2)-.3),k=.5+.5*mu+gr*.22+fac*.5,col=[255*k,(214+30*mu)*k,(120+80*mu)*k],j;
    for(j=0;j<sp.length;j++){var dx=x-sp[j][0],dy=y-sp[j][1],dd=Math.sqrt(dx*dx+dy*dy)/sp[j][2];if(dd<2.2){var u=dd<1?.25:skSm(2.2,1,dd)*.7+.3;u=dd<1?.4:.4+.6*skSm(1,2.2,dd);col=[col[0]*u,col[1]*u*.9,col[2]*u*.8];}}
    d[o]=clamp(col[0],0,255);d[o+1]=clamp(col[1],0,255);d[o+2]=clamp(col[2],0,255);d[o+3]=cov*255;
  }
  pcx.putImageData(im,0,0);c.drawImage(pc,0,0);return cv;
}
function skStarSprite(S,hex){
  var cv=skMk(S,S),c=cv.getContext("2d"),h=S/2,col=skRGB(hex),ru=S*.1,g=c.createRadialGradient(h,h,0,h,h,h);
  g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.12,skCss(col,.9));g.addColorStop(.3,skCss(col,.2));g.addColorStop(.62,skCss(col,.04));g.addColorStop(1,skCss(col,0));
  c.fillStyle=g;c.fillRect(0,0,S,S);
  var pc=skMk(S,S),pcx=pc.getContext("2d"),im=pcx.createImageData(S,S),d=im.data,px,py,o=0;
  for(py=0;py<S;py++)for(px=0;px<S;px++,o+=4){var x=(px+.5-h)/ru,y=(py+.5-h)/ru,r2=x*x+y*y;if(r2>1.1)continue;var cov=Math.min(1,(1-Math.sqrt(r2))*ru+.5);
    var z=Math.sqrt(Math.max(0,1-r2)),k=.78+.22*z+(skFbm(x*8,y*8,2,3)-.35)*.3;
    d[o]=clamp((col[0]*.72+255*.28)*k,0,255);d[o+1]=clamp((col[1]*.72+255*.28)*k,0,255);d[o+2]=clamp((col[2]*.72+255*.28)*k,0,255);d[o+3]=cov*255;}
  pcx.putImageData(im,0,0);c.drawImage(pc,0,0);
  c.globalCompositeOperation="lighter";
  [[1,0],[0,1]].forEach(function(a){var gg=c.createLinearGradient(h-a[0]*h,h-a[1]*h,h+a[0]*h,h+a[1]*h);gg.addColorStop(0,skCss(col,0));gg.addColorStop(.34,skCss(col,0));gg.addColorStop(.5,skCss(col,.6));gg.addColorStop(.66,skCss(col,0));gg.addColorStop(1,skCss(col,0));c.fillStyle=gg;c.fillRect(a[0]?0:h-1,a[1]?0:h-1,a[0]?S:2,a[1]?S:2);});
  return cv;
}
/* deep-sky objects: a few well-known ones, drawn as soft glows and, close up, as little pictures */
var SKT={neb:"Nebula",gal:"Galaxy",clu:"Star cluster",gcl:"Globular cluster"};
var SKD=[
  {n:"Andromeda Galaxy",sn:"M31",t:"gal",ra:10.685,dec:41.269,mag:3.4,sz:3,dist:"2.5 million light years",b:"The nearest big galaxy, home to roughly a trillion stars. The light you see left it about 2.5 million years ago. It is moving toward the Milky Way and the two will merge in several billion years."},
  {n:"Orion Nebula",sn:"M42",t:"neb",ra:83.82,dec:-5.39,mag:4,sz:1,dist:"1,340 light years",b:"A stellar nursery in the Sword of Orion, where new stars are being born from glowing gas. It shows as a fuzzy star to the naked eye, and its wings appear in binoculars."},
  {n:"Pleiades",sn:"M45",t:"clu",ra:56.75,dec:24.12,mag:1.6,sz:2,dist:"444 light years",b:"The Seven Sisters: a young cluster of hot blue stars, only about 100 million years old. Most people count six or seven with the naked eye, but there are over a thousand."},
  {n:"Hyades",sn:"Hyades",t:"clu",ra:66.7,dec:15.9,mag:0.5,sz:5,dist:"153 light years",b:"The V-shaped face of Taurus, the closest open star cluster to us. Orange Aldebaran sits in front of it, but is not a member."},
  {n:"Beehive Cluster",sn:"M44",t:"clu",ra:130.1,dec:19.67,mag:3.7,sz:1.5,dist:"600 light years",b:"A swarm of about a thousand stars in Cancer. Galileo was the first to see it as many stars, in 1609."},
  {n:"Hercules Cluster",sn:"M13",t:"gcl",ra:250.42,dec:36.46,mag:5.8,sz:.3,dist:"22,000 light years",b:"A ball of several hundred thousand ancient stars packed tightly together, one of the brightest globular clusters of the northern sky."},
  {n:"Double Cluster",sn:"NGC 869 and 884",t:"clu",ra:34.75,dec:57.13,mag:3.7,sz:1,dist:"7,500 light years",b:"Two young clusters side by side in Perseus, each with hundreds of blue-white supergiants. Both show to the naked eye as a hazy patch."},
  {n:"Lagoon Nebula",sn:"M8",t:"neb",ra:270.92,dec:-24.38,mag:6,sz:1.5,dist:"4,100 light years",b:"A glowing cloud in Sagittarius, in the direction of the Milky Way's centre, with new stars forming inside it."}
];
function skDsoSprite(t,S){
  var k="d"+t+S;if(SK.gl[k])return SK.gl[k];
  var cv=skMk(S,S),c=cv.getContext("2d"),h=S/2,r=rng(t.charCodeAt(0)*31+S),i,px,py,o=0;
  var dot=function(x,y,rd,col,a){c.fillStyle=skCss(col,a);c.beginPath();c.arc(x,y,rd,0,6.2832);c.fill();};
  if(t==="clu"||t==="gcl"){
    var g=c.createRadialGradient(h,h,0,h,h,h);var gc=t==="gcl"?[255,236,200]:[150,185,255];g.addColorStop(0,skCss(gc,t==="gcl"?.8:.25));g.addColorStop(.5,skCss(gc,t==="gcl"?.25:.1));g.addColorStop(1,skCss(gc,0));c.fillStyle=g;c.fillRect(0,0,S,S);
    var n=t==="gcl"?420:70;for(i=0;i<n;i++){var a=r()*6.2832,rr=(t==="gcl"?Math.pow(r(),1.7):Math.sqrt(r()))*h*.82,m=r();dot(h+Math.cos(a)*rr,h+Math.sin(a)*rr,(.5+m*m*(t==="gcl"?1.2:2.6))*S/200,t==="gcl"?[255,240,215]:[190,215,255],.5+.5*m);}
    return SK.gl[k]=cv;
  }
  var im=c.createImageData(S,S),d=im.data;
  for(py=0;py<S;py++)for(px=0;px<S;px++,o+=4){
    var x=(px+.5-h)/h,y=(py+.5-h)/h,rr,al,col;
    if(t==="neb"){
      var wx=x+.55*(skFbm(x*2+1.7,y*2+9.2,.5,4)-.5),wy=y+.55*(skFbm(x*2+8.3,y*2+2.8,.5,4)-.5);rr=Math.sqrt(wx*wx+wy*wy*1.2);if(rr>1)continue;
      var nn=skFbm(wx*3.6,wy*3.6,2.1,5),ln=skFbm(wx*5+9,wy*5,4.4,4);al=Math.pow(1-rr,1.5)*(.15+1.4*nn)*(1-.6*skSm(.5,.72,ln));
      col=skMix([214,66,108],[255,168,196],skSm(.25,.7,nn));col=skMix(col,[112,148,255],skSm(.4,.85,rr)*.7);var core=skSm(.4,0,rr);col=skMix(col,[255,236,242],core*.85);al=Math.min(1,al+core*.45);}
    else{var cs=Math.cos(.62),sn=Math.sin(.62),u=(x*cs+y*sn)*.78,v=(-x*sn+y*cs)*.78;rr=Math.sqrt(u*u+(v/.3)*(v/.3));if(rr>1)continue;
      var ang=Math.atan2(v/.3,u),arm=.8+.2*Math.sin(2*ang-Math.log(rr+.05)*4.5),edge=skSm(1,.7,rr);
      al=(Math.exp(-rr*3.4)*1.1+Math.exp(-rr*rr*45)*1.2)*arm*edge;
      al*=1-.5*Math.exp(-((v+.035)/.03)*((v+.035)/.03))*skSm(.12,.35,rr)*skSm(.95,.7,rr);
      col=skMix([255,230,182],[150,178,255],skSm(.05,.6,rr));al=Math.min(1,al);}
    d[o]=col[0];d[o+1]=col[1];d[o+2]=col[2];d[o+3]=clamp(al,0,1)*255;
  }
  c.putImageData(im,0,0);
  for(i=0;i<(S>200?26:8);i++){var sr=r();dot(h+(r()*2-1)*h*.85,h+(r()*2-1)*h*.85,.5+sr*sr*S/260,[255,255,255],.3+.5*r());}
  return SK.gl[k]=cv;
}
/* what a body looks like right now: light and pole directions on the screen */
function skBodyPrm(id,vb){
  var p=SK.pl[id],v=p.v,sun=SK.sunV,pv=SK.pole[id],tg=function(w){var d=lvDot(w,v);return [w[0]-d*v[0],w[1]-d*v[1],w[2]-d*v[2]];},ts=tg(sun),tp=tg(pv);
  return {i:Math.acos(clamp(2*p.lit-1,-1,1)),th:Math.atan2(lvDot(ts,vb.Y),lvDot(ts,vb.X)),de:Math.atan2(lvDot(tp,vb.Y),lvDot(tp,vb.X))-Math.PI/2,B:Math.asin(clamp(-lvDot(v,pv),-1,1)),lon0:(((SK.jd-2451545)*24/SKP[id].per*6.2832)%6.2832)};
}
function skBodyGet(id,S,vb,force){
  var P=skBodyPrm(id,vb),q=function(a,s){return Math.round(a*57.2958/s);},key=id+"|"+S+"|"+q(P.i,2)+"|"+q(P.th,3)+"|"+q(P.de,3)+"|"+q(P.B,1)+"|"+q(P.lon0,4);
  SK.bs=SK.bs||{};var e=SK.bs[id+S];if(e&&(e.key===key||!force&&S>200))return e.cv;
  var cv=skBodySprite(id,S,P);SK.bs[id+S]={key:key,cv:cv};return cv;
}
/* the picture that goes with an object, at size S */
function skPic(o,S,vb){
  vb=vb||SK.vb;if(!vb)return null;
  try{
    if(o.type==="pl")return skBodyGet(o.id,S,vb,true);
    if(o.type==="sun"){SK.sunC=SK.sunC||{};return SK.sunC[S]||(SK.sunC[S]=skSunSprite(S));}
    if(o.type==="st"){SK.starC=SK.starC||{};var k=o.id+S;return SK.starC[k]||(SK.starC[k]=skStarSprite(S,skStarCol(o.s.bv)));}
    if(o.type==="dso")return skDsoSprite(o.d.t,S);
  }catch(e){}
  return null;
}
function skCuT(W,H){return {x:W/2,y:H*.27,R:Math.min(W*.25,118)};}
function skRoll(b,a){if(!a)return b;var c=Math.cos(a),s=Math.sin(a),X=[b.X[0]*c+b.Y[0]*s,b.X[1]*c+b.Y[1]*s,b.X[2]*c+b.Y[2]*s];return {F:b.F,X:X,Y:[b.Y[0]*c-b.X[0]*s,b.Y[1]*c-b.X[1]*s,b.Y[2]*c-b.X[2]*s]};}
function skDraw(vb,f,W,H,sky,fx){
  var cv=SK.cv,cx=SK.cx,dpr=SK.dpr,F=vb.F,X=vb.X,Y=vb.Y,hits=[],hw=W/2,hh=H/2,t=fx.t,ew=fx.ew,atm=fx.atm,la=1-ew*.8,i;
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);}
  cx.setTransform(dpr,0,0,dpr,0,0);cx.globalCompositeOperation="source-over";cx.globalAlpha=1;cx.clearRect(0,0,W,H);
  var sa=SK.sunAlt,sd=sa/RAD,cols=sky?skSkyCols(sa):null,dark=clamp((-sd-4)/10,0,1),vis=sky?clamp((-sd-1)/11,0,1)*.9+.14:1;if(sky&&atm<1){dark=Math.max(dark,1-atm);vis=Math.max(vis,1-atm*.9);}
  var ill=lv.sky?lv.sky.ill:0,mUp=clamp(SK.moonV[2]*3+.2,0,1),wash=ill*mUp;
  var lim=sky?1.5+3.1*dark-1.2*wash*atm:2.2;
  var P=function(v){var d=v[0]*F[0]+v[1]*F[1]+v[2]*F[2];if(d<=.04)return null;return [hw+f*(v[0]*X[0]+v[1]*X[1]+v[2]*X[2])/d,hh-f*(v[0]*Y[0]+v[1]*Y[1]+v[2]*Y[2])/d,d];};
  var rgb=function(c){return "rgb("+c[0]+","+c[1]+","+c[2]+")";};
  var gx=X[2]/f,gy=-Y[2]/f,g2=gx*gx+gy*gy,gz0=F[2],gpt=function(v){var k=(v-gz0)/g2;return [hw+gx*k,hh+gy*k];};
  /* sky: deep space at first, then atmosphere as we arrive */
  if(sky){
    var sp=[3,5,12],top=skMix(sp,cols[0],atm),hor=skMix(sp,cols[1],atm);
    if(g2<1e-9){cx.fillStyle=rgb(top);}
    else{var a0=gpt(0),a1=gpt(1),gr=cx.createLinearGradient(a0[0],a0[1],a1[0],a1[1]);
      gr.addColorStop(0,rgb(hor));gr.addColorStop(.16,rgb(skMix(hor,top,.42)));gr.addColorStop(.5,rgb(skMix(hor,top,.82)));gr.addColorStop(1,rgb(top));cx.fillStyle=gr;}
    cx.fillRect(0,0,W,H);
    var tw=clamp((sd+16)/16,0,1)*(1-clamp((sd-2)/10,0,1))*atm,hq=P(lvVec(lv.sky.sunAz,0));
    if(tw>.01&&hq){var rg=cx.createRadialGradient(hq[0],hq[1],0,hq[0],hq[1],f*1.15);rg.addColorStop(0,"rgba(255,150,90,"+(.5*tw).toFixed(3)+")");rg.addColorStop(.4,"rgba(255,110,90,"+(.2*tw).toFixed(3)+")");rg.addColorStop(1,"rgba(255,110,90,0)");cx.fillStyle=rg;cx.fillRect(0,0,W,H);}
    if(dark>.05&&g2>1e-9&&atm>.2){var l0=gpt(0),l1=gpt(.26),lg=cx.createLinearGradient(l0[0],l0[1],l1[0],l1[1]);lg.addColorStop(0,"rgba(255,170,100,"+(.13*dark*atm).toFixed(3)+")");lg.addColorStop(1,"rgba(255,170,100,0)");cx.fillStyle=lg;cx.fillRect(0,0,W,H);}
  }
  /* the Milky Way and its star dust */
  if(sky&&dark>.04&&SK.mw){
    var mwA=clamp(dark*1.25,0,1)*(1-.82*wash),rs=f*.072;
    if(mwA>.01){cx.globalCompositeOperation="lighter";
      SK.mw.forEach(function(m){var v=m.v;if(v[2]<-.1&&atm>.6)return;var q=P(v);if(!q)return;var r=rs/q[2]*m.s;if(q[0]<-r||q[0]>W+r||q[1]<-r||q[1]>H+r)return;
        cx.globalAlpha=m.a*mwA*clamp(v[2]/.22+.3,0,1);cx.drawImage(skMwSpr(m.w),q[0]-r,q[1]-r,r*2,r*2);});
      cx.globalAlpha=1;
      SK.dust.forEach(function(p){var v=p.v;if(v[2]<-.05)return;var q=P(v);if(!q||q[0]<0||q[0]>W||q[1]<0||q[1]>H)return;
        cx.fillStyle="rgba(225,230,255,"+(p.b*mwA*.7*clamp(v[2]/.2+.3,0,1)).toFixed(3)+")";cx.fillRect(q[0],q[1],1.1,1.1);});
      cx.globalCompositeOperation="source-over";}
  }
  /* deep-sky glows */
  var dsoQ=[];
  if(sky&&SK.dso){
    cx.globalCompositeOperation="lighter";
    SK.dso.forEach(function(o,ix){var q=P(o.v);if(!q)return;var R=Math.max(10,o.d.sz*.5*RAD*f/q[2]*(o.d.t==="gal"?1.2:1.4));
      if(q[0]<-R||q[0]>W+R||q[1]<-R||q[1]>H+R)return;
      cx.globalAlpha=clamp(.2+.9*dark,0,1)*(1-.6*wash)*clamp(o.v[2]/.15+.3,0,1)*la;cx.drawImage(skDsoSprite(o.d.t,96),q[0]-R,q[1]-R,R*2,R*2);dsoQ.push([o,ix,q,R]);});
    cx.globalAlpha=1;cx.globalCompositeOperation="source-over";
  }
  /* constellation lines */
  if(sky){cx.lineWidth=1;cx.strokeStyle="rgba(150,180,255,"+((.17*vis+.04)*la).toFixed(3)+")";cx.beginPath();
    SK.lines.forEach(function(pl){var prev=null;pl.forEach(function(p){var q=P(p.v);if(q&&prev&&q[0]>-80&&q[0]<W+80)cx.lineTo(q[0],q[1]);else if(q)cx.moveTo(q[0],q[1]);prev=q;});});cx.stroke();}
  /* stars: glow sprites that twinkle, or short streaks while the view is moving */
  var starsDraw=[],pb=fx.pb,pf=fx.pf,pP=null,gain=fx.gain;
  if(pb&&sky)pP=function(v){var d=v[0]*pb.F[0]+v[1]*pb.F[1]+v[2]*pb.F[2];if(d<=.04)return null;return [hw+pf*(v[0]*pb.X[0]+v[1]*pb.X[1]+v[2]*pb.X[2])/d,hh-pf*(v[0]*pb.Y[0]+v[1]*pb.Y[1]+v[2]*pb.Y[2])/d];};
  cx.globalCompositeOperation="lighter";
  SK.stars.forEach(function(s,idx){
    var q=P(s.v);if(!q||q[0]<-30||q[0]>W+30||q[1]<-30||q[1]>H+30)return;
    var hz=s.v[2],sh=sky?clamp(1-hz/.5,0,1):0;
    if(!sky&&s.mag>2.2)return;
    var fade=sky?clamp((lim+.6-s.mag)/1.1,0,1):1;if(sky&&atm<.6)fade=Math.max(fade,.6-s.mag*.08);if(fade<=0)return;
    var ph=(idx*.6180339)%1,tw=sky?1+(.1+.3*sh)*(.6*Math.sin(t*(4+ph*3)+ph*40)+.4*Math.sin(t*(9+ph*5)+ph*91))*(s.mag>3?1.25:.8):1,
    ext=sky?1-.75*sh*sh:1,r=skSz(s.mag,1)*(1+.15*sh),al=clamp(vis*(s.mag<2?1.2:1)*fade*ext*tw,0,1),col=skRGB(skStarCol(s.bv));
    var q0=pP?pP(s.v):null,mx=0,my=0,ml=0;
    if(q0){mx=(q[0]-q0[0])*gain;my=(q[1]-q0[1])*gain;ml=Math.hypot(mx,my);if(ml>60){mx*=60/ml;my*=60/ml;ml=60;}}
    if(ml>2&&s.mag<4.2){cx.globalAlpha=al*.8;cx.strokeStyle=skCss(col,1);cx.lineWidth=Math.max(.8,r*.9);cx.lineCap="round";cx.beginPath();cx.moveTo(q[0]-mx,q[1]-my);cx.lineTo(q[0],q[1]);cx.stroke();}
    var D=Math.max(5,r*12*Math.sqrt(Math.max(.5,tw)));cx.globalAlpha=al;cx.drawImage(skStarSpr(col),q[0]-D/2,q[1]-D/2,D,D);
    if(s.mag<1.1&&sky){var sl=r*8*al,gg=cx.createLinearGradient(q[0]-sl,q[1],q[0]+sl,q[1]);gg.addColorStop(0,"rgba(255,255,255,0)");gg.addColorStop(.5,"rgba(255,255,255,"+(.5*al).toFixed(3)+")");gg.addColorStop(1,"rgba(255,255,255,0)");
      cx.globalAlpha=1;cx.fillStyle=gg;cx.fillRect(q[0]-sl,q[1]-.5,sl*2,1);var g3=cx.createLinearGradient(q[0],q[1]-sl,q[0],q[1]+sl);g3.addColorStop(0,"rgba(255,255,255,0)");g3.addColorStop(.5,"rgba(255,255,255,"+(.5*al).toFixed(3)+")");g3.addColorStop(1,"rgba(255,255,255,0)");cx.fillStyle=g3;cx.fillRect(q[0]-.5,q[1]-sl,1,sl*2);}
    cx.globalAlpha=1;
    if(s.name&&s.mag<(sky?2.6:1.9)&&fade>.5)starsDraw.push([s,q]);
    if(s.name&&s.mag<3.6)hits.push({id:"st"+idx,x:q[0],y:q[1],r:12,p:2+s.mag*.1});});
  cx.globalAlpha=1;cx.globalCompositeOperation="source-over";
  /* names */
  cx.font="500 11px -apple-system,system-ui,sans-serif";cx.textBaseline="middle";
  if(sky){cx.fillStyle="rgba(170,195,255,"+(.5*vis*la*atm).toFixed(3)+")";cx.textAlign="center";
    SK.cons.forEach(function(q){var p=P(q.v);if(p&&p[0]>30&&p[0]<W-30&&p[1]>90&&p[1]<H-170)cx.fillText(q.name.toUpperCase(),p[0],p[1]);});
    cx.font="italic 500 10.5px -apple-system,system-ui,sans-serif";
    dsoQ.forEach(function(a){var o=a[0],q=a[2],R=a[3];cx.fillStyle="rgba(205,220,255,"+(.62*la*Math.max(.35,vis)).toFixed(3)+")";cx.textAlign="center";if(q[1]>90&&q[1]<H-170)cx.fillText(o.d.n,q[0],q[1]+R+9);hits.push({id:"dso"+a[1],x:q[0],y:q[1],r:Math.max(R,16),p:3});});
    cx.font="500 11px -apple-system,system-ui,sans-serif";}
  cx.textAlign="left";cx.fillStyle="rgba(255,255,255,"+(.78*(.4+vis*.6)*la).toFixed(3)+")";
  starsDraw.forEach(function(a){cx.fillText(a[0].name,a[1][0]+8,a[1][1]-6);});
  /* the road and tonight's arc */
  var drawPath=function(pts,style,w,dash){cx.strokeStyle=style;cx.lineWidth=w;cx.setLineDash(dash||[]);cx.beginPath();var prev=null;
    pts.forEach(function(p){var q=P(p.v);if(q&&prev)cx.lineTo(q[0],q[1]);else if(q)cx.moveTo(q[0],q[1]);prev=q;});cx.stroke();cx.setLineDash([]);};
  if(sky&&atm>.5){
    cx.globalAlpha=la*atm;
    drawPath(SK.arc,"rgba(255,255,255,.5)",1.5,[2,5]);
    SK.arc.forEach(function(p){if(!p.hr)return;var q=P(p.v);if(!q||p.v[2]<-.02||q[0]<20||q[0]>W-20||q[1]<80||q[1]>H-150)return;
      cx.fillStyle="rgba(255,255,255,.75)";cx.beginPath();cx.arc(q[0],q[1],2.4,0,6.2832);cx.fill();cx.font="600 10px -apple-system,system-ui,sans-serif";cx.textAlign="left";cx.fillText(skHourLabel(p.t),q[0]+6,q[1]+9);});
    drawPath(SK.road,"rgba(255,224,138,.75)",2,[]);
    SK.road.forEach(function(p){if(p.k%24!==0||p.k<0)return;var q=P(p.v);if(!q||q[0]<20||q[0]>W-20||q[1]<80||q[1]>H-150)return;
      cx.fillStyle="#ffe08a";cx.beginPath();cx.arc(q[0],q[1],3.2,0,6.2832);cx.fill();cx.font="700 11px -apple-system,system-ui,sans-serif";cx.fillStyle="rgba(255,224,138,.95)";cx.textAlign="left";cx.fillText(p.k===0?"Moon":"+"+(p.k/24)+"d",q[0]+7,q[1]-7);});
    cx.globalAlpha=1;
  }
  /* moonlight */
  var mq=P(SK.moonV);
  if(sky&&mq&&mUp>.05){var mr=f*.34,mg=cx.createRadialGradient(mq[0],mq[1],0,mq[0],mq[1],mr);mg.addColorStop(0,"rgba(205,222,255,"+(.34*ill*mUp).toFixed(3)+")");mg.addColorStop(.25,"rgba(190,210,255,"+(.12*ill*mUp).toFixed(3)+")");mg.addColorStop(1,"rgba(190,210,255,0)");
    cx.globalCompositeOperation="lighter";cx.fillStyle=mg;cx.fillRect(mq[0]-mr,mq[1]-mr,mr*2,mr*2);cx.globalCompositeOperation="source-over";}
  /* planets */
  var cuId=SK.card&&ew>.01?SK.card:null,cuObj=cuId?skObj(cuId):null;
  cx.font="700 12px -apple-system,system-ui,sans-serif";
  PLK.forEach(function(id){var p=SK.pl[id],q=p&&P(p.v);if(!q||q[0]<-30||q[0]>W+30||q[1]<-30||q[1]>H+30)return;
    var rr=Math.max(5,Math.min(9,5.6-p.mag*.6)),col=skRGB(PLN[id].col);
    cx.globalCompositeOperation="lighter";cx.globalAlpha=.5*clamp(vis+.3,0,1);var gs=rr*5;cx.drawImage(skGlow(col),q[0]-gs,q[1]-gs,gs*2,gs*2);cx.globalAlpha=1;cx.globalCompositeOperation="source-over";
    var spr=null;try{spr=skBodyGet(id,96,vb,false);}catch(e){}
    if(spr){var sc=rr/(SKP[id].ru*96),sz=96*sc;cx.drawImage(spr,q[0]-sz/2,q[1]-sz/2,sz,sz);}else{cx.fillStyle=PLN[id].col;cx.beginPath();cx.arc(q[0],q[1],rr,0,6.2832);cx.fill();}
    if(!sky){cx.strokeStyle="rgba(255,255,255,.85)";cx.lineWidth=1.4;cx.beginPath();cx.arc(q[0],q[1],rr+6,0,6.2832);cx.stroke();}
    cx.fillStyle="rgba(255,255,255,"+la.toFixed(2)+")";cx.textAlign="left";cx.fillText(p.name,q[0]+rr*(id==="sat"?2.4:1)+9,q[1]+1);hits.push({id:id,x:q[0],y:q[1],r:rr+14,p:0});});
  /* sun */
  var sq=P(SK.sunV);
  if(sq&&sq[0]>-90&&sq[0]<W+90&&sq[1]>-90&&sq[1]<H+90){
    if(sky){var dayk=clamp((sd+8)/14,0,1),gs2=cx.createRadialGradient(sq[0],sq[1],0,sq[0],sq[1],f*.55);gs2.addColorStop(0,"rgba(255,230,160,"+((.6*dayk+.12)*atm).toFixed(2)+")");gs2.addColorStop(.3,"rgba(255,200,120,"+((.22*dayk)*atm).toFixed(2)+")");gs2.addColorStop(1,"rgba(255,200,120,0)");cx.globalCompositeOperation="lighter";cx.fillStyle=gs2;cx.fillRect(sq[0]-f*.55,sq[1]-f*.55,f*1.1,f*1.1);cx.globalCompositeOperation="source-over";}
    var ss=SK.sunC&&SK.sunC[96]||(SK.sunC=SK.sunC||{},SK.sunC[96]=skSunSprite(96));cx.drawImage(ss,sq[0]-ss.width*.33,sq[1]-ss.height*.33,ss.width*.66,ss.height*.66);
    cx.fillStyle="rgba(255,255,255,"+la.toFixed(2)+")";cx.font="700 12px -apple-system,system-ui,sans-serif";cx.textAlign="left";cx.fillText("Sun",sq[0]+24,sq[1]+1);hits.push({id:"sun",x:sq[0],y:sq[1],r:26,p:0});
  }
  if(mq)hits.push({id:"moon",x:mq[0],y:mq[1],r:36,p:-1});
  /* ground and horizon: a great circle is a straight line on this projection, so the ground is a half-plane */
  var gz=function(sx,sy){var a=(sx-hw)/f,b=-(sy-hh)/f;return F[2]+a*X[2]+b*Y[2];};
  if(sky){
    var poly=[[0,0],[W,0],[W,H],[0,H]],out=[],n=4,k;
    for(k=0;k<n;k++){var A=poly[k],B=poly[(k+1)%n],ga=gz(A[0],A[1]),gb=gz(B[0],B[1]);if(ga<0)out.push(A);if((ga<0)!==(gb<0)){var tt=ga/(ga-gb);out.push([A[0]+(B[0]-A[0])*tt,A[1]+(B[1]-A[1])*tt]);}}
    var hz=[],hp,gcol="rgb(6,8,15)";
    cx.globalAlpha=clamp(atm*1.4-.2,0,1);
    if(out.length>2){var gfill=gcol;
      if(g2>1e-9){var b0=gpt(0),b1=gpt(-.5),bg=cx.createLinearGradient(b0[0],b0[1],b1[0],b1[1]);bg.addColorStop(0,"rgb(12,14,24)");bg.addColorStop(1,"rgb(2,3,6)");gfill=bg;}
      cx.fillStyle=gfill;cx.beginPath();cx.moveTo(out[0][0],out[0][1]);for(k=1;k<out.length;k++)cx.lineTo(out[k][0],out[k][1]);cx.closePath();cx.fill();}
    /* a low treeline along the horizon */
    var step=1.5*RAD,az0,pa=null,hgt=function(az){return (.5+2.4*skFbm(az*2.3,1.7,0,3)*1.6+.5*skVN(az*38,3,0))*RAD;};
    cx.fillStyle="rgb(5,7,13)";cx.beginPath();
    for(az0=0;az0<6.2832;az0+=step){var t1=P(lvVec(az0,hgt(az0))),b1p=P(lvVec(az0,0)),t2=P(lvVec(az0+step,hgt(az0+step))),b2p=P(lvVec(az0+step,0));
      if(t1&&b1p&&t2&&b2p&&t1[0]>-40&&t1[0]<W+40){cx.moveTo(t1[0],t1[1]);cx.lineTo(t2[0],t2[1]);cx.lineTo(b2p[0],b2p[1]+1.5);cx.lineTo(b1p[0],b1p[1]+1.5);cx.closePath();}}
    cx.fill();cx.globalAlpha=1;
    if(atm>.8&&!SK.card){for(k=0;k<=72;k++){hp=P(lvVec(k*5*RAD,0));if(hp)hz.push(hp);}
      if(hz.length>1){cx.strokeStyle="rgba(255,255,255,.12)";cx.lineWidth=1;cx.beginPath();hz.forEach(function(p,ii){if(ii)cx.lineTo(p[0],p[1]);else cx.moveTo(p[0],p[1]);});cx.stroke();}}
  }else{
    var hz2=[],hp2,k2;for(k2=0;k2<=72;k2++){hp2=P(lvVec(k2*5*RAD,0));if(hp2)hz2.push(hp2);}
    if(hz2.length>1){cx.strokeStyle="rgba(255,255,255,.35)";cx.lineWidth=1.2;cx.beginPath();hz2.forEach(function(p,ii){if(ii)cx.lineTo(p[0],p[1]);else cx.moveTo(p[0],p[1]);});cx.stroke();}
  }
  cx.font="700 13px -apple-system,system-ui,sans-serif";cx.textAlign="center";
  [["N",0],["NE",45],["E",90],["SE",135],["S",180],["SW",225],["W",270],["NW",315]].forEach(function(c){var q=P(lvVec(c[1]*RAD,0));if(!q||q[0]<16||q[0]>W-16)return;
    cx.fillStyle=(c[0].length===1?"rgba(255,255,255,":"rgba(255,255,255,")+((c[0].length===1?1:.6)*la*atm).toFixed(3)+")";cx.fillText(c[0],q[0],Math.min(H-170,q[1]+(sky?16:-12)));});
  /* shooting stars */
  if(sky&&dark>.5&&atm>.95&&!SK.card){
    if(!SK.metT)SK.metT=t+3+Math.random()*3;
    if(t>SK.metT){var da=Math.PI*(.12+Math.random()*.2);SK.met.push({x:W*(.15+Math.random()*.7),y:H*(.14+Math.random()*.4),a:Math.random()<.5?da:Math.PI-da,t0:t,l:90+Math.random()*120,d:.55+Math.random()*.4});SK.metT=t+6+Math.random()*9;}
  }
  SK.met=SK.met.filter(function(m){return t-m.t0<m.d;});
  SK.met.forEach(function(m){var u=(t-m.t0)/m.d,hx=m.x+Math.cos(m.a)*m.l*u*2.2,hy=m.y+Math.sin(m.a)*m.l*u*2.2,tl=m.l*Math.min(1,u*3)*(1-u*.4),tx=hx-Math.cos(m.a)*tl,ty=hy-Math.sin(m.a)*tl,al=Math.sin(Math.min(1,u)*Math.PI);
    var g=cx.createLinearGradient(tx,ty,hx,hy);g.addColorStop(0,"rgba(255,255,255,0)");g.addColorStop(1,"rgba(255,255,255,"+(.9*al).toFixed(3)+")");cx.strokeStyle=g;cx.lineWidth=1.7;cx.lineCap="round";cx.beginPath();cx.moveTo(tx,ty);cx.lineTo(hx,hy);cx.stroke();
    cx.fillStyle="rgba(255,255,255,"+al.toFixed(3)+")";cx.beginPath();cx.arc(hx,hy,1.3,0,6.2832);cx.fill();});
  /* close-up of the tapped object */
  if(cuObj&&cuObj.type!=="moon"){
    var T=skCuT(W,H),o=cuObj,q0=P(o.v)||[hw,hh],px0=q0[0]+(T.x-q0[0])*ew,py0=q0[1]+(T.y-q0[1])*ew,sc;
    var big=SK.cu&&SK.cu[cuId],spr2=big||skPic(o,96,vb);
    if(spr2){var ruF=o.type==="pl"?SKP[o.id].ru:o.type==="sun"?.3:o.type==="st"?.1:.5,Rn=o.type==="pl"?Math.max(5,Math.min(9,5.6-SK.pl[o.id].mag*.6)):o.type==="sun"?16:o.type==="dso"?Math.max(14,o.d.sz*.5*RAD*f):10,
      Rt=T.R*(o.id==="sat"?.46:o.type==="dso"?1.15:o.type==="st"?.3:1),Rc=Rn+(Rt-Rn)*ew*ew*(3-2*ew),sz2=Rc/ruF*2;
      cx.globalAlpha=1;if(o.type==="dso"||o.type==="st")cx.globalCompositeOperation="lighter";
      cx.drawImage(spr2,px0-sz2/2,py0-sz2/2,sz2,sz2);cx.globalCompositeOperation="source-over";}
  }
  /* soft vignette; stronger while a card is open */
  if(sky){var vg=cx.createRadialGradient(hw,hh,Math.min(W,H)*.35,hw,hh,Math.max(W,H)*.75);vg.addColorStop(0,"rgba(0,0,0,0)");vg.addColorStop(1,"rgba(0,0,0,"+(.3+.3*ew).toFixed(2)+")");cx.fillStyle=vg;cx.fillRect(0,0,W,H);}
  SK.hits=hits;
}
function skHourLabel(t){var p=tzParts(CITIES[fd.city].tz,t);return (p.hour%12||12)+(p.hour>=12?"p":"a");}
/* ---- objects, rise and set, and the Moon's meetings ---- */
var SKB={ // short stories; stars with their own line are listed below
  sun:"Our star: a ball of hydrogen and helium about 1.39 million km wide, wide enough to hold 109 Earths side by side. Never look at it directly.",
  moon:"Earth's only natural satellite, about 3,474 km wide. It circles us every 27.3 days, but its phases repeat every 29.5, because Earth is also moving around the Sun.",
  mer:"The smallest planet and the closest to the Sun, so it only ever shows low in twilight. One Mercury day, from sunrise to sunrise, lasts about 176 Earth days.",
  ven:"The brightest planet. Thick clouds of carbon dioxide trap heat, so its surface is hotter than Mercury's, around 465 °C. Through binoculars it shows phases like the Moon.",
  mar:"Rust-red from iron oxide dust. It has Olympus Mons, the tallest volcano known in the solar system, about 22 km high.",
  jup:"The largest planet, with more than twice the mass of all the others together. Its Great Red Spot is a storm wider than Earth. Binoculars show its four big moons as tiny dots in a line.",
  sat:"Its rings span about 280,000 km but are mostly only tens of metres thick. Saturn is the least dense planet; it would float in a big enough bathtub."
};
var SKS={Sirius:"The brightest star in the night sky, only 8.6 light years away. It is a pair: a bright star and a faint white dwarf.",Canopus:"The second brightest star, a bright giant roughly 310 light years away. Spacecraft use it to find their way.",Arcturus:"An orange giant about 37 light years away, and the brightest star of the northern spring and summer sky.",Vega:"About 25 light years away, and the first star other than the Sun ever to be photographed, in 1850.",Capella:"Really four stars in two pairs, about 43 light years away.",Rigel:"A blue supergiant about 860 light years away, over 100,000 times as luminous as the Sun.",Procyon:"Only 11.5 light years away, and it has a white dwarf companion.",Betelgeuse:"A red supergiant about 550 light years away. It is so large that, in place of the Sun, it would reach past Mars.",Altair:"17 light years away. It spins once in about 9 hours, which flattens it visibly.",Aldebaran:"An orange giant about 65 light years away, the eye of Taurus. It only lies in front of the Hyades cluster; it is not part of it.",Spica:"A close pair of blue stars about 250 light years away, circling each other every four days.",Antares:"A red supergiant roughly 550 light years away. Its name means rival of Mars.",Pollux:"An orange giant 34 light years away, with a confirmed planet.",Fomalhaut:"25 light years away and surrounded by a wide disc of dust.",Deneb:"One of the most distant bright stars, more than 2,000 light years away and tens of thousands of times as luminous as the Sun.",Regulus:"About 79 light years away. It lies almost on the ecliptic, so the Moon and planets pass close to it.",Polaris:"The North Star, about 430 light years away. It sits within 1° of the north celestial pole, so it hardly moves while everything else turns.",Castor:"A system of six stars about 51 light years away.",Bellatrix:"A blue-white star about 250 light years away, marking Orion's shoulder.",Alnilam:"The middle star of Orion's belt, roughly 2,000 light years away.",Dubhe:"One of the Big Dipper's pointer stars. With Merak it points the way to Polaris.",Mizar:"The first double star found with a telescope, in 1617. Its neighbour Alcor is visible by eye in a dark sky."};
function skObj(id){
  if(id==="sun")return {id:id,name:"Sun",kind:"Star",type:"sun",v:SK.sunV,eq:function(j){return sunEq(j);}};
  if(id==="moon")return {id:id,name:"Moon",kind:"Natural satellite",type:"moon",v:SK.moonV,eq:function(j){return moonEq(j);}};
  if(PLN[id])return {id:id,name:PLN[id].n,kind:"Planet",type:"pl",v:SK.pl[id].v,mag:SK.pl[id].mag,eq:function(j){return plEq(id,j);}};
  var dm=/^dso(\d+)$/.exec(id);if(dm){var dd=SK.dso&&SK.dso[+dm[1]];if(!dd)return null;return {id:id,name:dd.d.n,kind:dd.d.sn+" · "+SKT[dd.d.t],type:"dso",v:dd.v,mag:dd.d.mag,d:dd.d,eq:function(){return {ra:dd.ra,dec:dd.dec};}};}
  var s=SK.stars[+id.slice(2)];if(!s)return null;
  return {id:id,name:s.name||"Star",kind:"Star",type:"st",v:s.v,mag:s.mag,s:s,eq:function(){return {ra:s.ra,dec:s.dec};}};
}
function skAlt(o,jd,c){
  var e=o.eq(jd),h=horizon(e,jd,c.lat,c.lon).alt;if(o.id==="moon")h-=Math.asin(6378.14/e.dist)*Math.cos(h);return h;
}
function skRiseSet(o,tv,c){
  var th=(o.id==="sun"||o.id==="moon"?-0.83:-0.6)*RAD,a0=skAlt(o,jdOf(tv),c),r=null,s=null,t,a1;
  for(t=tv+600000;t<=tv+30*3600000&&!(r&&s);t+=600000){a1=skAlt(o,jdOf(t),c);
    if(!r&&a0<th&&a1>=th)r=t-600000+600000*(th-a0)/(a1-a0);if(!s&&a0>=th&&a1<th)s=t-600000+600000*(a0-th)/(a0-a1);a0=a1;}
  return {rise:r,set:s};
}
function skSep(a,b){return Math.acos(clamp(a[0]*b[0]+a[1]*b[1]+a[2]*b[2],-1,1))/RAD;}
/* the Moon's close meetings: local minima of its separation from each object, scanning hour by hour */
function skMeet(ids,days,max,t0){
  var out=[],objs=ids.map(skObj).filter(Boolean),prev={},H=3600000,n=days*24,k,t,mj,me,mv;
  var last={};objs.forEach(function(o){last[o.id]=[1e9,1e9];});
  for(k=0;k<=n+1;k++){t=t0+k*H;var jd=jdOf(t);me=moonEq(jd);mv=eqVec(me.ra,me.dec);
    objs.forEach(function(o){var e=o.eq(jd),ev=eqVec(e.ra,e.dec),sp=skSep(mv,ev),L=last[o.id];
      if(k>1&&L[1]<L[0]&&L[1]<=sp&&L[1]<max){var a=L[0],b=L[1],c3=sp,den=a-2*b+c3,off=den?0.5*(a-c3)/den:0,mn=b-0.25*(a-c3)*off;
        var tm=t-H+off*H;out.push({id:o.id,name:o.name,t:tm,sep:Math.max(0,mn),north:me.dec>e.dec});}
      L[0]=L[1];L[1]=sp;});}
  out.sort(function(a,b){return a.t-b.t;});return out;
}
function skBrightIds(){
  var ids=PLK.slice();
  ["Aldebaran","Regulus","Spica","Antares","Pollux"].forEach(function(nm){SK.stars.forEach(function(s,i){if(s.name===nm)ids.push("st"+i);});});
  ids.push("dso2","dso4");
  return ids;
}
function skDate(t){var p=tzParts(CITIES[fd.city].tz,t),d=new Date(Date.UTC(p.year,p.month-1,p.day));return DOW[d.getUTCDay()].slice(0,3)+" "+MON[p.month-1].slice(0,3)+" "+p.day;}
function skMeetText(m){return skDate(m.t)+", "+fdTime(m.t)+": "+(m.sep<0.5?"almost touching":m.sep.toFixed(1)+"° "+(m.north?"north":"south")+" of");}
function skEnc(){
  var now=Date.now();if(SK.encT&&now-SK.encT<1800000)return SK.enc;
  SK.encT=now;SK.enc=skMeet(skBrightIds(),14,7,now).filter(function(m){return m.t>now-3600000;}).slice(0,8);return SK.enc;
}
/* ---- little pictures for the cards ---- */
function skArt(o){
  if(o.type!=="moon"){var pic=skPic(o,128,SK.vb);if(pic)return '<img alt="" width="72" height="72" src="'+pic.toDataURL("image/png")+'">';}
  var S=96,svg='<svg width="'+S+'" height="'+S+'" viewBox="0 0 96 96" aria-hidden="true">';
  if(o.type==="moon"){return moonSvg(S,moonOf.apply(null,(function(){var p=tzParts(CITIES[fd.city].tz,SK.jd?(SK.jd-2440587.5)*86400000:Date.now());return [p.year,p.month-1,p.day];})()).p);}
  if(o.type==="sun")return svg+'<defs><radialGradient id="ga"><stop offset=".35" stop-color="#fff4c2"/><stop offset=".6" stop-color="#ffd25e"/><stop offset="1" stop-color="#ffb02e" stop-opacity="0"/></radialGradient></defs><circle cx="48" cy="48" r="46" fill="url(#ga)"/><circle cx="48" cy="48" r="26" fill="#ffe08a"/></svg>';
  if(o.type==="st"){var col=skStarCol(o.s.bv);return svg+'<defs><radialGradient id="gb"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="'+col+'"/><stop offset="1" stop-color="'+col+'" stop-opacity="0"/></radialGradient></defs><circle cx="48" cy="48" r="44" fill="url(#gb)"/><path d="M48 6v84M6 48h84" stroke="'+col+'" stroke-opacity=".55" stroke-width="1.5"/></svg>';}
  var id=o.id,c=PLN[id].col,b="";
  if(id==="jup")b='<clipPath id="gc"><circle cx="48" cy="48" r="30"/></clipPath><circle cx="48" cy="48" r="30" fill="#e6cfa8"/><g clip-path="url(#gc)"><rect x="10" y="30" width="80" height="6" fill="#b98c5f"/><rect x="10" y="42" width="80" height="8" fill="#c9a074"/><rect x="10" y="56" width="80" height="6" fill="#a9774f"/><ellipse cx="60" cy="58" rx="6" ry="3.5" fill="#c8553d"/></g>';
  else if(id==="sat")b='<ellipse cx="48" cy="50" rx="44" ry="11" fill="none" stroke="#cdb98a" stroke-width="5" transform="rotate(-18 48 50)"/><circle cx="48" cy="48" r="22" fill="#e9d6a0"/><ellipse cx="48" cy="50" rx="44" ry="11" fill="none" stroke="#cdb98a" stroke-width="5" transform="rotate(-18 48 50)" clip-path="inset(50% 0 0 0)"/>';
  else if(id==="mar")b='<circle cx="48" cy="48" r="26" fill="#d6704a"/><circle cx="48" cy="26" r="8" fill="#f1e6dd" opacity=".8"/><circle cx="40" cy="52" r="7" fill="#a94f33" opacity=".6"/>';
  else if(id==="ven")b='<circle cx="48" cy="48" r="28" fill="#f3e6b8"/><path d="M20 44c14 6 42 6 56 0M22 58c14 5 38 5 52 0" stroke="#e0c98a" stroke-width="4" fill="none"/>';
  else b='<circle cx="48" cy="48" r="20" fill="#a9a29b"/><circle cx="40" cy="42" r="4" fill="#8a847e"/><circle cx="55" cy="54" r="5" fill="#8a847e"/><circle cx="50" cy="38" r="2.6" fill="#8a847e"/>';
  return svg+b+'</svg>';
}
/* ---- the big picture: a spinnable 3D body, plus a live photo from Wikipedia ---- */
var SKW={},SKWT={mer:"Mercury (planet)",ven:"Venus",mar:"Mars",jup:"Jupiter",sat:"Saturn",sun:"Sun",moon:"Moon"};
function skWiki(o){
  if(SKW[o.id])return SKW[o.id];
  var n=o.type==="dso"?o.d.n:o.name,ts=SKWT[o.id]?[SKWT[o.id]]:o.type==="st"?[n,n+" (star)"]:[n],i=0;
  var p=new Promise(function(res){
    function next(){
      if(i>=ts.length)return res(null);
      var t=ts[i++];
      try{fetch("https://en.wikipedia.org/api/rest_v1/page/summary/"+encodeURIComponent(t.replace(/ /g,"_"))).then(function(r){return r.ok?r.json():null;}).then(function(j){
        if(!j||j.type==="disambiguation"||!j.thumbnail)return next();
        var oi=j.originalimage,src=j.thumbnail.source,big=src;
        if(oi&&oi.width<=960)big=oi.source;else if(/\/\d+px-/.test(src))big=src.replace(/\/\d+px-/,"/960px-");
        res({img:big,small:src,page:(j.content_urls&&j.content_urls.desktop&&j.content_urls.desktop.page)||"https://en.wikipedia.org/wiki/"+encodeURIComponent(t.replace(/ /g,"_")),title:j.title,desc:j.description||""});
      }).catch(next);}catch(e){res(null);}
    }
    next();
  });
  SKW[o.id]=p;p.then(function(r){if(!r)delete SKW[o.id];});return p;
}
/* an equirectangular colour map, made once per object */
function skSpinTex(o){
  SK.tx=SK.tx||{};if(SK.tx[o.id])return SK.tx[o.id];
  var W=400,H=200,d=new Uint8ClampedArray(W*H*3),x,y,k=0,id=o.id,col=o.type==="st"?(o.s.bv>1.3?[255,150,92]:skRGB(skStarCol(o.s.bv))):null,sc=o.type==="st"&&o.s.bv>1?2.2:5.5;
  for(y=0;y<H;y++){var lat=Math.PI*(.5-(y+.5)/H),sl=Math.sin(lat),cl=Math.cos(lat);
    for(x=0;x<W;x++,k+=3){var lon=(x+.5)/W*6.2832,X3=cl*Math.cos(lon),Z3=cl*Math.sin(lon),c,n;
      if(o.type==="pl")c=skBodyCol(id,X3,sl,Z3,sl,lon);
      else if(o.type==="sun"){n=skFbm(X3*7,sl*7,Z3*7,4);var sp=skSm(.6,.68,skFbm(X3*2.6+4,sl*2.6,Z3*2.6,3))*(1-skSm(.3,.55,Math.abs(lat))),kk=.8+.55*(n-.35)+.1;kk*=1-.72*sp;c=[255*kk,(208+34*n)*kk,(112+66*n)*kk];}
      else{n=skFbm(X3*sc,sl*sc,Z3*sc,4);var k2=.6+.9*(n-.2);c=[(col[0]*.85+255*.15)*k2,(col[1]*.85+255*.15)*k2,(col[2]*.85+255*.15)*k2];}
      d[k]=clamp(c[0],0,255);d[k+1]=clamp(c[1],0,255);d[k+2]=clamp(c[2],0,255);}}
  return SK.tx[o.id]={d:d,W:W,H:H};
}
var SKPV=null;
function skPicClose(){var e=$("lvPic");if(!e)return;if(SKPV){cancelAnimationFrame(SKPV.raf);SKPV=null;}e.hidden=true;e.innerHTML="";}
function skPicOpen(o){
  var e=$("lvPic");if(!e)return;skPicClose();
  var body=o.type==="pl"||o.type==="sun"||o.type==="st"||o.type==="moon",views=body?["3D","Photo"]:["Photo","Drawn"],cur=views[0];
  e.innerHTML='<div class="lvp-top"><button type="button" id="lvpX" aria-label="Close picture">&times;</button><div class="lvp-tabs" role="tablist">'+views.map(function(v){return '<button type="button" role="tab" data-v="'+v+'">'+v+'</button>';}).join("")+'</div></div>'+
    '<div class="lvp-stage"><canvas id="lvpC" hidden></canvas><img id="lvpI" alt="" hidden><p id="lvpM" class="lvp-msg"></p></div>'+
    '<div class="lvp-cap"><b>'+esc(o.name)+'</b><span id="lvpS"></span></div>';
  e.hidden=false;
  var cv=$("lvpC"),im=$("lvpI"),msg=$("lvpM"),cap=$("lvpS"),V=SKPV={raf:0,spin:0,vel:.45,drag:null,view:"",o:o,stop:false};
  var S=340,ctx=cv.getContext("2d"),idata=null,moonPix=null,fN=0,fT=0;
  var phaseP=0;if(o.type==="moon"){var p=tzParts(CITIES[fd.city].tz,SK.jd?(SK.jd-2440587.5)*86400000:Date.now());phaseP=moonOf(p.year,p.month-1,p.day).p;}
  function hint(t){cap.textContent=t;}
  function drawSphere(){
    var tex=skSpinTex(o),TW=tex.W,TH=tex.H,td=tex.d,em=o.type==="sun"||o.type==="st",sat=o.id==="sat",R=S*(sat?.2:em?.33:.42),h=S/2,tl=sat?.5:.42,ct=Math.cos(tl),st=Math.sin(tl),
      Lx=-.5,Ly=.32,Lz=.8,ln=Math.sqrt(Lx*Lx+Ly*Ly+Lz*Lz);Lx/=ln;Ly/=ln;Lz/=ln;
    if(!idata)idata=ctx.createImageData(S,S);var d=idata.data,px,py,q=0,spin=V.spin;
    for(py=0;py<S;py++)for(px=0;px<S;px++,q+=4){
      var x=(px+.5-h)/R,y=-(py+.5-h)/R,r2=x*x+y*y;if(r2>1.04){d[q+3]=0;continue;}
      var cov=Math.min(1,(1-Math.sqrt(r2))*R+.5);if(cov<=0){d[q+3]=0;continue;}
      var z=Math.sqrt(Math.max(0,1-r2)),sl=clamp(y*ct+z*st,-1,1),zb=z*ct-y*st,lon=Math.atan2(x,zb)+spin,u=(((lon/6.2832)%1)+1)%1*TW,v=clamp((.5-Math.asin(sl)/Math.PI)*TH-.5,0,TH-1.001),
        iu=Math.floor(u-.5),fu=u-.5-iu,iv=Math.floor(v),fv=v-iv,a=((iu+TW)%TW),b=(a+1)%TW,i00=(iv*TW+a)*3,i10=(iv*TW+b)*3,i01=((iv+1)*TW+a)*3,i11=((iv+1)*TW+b)*3,w0=(1-fu)*(1-fv),w1=fu*(1-fv),w2=(1-fu)*fv,w3=fu*fv,k;
      if(em)k=.5+.5*Math.pow(z,.5);else{var nl=x*Lx+y*Ly+z*Lz;k=(.05+.95*skSm(-.06,.42,nl))*(.62+.38*Math.pow(z,.4));}
      d[q]=clamp((td[i00]*w0+td[i10]*w1+td[i01]*w2+td[i11]*w3)*k,0,255);d[q+1]=clamp((td[i00+1]*w0+td[i10+1]*w1+td[i01+1]*w2+td[i11+1]*w3)*k,0,255);d[q+2]=clamp((td[i00+2]*w0+td[i10+2]*w1+td[i01+2]*w2+td[i11+2]*w3)*k,0,255);d[q+3]=cov*255;
    }
    ctx.clearRect(0,0,S,S);
    if(em){var c2=o.type==="sun"?[255,190,90]:skRGB(skStarCol(o.s.bv)),g=ctx.createRadialGradient(h,h,R*.9,h,h,h);g.addColorStop(0,skCss(c2,.5));g.addColorStop(.3,skCss(c2,.14));g.addColorStop(1,skCss(c2,0));ctx.fillStyle=g;ctx.fillRect(0,0,S,S);}
    var tmp=V.tmp||(V.tmp=skMk(S,S));tmp.getContext("2d").putImageData(idata,0,0);
    if(sat){var sB=Math.sin(tl),bands=[[1.24,1.52,[118,104,86],.4],[1.52,1.95,[226,206,162],.95],[2.03,2.27,[204,184,146],.82]],ring=function(a0,a1){ctx.save();ctx.translate(h,h);ctx.rotate(-.18);bands.forEach(function(bd){ctx.fillStyle=skCss(bd[2],bd[3]);ctx.beginPath();ctx.ellipse(0,0,bd[1]*R,bd[1]*R*sB,0,a0,a1,false);ctx.ellipse(0,0,bd[0]*R,bd[0]*R*sB,0,a1,a0,true);ctx.closePath();ctx.fill();});ctx.restore();};
      ring(Math.PI,6.2832);ctx.drawImage(tmp,0,0);ring(0,Math.PI);}
    else ctx.drawImage(tmp,0,0);
  }
  function drawMoon(){
    var el=phaseP*6.2832,Lx=Math.sin(el),Lz=-Math.cos(el),Ly=0,h=S/2,R=S*.44,im2=ctx.createImageData(S,S),d=im2.data,px,py,q=0,mp=moonPix;
    for(py=0;py<S;py++)for(px=0;px<S;px++,q+=4){
      var x=(px+.5-h)/R,y=-(py+.5-h)/R,r2=x*x+y*y;if(r2>1.03)continue;var cov=Math.min(1,(1-Math.sqrt(r2))*R+.5);if(cov<=0)continue;
      var z=Math.sqrt(Math.max(0,1-r2)),nl=x*Lx+y*Ly+z*Lz,k=.035+.965*skSm(-.04,.3,nl),tu=clamp(Math.round((.5+x*.485)*255),0,255),tv=clamp(Math.round((.5-y*.485)*255),0,255),ti=(tv*256+tu)*4;
      d[q]=clamp(mp[ti]*k*1.1,0,255);d[q+1]=clamp(mp[ti+1]*k*1.1,0,255);d[q+2]=clamp(mp[ti+2]*k*1.1,0,255);d[q+3]=cov*255;}
    ctx.clearRect(0,0,S,S);ctx.putImageData(im2,0,0);
  }
  function loop(t){
    if(SKPV!==V||V.view!=="3D")return;
    var dt=V.t0?Math.min(.05,(t-V.t0)/1000):0;V.t0=t;
    if(dt>0){fT+=dt;if(++fN>=24){var ms=fT/fN*1000,S2=ms>30&&S>240?Math.round(S*.84):ms<15&&S<440?Math.round(S*1.12):S;fN=0;fT=0;if(S2!==S){S=S2;cv.width=cv.height=S;idata=null;V.tmp=null;}}}
    if(!V.drag){V.spin+=V.vel*dt;V.vel+=(.45-V.vel)*Math.min(1,dt*1.5);}
    if(o.type!=="moon")drawSphere();
    V.raf=requestAnimationFrame(loop);
  }
  function show(v){
    V.view=v;cancelAnimationFrame(V.raf);V.t0=0;
    e.querySelectorAll(".lvp-tabs button").forEach(function(b){b.setAttribute("aria-selected",String(b.dataset.v===v));});
    cv.hidden=im.hidden=true;msg.textContent="";
    if(v==="3D"){cv.width=cv.height=S;cv.hidden=false;
      if(o.type==="moon"){hint("Lit as the Moon is right now");
        if(moonPix){drawMoon();}else{var mi=new Image();mi.onload=function(){try{var c3=skMk(256,256),x3=c3.getContext("2d");x3.drawImage(mi,0,0,256,256);moonPix=x3.getImageData(0,0,256,256).data;if(SKPV===V&&V.view==="3D")drawMoon();}catch(er){msg.textContent="Could not draw the 3D Moon here.";}};mi.src=window.GLASS_MOON||"../../moon.jpg";}
      }else{hint("Drag to spin · drawn from the object's known look");V.raf=requestAnimationFrame(loop);}
    }else if(v==="Drawn"){cv.width=cv.height=384;cv.hidden=false;var sp=skPic(o,384,SK.vb),c4=cv.getContext("2d");c4.fillStyle="#000";c4.fillRect(0,0,384,384);if(sp)c4.drawImage(sp,0,0);hint("An impression drawn in the app, not a photograph");}
    else{msg.textContent="Loading photo…";hint("");
      skWiki(o).then(function(w){if(SKPV!==V||V.view!=="Photo")return;
        if(!w){msg.textContent="No photo available right now. Check your connection.";hint("");return;}
        var tried=0;im.onerror=function(){if(!tried++&&w.small&&im.src!==w.small){im.src=w.small;}else{msg.textContent="The photo did not load.";im.hidden=true;}};
        im.onload=function(){msg.textContent="";im.hidden=false;};
        im.alt=w.title;im.src=w.img;
        cap.innerHTML=esc(w.desc?w.desc+" · ":"")+'Photo via <a href="'+esc(w.page)+'" target="_blank" rel="noopener">Wikipedia</a> (see page for credit)';
      });}
  }
  e.querySelectorAll(".lvp-tabs button").forEach(function(b){b.onclick=function(){show(b.dataset.v);};});
  $("lvpX").onclick=skPicClose;
  cv.addEventListener("pointerdown",function(ev){V.drag={x:ev.clientX,t:ev.timeStamp,vx:0};try{cv.setPointerCapture(ev.pointerId);}catch(x){}});
  cv.addEventListener("pointermove",function(ev){if(!V.drag)return;var dx=ev.clientX-V.drag.x;V.drag.x=ev.clientX;V.spin-=dx*.012;V.drag.vx=-dx*.012/Math.max(.008,(ev.timeStamp-V.drag.t)/1000);V.drag.t=ev.timeStamp;});
  var up=function(){if(V.drag){V.vel=clamp(V.drag.vx,-6,6);V.drag=null;}};
  cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up);
  show(cur);
}
/* ---- the card ---- */
function skCon(ab){var n=ab;SK.cons.forEach(function(c){if(c.ab===ab)n=c.name;});return n;}
function skCardLive(){
  var o=skObj(SK.card);if(!o||!$("lvcNow"))return;
  var a=skAA(o.v),R=180/Math.PI,up=a.alt>0;
  $("lvcNow").textContent=(up?Math.round(a.alt*R)+"° up, toward "+BN[bi(a.az)]:"Below the horizon, "+Math.round(-a.alt*R)+"° down toward "+BN[bi(a.az)])+(SK.rs&&SK.rs.id===o.id?(SK.rs.rise?" · rises "+fdTime(SK.rs.rise):"")+(SK.rs.set?" · sets "+fdTime(SK.rs.set):""):"");
}
function skOpen(id){
  if(id==="road")return skRoadCard();
  var o=skObj(id);if(!o)return;var c=CITIES[fd.city],now=Date.now()+SK.tOff,fx=[],html="",ss=o.type==="st"?o.s:null,a=skAA(o.v),sk=lv.sky;
  SK.card=id;SK.rs=skRiseSet(o,now,c);SK.rs.id=id;
  var kind=o.kind,sub="";
  if(o.type==="pl"){var p=SK.pl[id];sub="Magnitude "+(p.mag<0?"−"+Math.abs(p.mag).toFixed(1):p.mag.toFixed(1));
    var ang=2*Math.atan(PLN[id].R/(p.dist*149597870.7))/RAD*3600;
    fx=[["Distance",p.dist.toFixed(2)+" AU · light takes "+(p.dist*8.317).toFixed(p.dist>3?0:1)+" min"],["Looks "+ang.toFixed(ang<10?1:0)+"″ wide","about "+Math.round(ang/1860*100)+"% the width of the Moon"],["Lit by the Sun",Math.round(p.lit*100)+"% as seen from Earth"],["From the Sun",p.elong.toFixed(0)+"° away in the sky"]];}
  else if(o.type==="moon"){var tp=tzParts(c.tz,now);sub=moonOf(tp.year,tp.month-1,tp.day).name+" · "+Math.round(sk.ill*100)+"% lit";
    fx=[["Distance",Math.round(sk.dist).toLocaleString("en-US")+" km"],["Light takes",(sk.dist/299792.458).toFixed(2)+" seconds to reach us"]];}
  else if(o.type==="sun"){sub=(sk.sunAlt>0?"Up now":"Below the horizon")+" · "+Math.round(sk.sunAlt/RAD)+"°";fx=[["Distance","about 1 AU · light takes 8.3 min"],["Surface","about 5,500 °C"]];}
  else if(o.type==="dso"){var dd2=o.d;sub="Magnitude "+dd2.mag+" · "+dd2.dist;fx=[["Distance",dd2.dist],["Looks",(dd2.sz>=1?dd2.sz+"°":Math.round(dd2.sz*60)+"′")+" wide (the Moon is 0.5°)"],["Kind",SKT[dd2.t]]];}
  else{sub="Magnitude "+(ss.mag<0?"−"+Math.abs(ss.mag).toFixed(1):ss.mag.toFixed(1))+" · "+skStarWord(ss.bv);fx=[["Constellation",skCon(ss.con)],["Colour",skStarWord(ss.bv)+" (hotter stars are bluer)"]];}
  var blurb=SKB[id]||(o.d&&o.d.b)||(ss&&SKS[ss.name])||(ss?(ss.name||"This star")+" shines at magnitude "+ss.mag.toFixed(1)+". Brighter stars have lower numbers: Sirius is about −1.5, and the faintest stars you can see in a dark sky are near 6.":"");
  var meet="";
  if(id!=="moon"&&id!=="sun"){var m=skMeet([id],35,12,Date.now()).filter(function(x){return x.t>Date.now()-3600000;}).slice(0,3);
    meet=m.length?'<div class="lvc-m"><b>The Moon meets '+esc(o.name)+'</b><ul>'+m.map(function(x){return "<li>"+esc(skMeetText(x)+" "+o.name)+"</li>";}).join("")+"</ul></div>":'<div class="lvc-m"><b>The Moon meets '+esc(o.name)+'</b><ul><li>No close pass in the next 5 weeks.</li></ul></div>';}
  else if(id==="moon"){var e2=skEnc();meet='<div class="lvc-m"><b>Next on the Moon\'s road</b><ul>'+(e2.length?e2.slice(0,4).map(function(x){return '<li><button type="button" data-o="'+x.id+'">'+esc(skMeetText(x)+" "+x.name)+'</button></li>';}).join(""):"<li>Nothing close in the next two weeks.</li>")+"</ul></div>";}
  html='<div class="lvc-hd"><button type="button" class="lvc-art" id="lvcArt" aria-label="Open a larger picture of '+esc(o.name)+'">'+skArt(o)+'<i>&#10530;</i></button><div class="lvc-t"><h2>'+esc(o.name)+'</h2><p>'+esc(kind)+(sub?" · "+esc(sub):"")+'</p></div><button id="lvcX" type="button" aria-label="Close">&times;</button></div>'+
  '<p id="lvcNow" class="lvc-now"></p><p class="lvc-bl">'+esc(blurb)+'</p><ul class="lvc-f">'+fx.map(function(f){return "<li><span>"+esc(f[0])+"</span><b>"+esc(f[1])+"</b></li>";}).join("")+"</ul>"+meet;
  skShowCard(html);
  var ab=$("lvcArt");if(ab)ab.onclick=function(){skPicOpen(o);};
  skWiki(o).then(function(w){var im=ab&&ab.querySelector("img");if(w&&im&&SK.card===id&&o.type!=="st"){im.src=w.small;}});
  setTimeout(function(){if(SK.card===id)skCuBuild(id);},60);
  if(lv.mode==="sky"){var q=skAA(o.v);SK.insAz=q.az;SK.insAlt=q.alt;SK.wT=1;}
  skCardLive();
}
function skCuBuild(id){var o=skObj(id);if(!o||o.type==="moon"||!SK.vb)return;try{SK.cu[id]=skPic(o,o.type==="pl"?(id==="sat"?512:400):o.type==="st"?512:384,SK.vb);}catch(e){}}
function skRoadCard(){
  SK.card="road";var e=skEnc();
  skShowCard('<div class="lvc-hd"><div class="lvc-t"><h2>The Moon\'s road</h2><p>Close meetings in the next two weeks</p></div><button id="lvcX" type="button" aria-label="Close">&times;</button></div><p class="lvc-bl">The Moon moves about its own width every hour. Each night it sits roughly 13° east of where it was the night before, so it passes close to the bright planets and stars along its path. Tap one to look at it.</p><div class="lvc-m"><ul>'+(e.length?e.map(function(x){return '<li><button type="button" data-o="'+x.id+'">'+esc(skMeetText(x)+" "+x.name)+'</button></li>';}).join(""):"<li>Nothing close in the next two weeks.</li>")+"</ul></div>");
  SK.wT=0;
}
function skShowCard(html){var c=$("lvCard");c.innerHTML=html;c.hidden=false;$("live").classList.add("card");try{$("lvcX").focus({preventScroll:true});}catch(x){}}
function skClose(){skPicClose();SK.card=null;SK.rs=null;SK.wT=0;var c=$("lvCard");c.hidden=true;c.innerHTML="";$("live").classList.remove("card");}
function skTap(x,y){
  var best=null,bd=1e9;SK.hits.forEach(function(h){var d=Math.hypot(h.x-x,h.y-y);if(d<=h.r+10){var s=d+h.p*12;if(s<bd){bd=s;best=h;}}});
  if(best)skOpen(best.id);else if(SK.card)skClose();
}
/* ---- view, mode and time ---- */
function lvSetMode(m){
  lv.mode=m;var cam=m==="cam";
  $("lvCam").textContent=cam?"Sky":"Camera";$("lvCam").setAttribute("aria-label",cam?"Switch to the sky view":"Switch to the camera view");
  $("lvSky").hidden=!cam;
  if(cam)lvCamera(true);else lvCamera(false);
  if(cam&&SK.card&&SK.wT)SK.wT=0;
}
function lvScrub(h){
  SK.tOff=h*3600000;lv.tOff=SK.tOff;lv.dirty=true;
  var lab=$("lvTL");
  if(!h)lab.textContent="Now";
  else{var t=Date.now()+SK.tOff;lab.textContent=(h<24?"+"+h+" h":"+"+Math.floor(h/24)+" d"+(h%24?" "+(h%24)+" h":""))+" · "+skDate(t)+" "+fdTime(t);}
  $("lvTNow").hidden=!h;
}
/* ---------- live view: camera plus compass, with an on-screen marker where the moon is ---------- */
var lv={on:false,stream:null,cols:null,raw:null,off:null,abs:false,last:0,sky:null,skyT:0,gl:null,hit:false,raf:0,cam:true,t0:0,decl:0,cal:0,aim:false,fr:null,mode:"sky",tOff:0,dirty:false,pan:null};
function lvVec(az,alt){return [Math.sin(az)*Math.cos(alt),Math.cos(az)*Math.cos(alt),Math.sin(alt)];}
function lvDot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function lvOri(e){
  if(e.alpha==null||e.beta==null)return;
  var isAbs=e.type==="deviceorientationabsolute"||e.absolute===true;
  if(lv.abs&&!isAbs)return; if(isAbs)lv.abs=true;
  var r=Math.PI/180,a=e.alpha*r,b=e.beta*r,g=e.gamma*r,cA=Math.cos(a),sA=Math.sin(a),cB=Math.cos(b),sB=Math.sin(b),cG=Math.cos(g),sG=Math.sin(g);
  var X=[cA*cG-sA*sB*sG,cG*sA+cA*sB*sG,-cB*sG],Y=[-cB*sA,cA*cB,sB],Z=[cG*sA*sB+cA*sG,sA*sG-cA*cG*sB,cB*cG];
  if(!lv.cols)lv.cols=[X,Y,Z];else{var k=.3;lv.cols=lv.cols.map(function(c,i){var n=[X,Y,Z][i],v=[c[0]+(n[0]-c[0])*k,c[1]+(n[1]-c[1])*k,c[2]+(n[2]-c[2])*k],l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];});}
  if(isAbs)lv.off=0;
  else if(e.webkitCompassHeading!=null&&isFinite(e.webkitCompassHeading)){
    /* iPhone: alpha is relative, so line it up with the true compass heading (heading of the back camera, tilt compensated) */
    var F=[-Z[0],-Z[1],-Z[2]],raw=Math.atan2(F[0],F[1]),o=e.webkitCompassHeading*r-raw;
    if(Math.abs(F[2])<.95){if(lv.off==null)lv.off=o;else{var d=Math.atan2(Math.sin(o-lv.off),Math.cos(o-lv.off));lv.off+=d*.15;}}
  }
  lv.last=performance.now();
}
function lvFrame(){
  if(!lv.on)return;lv.raf=requestAnimationFrame(lvFrame);
  var c=CITIES[fd.city],now=Date.now(),W=innerWidth,H=innerHeight,tv=now+lv.tOff,skyM=lv.mode==="sky",nowP=performance.now(),dt=Math.min(.1,Math.max(.001,(nowP-(lv.pt||nowP))/1000));lv.pt=nowP;
  if(!lv.sky||now-lv.skyT>2000||lv.dirty){lv.sky=skyAt(tv,c.lat,c.lon);lv.decl=magDecl(c.lat,c.lon,now);lv.skyT=now;lv.dirty=false;lvMoonPaint();skRefresh(tv,c);}
  var s=lv.sky,up=s.geoAlt>=0.125*RAD,az=s.az,alt=s.alt,mk=$("lvMark"),ar=$("lvArrow"),R=180/Math.PI;
  mk.classList.toggle("down",!up);
  var ang=0;try{ang=(screen.orientation&&screen.orientation.angle)||window.orientation||0;}catch(x){}
  var have=lv.cols&&lv.off!=null&&performance.now()-lv.last<2500;
  var where=up?"Face "+BN[bi(az)]+" ("+Math.round(az*R)+"°) and raise your phone "+Math.round(Math.max(0,alt*R))+"°.":"";
  /* the live view, in the true-north frame: the phone's own turn, or a dragged view when there is no compass */
  var live=null,offT=0;
  if(have){
    offT=lv.off+lv.decl+lv.cal; /* compass is magnetic: add declination to get true north, plus any tap-to-align correction */
    live={X:skRotZ(lv.cols[0],offT),Y:skRotZ(lv.cols[1],offT),F:skRotZ([-lv.cols[2][0],-lv.cols[2][1],-lv.cols[2][2]],offT)};
  }else if(skyM){
    if(!lv.pan)lv.pan={az:az,alt:Math.max(.15,Math.min(1,alt))};
    live=skBasisAA(lv.pan.az,lv.pan.alt);
  }
  if(!live){
    mk.style.transform="translate(-200px,-200px)";ar.hidden=true;$("lvRet").classList.remove("hit");lv.fr=null;lvAlignShow(false);SK.hits=[];SK.cx&&SK.cx.clearRect(0,0,SK.cv.width,SK.cv.height);
    var waited=performance.now()-lv.t0>2500;
    $("lvHead").textContent=waited?"No compass":"Starting compass…";
    $("lvBig").textContent=waited?(lv.denied?"Motion access is off":"No compass on this device"):"Hold your phone up";
    $("lvSub").textContent=waited?(lv.denied?"Allow Motion & Orientation access in your settings, then try again. ":"")+(up?where:"The moon is below the horizon right now."):"Point the camera at the sky.";
    return;
  }
  /* smooth the sensor a little so the view glides */
  if(skyM&&have){SK.sm=SK.sm?skBlend(SK.sm,live,1-Math.exp(-dt*11)):live;live=SK.sm;}else SK.sm=null;
  /* arrival: deep space, then the atmosphere, then your own view */
  var reduce=false;try{reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;}catch(x){}
  if(skyM&&!lv.i0)lv.i0=nowP;
  var u=skyM&&!reduce?clamp((nowP-lv.i0)/3600,0,1):1,ie=1-Math.pow(1-u,3),atm=skSm(.35,.9,u),vbL=live;
  if(u<1){var sb=skBasisAA(az+.9,Math.min(1.2,alt+.55));vbL=skRoll(skBlend(sb,live,ie),.9*(1-ie)*(1-ie));}
  /* blend toward a tapped object, then back */
  SK.w+=(SK.wT-SK.w)*(1-Math.exp(-dt*5));if(Math.abs(SK.wT-SK.w)<.003)SK.w=SK.wT;
  var ew=SK.w*SK.w*(3-2*SK.w),vb=vbL,half=((skyM?36:31)+(u<1?46*(1-ie)*(1-ie):0)+(skyM?SK.spd*3.5:0))*Math.PI/180;
  if(ew>.001)vb=skBlend(vbL,skBasisAA(SK.insAz,SK.insAlt),ew);
  var f=(H/2)/Math.tan(half)*(1+1.2*ew);SK.f=f;SK.vb=vb;
  var lvI=u<.7;if(lvI!==lv.intro){lv.intro=lvI;$("live").classList.toggle("intro",lvI);}
  if(SK.cv){SK.dpr=Math.min(2,window.devicePixelRatio||1);skDraw(vb,f,W,H,skyM,{t:nowP/1000,ew:ew,atm:skyM?atm:1,pb:SK.pvb,pf:SK.pf,gain:1.7+(1-u)*3,dt:dt});}
  if(SK.pvb){var wv=Math.acos(clamp(lvDot(SK.pvb.F,vb.F),-1,1))/dt;SK.spd+=(clamp(wv/2.5,0,1)-SK.spd)*(1-Math.exp(-dt*6));}
  SK.pvb=vb;SK.pf=f;
  var m=lvVec(az,alt),d=lvDot(m,vb.F),x=lvDot(m,vb.X),y=lvDot(m,vb.Y),sx,sy,on=false;
  var fcam=(H/2)/Math.tan(31*Math.PI/180);
  lv.fr=have?{X:lv.cols[0],Y:lv.cols[1],F:[-lv.cols[2][0],-lv.cols[2][1],-lv.cols[2][2]],W:W,H:H,f:fcam,az:az,base:lv.off+lv.decl}:null;lvAlignShow(up&&lv.cam&&have);
  var msc=1,cuM=SK.card==="moon"&&ew>.01;
  if(d>.05){sx=W/2+f*x/d;sy=H/2-f*y/d;on=sx>24&&sx<W-24&&sy>80&&sy<H-150;}
  if(cuM){var Tm=skCuT(W,H);if(d<=.05){sx=W/2;sy=H/2;}sx+=(Tm.x-sx)*ew;sy+=(Tm.y-sy)*ew;msc=1+(Tm.R*2/64-1)*ew*ew*(3-2*ew);on=true;}
  if(mk.classList.contains("cu")!==cuM)mk.classList.toggle("cu",cuM);
  if(on){mk.style.transform="translate("+sx.toFixed(1)+"px,"+sy.toFixed(1)+"px) scale("+msc.toFixed(3)+")";ar.hidden=true;}
  else{
    mk.style.transform="translate(-200px,-200px)";ar.hidden=!!SK.card;
    var th=Math.atan2(-y,x),cx=W/2,cy=(80+H-150)/2,rx=W/2-44,ry=(H-150-80)/2-20,t=Math.min(Math.abs(rx/(Math.cos(th)||1e-6)),Math.abs(ry/(Math.sin(th)||1e-6)));
    ar.style.transform="translate("+(cx+Math.cos(th)*t).toFixed(1)+"px,"+(cy+Math.sin(th)*t).toFixed(1)+"px) rotate("+(th*R).toFixed(1)+"deg)";
  }
  var Fl=live.F,camAz=((Math.atan2(Fl[0],Fl[1])%(2*Math.PI))+2*Math.PI)%(2*Math.PI),camAlt=Math.asin(Math.max(-1,Math.min(1,Fl[2]))),dl=lvDot(m,Fl);
  var dAz=Math.atan2(Math.sin(az-camAz),Math.cos(az-camAz))*R,dAlt=(alt-camAlt)*R,sep=Math.acos(Math.max(-1,Math.min(1,dl)))*R,hit=sep<4;
  $("lvHead").textContent=lv.tOff?"Preview · "+skDate(tv)+" "+fdTime(tv):have?"Facing "+BA[bi(camAz)]+" "+Math.round(camAz*R)+"°":"Drag to look around";
  $("lvRet").classList.toggle("hit",hit&&up);
  if(hit&&up&&!lv.hit){try{navigator.vibrate&&navigator.vibrate(30);}catch(x){}}
  lv.hit=hit&&up;
  var steps=[];
  if(Math.abs(dAz)>=3)steps.push("turn "+(dAz>0?"right ":"left ")+Math.round(Math.abs(dAz))+"°");
  if(Math.abs(dAlt)>=3)steps.push("tilt "+(dAlt>0?"up ":"down ")+Math.round(Math.abs(dAlt))+"°");
  if(have&&ang%180!==0){$("lvBig").textContent="Hold your phone upright";$("lvSub").textContent="The guide works in portrait.";return;}
  if(up){
    $("lvBig").textContent=hit?"There it is":steps.length?steps.join(", ").replace(/^./,function(ch){return ch.toUpperCase();}):"Almost there";
    var tp=tzParts(c.tz,tv);$("lvSub").textContent=hit?moonOf(tp.year,tp.month-1,tp.day).name+", "+Math.round(s.ill*100)+"% lit. If clouds or buildings block it, it’s right behind them.":"The moon is "+BN[bi(az)]+", "+Math.round(alt*R)+"° up. Follow the arrow.";
  }else{
    var nr=nextRise(tv);
    $("lvBig").textContent=hit?"It's below the horizon here":"Below the horizon";
    $("lvSub").textContent="The marker shows where it is under the ground. "+(nr?"It rises at "+fdTime(nr.ms)+(fdDayKey(nr.ms)!==fdDayKey(tv)?" tomorrow":"")+", toward "+BN[bi(nr.az)]+".":"");
  }
}
function lvAlignShow(v){var b=$("lvAlign");if(b.hidden===!v)return;b.hidden=!v;if(!v&&lv.aim){lv.aim=false;lvAlignUi();}}
function lvAlignUi(){var b=$("lvAlign");b.textContent=lv.aim?"Tap the real moon · Cancel":lv.cal?"Aligned · tap to redo":"Moon looks off? Tap to align";b.setAttribute("aria-pressed",lv.aim?"true":"false");}
/* the compass can be pushed off by steel and wiring; one tap on the real moon cancels that error for this session */
function lvAlignTap(e){
  if(!lv.on||!lv.aim||!lv.fr||e.target.closest("button"))return;
  var q=lv.fr,a=(e.clientX-q.W/2)/q.f,b=-(e.clientY-q.H/2)/q.f,
  v=[a*q.X[0]+b*q.Y[0]+q.F[0],a*q.X[1]+b*q.Y[1]+q.F[1]],d=q.az-(Math.atan2(v[0],v[1])+q.base);
  d=Math.atan2(Math.sin(d),Math.cos(d));
  if(Math.abs(d)>40*Math.PI/180)return; /* too far from the predicted moon: not a tap on the moon */
  lv.cal=d;lv.aim=false;lvAlignUi();
}
function lvMoonPaint(){
  var s=lv.sky;if(!s)return;var g=lv.gl;
  if(g&&g.ok&&g.ready){var sp=Math.sin(s.psi),Lx=-Math.sin(s.chi)*sp,Ly=Math.cos(s.chi)*sp,cq=Math.cos(s.q),sq=Math.sin(s.q);g.p.L=[Lx*cq+Ly*sq,-Lx*sq+Ly*cq,-Math.cos(s.psi)];g.p.roll=s.q;g.p.ill=s.ill;g.draw();}
  else{var tp=tzParts(CITIES[fd.city].tz,Date.now());$("lvMoonSvg").innerHTML=moonSvg(64,moonOf(tp.year,tp.month-1,tp.day).p);}
}
function lvCamera(on){
  var v=$("lvVid");lv.cam=on;
  if(lv.stream){lv.stream.getTracks().forEach(function(t){t.stop();});lv.stream=null;}
  v.srcObject=null;v.hidden=true;$("lvSky").classList.remove("cam");
  if(!on)return;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){lv.cam=false;lvSetMode("sky");return;}
  navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false}).then(function(st){
    if(!lv.on||!lv.cam){st.getTracks().forEach(function(t){t.stop();});return;}
    lv.stream=st;v.srcObject=st;v.hidden=false;$("lvSky").classList.add("cam");var pl=v.play();if(pl&&pl.catch)pl.catch(function(){});
  }).catch(function(){lv.cam=false;if(lv.on&&lv.mode==="cam")lvSetMode("sky");});
}
function lvWire(){
  var L=$("live"),pd=null;
  $("lvT").addEventListener("input",function(){lvScrub(+this.value);});
  $("lvTNow").addEventListener("click",function(){$("lvT").value=0;lvScrub(0);});
  $("lvRoad").addEventListener("click",skRoadCard);
  $("lvCard").addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;if(b.id==="lvcX")skClose();else if(b.dataset.o)skOpen(b.dataset.o);});
  L.addEventListener("pointerdown",function(e){if(e.target.closest("button,input,#lvCard"))return;pd={x:e.clientX,y:e.clientY,lx:e.clientX,ly:e.clientY,m:0,t:performance.now()};});
  L.addEventListener("pointermove",function(e){if(!pd)return;var dx=e.clientX-pd.lx,dy=e.clientY-pd.ly;pd.lx=e.clientX;pd.ly=e.clientY;pd.m=Math.max(pd.m,Math.hypot(e.clientX-pd.x,e.clientY-pd.y));
    var sensor=lv.cols&&lv.off!=null&&performance.now()-lv.last<2500;
    if(lv.mode==="sky"&&lv.pan&&!sensor&&pd.m>6&&!SK.card){var f=SK.f||600;lv.pan.az=(lv.pan.az-dx/f+2*Math.PI)%(2*Math.PI);lv.pan.alt=Math.max(-.3,Math.min(1.5,lv.pan.alt+dy/f));}});
  L.addEventListener("pointerup",function(e){var p=pd;pd=null;if(!p||lv.aim)return;if(p.m<10&&performance.now()-p.t<700)skTap(e.clientX,e.clientY);});
  L.addEventListener("pointercancel",function(){pd=null;});
}
function openLive(){
  if(lv.on)return;lv.on=true;lv.cols=null;lv.off=null;lv.abs=false;lv.last=0;lv.sky=null;lv.hit=false;lv.denied=false;lv.t0=performance.now();lv.cal=0;lv.aim=false;lv.fr=null;lvAlignUi();
  lv.tOff=0;lv.dirty=true;lv.pan=null;SK.tOff=0;SK.w=0;SK.wT=0;skClose();$("lvT").value=0;lvScrub(0);
  SK.cv=$("lvDome");SK.cx=SK.cv.getContext("2d");lv.i0=0;lv.intro=false;lv.pt=0;SK.sm=null;SK.pvb=null;SK.spd=0;SK.met=[];SK.metT=0;SK.cu={};
  var L=$("live");L.hidden=false;
  if(!lv.gl){lv.gl=new MoonGL($("lvMoon"));if(lv.gl.ok&&moonReady)lv.gl.setTex(moonImg);if(!lv.gl.ok)$("lvMoon").hidden=true;}
  else if(lv.gl.ok&&!lv.gl.ready&&moonReady)lv.gl.setTex(moonImg);
  if(lv.gl&&lv.gl.ok)lv.gl.res=320;
  var start=function(){window.addEventListener("deviceorientationabsolute",lvOri);window.addEventListener("deviceorientation",lvOri);};
  try{
    if(typeof DeviceOrientationEvent!=="undefined"&&typeof DeviceOrientationEvent.requestPermission==="function"){
      DeviceOrientationEvent.requestPermission().then(function(r){if(r!=="granted")lv.denied=true;}).catch(function(){lv.denied=true;});
    }
  }catch(x){}
  start();
  lvSetMode("sky");
  $("lvClose").focus({preventScroll:true});
  lvFrame();
}
function closeLive(){
  if(!lv.on)return;lv.on=false;cancelAnimationFrame(lv.raf);
  window.removeEventListener("deviceorientationabsolute",lvOri);window.removeEventListener("deviceorientation",lvOri);
  lvCamera(false);skClose();$("live").hidden=true;if(fd.open)$("fdLive").focus({preventScroll:true});
}
function openFinder(){
  var f=$("finder");if(fd.open)return;
  if(!fd.built){
    fd.built=true;
    $("fdPlaceBtn").addEventListener("click",function(){fdPick();});
    $("fdFilter").addEventListener("input",fdSearch);
    $("fdFilter").addEventListener("keydown",function(e){if(e.key==="Escape"&&this.value){e.stopPropagation();this.value="";fdSearch();}});
    $("fdList").addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;
      if(b.dataset.ci!=null){var i=+b.dataset.ci,c=CITIES[i];if(c.custom)store.place={n:c.n,lat:c.lat,lon:c.lon,tz:c.tz};fdSetCity(i);fdPick(false);$("fdPlaceBtn").focus({preventScroll:true});}
      else if(b.dataset.ri!=null){var r=fdq.res[+b.dataset.ri];if(r){fdSetPlace({n:r.name+(r.admin1&&r.admin1!==r.name?", "+r.admin1:r.country?", "+r.country:""),lat:r.latitude,lon:r.longitude,tz:r.timezone});$("fdPlaceBtn").focus({preventScroll:true});}}
    });
    if(APP){
      $("fdGps").hidden=false;$("fdGps").addEventListener("click",fdGps);$("fdFilter").placeholder="Filter, or search any place";
      if(navigator.mediaDevices||typeof DeviceOrientationEvent!=="undefined"){$("fdLive").hidden=false;$("fdLive").addEventListener("click",openLive);}
      $("lvClose").addEventListener("click",closeLive);$("lvCam").addEventListener("click",function(){lvSetMode(lv.mode==="cam"?"sky":"cam");});
      lvWire();
      $("lvAlign").addEventListener("click",function(){lv.aim=!lv.aim;lvAlignUi();});$("live").addEventListener("click",lvAlignTap);
    }
    fd.gl=new MoonGL($("fmoon"));
    if(fd.gl.ok){if(moonReady)fd.gl.setTex(moonImg);}else{$("fmoon").hidden=true;$("fmoonSvg").innerHTML=moonSvg(128,mg.p);}
    $("fdClose").addEventListener("click",closeFinder);
    f.addEventListener("click",function(e){if(e.target===f)closeFinder();});
    $("fdRange").addEventListener("input",function(){fd.min=+this.value;fdUpdate();});
    $("fdNow").addEventListener("click",function(){var c=CITIES[fd.city],n=tzParts(c.tz,Date.now());fd.min=Math.min(1435,Math.round((n.hour*60+n.minute)/5)*5);fdUpdate();});
    $("fdTiles").addEventListener("click",function(e){
      var b=e.target.closest("button");if(!b||b.disabled)return;var sc=fdScan(),c=CITIES[fd.city],a=b.dataset.fd,x=a==="rise"?sc.rise:a==="set"?sc.set:sc.hi;if(!x)return;
      var p=tzParts(c.tz,x.ms);fd.min=Math.min(1435,Math.round((p.hour*60+p.minute)/5)*5);fdUpdate();
    });
    document.addEventListener("keydown",function(e){
      if(lv.on){if(e.key==="Escape"){if(lv.aim){lv.aim=false;lvAlignUi();}else if(SK.card)skClose();else closeLive();}else if(e.key==="Tab"){e.preventDefault();var lb=[].slice.call($("live").querySelectorAll("button,input")).filter(function(el){return !el.hidden&&el.offsetParent!==null;}),li=lb.indexOf(document.activeElement);lb[(li+(e.shiftKey?-1:1)+lb.length)%lb.length].focus();}return;}
      if(!fd.open)return;
      if(e.key==="Escape"){if(!$("fdPick").hidden){fdPick(false);$("fdPlaceBtn").focus({preventScroll:true});return;}closeFinder();return;}
      if(e.key==="Tab"){var els=[].slice.call(f.querySelectorAll("button:not([disabled]):not([hidden]),input")).filter(function(el){return el.offsetParent!==null;});if(!els.length)return;var first=els[0],last=els[els.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
    });
  }
  if(store.place)placeIdx(store.place);
  var ci=-1,k;for(k=0;k<CITIES.length;k++)if(CITIES[k].n===store.loc)ci=k;fd.city=ci<0?0:ci;fd.scanKey="";
  $("fdPlaceName").textContent=CITIES[fd.city].n;fdPick(false);
  var c=CITIES[fd.city],t=fdDay(),n=tzParts(c.tz,Date.now());
  fd.min=(n.year===t.y&&n.month===t.m+1&&n.day===t.d)?Math.min(1435,Math.round((n.hour*60+n.minute)/5)*5):21*60;
  fd.prev=document.activeElement;fd.open=true;reveal(f);document.body.style.overflow="hidden";f.querySelector(".fd-card").scrollTop=0;
  if(fd.gl&&fd.gl.ok&&!fd.gl.ready&&moonReady)fd.gl.setTex(moonImg);
  fdUpdate();$("fdClose").focus({preventScroll:true});
}
function closeFinder(){
  if(!fd.open)return;closeLive();fd.open=false;shut($("finder"));document.body.style.overflow="";
  if(fd.prev&&fd.prev.focus)fd.prev.focus({preventScroll:true});
}
$("moonbox").addEventListener("click",function(){if(mg.dragged){mg.dragged=false;return;}openFinder();});
$("moonbox").addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();openFinder();}});

/* ---------- year view: twelve small glass boards ---------- */
/* ---------- the ink: one busy curve per day, from your blocks only ----------
   96 samples a day (15 minutes each). Intensity adds each block's busyness (its kind of time) for the part of the sample it covers; overlaps stack, capped at full width.
   Committed counts any block as full. Open is waking time with no block (sleep blocks set the night; without them, 7 AM to 11 PM).
   Skipped blocks count at a third. The curve is smoothed more as you zoom out, so the day view keeps block edges and the year shows patterns. */
var SPD=96,SIG={day:.8,week:1.5,month:2.2,year:3};
function rawCurve(dt,lens){return rawCurveE(eventsOn(dateKey(dt)),lens);}
function rawCurveE(evs,lens){
  var a=[],i;for(i=0;i<SPD;i++)a.push(0);
  var cover=function(ev,fn){var s0=Math.max(0,ev.s),e0=Math.min(1440,ev.e);for(i=Math.floor(s0/15);i<SPD&&i*15<e0;i++){var fr=(Math.min(e0,(i+1)*15)-Math.max(s0,i*15))/15;if(fr>0)fn(i,fr);}};
  if(lens==="open"){
    var asleep=[],busy=[],any=false;for(i=0;i<SPD;i++){asleep.push(0);busy.push(0);}
    evs.forEach(function(ev){if(ev.st===2)return;if(ev.k==="sleep"){any=true;cover(ev,function(j,fr){asleep[j]+=fr;});}else if(ev.k!=="leisure")cover(ev,function(j,fr){busy[j]+=fr;});});
    for(i=0;i<SPD;i++){var aw=any?1-Math.min(1,asleep[i]):(i>=28&&i<92?1:0);a[i]=clamp(aw-busy[i],0,1);}
    return a;
  }
  evs.forEach(function(ev){var w=lens==="committed"?1:clamp(+ev.f||.6,0,1);if(ev.st===2)w*=.33;cover(ev,function(j,fr){a[j]+=w*fr;});});
  for(i=0;i<SPD;i++)a[i]=Math.min(1,a[i]);
  return a;
}
function smoothC(a,sig){
  if(!(sig>0))return a.slice();var r=Math.ceil(sig*3),k=[],ks=0,i,j,out=[];
  for(j=-r;j<=r;j++){var w=Math.exp(-j*j/(2*sig*sig));k.push(w);ks+=w;}
  for(i=0;i<a.length;i++){var v=0;for(j=-r;j<=r;j++){var q=i+j;if(q>=0&&q<a.length)v+=a[q]*k[j+r];}out.push(v/ks);}
  return out;
}
/* computed on each draw: a year is 365 small sums, so there is no cache to go stale */
function dayCurve(dt,level,lens){return smoothC(rawCurve(dt,lens||state.lens||"intensity"),SIG[level]||1.5);}
function sideOf(i,n){var mid=(n-1)/2;return (n%2===1&&i===mid)?0:(i<mid?1:-1);}
/* one shape for every slat at every zoom level: a smooth vertical plot of the curve. Left of centre it grows from the right edge, right of centre from the left edge, the centre slat from its middle. */
function inkShape(c,x,sw,top,h,side,sub,cap){
  /* the ink always stays inside the glass: a small inset from the rim, and it follows the rounded ends. cap = the glass's own {top,h} when the curve runs past it (the day spine). */
  var N=c.length,steps=N*(sub||2),L=[],R=[],k,mx=0,cx=x+sw/2,r=sw/2,ins=Math.max(.35,sw*.07),cT=cap?cap.top:top,cH=cap?cap.h:h;
  for(k=0;k<N;k++)if(c[k]>mx)mx=c[k];if(mx<.015)return "";
  var at=function(t){t=clamp(t,0,N-1);var i=Math.floor(t),u=t-i,p0=c[Math.max(0,i-1)],p1=c[i],p2=c[Math.min(N-1,i+1)],p3=c[Math.min(N-1,i+2)];
    return clamp(.5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u*u*u),0,1);};
  var half=function(y){var d=Math.min(y-cT,cT+cH-y);if(d<=0)return 0;var hw=d<r?Math.sqrt(r*r-(r-d)*(r-d)):r;return Math.max(0,hw-ins);};
  var vs=[],kf=-1,kl=-1;for(k=0;k<=steps;k++){var vv=at(k/steps*N-.5);vv=vv<.012?0:vv;vs.push(vv);if(vv>0){if(kf<0)kf=k;kl=k;}}
  if(kf<0)return "";kf=Math.max(0,kf-1);kl=Math.min(steps,kl+1);
  for(k=kf;k<=kl;k++){
    var y=clamp(top+k/steps*h,cT,cT+cH),hw=half(y),a=cx-hw,b=cx+hw,ww=vs[k]*(r-ins)*2;
    if(side===1){L.push(Math.max(a,b-ww).toFixed(2)+" "+y.toFixed(1));R.push(b.toFixed(2)+" "+y.toFixed(1));}
    else if(side===-1){L.push(a.toFixed(2)+" "+y.toFixed(1));R.push(Math.min(b,a+ww).toFixed(2)+" "+y.toFixed(1));}
    else{var q=Math.min(hw,ww/2);L.push((cx-q).toFixed(2)+" "+y.toFixed(1));R.push((cx+q).toFixed(2)+" "+y.toFixed(1));}
  }
  return "M"+L.join("L")+"L"+R.reverse().join("L")+"Z";
}
function inkPath(fl,x,sw,top,h,steps){
  var f=smoothFlow(fl),L=[],R=[],cx=x+sw/2,k;
  for(k=0;k<=steps;k++){var t=k/steps*24,I=flowAt(f,t),u=clamp((I-.14)/.72,0,1),ww=u*u*(3-2*u)*sw,y=top+t/24*h;L.push((cx-ww/2).toFixed(1)+" "+y.toFixed(1));R.push((cx+ww/2).toFixed(1)+" "+y.toFixed(1));}
  return "M"+L.join("L")+"L"+R.reverse().join("L")+"Z";
}
function phaseMark(p){return Math.abs(p-.5)<=.017?"full":(p<=.017||p>=.983)?"new":"";}
/* one month as glass slats; opts.nums adds day numbers, opts.moons draws every phase */
function boardSVG(y,m,W,H,o){
  o=o||{};var n=new Date(y,m+1,0).getDate(),pad=o.pad||4,top=o.top||16,bot=o.bot||6,pitch=(W-pad*2)/n,sw=pitch*.78,sh=H-top-bot,s="",i,tk=dateKey(tnow());
  for(i=1;i<=n;i++){
    var dt=new Date(y,m,i),x=pad+(i-1)*pitch+(pitch-sw)/2,cx=x+sw/2,key=dateKey(dt),mo=moonOf(y,m,i),pm=phaseMark(mo.p);
    s+='<rect x="'+x.toFixed(1)+'" y="'+top+'" width="'+sw.toFixed(1)+'" height="'+sh+'" rx="'+(sw/2).toFixed(1)+'" style="fill:rgb(var(--edge,108,124,160))" fill-opacity=".11"'+(key===tk?' stroke="#141211" stroke-width="'+(o.nums?2:1.2)+'"':'')+'/>';
    var yi=inkShape(dayCurve(dt,"year",o.lens?state.lens:"intensity"),x,sw,top,sh,sideOf(i-1,n),1);if(yi)s+='<path class="ink" d="'+yi+'" fill="#141211"/>';
    var r=Math.min(top*.34,o.moons?sw*.48:sw*.7);
    if(o.moons){s+='<circle cx="'+cx.toFixed(1)+'" cy="'+(top*.48).toFixed(1)+'" r="'+r.toFixed(1)+'" fill="#191a21"/><path d="'+moonLit(+cx.toFixed(1),+(top*.48).toFixed(1),+r.toFixed(1),mo.p)+'" fill="#fff"/>';}
    else if(pm)s+='<circle cx="'+cx.toFixed(1)+'" cy="'+(top*.45).toFixed(1)+'" r="'+r.toFixed(1)+'" fill="'+(pm==="full"?"#fbfbfe":"#141211")+'" stroke="#141211" stroke-width="'+(r*.35).toFixed(1)+'"/>';
    if(o.nums)s+='<text x="'+cx.toFixed(1)+'" y="'+(top+sh+bot*.7).toFixed(1)+'" text-anchor="middle" font-size="'+o.nums+'" font-weight="'+(key===tk?700:400)+'" fill="#54566a">'+i+'</text>';
  }
  return s;
}
function renderYear(){
  var y=state.anchor.getFullYear(),t=tnow(),st=yearStats(y),o='<div class="ygrid">';
  for(var m=0;m<12;m++){
    var b=st.busyM[m];
    var hl=(state.ySel!=null?state.ySel:state.anchor.getMonth())===m;
    o+='<button type="button" class="ym'+(t.getFullYear()===y&&t.getMonth()===m?' cur':'')+(hl?' hl':'')+'" data-m="'+m+'" style="--hx:'+Math.min(1,(b||0)/70).toFixed(2)+'" aria-pressed="'+hl+'" aria-label="'+MON[m]+' '+y+'. Double-tap to open."><svg viewBox="0 0 300 220" aria-hidden="true">'+boardSVG(y,m,300,220,{top:22,lens:1})+'</svg><span>'+MON[m].slice(0,3)+(b?'<small>'+Math.round(b)+' h</small>':'')+'</span></button>';
  }
  o+='</div><div class="yleg"><span><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="#fbfbfe" stroke="#141211" stroke-width="1.5"/></svg>Full moon</span><span><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="#141211"/></svg>New moon</span><span>A deeper glow means a busier month</span></div>';
  $("yearView").innerHTML=o;
}
/* phone gestures on the glass: pinch out to zoom in, pinch in to zoom out, swipe sideways to move in time */
var gest=null;
(function(){
  var col=document.querySelector(".board-col"),dist=function(t){var dx=t[0].clientX-t[1].clientX,dy=t[0].clientY-t[1].clientY;return Math.sqrt(dx*dx+dy*dy);};
  col.addEventListener("touchstart",function(e){
    if(state.tab!=="glass")return;
    if(e.target.closest&&e.target.closest("#slate,.legend")){gest=null;return;}
    if(e.touches.length===2){gest={pinch:true,d0:dist(e.touches),done:false};tap=null;drag=null;if(state.draft&&!state.blk){state.draft=null;drawOverlay();}e.preventDefault();return;}
    if(e.touches.length===1&&!gest)gest={x:e.touches[0].clientX,y:e.touches[0].clientY,t:performance.now()};
  },{passive:false});
  col.addEventListener("touchmove",function(e){
    if(!gest||!gest.pinch||e.touches.length<2)return;e.preventDefault();
    var r=dist(e.touches)/gest.d0;if(gest.done)return;
    if(r>1.22){gest.done=true;zoomIn();}else if(r<.8){gest.done=true;zoomOut();}
  },{passive:false});
  col.addEventListener("touchend",function(e){
    var g=gest;if(!g)return;
    if(g.pinch){if(!e.touches.length)gest=null;return;}
    gest=null;if((tap&&tap.scrub)||performance.now()-scrubEnd<400)return;var c=e.changedTouches[0],dx=c.clientX-g.x,dy=c.clientY-g.y;
    if(Math.abs(dx)>56&&Math.abs(dx)>Math.abs(dy)*1.6&&performance.now()-g.t<700){tap=null;shift(dx<0?1:-1);}
  });
  col.addEventListener("touchcancel",function(){gest=null;});
  document.addEventListener("gesturestart",function(e){if(e.target&&e.target.closest&&e.target.closest(".board-col"))e.preventDefault();});
})();
var lastYm={m:-1,t:0};
$("yearView").addEventListener("click",function(e){var b=e.target.closest(".ym");if(!b)return;var m=+b.dataset.m,now=performance.now(),dbl=lastYm.m===m&&now-lastYm.t<400;lastYm={m:m,t:dbl?0:now};
  var y=state.anchor.getFullYear();
  if(dbl){setLevel("month",new Date(y,m,state.anchor.getMonth()===m?state.anchor.getDate():1),"in");return;}
  state.ySel=m;if(state.anchor.getMonth()!==m)state.anchor=new Date(y,m,1);
  document.querySelectorAll("#yearView .ym").forEach(function(x){x.classList.toggle("hl",+x.dataset.m===m);x.setAttribute("aria-pressed",String(+x.dataset.m===m));});
  renderDetail();updateMoon();
});

/* only your own planning counts: saved days fully, other days only where an event or repeat sits */
function yearStats(y){
  var n=Math.round((new Date(y+1,0,1)-new Date(y,0,1))/864e5),st={y:y,n:n,busyM:new Array(12).fill(0),plan:{},done:{},moonH:new Array(8).fill(0),moonD:new Array(8).fill(0),days:0,busy:0,doneH:0,planH:0,rec:{},evN:0};
  for(var i=0;i<n;i++){
    var dt=new Date(y,0,1+i),key=dateKey(dt),saved=!!store.plans[key],evs=eventsOn(key);
    if(!saved&&!evs.length)continue;
    st.days++;var hrs=effective(dt,dayBase(dt)),busy=0;
    hrs.forEach(function(e){
      if(!saved&&!e.ev)return;
      hourParts(e).forEach(function(p){
        if(!saved&&p[0]!==e.k)return;
        if(p[0]==="sleep"||p[0]==="open")return;
        st.plan[p[0]]=(st.plan[p[0]]||0)+p[1];st.planH+=p[1];
        if(p[2]===1){st.done[p[0]]=(st.done[p[0]]||0)+p[1];st.doneH+=p[1];}
        if(e.f>=.5)busy+=p[1];
      });
    });
    st.busy+=busy;st.busyM[dt.getMonth()]+=busy;
    var ph=Math.floor(moonOf(y,dt.getMonth(),dt.getDate()).p*8+.5)%8;st.moonH[ph]+=busy;st.moonD[ph]++;
    evs.forEach(function(ev){st.evN++;var lk=String(ev.label).trim().toLowerCase();var r=st.rec[lk]||(st.rec[lk]={t:ev.label,d:[]});if(r.d[r.d.length-1]!==i)r.d.push(i);});
  }
  return st;
}
function egoalStats(y){
  var out={};store.egoals.forEach(function(g){out[g.id]={n:0,d:0,m:new Array(12).fill(0)};});
  if(!store.egoals.length)return out;
  var n=Math.round((new Date(y+1,0,1)-new Date(y,0,1))/864e5);
  for(var i=0;i<n;i++){var dt=new Date(y,0,1+i);eventsOn(dateKey(dt)).forEach(function(ev){var o=out[ev.g];if(!o)return;o.n++;if(ev.st===1){o.d++;o.m[dt.getMonth()]++;}});}
  return out;
}
function ring(fr,r,w){var c=2*Math.PI*r;return '<circle r="'+r+'" fill="none" stroke="rgba(20,18,17,.12)" stroke-width="'+w+'"/><circle r="'+r+'" fill="none" stroke="#141211" stroke-width="'+w+'" stroke-linecap="round" stroke-dasharray="'+(Math.min(1,fr)*c).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90)"/>';}
function egoalsHTML(y){
  var gs=egoalStats(y),s='<h3>Event goals · '+y+'</h3>';
  if(store.egoals.length){
    s+='<ul class="egoals">'+store.egoals.map(function(g){var o=gs[g.id],fr=g.target?o.d/g.target:(o.n?o.d/o.n:0);
      return '<li><svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden="true">'+ring(fr,17,5)+'<text y="4" text-anchor="middle" font-size="10" font-weight="700" fill="#141211">'+Math.round(Math.min(1,fr)*100)+'%</text></svg><span><b>'+esc(g.title)+'</b><small>'+o.d+' done'+(g.target?' of '+g.target:' of '+o.n+' linked')+(g.target&&o.n?' · '+o.n+' linked':'')+'</small></span><button type="button" data-act="egdel" data-id="'+esc(g.id)+'" aria-label="Remove goal '+esc(g.title)+'">×</button></li>';}).join("")+'</ul>';
    s+='<p class="note">Link an event to a goal from its Goal menu. Ticking it done fills the ring.</p>';
  }else s+='<p class="note">Name a goal, like “Run 50 times”, then link events to it. Each one you mark done fills its ring.</p>';
  s+='<div class="egadd"><label for="egName" class="vh">Goal name</label><input id="egName" type="text" maxlength="60" placeholder="New goal, e.g. Learn Spanish" autocomplete="off" enterkeyhint="done"><label for="egN" class="vh">Target count</label><input id="egN" type="number" inputmode="numeric" min="0" max="9999" placeholder="Target"><button type="button" data-act="egadd">Add</button></div>';
  return s;
}
function renderYearDetail(){
  var y=state.anchor.getFullYear(),m=state.ySel!=null?state.ySel:state.anchor.getMonth(),n=new Date(y,m+1,0).getDate(),el=$("detail"),s="",tot={},blocks=0,busy=0,ended=0,done=0,dayN=0,i;
  for(i=1;i<=n;i++){var dt=new Date(y,m,i),key=dateKey(dt),evs=eventsOn(key);if(evs.length)dayN++;
    evs.forEach(function(ev){blocks++;var h=(ev.e-ev.s)/60;tot[ev.k]=(tot[ev.k]||0)+h;if(ev.f>=.5&&ev.st!==2)busy+=h;if(blockEnded({date:key,e:ev.e})){ended++;if(ev.st===1)done++;}});}
  var ks=Object.keys(tot).sort(function(a,b){return tot[b]-tot[a];}).slice(0,5),mx=ks.length?tot[ks[0]]:1;
  s+='<div class="dh"><div><button type="button" class="open" data-act="openmonth" data-m="'+m+'" aria-label="Open '+MON[m]+' '+y+'"><h2>'+MON[m]+' '+y+'</h2><span class="chev" aria-hidden="true">›</span></button><p>'+(blocks?blocks+(blocks===1?' block':' blocks')+' on '+dayN+(dayN===1?' day':' days'):'No blocks yet. Double-tap the month to open it.')+'</p></div></div>';
  s+='<div class="tiles"><div class="tile"><b>'+(busy>=100?Math.round(busy):fmtH(busy))+'</b><small>Busy hours</small></div><div class="tile"><b>'+dayN+'</b><small>Days planned</small></div><div class="tile"><b>'+done+'<i>/'+ended+'</i></b><small>Done so far</small></div></div>';
  if(ks.length)s+='<h3>Where the hours went</h3><ul class="acts">'+ks.map(function(k){return '<li><span class="n">'+esc(nameOf(k))+'</span><span class="h">'+fmtH(tot[k])+' h</span><span class="bar"><span style="width:'+(tot[k]/mx*100).toFixed(0)+'%"></span></span></li>';}).join("")+'</ul>';
  s+='<p class="note owin"><span>Insights, goals and posters live in Reflection.</span><button type="button" data-act="toreflect">Open Reflection</button></p>';
  el.innerHTML=s;
}
/* ---------- v4 Reflection tab: the year's insights, both kinds of goals and the posters ---------- */
function renderReflect(){
  var y=state.anchor.getFullYear(),st=yearStats(y),dd=days[state.sel-1],s="";
  s+='<div class="dh"><div><h2>'+y+' in reflection</h2><p>From the days you planned and the events you added. Arrows change the year.</p></div></div>';
  s+='<div class="ystats"><div class="tile"><b>'+Math.round(st.busy)+'</b><small>Busy hours planned</small></div><div class="tile"><b>'+st.days+'</b><small>Days with plans</small></div><div class="tile"><b>'+(st.planH?Math.round(st.doneH/st.planH*100):0)+'<i>%</i></b><small>Hours done</small></div></div>';
  s+='<h3>Insights</h3>'+insightsHTML(st);
  s+=weeklyGoalsHTML(dd.date);
  s+=egoalsHTML(y);
  s+='<p class="note owin"><span>Your year as artwork lives in Studio.</span><button type="button" data-act="tostudio">Open Studio</button></p>';
  $("toolBody").innerHTML=s;
}
/* ---------- v4 Sky tab: will I see the moon tonight, and what comes next ---------- */
var skyWx={key:"",cc:null,busy:false};
function moonTonight(y,m,d){
  /* scan the sky place from its local noon to the next noon in 10-minute steps: moon above the horizon while the sun is 6° or more below */
  var c=NY,t0=localToMs(c.tz,y,m,d,720),runs=[],cur=null,upAny=false,i,ms,sk,best=null;
  for(i=0;i<=144;i++){
    ms=t0+i*600000;sk=skyAt(ms,c.lat,c.lon);
    var up=sk.geoAlt>=0.125*RAD;if(up)upAny=true;
    var ok=up&&sk.sunAlt<=-6*RAD;
    if(ok){if(!cur)cur={a:ms,b:ms,hi:sk.alt};cur.b=ms;if(sk.alt>cur.hi)cur.hi=sk.alt;if(!best||sk.alt>best.alt)best={ms:ms,alt:sk.alt,az:sk.az};}
    else if(cur){runs.push(cur);cur=null;}
  }
  if(cur)runs.push(cur);
  var mins=runs.reduce(function(a,r){return a+(r.b-r.a)/60000;},0);
  return {runs:runs,mins:mins,best:best,upAny:upAny,ill:skyAt(t0+12*3600000,c.lat,c.lon).ill,t0:t0};
}
function placeTime(ms){return new Intl.DateTimeFormat("en-US",{timeZone:NY.tz,hour:"numeric",minute:"2-digit"}).format(ms);}
function devTime(ms){return new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit"}).format(ms);}
function sameClock(){try{var t=Date.now();return tzOff(NY.tz,t)===tzOff(devTz(),t);}catch(e){return true;}}
function nextPhases(from,n){
  /* principal phases by the moon's age crossing 0, 1/4, 1/2, 3/4, found at hourly resolution */
  var out=[],NAMES=["New Moon","First Quarter","Full Moon","Last Quarter"],ms=from,step=3600000,pa=phaseAt(ms),k;
  for(k=0;k<24*60&&out.length<n;k++){
    var pb=phaseAt(ms+step);
    for(var q=0;q<4;q++){var tq=q/4,da=((pa-tq)%1+1)%1,db=((pb-tq)%1+1)%1;if(da>.9&&db<.1){out.push({name:NAMES[q],ms:ms+step*(1-db/(db+1-da))});}}
    pa=pb;ms+=step;
  }
  return out;
}
function phaseAt(ms){var t=new Date(ms);var jd=ms/86400000+2440587.5,T=(jd-2451545)/36525,r=Math.PI/180,sn=Math.sin;
  var D=(297.8501921+445267.1114034*T)*r,M=(357.5291092+35999.0502909*T)*r,Mp=(134.9633964+477198.8675055*T)*r,F=(93.272095+483202.0175233*T)*r;
  var lonM=218.3164477+481267.88123421*T+6.288774*sn(Mp)+1.274027*sn(2*D-Mp)+0.658314*sn(2*D)+0.213618*sn(2*Mp)-0.185116*sn(M)-0.114332*sn(2*F)+0.058793*sn(2*D-2*Mp)+0.057066*sn(2*D-M-Mp)+0.053322*sn(2*D+Mp)+0.045758*sn(2*D-M)-0.040923*sn(M-Mp)-0.03472*sn(D)-0.030383*sn(M+Mp);
  var lonS=280.46645+36000.76983*T+1.914602*sn(M)+0.019993*sn(2*M);return (((lonM-lonS)%360+360)%360)/360;}
function renderSky(){
  var dd=days[state.sel-1],y=dd.date.getFullYear(),m=dd.date.getMonth(),d=dd.date.getDate(),mt=moonTonight(y,m,d),s="",same=sameClock();
  var tf=function(ms){return same?devTime(ms):placeTime(ms);};
  var verdict,why;
  if(mt.mins>=60){verdict="Yes";why="It is up in a dark sky for about "+fmtDur(mt.mins/60).replace(" 00m","h")+".";}
  else if(mt.mins>0){verdict="Briefly";why="It is up in a dark sky for only about "+Math.round(mt.mins)+" minutes.";}
  else if(mt.upAny){verdict="Not in the dark";why="It is above the horizon only while the sky is still light.";}
  else{verdict="No";why="It stays below the horizon between this noon and the next.";}
  if(mt.ill<.04&&mt.mins>0){verdict="Hard to see";why="It is up, but only "+Math.round(mt.ill*100)+"% lit, close to New Moon.";}
  s+='<div id="skyView" class="sky">';
  s+='<div class="dh">'+moonSvg(46,dd.moon.p)+'<div><h2>Sky over '+esc(NY.n)+'</h2><p>'+DOW[dd.date.getDay()]+', '+MON[m]+' '+d+' · '+dd.moon.name+' · '+Math.round(dd.moon.ill*100)+'% lit</p></div></div>';
  s+='<div class="arow"><button type="button" data-act="place">Change place</button><button type="button" data-act="finder" class="solid">Open the moon finder</button></div>';
  s+='<div class="skycard"><h3>Will I see the Moon tonight?</h3><p class="verdict"><b>'+verdict+'.</b> '+why+'</p>';
  if(mt.runs.length){s+='<ul class="skyruns">'+mt.runs.map(function(r){return '<li><b>'+tf(r.a)+' – '+tf(r.b)+'</b><small>up to '+Math.round(Math.max(0,r.hi/RAD))+'° high</small></li>';}).join("")+'</ul>';
    if(mt.best)s+='<p class="note">Best look at '+tf(mt.best.ms)+': face '+BN[bi(mt.best.az)]+', '+fists(Math.max(0,mt.best.alt/RAD))+'.</p>';}
  s+='<p class="note" id="skyWx">'+wxLine(mt)+'</p>';
  s+='<p class="note">Counted from noon to noon at '+esc(NY.n)+'. Dark means the sun is at least 6° below the horizon.'+(same?'':' Times are '+esc(NY.n)+' time.')+'</p></div>';
  var ph=nextPhases(Date.now(),4);
  s+='<h3>Coming up</h3><ul class="skynext">'+ph.map(function(p){var t=new Date(p.ms);return '<li><span>'+moonSvg(22,p.name==="New Moon"?0:p.name==="First Quarter"?.25:p.name==="Full Moon"?.5:.75)+'</span><b>'+p.name+'</b><small>'+DOW[t.getDay()].slice(0,3)+' '+MON[t.getMonth()].slice(0,3)+' '+t.getDate()+' · '+devTime(p.ms)+'</small></li>';}).join("")+'</ul>';
  s+='<p class="note">Eclipses, meteor showers and planet alignments are planned for a later version.</p></div>';
  $("toolBody").innerHTML=s;
  wxFetch(mt);
}
/* cloud cover from Open-Meteo, only where the page may reach the network; without it the card says weather is not checked */
function wxLine(mt){
  var k=NY.lat.toFixed(2)+","+NY.lon.toFixed(2)+"|"+mt.t0;
  if(skyWx.key===k&&skyWx.cc!=null){var c=skyWx.cc;return "Forecast cloud cover then: about "+Math.round(c)+"%. "+(c<30?"Good odds of a clear view.":c<70?"Some clouds may get in the way.":"Clouds will likely hide it.");}
  if(!mt.runs.length)return "";
  return APP?"Checking the cloud forecast…":"Weather is not checked here. Clouds can hide the Moon.";
}
function wxFetch(mt){
  if(!APP||!mt.runs.length)return;
  var k=NY.lat.toFixed(2)+","+NY.lon.toFixed(2)+"|"+mt.t0;if(skyWx.key===k&&(skyWx.cc!=null||skyWx.busy))return;
  skyWx={key:k,cc:null,busy:true};
  fetch("https://api.open-meteo.com/v1/forecast?latitude="+NY.lat.toFixed(3)+"&longitude="+NY.lon.toFixed(3)+"&hourly=cloud_cover&timezone=UTC&forecast_days=7").then(function(r){return r.json();}).then(function(j){
    if(skyWx.key!==k)return;var ts=j&&j.hourly&&j.hourly.time||[],cc=j&&j.hourly&&j.hourly.cloud_cover||[],sum=0,n=0;
    ts.forEach(function(t,i){var ms=Date.parse(t+"Z");mt.runs.forEach(function(r){if(ms>=r.a-1800000&&ms<=r.b+1800000&&isFinite(cc[i])){sum+=cc[i];n++;}});});
    skyWx.busy=false;skyWx.cc=n?sum/n:null;var el=$("skyWx");if(el)el.textContent=n?wxLine(mt):"No cloud forecast for that night yet. Clouds can hide the Moon.";
  }).catch(function(){skyWx.busy=false;var el=$("skyWx");if(el)el.textContent="Couldn’t check the weather. Clouds can hide the Moon.";});
}
/* ---------- v4 settings: the ••• panel ---------- */
function renderMore(){
  var box=$("moreBody");if(!box||$("more").hidden)return;
  var cu=store.acts,dm=demoPresent(),s="";
  s+='<h3>Place</h3><p class="note">'+esc(NY.n)+' · sets the sun and moon. Your calendar follows this device’s clock.</p><div class="arow"><button type="button" data-act="place">Change place</button></div>';
  s+='<h3>Your activities</h3>'+(cu.length?'<ul class="myacts">'+cu.map(function(a){return '<li><span>'+esc(a.name)+'</span><span class="mv">'+(a.dur||1)+((a.dur||1)===1?' hour':' hours')+'</span><button type="button" data-act="adel" data-k="'+a.k+'" aria-label="Delete '+esc(a.name)+'">Delete</button></li>';}).join("")+'</ul>':'<p class="note">Activities you create show up here and in the plan sheet.</p>')+'<div class="arow"><button type="button" data-act="newact">New activity</button></div>';
  s+='<h3>Your data</h3><div class="data"><p class="syncn" id="syncNote"></p><div class="arow"><button type="button" data-act="backup">Save backup</button><button type="button" data-act="import">Import backup</button></div><p class="note">Import only adds. It never replaces what is already here. This version keeps its own copy. It never changes your older planners.</p></div>';
  s+='<h3>About</h3><div class="arow"><button type="button" data-act="about">About Glasspiece</button></div>';
  s+='<h3>Calendars</h3><div class="arow"><button type="button" data-act="ics">Import a calendar file (.ics)</button><button type="button" data-act="spanadd">Add a span</button></div><p class="note">Export a .ics file from Google Calendar, Apple Calendar or Outlook. Timed events become blocks. Multi-day and all-day events become dashed spans under the glass. Import only adds, and the same file twice adds nothing.</p>';
  s+='<h3>Sample and starter</h3><div class="arow"><button type="button" data-act="'+(dm?'demox':'demo')+'">'+(dm?'Remove sample events':'Add sample events')+'</button><button type="button" data-act="starter" aria-pressed="'+(store.starter!==false)+'" class="cm">Starter plan on empty days: '+(store.starter!==false?'On':'Off')+'</button></div>';
  s+='<h3>Help</h3><div class="arow"><button type="button" data-act="tour">Take the tour</button></div>';
  box.innerHTML=s;paintSync();
}
function openMore(){var m=$("more");if(!m.hidden&&!m._shut)return;state.morePrev=document.activeElement;reveal(m);document.body.classList.add("more-open");renderMore();$("moreClose").focus({preventScroll:true});}
function closeMore(){var m=$("more");if(m.hidden||m._shut)return;shut(m);document.body.classList.remove("more-open");if(state.morePrev&&state.morePrev.focus)state.morePrev.focus({preventScroll:true});}
/* ---------- v4 time zone check: when this device moves to another clock, offer to move the sky place too. It never switches by itself. ---------- */
var TZSEEN="glassplanner.v10.tzSeen",tzLast=devTz();
function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,v);}catch(e){}}
function tzName(tz){for(var i=0;i<CITIES.length;i++)if(CITIES[i].tz===tz&&!CITIES[i].custom)return CITIES[i].n;return String(tz).split("/").pop().replace(/_/g," ");}
function tzCity(tz){for(var i=0;i<CITIES.length;i++)if(CITIES[i].tz===tz&&!CITIES[i].custom)return i;return -1;}
function tzCheck(){
  var dev=devTz(),ban=$("tzBanner");if(!dev||!ban)return;
  if(dev!==tzLast){tzLast=dev;noonC={};reloadAll();}
  var t=Date.now(),same=false;try{same=tzOff(dev,t)===tzOff(NY.tz,t);}catch(e){same=true;}
  if(same){lsSet(TZSEEN,dev);ban.hidden=true;return;}
  if(lsGet(TZSEEN)===dev){ban.hidden=true;return;}
  var ci=tzCity(dev);
  $("tzMsg").innerHTML='Your phone is on <b>'+esc(tzName(dev))+'</b> time. Sun and moon are set for <b>'+esc(NY.n)+'</b>. '+(ci>=0?'Switch your place to '+esc(CITIES[ci].n)+'?':'Pick a place nearby?');
  $("tzSwitch").textContent=ci>=0?"Switch":"Pick a place";$("tzSwitch").dataset.ci=ci;
  ban.hidden=false;
}
$("tzSwitch").addEventListener("click",function(){var ci=+this.dataset.ci;lsSet(TZSEEN,devTz());$("tzBanner").hidden=true;if(ci>=0)fdSetCity(ci);else{openFinder();fdPick(true);}});
$("tzKeep").addEventListener("click",function(){lsSet(TZSEEN,devTz());$("tzBanner").hidden=true;});
document.addEventListener("visibilitychange",function(){if(!document.hidden){tzCheck();drawOverlay();}});
function insCard(title,cap,body,read){return '<div class="ins" data-read="'+esc(read)+'"><h4>'+title+'</h4><p class="cap">'+cap+'</p>'+body+'<p class="rd" aria-live="polite">'+esc(read)+'</p></div>';}
function insightsHTML(st){
  if(!st.days)return '<div class="ins"><p class="empty">Plan a few days or add some events, and your year fills in here.</p></div>';
  var o="",i,MN3=MON.map(function(x){return x.slice(0,3);});
  /* 1. busy hours by month */
  var mx=Math.max(1,Math.max.apply(null,st.busyM)),bm=st.busyM.indexOf(Math.max.apply(null,st.busyM)),b="";
  for(i=0;i<12;i++){var hh=st.busyM[i]/mx*92;b+='<rect x="'+(i*25+3)+'" y="'+(100-hh).toFixed(1)+'" width="19" height="'+Math.max(1,hh).toFixed(1)+'" rx="3" fill="#141211"'+' data-tip="'+MON[i]+': '+Math.round(st.busyM[i])+' busy hours planned."/><text x="'+(i*25+12.5)+'" y="114" text-anchor="middle" font-size="9" fill="#54566a">'+MN3[i][0]+'</text>';}
  o+=insCard("Busy hours by month","Planned hours at a busy pace, month by month. Tap a bar.",'<svg viewBox="0 0 300 118" role="img" aria-label="Busy hours by month">'+b+'</svg>',MON[bm]+" was your fullest month, with "+Math.round(st.busyM[bm])+" busy hours planned.");
  /* 2. planned vs done */
  var ks=Object.keys(st.plan).sort(function(a,c){return st.plan[c]-st.plan[a];}).slice(0,6),pm=Math.max(1,st.plan[ks[0]]||1),rows="";
  ks.forEach(function(k,j){var y0=j*26,pw=st.plan[k]/pm*170,dw=(st.done[k]||0)/pm*170;rows+='<text x="0" y="'+(y0+14)+'" font-size="12" fill="#141211">'+esc(nameOf(k).slice(0,16))+'</text><rect x="118" y="'+(y0+4)+'" width="'+pw.toFixed(1)+'" height="12" rx="6" fill="rgba(20,18,17,.16)" data-tip="'+esc(nameOf(k))+': '+fmtH(st.plan[k])+' h planned, '+fmtH(st.done[k]||0)+' h done."/><rect x="118" y="'+(y0+4)+'" width="'+dw.toFixed(1)+'" height="12" rx="6" fill="#141211" pointer-events="none"/>';});
  var best=null,bestR=-1;ks.forEach(function(k){if(st.plan[k]>=3){var r=(st.done[k]||0)/st.plan[k];if(r>bestR){bestR=r;best=k;}}});
  o+=insCard("Planned vs done","Grey is planned, black is marked done.",'<svg viewBox="0 0 300 '+(ks.length*26+4)+'" role="img" aria-label="Planned and done hours by activity">'+rows+'</svg>',st.doneH?"You finished "+Math.round(st.doneH/st.planH*100)+"% of your planned hours. "+(best?"Best follow-through: "+nameOf(best)+", at "+Math.round(bestR*100)+"%.":""):"Mark hours or events as done and this shows how much you followed through.");
  /* 3. moon */
  var avg=st.moonH.map(function(h,j){return st.moonD[j]?h/st.moonD[j]:0;}),am=Math.max(.1,Math.max.apply(null,avg)),PN=["New Moon","Waxing Crescent","First Quarter","Waxing Gibbous","Full Moon","Waning Gibbous","Last Quarter","Waning Crescent"],mm="";
  for(i=0;i<8;i++){var ah=avg[i]/am*70,cx=i*37+18;mm+='<rect x="'+(cx-11)+'" y="'+(82-ah).toFixed(1)+'" width="22" height="'+Math.max(1,ah).toFixed(1)+'" rx="4" fill="#141211" data-tip="'+PN[i]+': '+avg[i].toFixed(1)+' busy hours a day, over '+st.moonD[i]+' days."/><circle cx="'+cx+'" cy="96" r="8" fill="#191a21"/><path d="'+moonLit(cx,96,8,i/8)+'" fill="#fff"/>';}
  var top=avg.indexOf(Math.max.apply(null,avg));
  o+=insCard("Your pace by moon phase","Average busy hours on the days of each phase.",'<svg viewBox="0 0 296 108" role="img" aria-label="Busy hours by moon phase">'+mm+'</svg>',"You planned the most around the "+PN[top]+": "+avg[top].toFixed(1)+" busy hours a day.");
  /* 4. orbits */
  var rec=Object.keys(st.rec).map(function(k){return st.rec[k];}).filter(function(r){return r.d.length>=3;}).sort(function(a,c){return c.d.length-a.d.length;}).slice(0,5);
  if(rec.length){
    var R0=96,orb='<circle r="'+(R0+8)+'" fill="none" stroke="rgba(20,18,17,.12)"/>';
    rec.forEach(function(r,j){var rr=R0-j*16;orb+='<circle r="'+rr+'" fill="none" stroke="rgba(20,18,17,.18)"/>';r.d.forEach(function(d){var a=d/st.n*2*Math.PI;orb+='<circle cx="'+(Math.sin(a)*rr).toFixed(1)+'" cy="'+(-Math.cos(a)*rr).toFixed(1)+'" r="2.6" fill="#141211" data-tip="'+esc(r.t)+' · '+dl(new Date(st.y,0,1+d))+'"/>';});});
    for(i=0;i<12;i++){var a2=Math.round((new Date(st.y,i,1)-new Date(st.y,0,1))/864e5)/st.n*2*Math.PI;orb+='<text x="'+(Math.sin(a2+.26)*(R0+18)).toFixed(1)+'" y="'+(-Math.cos(a2+.26)*(R0+18)+3).toFixed(1)+'" text-anchor="middle" font-size="8.5" fill="#54566a">'+MN3[i][0]+'</text>';}
    var g0=rec[0].d,gp=[];for(i=1;i<g0.length;i++)gp.push(g0[i]-g0[i-1]);gp.sort(function(a,c){return a-c;});var med=gp.length?gp[Math.floor(gp.length/2)]:0;
    o+=insCard("What you keep coming back to","Each ring is something you repeat; each dot is a day it happened, clockwise from January.",'<svg viewBox="-125 -125 250 250" role="img" aria-label="Repeated events around the year">'+orb+'</svg>'+'<p class="cap" style="margin:8px 0 0">'+rec.map(function(r,j){return (j+1)+'. '+esc(r.t)+' ('+r.d.length+')';}).join(" · ")+' <span style="color:var(--ink2)">outer to inner</span></p>',"“"+rec[0].t+"” came back on "+rec[0].d.length+" days"+(med?", about every "+(med===1?"day":med+" days"):"")+".");
  }
  return o;
}
document.addEventListener("click",function(e){
  var t=e.target.closest&&e.target.closest(".ins [data-tip]");if(!t)return;
  var card=t.closest(".ins"),rd=card.querySelector(".rd");card.querySelectorAll(".sel").forEach(function(x){x.classList.remove("sel");});
  if(t.classList.contains("sel")){rd.textContent=card.dataset.read;return;}t.classList.add("sel");rd.textContent=t.getAttribute("data-tip");
});
/* ---------- posters ---------- */
function posterSVG(kind,y,m){
  var F='font-family="Archivo, Helvetica Neue, Arial, sans-serif"',W=1200,H=kind==="year"?1700:1600,o='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" '+F+'><rect width="'+W+'" height="'+H+'" fill="#d9d0c6"/>';
  if(kind==="year"){
    var st=yearStats(y);
    o+='<text x="80" y="170" font-size="120" font-weight="700" fill="#141211">'+y+'</text><text x="84" y="226" font-size="30" fill="#5b534b">A year in glass · '+Math.round(st.busy)+' busy hours planned</text>';
    for(var i=0;i<12;i++){var cx=80+(i%3)*360,cy=300+Math.floor(i/3)*330;
      o+='<g transform="translate('+cx+' '+cy+')"><rect width="320" height="290" rx="22" fill="#e4dcd2"/><g transform="translate(10 10)">'+boardSVG(y,i,300,230,{top:18})+'</g><text x="18" y="275" font-size="24" font-weight="700" fill="#141211" letter-spacing="3">'+MON[i].slice(0,3).toUpperCase()+'</text><text x="302" y="275" text-anchor="end" font-size="20" fill="#5b534b">'+(st.busyM[i]?Math.round(st.busyM[i])+' h':'')+'</text></g>';}
    o+='<text x="'+W/2+'" y="'+(H-50)+'" text-anchor="middle" font-size="20" fill="#5b534b" letter-spacing="6">GLASSPIECE · ○ FULL MOON · ● NEW MOON</text>';
    o+=markGroup((W-markW(36))/2,H-114,36,"#141211","#efe7dc","#e4dcd2");
  }else{
    o+='<text x="80" y="160" font-size="104" font-weight="700" fill="#141211">'+MON[m]+'</text><text x="84" y="214" font-size="34" fill="#5b534b">'+y+'</text>';
    o+='<rect x="60" y="260" width="1080" height="1180" rx="40" fill="#e4dcd2"/><g transform="translate(80 280)">'+boardSVG(y,m,1040,1140,{top:52,bot:48,nums:22,moons:1,steps:96})+'</g>';
    o+=markGroup((W-markW(38))/2,H-148,38,"#141211","#efe7dc","#e4dcd2");
    o+='<text x="'+W/2+'" y="'+(H-80)+'" text-anchor="middle" font-size="22" fill="#5b534b" letter-spacing="5">WIDER BLACK = BUSIER HOUR · TOP TO BOTTOM = MIDNIGHT TO MIDNIGHT</text><text x="'+W/2+'" y="'+(H-40)+'" text-anchor="middle" font-size="20" fill="#5b534b" letter-spacing="6">GLASSPIECE</text>';
  }
  return o+'</svg>';
}
function savePoster(kind){
  var y=state.anchor.getFullYear(),m=state.anchor.getMonth();
  var svgS=posterSVG(kind,y,m),name=kind==="year"?"Glasspiece "+y+" poster.png":"Glasspiece "+MON[m]+" "+y+" poster.png";
  toast("Making the poster…",false);
  var url=URL.createObjectURL(new Blob([svgS],{type:"image/svg+xml;charset=utf-8"})),img=new Image();
  img.onload=function(){
    var c=document.createElement("canvas");c.width=img.width*2;c.height=img.height*2;var g=c.getContext("2d");g.drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
    c.toBlob(function(bl){
      if(!bl){toast("Couldn’t make the poster. Try again.",false);return;}
      if(dlr){dlr.save({filename:name,data:bl}).then(function(){toast("Poster saved",false);},function(e){toast(e&&e.code==="declined"?"Poster not saved":"Couldn’t save the poster. Try again.",false);});return;}
      try{var u=URL.createObjectURL(bl),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u);},4000);toast("Poster saved to your downloads",false);}catch(x){toast("This view can’t save files.",false);}
    },"image/png");
  };
  img.onerror=function(){URL.revokeObjectURL(url);toast("Couldn’t make the poster. Try again.",false);};
  img.src=url;
}
/* ---------- Studio: your year as artwork ----------
   Four compositions drawn only from your own blocks: Glass year, Time mosaic, Personal orbits, Year of light.
   Three palettes. Print (5:7) or phone wallpaper. A year with almost no blocks can be previewed with a sample year, which is never saved. */
var PAL={
  stone:{n:"Stone",bg:"#e9e1d4",fg:"#1d1a17",mute:"#6f665c",glass:"#f1e9dc",edge:"#cdbfae",ink:"#1d1a17",fam:{work:"#2b2621",people:"#a3735c",body:"#6f8068",rest:"#cdb994"},panel:"#2b2621",day:"#d9ccb5",acc:"#7f9673"},
  noir:{n:"Noir",bg:"#1e1c1a",fg:"#f2ece2",mute:"#a39a8e",glass:"#2b2825",edge:"#3d3934",ink:"#efe7da",fam:{work:"#ece4d6",people:"#c48a6d",body:"#8fa684",rest:"#6d645a"},panel:"#121110",day:"#cfc1a8",acc:"#8fa684"},
  earth:{n:"Earth",bg:"#e5d9c3",fg:"#2e2822",mute:"#76695a",glass:"#ede2cd",edge:"#c8b799",ink:"#2e2822",fam:{work:"#2e2822",people:"#9b694f",body:"#6a7a61",rest:"#c3ab82"},panel:"#322b24",day:"#d6c5a6",acc:"#7c8f6e"}
};
var COMP={year:{t:"The shape of time",n:"Glass year",cap:"Twelve months of glass. Each slat is a day; the black is the time you planned."},
  mosaic:{t:"Days in color",n:"Time mosaic",cap:"Each tile is a day, striped by what filled each part of it: dark for work, clay for people and meals, green for body and movement, sand for rest."},
  orbits:{t:"Things I returned to",n:"Personal orbits",cap:"Each ring is something you return to. Each dot is a week: filled when you did it, outlined when you only planned it."},
  light:{t:"A year of light",n:"Year of light",cap:"Each column is a day, midnight at the top. The pale band is daylight where you are; green is your planned time."}};
var FAM={focus:"work",meet:"work",learn:"work",meal:"people",social:"people",move:"body",commute:"body",routine:"rest",chores:"rest",leisure:"rest",sleep:"rest"};
function famOf(k){return FAM[k]||((ACTS[k]&&ACTS[k].flow<.45)?"rest":"work");}
/* the year's blocks, day by day; the sample year is made up from a fixed seed and never saved */
function studioYear(y,sample){
  var n=Math.round((new Date(y+1,0,1)-new Date(y,0,1))/864e5),out=[],i;
  var rnd=function(seed){var x=Math.sin(seed*9301+49297)*233280;return x-Math.floor(x);};
  for(i=0;i<n;i++){var dt=new Date(y,0,1+i),key=dateKey(dt),evs;
    if(!sample)evs=eventsOn(key);
    else{var wd=dt.getDay(),r=function(j){return rnd(i*31+j);},e=[],add=function(k,l,s,e2,st){e.push({k:k,label:l,f:ACTS[k].flow,s:s,e:e2,st:st});};
      if(wd>0&&wd<6){add("focus","Deep work",540,720,r(1)<.8?1:0);if(r(2)<.6)add("meet","Team sync",780,840+Math.round(r(3)*2)*30,1);add("focus","Projects",870,1020,r(4)<.6?1:0);}
      if(r(5)<.45)add("move","Run",420,480,1);if(wd===2||wd===4)add("learn","Portfolio",1170,1260,r(6)<.7?1:0);
      if(wd===0||wd===6){add("social","Friends",720+Math.round(r(7)*4)*60,900+Math.round(r(7)*4)*60,1);if(r(8)<.6)add("leisure","Reading",1200,1290,1);if(r(9)<.5)add("move","Long walk",600,690,1);}
      add("meal","Dinner",1110,1170,1);evs=e;}
    out.push({date:dt,key:key,evs:evs});}
  return out;
}
function studioCount(y){var n=0,d=studioYear(y,false);d.forEach(function(x){if(x.evs.length)n++;});return n;}
function studioSVG(o){
  var P=PAL[o.pal]||PAL.stone,wall=o.fmt==="wall",W=1000,H=wall?2166:1400,F='font-family="Archivo, Helvetica Neue, Arial, sans-serif"';
  var L=wall?{hx:90,hy:760,ax:90,ay:980,aw:820,ah:900,fy:2010}:{hx:90,hy:180,ax:90,ay:300,aw:820,ah:900,fy:1300};
  var yd=studioYear(o.y,o.sample),c=COMP[o.comp]||COMP.year,s='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" '+F+'>';
  s+='<rect width="'+W+'" height="'+H+'" fill="'+P.bg+'"/>';
  s+='<text x="'+L.hx+'" y="'+L.hy+'" font-size="118" font-weight="700" letter-spacing="-5" fill="'+P.fg+'">'+o.y+'</text>';
  s+='<text x="'+(L.hx+4)+'" y="'+(L.hy+52)+'" font-size="23" font-weight="500" letter-spacing="6" fill="'+P.fg+'">'+esc(c.t.toUpperCase())+'</text>';
  var A={x:L.ax,y:L.ay,w:L.aw,h:L.ah};
  if(o.comp==="mosaic")s+=artMosaic(yd,A,P,wall);
  else if(o.comp==="orbits")s+=artOrbits(yd,A,P,o.y);
  else if(o.comp==="light")s+=artLight(yd,A,P);
  else s+=artGlassYear(yd,A,P,o.y);
  s+='<line x1="'+L.hx+'" x2="'+(W-L.hx)+'" y1="'+(L.fy-34)+'" y2="'+(L.fy-34)+'" stroke="'+P.mute+'" stroke-opacity=".45"/>';
  s+=markGroup(L.hx,L.fy-24,34,P.fg,"none",P.mute)+'<text x="'+(L.hx+markW(34)+16)+'" y="'+L.fy+'" font-size="17" font-weight="600" letter-spacing="4.5" fill="'+P.fg+'">GLASSPIECE</text>';
  s+='<text x="'+(W-L.hx)+'" y="'+L.fy+'" text-anchor="end" font-size="15" font-weight="500" letter-spacing="2" fill="'+P.mute+'">'+esc((o.sample?"SAMPLE YEAR":String(NY.n).toUpperCase()))+'</text>';
  return s+'</svg>';
}
function artGlassYear(yd,A,P,y){
  var s="",cols=3,rows=4,gx=34,gy=44,bw=(A.w-gx*(cols-1))/cols,bh=(A.h-gy*(rows-1))/rows-26,m;
  for(m=0;m<12;m++){
    var bx=A.x+(m%cols)*(bw+gx),by=A.y+Math.floor(m/cols)*(bh+gy+26),nd=new Date(y,m+1,0).getDate(),pitch=bw/nd,sw=pitch*.78,d;
    for(d=1;d<=nd;d++){var di=Math.round((new Date(y,m,d)-new Date(y,0,1))/864e5),x=bx+(d-1)*pitch+(pitch-sw)/2,day=yd[di];
      s+='<rect x="'+x.toFixed(2)+'" y="'+by.toFixed(1)+'" width="'+sw.toFixed(2)+'" height="'+bh.toFixed(1)+'" rx="'+(sw/2).toFixed(2)+'" fill="'+P.glass+'" stroke="'+P.edge+'" stroke-width=".5"/>';
      if(day&&day.evs.length){var ink=inkShape(smoothC(rawCurveE(day.evs,"intensity"),SIG.year),x,sw,by,bh,sideOf(d-1,nd),1);if(ink)s+='<path d="'+ink+'" fill="'+P.ink+'" clip-path="none"/>';}}
    s+='<text x="'+bx.toFixed(1)+'" y="'+(by+bh+22).toFixed(1)+'" font-size="17" font-weight="600" letter-spacing="2" fill="'+P.fg+'">'+MON[m].slice(0,3).toUpperCase()+'</text>';
  }
  return s;
}
function artMosaic(yd,A,P,wall){
  var cols=wall?15:19,rows=Math.ceil(yd.length/cols),g=5,tw=(A.w-g*(cols-1))/cols,th=Math.min(tw*1.06,(A.h-g*(rows-1))/rows),s="",bands=6;
  yd.forEach(function(day,i){
    var x=A.x+(i%cols)*(tw+g),y=A.y+Math.floor(i/cols)*(th+g);
    if(!day.evs.length){s+='<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+tw.toFixed(1)+'" height="'+th.toFixed(1)+'" rx="2.5" fill="none" stroke="'+P.mute+'" stroke-opacity=".35"/>';return;}
    var bh=th/bands,b;
    for(b=0;b<bands;b++){var a0=360+b*180,a1=a0+180,mins={};
      day.evs.forEach(function(ev){if(ev.st===2)return;var ov=Math.min(ev.e,a1)-Math.max(ev.s,a0);if(ov>0){var f=famOf(ev.k);mins[f]=(mins[f]||0)+ov;}});
      var best=null,bm=0;Object.keys(mins).forEach(function(f){if(mins[f]>bm){bm=mins[f];best=f;}});
      s+='<rect x="'+x.toFixed(1)+'" y="'+(y+b*bh).toFixed(2)+'" width="'+tw.toFixed(1)+'" height="'+(bh+.3).toFixed(2)+'" fill="'+(best?P.fam[best]:P.glass)+'"'+(best&&bm<90?' fill-opacity=".72"':'')+'/>';}
  });
  return s;
}
/* rings: your named goals first, then what you return to most often */
function orbitRings(yd){
  var rings=[],seen={};
  Object.keys(store.goals).forEach(function(k){if(rings.length<5){rings.push({k:k,n:goalLabel(k),m:function(ev){return goalMatch(k,ev);}});seen[goalLabel(k).toLowerCase()]=1;}});
  var cnt={};yd.forEach(function(d){var u={};d.evs.forEach(function(ev){var l=String(ev.label).trim();if(l&&!u[l.toLowerCase()]){u[l.toLowerCase()]=1;cnt[l.toLowerCase()]=(cnt[l.toLowerCase()]||{n:0,t:l});cnt[l.toLowerCase()].n++;}});});
  Object.keys(cnt).sort(function(a,b){return cnt[b].n-cnt[a].n;}).forEach(function(l){if(rings.length<5&&!seen[l]&&cnt[l].n>=4){var lab=cnt[l].t;rings.push({n:lab,m:function(ev){return String(ev.label).trim().toLowerCase()===l;}});}});
  return rings;
}
function artOrbits(yd,A,P,y){
  var rings=orbitRings(yd),cx=A.x+A.w/2,cy=A.y+A.w/2-10,R=A.w/2-60,s="",i,w;
  if(!rings.length)return '<text x="'+cx+'" y="'+cy+'" text-anchor="middle" font-size="22" fill="'+P.mute+'">Add a goal, or repeat something a few times, to grow an orbit.</text>';
  var step=Math.min(64,(R-90)/Math.max(1,rings.length-1)),r0=R-(rings.length-1)*step,t=tnow();
  var ML="JFMAMJJASOND";for(i=0;i<12;i++){var an=(i/12)*2*Math.PI-Math.PI/2;s+='<text x="'+(cx+Math.cos(an)*(R+38)).toFixed(1)+'" y="'+(cy+Math.sin(an)*(R+38)+7).toFixed(1)+'" text-anchor="middle" font-size="19" font-weight="600" fill="'+P.fg+'">'+ML[i]+'</text>';}
  rings.forEach(function(rg,ri){var r=r0+ri*step;s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+r.toFixed(1)+'" fill="none" stroke="'+P.mute+'" stroke-opacity=".5"/>';
    for(w=0;w<52;w++){var done=false,plan=false;for(var d=w*7;d<Math.min(yd.length,w*7+7);d++)yd[d].evs.forEach(function(ev){if(!rg.m(ev)||ev.st===2)return;plan=true;if(ev.st===1)done=true;});
      var a=(w/52)*2*Math.PI-Math.PI/2,x=cx+Math.cos(a)*r,yy=cy+Math.sin(a)*r;
      s+=done?'<circle cx="'+x.toFixed(1)+'" cy="'+yy.toFixed(1)+'" r="8" fill="'+P.acc+'"/>':plan?'<circle cx="'+x.toFixed(1)+'" cy="'+yy.toFixed(1)+'" r="6" fill="none" stroke="'+P.fg+'" stroke-width="2"/>':'<circle cx="'+x.toFixed(1)+'" cy="'+yy.toFixed(1)+'" r="2.6" fill="'+P.fg+'" opacity=".55"/>';}
  });
  var ly=cy+R+80;rings.forEach(function(rg,ri){s+='<text x="'+A.x+'" y="'+(ly+ri*28)+'" font-size="17" fill="'+P.fg+'"><tspan font-weight="700">'+(ri+1)+'</tspan>  '+esc(rg.n)+(ri===0?'  (inner ring)':'')+'</text>';});
  return s;
}
function artLight(yd,A,P){
  var n=yd.length,cw=A.w/n,s='<rect x="'+A.x+'" y="'+A.y+'" width="'+A.w+'" height="'+A.h+'" fill="'+P.panel+'"/>',yOf=function(h){return A.y+h/24*A.h;};
  yd.forEach(function(day,i){var x=A.x+i*cw,d=day.date,sun=sunOf(d.getFullYear(),d.getMonth(),d.getDate()),bands=sun.polar==="day"?[[0,24]]:sun.polar==="night"?[]:sun.wrap?[[0,sun.set],[sun.rise,24]]:[[sun.rise,sun.set]];
    bands.forEach(function(b){s+='<rect x="'+x.toFixed(2)+'" y="'+yOf(b[0]).toFixed(1)+'" width="'+(cw+.15).toFixed(2)+'" height="'+((b[1]-b[0])/24*A.h).toFixed(1)+'" fill="'+P.day+'"/>';});
    day.evs.forEach(function(ev){if(ev.st===2)return;s+='<rect x="'+(x+cw*.15).toFixed(2)+'" y="'+yOf(ev.s/60).toFixed(1)+'" width="'+(cw*.7).toFixed(2)+'" height="'+Math.max(1,(ev.e-ev.s)/60/24*A.h).toFixed(1)+'" fill="'+P.acc+'"/>';});
  });
  [0,6,12,18,24].forEach(function(h){s+='<text x="'+(A.x-10)+'" y="'+(yOf(h)+5).toFixed(1)+'" text-anchor="end" font-size="14" fill="'+P.mute+'">'+(h===0||h===24?"12a":h===12?"12p":h<12?h+"a":(h-12)+"p")+'</text>';});
  return s;
}
function renderStudio(){
  var S=state.studio,P=PAL[S.pal],cnt=studioCount(S.y),few=cnt<7,useSample=few&&S.sample,s="";
  s+='<div class="studio"><p class="kick">Living creates art</p><h2 class="stt">The print studio</h2><p class="note">A composition made from your own calendar. The more you use Glass, the more your year draws itself.</p>';
  s+='<h3>01 · Composition</h3><div class="pills" role="group" aria-label="Composition">'+Object.keys(COMP).map(function(k){return '<button type="button" data-st="comp" data-v="'+k+'" aria-pressed="'+(S.comp===k)+'">'+COMP[k].n+'</button>';}).join("")+'</div>';
  s+='<h3>02 · Palette</h3><div class="pills" role="group" aria-label="Palette">'+Object.keys(PAL).map(function(k){return '<button type="button" data-st="pal" data-v="'+k+'" aria-pressed="'+(S.pal===k)+'">'+PAL[k].n+'</button>';}).join("")+'</div>';
  s+='<div class="swatch" aria-hidden="true">'+[P.bg,P.fam.rest,P.fam.people,P.fam.work,P.fam.body].map(function(c){return '<span style="background:'+c+'"></span>';}).join("")+'</div>';
  s+='<h3>03 · Year</h3><div class="ystep"><button type="button" data-st="y" data-v="-1" aria-label="Previous year">‹</button><b>'+S.y+'</b><button type="button" data-st="y" data-v="1" aria-label="Next year">›</button></div>';
  s+='<h3>04 · Format</h3><div class="pills" role="group" aria-label="Format"><button type="button" data-st="fmt" data-v="print" aria-pressed="'+(S.fmt==="print")+'">Print · 5:7</button><button type="button" data-st="fmt" data-v="wall" aria-pressed="'+(S.fmt==="wall")+'">Phone wallpaper</button></div>';
  if(few)s+='<label class="sampl"><input type="checkbox" data-st="sample"'+(S.sample?' checked':'')+'> Preview with a sample year <small>'+(cnt?'You have blocks on '+cnt+(cnt===1?' day':' days')+' in '+S.y+'. ':'No blocks in '+S.y+' yet. ')+'The sample is never saved.</small></label>';
  s+='<div class="mat'+(S.fmt==="wall"?' wall':'')+'"><div class="frame" id="studioArt">'+studioSVG({comp:S.comp,pal:S.pal,y:S.y,fmt:S.fmt,sample:useSample})+'</div></div>';
  s+='<p class="note cap">'+COMP[S.comp].cap.replace("where you are","in "+esc(NY.n))+'</p>';
  s+='<div class="arow"><button type="button" class="solid" data-st="png">Save image (PNG)</button><button type="button" data-st="svg">Save vector (SVG)</button></div>';
  s+='<p class="note">Coming next: desk calendars, photographic editions and photo palettes.</p></div>';
  $("toolBody").innerHTML=s;
}
function studioFile(ext){var S=state.studio;return "Glasspiece "+S.y+" "+COMP[S.comp].t+(S.fmt==="wall"?" wallpaper":"")+"."+ext;}
function saveBlobFile(name,bl,what){
  if(dlr){dlr.save({filename:name,data:bl}).then(function(){toast(what+" saved",false);},function(e){toast(e&&e.code==="declined"?what+" not saved":"Couldn’t save the "+what.toLowerCase()+". Try again.",false);});return;}
  try{var u=URL.createObjectURL(bl),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u);},4000);toast(what+" saved to your downloads",false);}catch(x){toast("Couldn’t save the "+what.toLowerCase()+". Try again.",false);}
}
function studioSave(kind){
  var S=state.studio,useSample=studioCount(S.y)<7&&S.sample,svgS=studioSVG({comp:S.comp,pal:S.pal,y:S.y,fmt:S.fmt,sample:useSample});
  if(kind==="svg"){saveBlobFile(studioFile("svg"),new Blob([svgS],{type:"image/svg+xml"}),"Artwork");return;}
  toast("Making the image…",false);
  var url=URL.createObjectURL(new Blob([svgS],{type:"image/svg+xml;charset=utf-8"})),img=new Image(),sc=S.fmt==="wall"?1.179:3;
  img.onload=function(){var c=document.createElement("canvas");c.width=Math.round(1000*sc);c.height=Math.round((S.fmt==="wall"?2166:1400)*sc);c.getContext("2d").drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
    c.toBlob(function(bl){if(!bl){toast("Couldn’t make the image. Try again.",false);return;}saveBlobFile(studioFile("png"),bl,"Image");},"image/png");};
  img.onerror=function(){URL.revokeObjectURL(url);toast("Couldn’t make the image. Try again.",false);};
  img.src=url;
}
function studioClick(e){
  if(state.tool!=="studio")return false;var b=e.target.closest("[data-st]");if(!b)return false;var S=state.studio,k=b.dataset.st;
  if(k==="comp"||k==="pal"||k==="fmt")S[k]=b.dataset.v;
  else if(k==="y")S.y+=+b.dataset.v;
  else if(k==="sample")S.sample=b.checked;
  else if(k==="png"||k==="svg"){studioSave(k);return true;}
  var sc=$("toolBody").parentNode.scrollTop;renderStudio();$("toolBody").parentNode.scrollTop=sc;return true;
}
/* ---------- search: matching days stay clear on the board, the rest fade ---------- */
function dayMatches(dd){
  var q=state.q.toLowerCase(),key=dateKey(dd.date);
  if(eventsOn(key).some(function(ev){return String(ev.label).toLowerCase().indexOf(q)>=0;}))return true;
  var p=store.plans[key];return !!p&&p.some(function(e){return String(e.label||nameOf(e.k)).toLowerCase().indexOf(q)>=0;});
}
function searchResults(){
  var q=state.q.toLowerCase(),out=[],tk=dateKey(tnow());
  store.events.forEach(function(ev){if(String(ev.label).toLowerCase().indexOf(q)>=0)out.push({key:ev.date,label:ev.label,s:ev.s,e:ev.e});});
  store.series.forEach(function(sr){
    if(String(sr.label).toLowerCase().indexOf(q)<0)return;
    var dt=parseKey(tk>sr.from?tk:sr.from),n=0;while(n++<400&&!occurs(sr,dateKey(dt)))dt=addDays(dt,1);
    if(n<=400)out.push({key:dateKey(dt),label:sr.label,s:sr.s,e:sr.e,rep:sr.rep});
  });
  return out.sort(function(a,b){return a.key<b.key?-1:a.key>b.key?1:a.s-b.s;});
}
function renderSearch(){
  if($("srch").hidden)return;
  if(!state.q){$("qCount").textContent="Type to search your events. Days without a match fade on the board.";$("qList").innerHTML="";return;}
  var r=searchResults();
  $("qCount").textContent=r.length?r.length+(r.length===1?" match":" matches")+(r.length>40?", showing 40":""):"No matches";
  $("qList").innerHTML=r.slice(0,40).map(function(x){var dt=parseKey(x.key);return '<li><button type="button" data-k="'+x.key+'"><small>'+dl(dt)+'</small><span>'+esc(x.label)+' <small>'+fmtRange(x.s,x.e)+(x.rep?' · ↻ next':'')+'</small></span></button></li>';}).join("");
}
function toggleSearch(on){
  $("srch").hidden=!on;$("srchBtn").setAttribute("aria-expanded",String(on));
  if(on){renderSearch();setTimeout(function(){$("q").focus();},20);}
  else if(state.q){state.q="";$("q").value="";drawOverlay();}
}
var qT=0;
$("srchBtn").addEventListener("click",function(){toggleSearch($("srch").hidden);});
$("qClose").addEventListener("click",function(){toggleSearch(false);$("srchBtn").focus();});
$("q").addEventListener("input",function(){clearTimeout(qT);qT=setTimeout(function(){state.q=$("q").value.trim();if(state.view==="year"&&state.q){state.view="month";reloadAll();}drawOverlay();renderSearch();},120);});
$("q").addEventListener("keydown",function(e){if(e.key==="Escape"){e.stopPropagation();toggleSearch(false);$("srchBtn").focus();}});
$("qList").addEventListener("click",function(e){var b=e.target.closest("button[data-k]");if(!b)return;if(state.view==="year")state.view="month";state.anchor=parseKey(b.dataset.k);reloadAll();var bd=document.querySelector(".board");if(bd)bd.scrollIntoView({block:"nearest",behavior:"smooth"});});

/* ---------- the events in view, as a list; swipe left to remove ---------- */
var agOpen=true;try{agOpen=localStorage.getItem("glassplanner.v10.ag")!=="0";}catch(x){}
/* the window card shows one of the owner's photographs: a new one each day, tap for the next */
var ART=Array.from({length:35},function(_,i){return i+1;}).map(function(n){return "../../art/"+(n<10?"0":"")+n+".jpg";}),ARTKEY="glassplanner.v10.art",artOff=0;
try{artOff=+localStorage.getItem(ARTKEY)||0;}catch(x){}
/* pictures on the intentions and free-time cards: matched to the words, changeable, plus your own */
var PICKEY="glassplanner.v10.pics",BUILT=35,picMap={},mine=[];
try{picMap=JSON.parse(localStorage.getItem(PICKEY))||{};}catch(x){}
function picSave(){try{localStorage.setItem(PICKEY,JSON.stringify(picMap));}catch(x){}}
/* what each of the built-in pictures is good for */
var PICTAGS=["calm sky","focus study","sea move water","city make","move outdoor","dusk dream","outdoor travel","calm water",
"outdoor travel","travel plan","outdoor travel","move climb","move energy sea water","sea outdoor","travel plan",
"calm reflect water","city dusk make","dream write sky","night sleep","night city work","city work","write dream sky",
"city friends fun art","tidy design make","energy city work","city work evening","night sleep","night sleep",
"calm water health","friends family love","art create design water","grow care love","write think sky","move energy sea water","write dream art sky"];
var PICWORDS=[["move",/\b(run|jog|gym|work ?out|train|lift|exercis|sport|ride|cycl|bike|steps)/i],["climb",/\b(climb|hill|push|stretch goal)/i],
["outdoor",/\b(walk|hik|outside|outdoor|fresh air|park)/i],["calm",/\b(meditat|breath|calm|rest|relax|yoga|pause|slow|unplug|quiet)/i],
["water",/\b(swim|water|hydrat|bath)/i],["sea",/\b(beach|sea|ocean|surf|sail)/i],["sleep",/\b(sleep|bed|nap|wind down|early night)/i],
["write",/\b(writ|draft|journal|essay|article|post|blog|substack|script|page|think|idea|brainstorm)/i],["study",/\b(read|stud|learn|practi[cs]|course|revis|research|book)/i],
["work",/\b(work|job|ship|launch|meet|email|interview|apply|application|pitch|client|resume|career|invoice|deadline|send|call with)/i],
["make",/\b(build|cod(e|ing)|app\b|prototype|site|website|portfolio|design|fix|make)/i],["tidy",/\b(clean|tidy|organi[sz]|laundry|admin|sort|declutter|taxes|bills?)\b/i],
["art",/\b(photo|paint|draw|art|museum|gallery|music|film|shoot|sketch)/i],["friends",/\b(friend|dinner with|lunch with|party|date night|see )/i],
["family",/\b(family|mom|dad|mum|kids?|son|daughter|wife|husband|partner|parents?|brother|sister|call )/i],["health",/\b(health|eat|cook|meal|doctor|dentist|therap)/i],
["grow",/\b(plant|garden|grow|cook|care)/i],["travel",/\b(travel|trip|flight|pack|visit|book (a|the)|holiday|vacation)/i],["plan",/\b(plan|goal|review|budget|schedule)/i]];
function picN(n){return (n<10?"0":"")+n;}
function picUrl(k){if(!k)return null;if(k.charAt(0)==="b"){var n=+k.slice(1);return n>=1&&n<=BUILT?"../../art/"+picN(n)+".jpg":null;}
  var m=mine.filter(function(x){return x.id===k;})[0];return m?m.url:null;}
function picHash(s){var h=2166136261,i;for(i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;}
function picAuto(text,id,used){
  var want=PICWORDS.filter(function(w){return w[1].test(text||"");}).map(function(w){return w[0];}),best=[],top=0,i;
  if(want.length)for(i=0;i<BUILT;i++){var t=" "+PICTAGS[i]+" ",sc=0;want.forEach(function(w,j){if(t.indexOf(" "+w+" ")>=0)sc+=j?1:2;});if(sc>top){top=sc;best=[];}if(sc===top&&sc>0)best.push("b"+(i+1));}
  if(!best.length){if(mine.length)best=mine.map(function(x){return x.id;});else for(i=0;i<BUILT;i++)best.push("b"+(i+1));}
  var free=best.filter(function(k){return !used[k];});if(free.length)best=free;
  return best[picHash(String(id))%best.length];
}
function picFor(it,used){var k=picMap[it.id];if(!picUrl(k))k=picAuto(it.t,it.id,used);used[k]=1;return k;}
function picFocus(k){return k==="b20"?"50% 38%":k==="b25"?"50% 66%":k==="b17"?"50% 52%":k==="b21"||k==="b26"?"50% 62%":k==="b32"?"50% 48%":"50% 50%";}
/* how bright the picture is under the top bar and under the words, so the clear glass can pick light or smoked */
var picLum={};
function picTone(c,u){
  var set=function(t){if(c.dataset.pic&&picUrl(c.dataset.pic)!==u)return;c.classList.toggle("dkh",t[0]<128);c.classList.toggle("dkp",t[1]<128);};
  if(picLum[u]){set(picLum[u]);return;}
  var im=new Image();im.onload=function(){var cv=document.createElement("canvas");cv.width=cv.height=24;var g=cv.getContext("2d");g.drawImage(im,0,0,24,24);
    var avg=function(y,h){var d=g.getImageData(0,y,24,h).data,s=0,i;for(i=0;i<d.length;i+=4)s+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];return s/(d.length/4);};
    try{set(picLum[u]=[avg(4,6),avg(11,9)]);}catch(x){}};im.src=u;
}
function picPaint(c,k){var u=picUrl(k);if(!u)return;var v='url("'+u+'")';c.classList.add("pic");if(c.style.backgroundImage!==v)c.style.backgroundImage=v;c.style.backgroundPosition=picFocus(k);c.dataset.pic=k;picTone(c,u);}
function slatePics(){
  var el=$("slate");if(!el)return;var used={},cards=[].slice.call(el.querySelectorAll(".sl-card[data-id]")),empty=el.querySelector(".sl-empty");
  cards.sort(function(a,b){return (+a.style.getPropertyValue("--i"))-(+b.style.getPropertyValue("--i"));});
  el.classList.toggle("haspic",!!cards.length||!!empty);
  cards.map(function(c){return store.intents.filter(function(x){return x.id===c.dataset.id;})[0];}).forEach(function(it,i){
    if(!it)return;var c=cards[i];picPaint(c,picFor(it,used));
    var b=c.querySelector(".sl-b"),f=c.querySelector(".sl-f");if(!b||!f||c.querySelector(".sl-pane"))return;
    var p=document.createElement("div");p.className="sl-pane";c.appendChild(p);p.appendChild(b);p.appendChild(f);
    var sc=c.querySelector(".sl-sc"),m=sc&&/^(Intentions|Top 3) · (.*)$/.exec(sc.textContent);if(m){sc.textContent=m[2];var pre=document.createElement("span");pre.className="sl-pre";pre.textContent=m[1]+" · ";sc.insertBefore(pre,sc.firstChild);}
    var h=c.querySelector(".sl-h");if(h){var btn=document.createElement("button");btn.type="button";btn.className="sl-picb";btn.setAttribute("data-pics",it.id);btn.setAttribute("aria-label","Change the picture");btn.innerHTML=PICICO;if(i)btn.tabIndex=-1;h.appendChild(btn);}
  });
  if(empty){var k=picMap["empty|"+el.dataset.pk];picPaint(empty,picUrl(k)?k:picAuto("",el.dataset.pk,{}));}
}
var PICICO='<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3.5"/><circle cx="8.6" cy="10" r="1.7"/><path d="M4.5 18l5.2-5 3.6 3.3 2.7-2.5 4 3.7"/></svg>';
/* your own pictures stay on this device (IndexedDB); nothing is uploaded */
function picDb(cb){if(!window.indexedDB){cb(null);return;}var r;try{r=indexedDB.open("glasspiece-photos",1);}catch(x){cb(null);return;}
  r.onupgradeneeded=function(){r.result.createObjectStore("p",{keyPath:"id"});};r.onsuccess=function(){cb(r.result);};r.onerror=function(){cb(null);};}
function picTake(rec){var u=URL.createObjectURL(rec.blob);mine.push({id:rec.id,url:u});ART.push(u);}
function picFreeRefresh(){var im=document.querySelector(".owcard.art .ow-img"),dd=days[state.sel-1];if(im&&dd){var s=ART[artAt(dd.date)];if(im.getAttribute("src")!==s)im.src=s;}}
function picShrink(file,done){var u=URL.createObjectURL(file),im=new Image();
  im.onload=function(){var s=Math.min(1,1280/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.naturalWidth*s));c.height=Math.max(1,Math.round(im.naturalHeight*s));
    c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(done,"image/jpeg",.82);};
  im.onerror=function(){URL.revokeObjectURL(u);done(null);};im.src=u;}
var picUI=null,picCtx=null;
function picNote(t){var n=picUI&&picUI.querySelector(".pk-note");if(n)n.textContent=t;}
function picAdd(files){
  var list=[].slice.call(files).slice(0,Math.max(0,40-mine.length)),bad=0,n=0;
  if(!list.length){picNote(mine.length>=40?"You can keep up to 40 of your own. Remove one to add another.":"");return;}
  picNote("Adding…");
  picDb(function(db){
    var next=function(){
      var f=list.shift();
      if(!f){picGrid();picNote(bad?bad+(bad===1?" picture":" pictures")+" could not be read or saved.":"Added "+n+". Saved only on this device.");picFreeRefresh();return;}
      picShrink(f,function(blob){
        if(!blob){bad++;next();return;}
        var rec={id:"u"+Date.now().toString(36)+Math.floor(Math.random()*1e4),blob:blob};
        if(!db){picTake(rec);n++;next();return;}
        try{var tx=db.transaction("p","readwrite");tx.objectStore("p").put(rec);tx.oncomplete=function(){picTake(rec);n++;next();};tx.onabort=tx.onerror=function(){bad++;next();};}catch(x){bad++;next();}
      });
    };next();
  });
}
function picRemove(id){
  var m=mine.filter(function(x){return x.id===id;})[0];if(!m)return;
  mine=mine.filter(function(x){return x!==m;});var i=ART.indexOf(m.url);if(i>=0)ART.splice(i,1);
  Object.keys(picMap).forEach(function(k){if(picMap[k]===id)delete picMap[k];});picSave();
  picDb(function(db){if(db)db.transaction("p","readwrite").objectStore("p").delete(id);});
  picGrid();picPick_refresh();setTimeout(function(){URL.revokeObjectURL(m.url);},1500);
}
function picPick_refresh(){renderSlate();picFreeRefresh();}
function picCur(){if(!picCtx)return null;if(picCtx.ow){var dd=days[state.sel-1],n=artAt(dd.date);return n<BUILT?"b"+(n+1):(mine[n-BUILT]||{}).id;}return picMap[picCtx.id]||null;}
function picGrid(){
  if(!picUI)return;var cur=picCur(),g=picUI.querySelector(".pk-grid"),s="",i;
  var cell=function(k,src,label,del){return '<div class="pk-c"><button type="button" class="pk-t" data-k="'+k+'" aria-pressed="'+(k===cur)+'" aria-label="'+label+'"><img src="'+src+'" alt="" loading="lazy" decoding="async"></button>'+(del?'<button type="button" class="pk-x" data-x="'+k+'" aria-label="Remove '+label.toLowerCase()+'">×</button>':'')+'</div>';};
  s+='<label class="pk-add"><input type="file" accept="image/*" multiple><span><b>+</b>Add yours</span></label>';
  mine.forEach(function(m,j){s+=cell(m.id,m.url,"Your picture "+(j+1),true);});
  for(i=1;i<=BUILT;i++)s+=cell("b"+i,ART[i-1].replace(/(\d+\.jpg)$/,"t/$1"),"Picture "+i,false);
  g.innerHTML=s;
  g.querySelector("input").addEventListener("change",function(e){picAdd(e.target.files);e.target.value="";});
  var a=picUI.querySelector(".pk-auto");if(a){a.hidden=!!picCtx.ow;a.setAttribute("aria-pressed",String(!picCtx.ow&&!picMap[picCtx.id]));}
}
function picClose(){if(!picUI)return;var u=picUI,back=picCtx&&picCtx.sel;picUI=null;picCtx=null;u.classList.remove("in");document.removeEventListener("keydown",picKeys,true);
  setTimeout(function(){u.remove();},RM?0:420);var f=back&&document.querySelector(back);if(f)f.focus({preventScroll:true});}
function picKeys(e){if(e.key==="Escape"){e.preventDefault();e.stopPropagation();picClose();return;}
  if(e.key!=="Tab"||!picUI)return;var q=[].slice.call(picUI.querySelectorAll("button:not([hidden]),input"));if(!q.length)return;var a=q[0],z=q[q.length-1];
  if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}
function picOpen(ctx){
  picClose();picCtx=ctx;var u=document.createElement("div");u.className="pk";
  u.innerHTML='<div class="pk-card" role="dialog" aria-modal="true" aria-label="Choose a picture"><div class="pk-h"><b>Picture</b><button type="button" class="pk-auto">Match the words</button><button type="button" class="pk-close" aria-label="Close">×</button></div><p class="pk-note" role="status"></p><div class="pk-grid"></div></div>';
  document.body.appendChild(u);picUI=u;picGrid();document.addEventListener("keydown",picKeys,true);
  u.addEventListener("click",function(e){
    if(e.target===u||e.target.closest(".pk-close")){picClose();return;}
    if(e.target.closest(".pk-auto")){delete picMap[picCtx.id];picSave();picClose();renderSlate();return;}
    var x=e.target.closest("[data-x]");if(x){picRemove(x.dataset.x);return;}
    var t=e.target.closest("[data-k]");if(!t)return;var k=t.dataset.k;
    if(picCtx.ow){var dd=days[state.sel-1],want=k.charAt(0)==="b"?+k.slice(1)-1:BUILT+mine.map(function(m){return m.id;}).indexOf(k);
      artOff=((artOff+want-artAt(dd.date))%ART.length+ART.length)%ART.length;try{localStorage.setItem(ARTKEY,artOff);}catch(y){}picClose();picFreeRefresh();return;}
    picMap[picCtx.id]=k;picSave();picClose();renderSlate();
  });
  void u.offsetWidth;u.classList.add("in");u.querySelector(".pk-close").focus({preventScroll:true});
}
setTimeout(function(){
  var el=$("slate");
  /* capture, so a tap that opens a folded stack is not also read as a tap on the picture */
  if(el)el.addEventListener("click",function(e){
    if(el.dataset.swiped)return;var b=e.target.closest("[data-pics]");
    var c=e.target.closest(".sl-card.front[data-id]");
    if(!b&&(el.classList.contains("slim")||!c||e.target.closest("button,.sl-pane,.sl-h")))return;
    var id=b?b.getAttribute("data-pics"):c.dataset.id;e.stopPropagation();picOpen({id:id,sel:'#slate .sl-picb'});
  },true);
  document.addEventListener("click",function(e){if(e.target.closest(".ow-pics"))picOpen({ow:true,sel:".ow-pics"});});
  picDb(function(db){if(!db)return;var rq=db.transaction("p").objectStore("p").getAll();rq.onsuccess=function(){if(!rq.result.length)return;rq.result.sort(function(a,b){return a.id<b.id?-1:1;}).forEach(picTake);picPick_refresh();};});
},0);
function artAt(d){var n=Math.round(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5)+artOff;return ((n%ART.length)+ART.length)%ART.length;}
function artNext(card){artOff=(artOff+1)%ART.length;try{localStorage.setItem(ARTKEY,artOff);}catch(x){}
  var im=card.querySelector(".ow-img");if(!im)return;var nx=new Image();nx.onload=function(){im.src=nx.src;if(!RM&&im.animate)im.animate([{opacity:0},{opacity:1}],{duration:600,easing:"ease-out"});};nx.src=ART[artAt(days[state.sel-1].date)];}
var BUMPS='<span class="ag-grip" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
function renderAgenda(){
  var box=$("agenda");if(state.view==="year"||state.view==="day"||state.tab!=="glass"){box.hidden=true;return;}
  var rows=[];
  days.forEach(function(dd){var key=dateKey(dd.date);eventsOn(key).slice().sort(function(a,b){return a.s-b.s;}).forEach(function(ev,j){rows.push({dd:dd,key:key,ev:ev,first:j===0});});});
  box.hidden=false;$("agH").textContent=state.view==="week"?"This week":"This month";
  $("agN").textContent=rows.length+(rows.length===1?" event":" events");
  $("agTog").setAttribute("aria-expanded",String(agOpen));
  $("agList").hidden=!agOpen;$("agNote").hidden=!agOpen||!rows.length;
  $("agList").innerHTML=rows.length?rows.map(function(r){var ev=r.ev,wd=DOW[r.dd.date.getDay()],tk=dateKey(tnow());
    return (r.first?'<li class="ag-day" data-k="'+r.key+'"><b>'+wd+' '+r.dd.d+'</b><span>'+(r.key===tk?'Today':MON[r.dd.date.getMonth()].slice(0,3))+'</span></li>':'')+
    '<li data-k="'+r.key+'" data-id="'+esc(ev.id)+'"><span class="bg" aria-hidden="true">'+(ev.sid?'Skip':'Remove')+'</span><button type="button" class="agr" aria-label="'+esc(ev.label)+', '+dateLabel(r.dd)+', '+fmtRange(ev.s,ev.e)+(ev.sid?', repeats':'')+'. Press Delete to remove, Alt and an arrow to move a day.">'+'<span class="ag-x"><span class="ag-lr"><span class="ag-l'+(ev.st===2?' skip':'')+'">'+rankTag(r.key,ev.id)+esc(ev.label)+'</span>'+(ev.sid?'<span class="ag-rep" aria-hidden="true">↻</span>':'')+'</span><span class="ag-t">'+fmtRange(ev.s,ev.e)+'</span></span><span class="ag-m">'+(ev.st===1?'✓':'')+'</span>'+BUMPS+'</button></li>';}).join(""):'<li style="border:0"><p class="note" style="margin:4px 0 8px">No events here yet. Quick add puts them on the board and in this list.</p></li>';
}
/* open and close: the list grows out of its header to its exact height while the rows dissolve in one after another; closing runs the same thing backwards, then the page settles so the header is never left off screen */
var agAn=[];
function agStop(){agAn.forEach(function(a){try{a.cancel();}catch(x){}});agAn=[];var l=$("agList"),n=$("agNote");l.style.overflow="";l.style.height="";n.style.opacity="";}
$("agTog").addEventListener("click",function(){
  agStop();agOpen=!agOpen;try{localStorage.setItem("glassplanner.v10.ag",agOpen?"1":"0");}catch(x){}
  var list=$("agList"),note=$("agNote"),tog=$("agTog");
  if(RM||!list.animate){renderAgenda();return;}
  var EASE_OUT="cubic-bezier(.16,1,.3,1)",EASE_IN="cubic-bezier(.5,0,.75,0)";
  if(agOpen){
    renderAgenda();if(list.hidden)return;
    var h=list.scrollHeight,rows=[].slice.call(list.children,0,9);
    list.style.overflow="hidden";
    agAn.push(list.animate([{height:"0px"},{height:h+"px"}],{duration:520,easing:EASE_OUT,fill:"both"}));
    rows.forEach(function(r,i){agAn.push(r.animate([{opacity:0,transform:"translateY(14px)",filter:"blur(5px)"},{opacity:1,transform:"none",filter:"blur(0px)"}],{duration:460,delay:70+i*38,easing:EASE_OUT,fill:"backwards"}));});
    if(!note.hidden)agAn.push(note.animate([{opacity:0},{opacity:1}],{duration:320,delay:260,easing:"ease-out",fill:"backwards"}));
    var last=agAn[0];last.onfinish=function(){if(agAn[0]===last)agStop();};
  }else{
    var h0=list.offsetHeight,rs=[].slice.call(list.children,0,9);
    $("agTog").setAttribute("aria-expanded","false");$("agN").textContent=$("agN").textContent;
    list.style.overflow="hidden";
    var hh=list.animate([{height:h0+"px"},{height:"0px"}],{duration:380,easing:"cubic-bezier(.65,0,.35,1)",fill:"both"});agAn.push(hh);
    rs.forEach(function(r,i){agAn.push(r.animate([{opacity:1,transform:"none",filter:"blur(0px)"},{opacity:0,transform:"translateY(-8px)",filter:"blur(5px)"}],{duration:200,delay:(rs.length-1-i)*14,easing:EASE_IN,fill:"both"}));});
    if(!note.hidden)agAn.push(note.animate([{opacity:1},{opacity:0}],{duration:160,fill:"both"}));
    var tr=tog.getBoundingClientRect();if(tr.top<0||tr.bottom>innerHeight)window.scrollTo({top:Math.max(0,scrollY+tr.top-16),behavior:"smooth"});
    hh.onfinish=function(){if(agAn[0]===hh){agStop();renderAgenda();}};
  }
});
function agRemove(li){
  var key=li.dataset.k,id=li.dataset.id,ev=findEv(key,id);if(!ev)return;snapshot();
  if(ev.sid){var sr=serOf(id);sr.skip.push(key);delete sr.st[key];}else store.events=store.events.filter(function(x){return x.id!==id;});
  saveStore();reloadAll();toast((ev.sid?"Skipped ":"Removed ")+esc(ev.label)+" on "+dl(parseKey(key)),true);
}
(function(){
  var list=$("agList"),sw=null;
  list.addEventListener("pointerdown",function(e){var li=e.target.closest("li[data-id]");if(!li||(e.pointerType==="mouse"&&e.button!==0)||e.target.closest(".ag-grip"))return;sw={li:li,x:e.clientX,y:e.clientY,dx:0,lock:null,id:e.pointerId};});
  list.addEventListener("pointermove",function(e){
    if(!sw||e.pointerId!==sw.id)return;var dx=e.clientX-sw.x,dy=e.clientY-sw.y;
    if(!sw.lock){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;sw.lock=Math.abs(dx)>Math.abs(dy)*1.4&&dx<0?"x":"y";if(sw.lock==="x"){sw.li.classList.add("drag","on");try{sw.li.setPointerCapture(e.pointerId);}catch(x){}}}
    if(sw.lock!=="x")return;sw.dx=Math.min(0,dx);sw.li.querySelector("button").style.transform="translateX("+sw.dx+"px)";e.preventDefault();
  });
  function end(e){
    if(!sw||e.pointerId!==sw.id)return;var s0=sw;sw=null;if(s0.lock!=="x")return;
    var b=s0.li.querySelector("button"),w=s0.li.offsetWidth;s0.li.classList.remove("drag");s0.li.dataset.swiped="1";setTimeout(function(){delete s0.li.dataset.swiped;},80);
    if(s0.dx<-Math.min(110,w*.3)){b.style.transform="translateX(-"+w+"px)";setTimeout(function(){agRemove(s0.li);},RM?0:180);}
    else{b.style.transform="";s0.li.classList.remove("on");}
  }
  list.addEventListener("pointerup",end);list.addEventListener("pointercancel",end);
  list.addEventListener("click",function(e){
    var li=e.target.closest("li[data-id]");if(!li)return;if(li.dataset.swiped||e.target.closest(".ag-grip")){e.preventDefault();return;}
    var k=li.dataset.k,id=li.dataset.id,sel='#agList li[data-k="'+k+'"][data-id="'+id+'"]>button';holdRow(sel,function(){state.anchor=parseKey(k);reloadAll();});openBlock({id:id,from:$("agList").querySelector(sel.slice(8)),fromSel:sel});
  });
  var mv=null;
  /* days with nothing on them get a slot while a row is in the air */
  function slots(){var have={};[].forEach.call(list.querySelectorAll("li[data-k]"),function(l){have[l.dataset.k]=1;});
    days.forEach(function(dd){var k=dateKey(dd.date);if(have[k])return;var el=document.createElement("li");el.className="ag-slot";el.dataset.k=k;el.textContent=dd.d+" "+DOW[dd.date.getDay()].slice(0,3).toUpperCase()+" · nothing yet";
      var after=[].filter.call(list.children,function(l){return l.dataset.k>k;})[0];list.insertBefore(el,after||null);});}
  function aim(){var y=mv.y,own=mv.li.dataset.k,best=null,bd=1e9;[].forEach.call(list.children,function(l){if(l===mv.li)return;var r=l.getBoundingClientRect(),d=y<r.top?r.top-y:y>r.bottom?y-r.bottom:0;if(d<bd){bd=d;best=l;}});
    var k=best?best.dataset.k:own,me=mv.li.getBoundingClientRect();if(y>=me.top-mv.dy&&y<=me.bottom-mv.dy)k=own;
    mv.to=k;[].forEach.call(list.children,function(l){l.classList.toggle("ag-aim",l!==mv.li&&l.dataset.k===k&&k!==own);});
    mv.tag.textContent=k===own?"Drag to another day":"Move to "+dl(parseKey(k));}
  function follow(){mv.dy=mv.y-mv.y0+(window.scrollY-mv.s0);mv.li.style.transform="translateY("+mv.dy+"px)";aim();}
  function creep(){if(!mv)return;var y=mv.y,v=y<110?-(110-y)/6:y>innerHeight-170?(y-innerHeight+170)/6:0;if(v&&mv.moved){window.scrollBy(0,v);follow();}mv.raf=requestAnimationFrame(creep);}
  function lift(li,y){
    var top=li.getBoundingClientRect().top;slots();window.scrollBy(0,li.getBoundingClientRect().top-top);
    var tag=document.createElement("span");tag.className="ag-tag";tag.setAttribute("role","status");li.appendChild(tag);
    mv={li:li,y0:y,y:y,s0:window.scrollY,dy:0,to:li.dataset.k,tag:tag,moved:false};li.classList.add("lift");
    if(navigator.vibrate)try{navigator.vibrate(12);}catch(x){}aim();mv.raf=requestAnimationFrame(creep);}
  function move(y){mv.y=y;if(Math.abs(y-mv.y0)>5)mv.moved=true;follow();}
  function drop(ok){var m=mv;mv=null;cancelAnimationFrame(m.raf);m.tag.remove();m.li.dataset.swiped="1";setTimeout(function(){delete m.li.dataset.swiped;},350);
    var from=m.li.dataset.k,go=ok&&m.moved&&m.to!==from,top=m.li.getBoundingClientRect().top-m.dy;
    m.li.classList.remove("lift");m.li.style.transform="";
    if(go&&moveEv(from,m.li.dataset.id,m.to))return;
    [].forEach.call(list.querySelectorAll(".ag-slot"),function(l){l.remove();});[].forEach.call(list.children,function(l){l.classList.remove("ag-aim");});window.scrollBy(0,m.li.getBoundingClientRect().top-top);}
  function gripLi(e){var g=e.target.closest&&e.target.closest(".ag-grip");return g?g.closest("li[data-id]"):null;}
  function finger(e){return [].filter.call(e.changedTouches,function(t){return mv&&t.identifier===mv.id;})[0];}
  list.addEventListener("touchstart",function(e){var li=gripLi(e);if(!li||mv)return;e.preventDefault();var t=e.changedTouches[0];lift(li,t.clientY);mv.id=t.identifier;},{passive:false});
  list.addEventListener("touchmove",function(e){if(!mv)return;e.preventDefault();var t=finger(e);if(t)move(t.clientY);},{passive:false});
  list.addEventListener("touchend",function(e){if(mv&&finger(e)){e.preventDefault();drop(true);}},{passive:false});
  list.addEventListener("touchcancel",function(e){if(mv&&finger(e))drop(false);});
  list.addEventListener("pointerdown",function(e){var li=gripLi(e);if(!li||mv||e.pointerType!=="mouse"||e.button!==0)return;e.preventDefault();lift(li,e.clientY);mv.id="mouse";try{list.setPointerCapture(e.pointerId);}catch(x){}});
  list.addEventListener("pointermove",function(e){if(mv&&mv.id==="mouse"){move(e.clientY);e.preventDefault();}});
  list.addEventListener("pointerup",function(){if(mv&&mv.id==="mouse")drop(true);});
  list.addEventListener("pointercancel",function(){if(mv&&mv.id==="mouse")drop(false);});
  list.addEventListener("keydown",function(e){var li=e.target.closest("li[data-id]");if(li&&e.altKey&&(e.key==="ArrowUp"||e.key==="ArrowDown")){e.preventDefault();moveEv(li.dataset.k,li.dataset.id,dateKey(addDays(parseKey(li.dataset.k),e.key==="ArrowUp"?-1:1)));}});
  list.addEventListener("keydown",function(e){if((e.key==="Delete"||e.key==="Backspace")&&e.target.matches("li[data-id]>button")){e.preventDefault();agRemove(e.target.closest("li"));}});
})();

/* ---------- drag an event from the day panel onto another day on the board ---------- */
(function(){
  var dr=null;
  $("detail").addEventListener("pointerdown",function(e){
    var g=e.target.closest(".evgrip");if(!g||dr||state.view==="year")return;e.preventDefault();
    var key=dateKey(days[state.sel-1].date),ev=findEv(key,g.dataset.id);if(!ev)return;
    var gh=document.createElement("div");gh.className="ghost";gh.textContent=ev.label;document.body.appendChild(gh);
    dr={id:ev.id,key:key,gh:gh,pid:e.pointerId,g:g};try{g.setPointerCapture(e.pointerId);}catch(x){}move(e);
  });
  function move(e){
    if(!dr||e.pointerId!==dr.pid)return;dr.gh.style.left=e.clientX+"px";dr.gh.style.top=e.clientY+"px";
    var r=svg.getBoundingClientRect(),inB=e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom,t=inB?hit(e):{i:null},d=t.i!=null?t.i+1:null;
    if(d!==state.dropD){state.dropD=d;drawOverlay();}
    if(e.clientY<70)window.scrollBy(0,-14);else if(e.clientY>innerHeight-70)window.scrollBy(0,14);
  }
  function end(e,cancel){
    if(!dr||e.pointerId!==dr.pid)return;var d=dr;dr=null;d.gh.remove();var to=state.dropD;state.dropD=null;drawOverlay();
    if(!cancel&&to&&days[to-1]&&dateKey(days[to-1].date)!==d.key)moveEv(d.key,d.id,dateKey(days[to-1].date));
  }
  $("detail").addEventListener("pointermove",move);
  $("detail").addEventListener("pointerup",function(e){end(e,false);});
  $("detail").addEventListener("pointercancel",function(e){end(e,true);});
})();

/* ---------- first-run tour ---------- */
var TOUR=[
  {t:"Your day is one glass column",p:"Top to bottom runs midnight to midnight, and wider black means a busier time. The timeline beside it uses the same clock. Tap an empty time to add a block; tap a block to change it.",hl:".board"},
  {t:"Or just type it",p:"Tap an empty time and type plain words, like “Gym every Monday 7am” or “Lunch with Sam tomorrow 12:30-1:30”. The time, day and repeat fill in for you.",hl:"#svg"},
  {t:"Day, Week, Month, Year",p:"Switch with the buttons at the top of the glass. Tap a day to see its blocks; double-tap it to open it. On a phone you can also pinch to zoom and swipe to move in time.",hl:".lvseg"},
  {t:"Sky, Reflection and Studio",p:"They open over the calendar for the date and place you are looking at. Sky: can you see the Moon tonight. Reflection: your goals and follow-through. Studio: your year as artwork.",hl:'.dock'}],ti=0,thl=null;
function tourShow(){
  if(thl){thl.classList.remove("tour-hl");thl=null;}
  var st=TOUR[ti];$("tourT").textContent=st.t;$("tourP").textContent=st.p;
  $("tourD").innerHTML=TOUR.map(function(x,j){return '<i class="'+(j===ti?'on':'')+'"></i>';}).join("");
  $("tourNext").textContent=ti===TOUR.length-1?"Done":"Next";
  var el=document.querySelector(st.hl);if(el&&el.offsetParent!==null){thl=el;el.classList.add("tour-hl");el.scrollIntoView({block:"center",behavior:RM?"auto":"smooth"});}
  $("tour").hidden=false;$("tourNext").focus({preventScroll:true});
}
function tourEnd(){if(thl){thl.classList.remove("tour-hl");thl=null;}$("tour").hidden=true;try{localStorage.setItem("glassplanner.v10.tour","1");}catch(x){}}
function startTour(){ti=0;if(state.tab!=="glass"||state.view!=="day")setLevel("day",null,null);tourShow();}
$("tourNext").addEventListener("click",function(){if(ti>=TOUR.length-1)tourEnd();else{ti++;tourShow();}});
$("tourSkip").addEventListener("click",tourEnd);

/* ---------- keys anywhere: left and right move a day (a year in Year view); Escape closes things ---------- */
document.addEventListener("keydown",function(e){
  if(e.defaultPrevented)return;
  var tg=e.target||{},tag=(tg.tagName||"").toUpperCase();
  if(e.key==="Escape"){
    if(!$("tour").hidden){tourEnd();return;}
    if(!$("about").hidden){closeAbout();return;}
    if(tmEl&&!tmEl.hidden&&!tmEl._shut){tmClose();return;}
    if(!$("more").hidden){closeMore();return;}
    if(!$("peek").hidden){hidePeek();return;}
    if(state.tool&&!state.blk){closeTool();return;}
    if(fd.open||lv.on)return;
    if(state.spEd){closeSpan();return;}
    if(state.blk){closeBlock();return;}
    if(state.newAct){state.newAct=false;if(state.blkHold){state.blk=state.blkHold;state.blkHold=null;}renderSheet();return;}
    if(!$("srch").hidden){toggleSearch(false);return;}
    return;
  }
  if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(tag)||tg===svg||tg.isContentEditable||fd.open||lv.on||!$("more").hidden||!$("about").hidden||state.tool||e.altKey||e.metaKey||e.ctrlKey)return;
  var dlt=e.key==="ArrowLeft"?-1:1;e.preventDefault();
  if(state.view==="year"||state.tab==="reflect"){shift(dlt);return;}
  state.anchor=addDays(days[state.sel-1].date,dlt);reloadAll();
});
/* ---------- sync to your Claude account when the page is published; this device always keeps a copy ---------- */
var sync={ref:null,status:"local",timer:0,busy:false,dirty:false},dlr=null;
var SYNCMSG={local:"Saved on this device only.",syncing:"Syncing…",synced:"Synced to your account. Your other devices get changes automatically.",offline:"Can’t reach sync right now. Changes are saved here and sync when it returns.",big:"Too large to sync. Changes stay on this device."};
function paintSync(){var el=$("syncNote");if(!el)return;var c=sync.status==="synced"?"on":sync.status==="syncing"?"busy":(sync.status==="offline"||sync.status==="big")?"off":"";el.innerHTML='<i class="'+c+'" aria-hidden="true"></i><span></span>';el.lastChild.textContent=SYNCMSG[sync.status]||"";}
function setSync(st){sync.status=st;paintSync();}
function queueSync(now){if(!sync.ref)return;clearTimeout(sync.timer);sync.timer=setTimeout(flushSync,now?60:900);}
function flushSync(){
  if(!sync.ref)return;if(sync.busy){sync.dirty=true;return;}
  sync.busy=true;setSync("syncing");
  Promise.resolve().then(function(){return sync.ref.set({data:JSON.parse(JSON.stringify(storeData())),rev:store.rev||0});}).then(function(){
    sync.busy=false;if(sync.dirty){sync.dirty=false;flushSync();}else setSync("synced");
  },function(e){
    sync.busy=false;
    if(e&&e.code==="invalid_argument"){setSync("big");sync.ref=null;}
    else{setSync("offline");clearTimeout(sync.timer);sync.timer=setTimeout(flushSync,15000);}
  });
}
function onRemote(snap){
  if(snap&&snap.metadata&&snap.metadata.hasPendingWrites)return;
  var d=snap&&snap.exists?snap.data():null;
  if(!d||!d.data){if(store.rev)queueSync(true);else setSync("synced");return;}
  var rr=+d.rev||0;
  if(rr>(store.rev||0)){
    var keep={loc:store.loc,place:store.place};applyData(d.data);store.rev=rr;
    if(!d.data.loc){store.loc=keep.loc;if(keep.place)store.place=keep.place;}
    saveLocal();
    var busy=document.activeElement&&/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)&&$("sheet").contains(document.activeElement);
    if(!busy)reloadAll();
    setSync("synced");
  }else if(rr<(store.rev||0))queueSync(true);
  else setSync("synced");
}
function initSync(){
  var C=window.claude;if(!C||typeof C.use!=="function"){setSync("local");return;}
  Promise.all([C.use("user"),C.use("db")]).then(function(r){
    var user=r[0],db=r[1];if(!user||!db){setSync("local");return null;}
    return Promise.resolve(user.id()).then(function(id){
      if(!id){setSync("local");return;}
      var ref=db.collection("data/users/"+id).doc("planner");sync.ref=ref;setSync("syncing");
      var t=setTimeout(function(){if(sync.status==="syncing")setSync("offline");},10000);
      ref.onSnapshot(function(snap){if(!(snap&&snap.metadata&&snap.metadata.fromCache))clearTimeout(t);onRemote(snap);},function(err){clearTimeout(t);setSync(err&&err.code==="revoked"?"local":"offline");});
    });
  }).catch(function(){setSync("local");});
  Promise.resolve(C.use("downloads")).then(function(d){dlr=d||null;}).catch(function(){});
  Promise.resolve(C.use("dictation")).then(function(d){
    if(!d)return;dict=d;var mb=$("qaMic");if(mb)mb.hidden=false;
    d.onPartial(function(x){dictText(dictBase+x.text);});
    d.onFinal(function(x){dictBase=(dictBase+x.text).trim()+" ";dictText(dictBase.trim());});
    d.onState(function(x){dictOn=x.state==="listening";var b=$("qaMic");if(b)b.classList.toggle("on",dictOn);});
  }).catch(function(){});
}
/* ---------- backup and import ---------- */
function saveBackup(){
  var name="Glasspiece backup "+dateKey(tnow())+".json",txt=JSON.stringify({app:"glass-day-planner",version:8,store:storeData()},null,1);
  if(dlr){dlr.save({filename:name,data:txt}).then(function(){toast("Backup saved",false);},function(e){if(!e||e.code!=="declined")toast("Couldn’t save the backup. Try again.",false);});return;}
  try{var u=URL.createObjectURL(new Blob([txt],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u);},4000);toast("Backup saved to your downloads",false);}
  catch(e){toast("This view can’t save files. Open the downloaded planner to make a backup.",false);}
}
function mergeData(o){
  var n=0,src=o&&o.store?o.store:o;if(!src||typeof src!=="object")throw new Error("bad");
  if(src.plans&&typeof src.plans==="object")Object.keys(src.plans).forEach(function(k){if(KEYRE.test(k)&&Array.isArray(src.plans[k])&&src.plans[k].length===24&&!store.plans[k]){store.plans[k]=src.plans[k];}});
  (Array.isArray(src.events)?src.events:[]).map(normEv).filter(Boolean).forEach(function(ev){if(!store.events.some(function(x){return x.id===ev.id;})){store.events.push(ev);n++;}});
  (Array.isArray(src.series)?src.series:[]).map(normSer).filter(Boolean).forEach(function(sr){if(!store.series.some(function(x){return x.id===sr.id;})){store.series.push(sr);n++;}});
  (Array.isArray(src.intents)?src.intents:[]).map(normInt).filter(Boolean).forEach(function(it){if(!store.intents.some(function(x){return x.id===it.id;})&&store.intents.filter(function(x){return x.sc===it.sc&&x.key===it.key;}).length<3){store.intents.push(it);n++;}});
  (Array.isArray(src.spans)?src.spans:[]).map(normSpan).filter(Boolean).forEach(function(sp){if(store.spans.length<SPAN_MAX&&!store.spans.some(function(x){return x.id===sp.id||(x.t===sp.t&&x.a===sp.a&&x.b===sp.b);})){store.spans.push(sp);n++;}});
  (Array.isArray(src.acts)?src.acts:[]).forEach(function(a){if(a&&a.k&&a.name&&!store.acts.some(function(x){return x.k===a.k;})){store.acts.push(a);n++;}});
  (Array.isArray(src.egoals)?src.egoals:[]).forEach(function(g){if(g&&g.id&&g.title&&store.egoals.length<12&&!store.egoals.some(function(x){return x.id===g.id;})){store.egoals.push({id:String(g.id),title:String(g.title).slice(0,60),target:clamp(Math.floor(+g.target||0),0,9999)});n++;}});
  if(src.goals&&typeof src.goals==="object")Object.keys(src.goals).forEach(function(k){if(!(k in store.goals)&&isFinite(src.goals[k])){store.goals[k]=+src.goals[k];n++;}});
  applyActs();n+=migratePlans();var d=dedupe();return Math.max(0,n-d);
}
/* ---------- sample events: every id starts with demo-, so one tap removes them ---------- */
function demoPresent(){return store.events.some(function(e){return e.id.indexOf("demo-")===0;})||store.series.some(function(x){return x.id.indexOf("demo-")===0;})||store.spans.some(function(x){return x.id.indexOf("demo-")===0;});}
function addDemo(dt){
  if(demoPresent())return 0;
  var y=dt.getFullYear(),n=0;
  /* small seeded random: the same year always gives the same sample, so it looks the same on every device */
  var rs=y*7919+13,rnd=function(){rs=(rs+0x6D2B79F5)|0;var t=Math.imul(rs^(rs>>>15),1|rs);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
  var pick=function(a){return a[Math.floor(rnd()*a.length)];};
  /* [label, activity, start minute, end minute] by slot. Slots do not overlap the weekly routines below. */
  var WD={
    lunch:[["Lunch with Sam","meal",720,780],["Lunch with Ana","meal",735,780],["Lunch walk","move",735,780],["Reading at the cafe","learn",720,780],["Salad bar and emails","meal",735,780]],
    pm:[["Design review","meet",975,1020],["Piano lesson","learn",1035,1080],["Grocery run","chores",1050,1095],["Write-up","focus",975,1080],["Call with mom","social",1035,1065],["Language practice","learn",990,1050],["Client call","meet",975,1035],["Inbox zero","chores",1005,1050]],
    eve1:[["Gym","move",1095,1155],["Swim","move",1110,1170],["Errands","chores",1095,1140],["Pottery class","learn",1095,1170],["Dog park","move",1110,1155]],
    eve2:[["Dinner with friends","meal",1170,1260],["Movie night","leisure",1200,1335],["Book club","social",1170,1260],["Cook and jazz","leisure",1185,1275],["Spanish class","learn",1170,1230],["Board games","social",1200,1290]],
    late:[["Wind down","leisure",1290,1350],["Journal","leisure",1290,1320],["Read in bed","leisure",1305,1365]]
  };
  var WE={
    sat:[["Farmers market","chores",630,690],["Brunch","meal",705,795],["Hike in the park","move",840,990],["Museum visit","leisure",870,990],["Dinner out","meal",1140,1260],["Movie","leisure",1275,1395],["Band rehearsal","social",1020,1110]],
    sun:[["Long run","move",480,570],["Slow brunch","meal",630,720],["Piano practice","learn",840,900],["Family call","social",990,1035],["Meal prep","chores",1050,1140],["Plan the week","focus",1200,1245],["Beach walk","move",780,900],["Friends for dinner","meal",1110,1230]]
  };
  var put=function(date,r,i){var key=dateKey(date),k=r[1],j=Math.floor(rnd()*3-1)*15;store.events.push({id:"demo-"+key+"-"+i,date:key,k:k,label:r[0],f:ACTS[k].flow,s:r[2]+j,e:r[3]+j,st:0});n++;};
  var d0=new Date(y,0,1),d1=new Date(y+1,0,1);
  for(var d=new Date(d0),i=0;d<d1;d=addDays(d,1),i=0){
    var wd=d.getDay(),r;
    if(wd===0||wd===6){
      var pool=(wd===6?WE.sat:WE.sun).slice();
      var cnt=3+Math.floor(rnd()*2);
      while(cnt-->0&&pool.length){r=pool.splice(Math.floor(rnd()*pool.length),1)[0];
        var clash=store.events.some(function(e){return e.date===dateKey(d)&&e.s<r[3]&&r[2]<e.e;});if(!clash)put(d,r,i++);}
    }else{
      if(rnd()<.6)put(d,pick(WD.lunch),i++);
      if(rnd()<.88)put(d,pick(WD.pm),i++);
      if(rnd()<.5)put(d,pick(WD.eve1),i++);
      if(rnd()<.78)put(d,pick(WD.eve2),i++);
      if(rnd()<.3)put(d,pick(WD.late),i++);
    }
  }
  /* de-overlap: two singles that touch on one day keep the first, so slats stay clean */
  var byDay={};store.events=store.events.filter(function(e){if(e.id.indexOf("demo-")!==0)return true;var a=byDay[e.date]||(byDay[e.date]=[]);for(var q=0;q<a.length;q++)if(e.s<a[q].e&&a[q].s<e.e){n--;return false;}a.push(e);return true;});
  /* weekly routines: repeating blocks, which also show the repeat feature */
  var first=function(wd){for(var dd=1;dd<=7;dd++)if(new Date(y,0,dd).getDay()===wd)return dateKey(new Date(y,0,dd));};
  [["standup","Standup","meet",570,585,"x",1],["sync-mon","Team sync","meet",600,645,"w",1],["run-tue","Morning run","move",405,450,"w",2],["run-thu","Morning run","move",405,450,"w",4],
   ["deep-mon","Deep work","focus",810,960,"w",1],["deep-wed","Deep work","focus",810,960,"w",3],["plan-fri","Weekly planning","focus",900,960,"w",5],["yoga-sat","Yoga","move",540,600,"w",6]].forEach(function(r){
    store.series.push({id:"demo-s-"+r[0],k:r[2],label:r[1],f:ACTS[r[2]].flow,s:r[3],e:r[4],rep:r[5],from:r[5]==="x"?dateKey(d0):first(r[6]),skip:[],st:{}});n++;});
  /* spans: long bars across the year, two of them drawn as imported (dashed) */
  var SP=[[0,1,0,3,"New year reset"],[0,12,0,16,"Planning week"],[1,9,1,13,"Portfolio sprint"],[1,20,1,22,"Weekend away"],[2,9,2,20,"Launch push"],[3,3,3,6,"Spring trip","ics"],[4,11,4,15,"Conference"],
    [5,5,5,7,"Visit family"],[5,22,6,3,"Summer project"],[6,12,6,19,"Beach holiday","ics"],[7,24,7,28,"Design residency"],[8,14,8,18,"Quarter review"],[9,5,9,9,"Fall retreat"],[9,23,9,25,"Film festival"],
    [10,11,10,14,"Workshop"],[10,26,10,30,"Thanksgiving"],[11,14,11,18,"Year-end push"],[11,24,11,31,"Holiday break"]];
  var an=dateKey(dt);
  SP.forEach(function(r,i){var o={id:"demo-sp-"+i,a:dateKey(new Date(y,r[0],r[1])),b:dateKey(new Date(y,r[2],r[3])),t:r[4]};if(r[5]==="ics"){o.src="ics";o.cal="Sample calendar";}var sp=normSpan(o);if(sp)store.spans.push(sp);});
  [["Focus sprint",-1,2],["Guest in town",3,5,"ics"]].forEach(function(r,i){var o={id:"demo-sp-a"+i,a:dateKey(addDays(dt,r[1])),b:dateKey(addDays(dt,r[2])),t:r[0]};if(r[3]){o.src="ics";o.cal="Sample calendar";}var sp=normSpan(o);if(sp)store.spans.push(sp);});
  return n;
}
function removeDemo(){store.spans=store.spans.filter(function(x){return x.id.indexOf("demo-")!==0;});store.events=store.events.filter(function(e){return e.id.indexOf("demo-")!==0;});store.series=store.series.filter(function(x){return x.id.indexOf("demo-")!==0;});}
var MARK={d:"M688.0 338.0 670.0 390.0 635.0 457.0 625.0 490.0 619.0 531.0 620.0 577.0 629.0 621.0 638.0 645.0 670.0 704.0 688.0 756.0 690.0 754.0 691.0 485.0 690.0 340.0ZM2.0 324.0 1.0 569.0 5.0 575.0 5.0 744.0 1.0 750.0 1.0 763.0 5.0 766.0 22.0 713.0 52.0 653.0 64.0 622.0 74.0 574.0 75.0 526.0 71.0 493.0 61.0 456.0 47.0 424.0 18.0 372.0 10.0 350.0 5.0 325.0ZM515.0 194.0 500.0 217.0 487.0 227.0 462.0 240.0 439.0 262.0 434.0 258.0 434.0 238.0 429.0 231.0 429.0 173.0 427.0 171.0 412.0 186.0 376.0 197.0 351.0 214.0 346.0 210.0 346.0 198.0 343.0 196.0 342.0 212.0 337.0 216.0 310.0 199.0 280.0 190.0 262.0 173.0 260.0 175.0 259.0 194.0 255.0 200.0 255.0 233.0 259.0 239.0 259.0 255.0 256.0 258.0 251.0 258.0 231.0 234.0 192.0 212.0 175.0 190.0 173.0 192.0 173.0 211.0 169.0 217.0 168.0 238.0 169.0 292.0 172.0 298.0 173.0 359.0 170.0 362.0 163.0 359.0 158.0 341.0 143.0 314.0 104.0 271.0 95.0 254.0 88.0 233.0 82.0 243.0 81.0 379.0 86.0 386.0 86.0 730.0 81.0 742.0 82.0 855.0 86.0 859.0 90.0 858.0 98.0 829.0 108.0 809.0 144.0 760.0 156.0 736.0 163.0 710.0 170.0 707.0 173.0 710.0 173.0 754.0 168.0 762.0 168.0 917.0 171.0 920.0 176.0 919.0 180.0 906.0 188.0 892.0 203.0 877.0 229.0 861.0 241.0 849.0 252.0 831.0 257.0 831.0 260.0 834.0 260.0 844.0 255.0 851.0 255.0 926.0 262.0 936.0 282.0 914.0 311.0 904.0 336.0 889.0 341.0 893.0 343.0 907.0 346.0 905.0 347.0 896.0 352.0 892.0 371.0 906.0 406.0 920.0 416.0 929.0 427.0 946.0 429.0 944.0 429.0 914.0 433.0 908.0 434.0 846.0 439.0 842.0 446.0 847.0 460.0 864.0 489.0 882.0 506.0 901.0 513.0 919.0 517.0 918.0 517.0 899.0 521.0 893.0 522.0 789.0 521.0 778.0 517.0 772.0 517.0 733.0 522.0 726.0 522.0 559.0 517.0 552.0 516.0 531.0 513.0 529.0 449.0 530.0 432.0 535.0 424.0 530.0 370.0 530.0 343.0 541.0 343.0 618.0 366.0 627.0 401.0 628.0 411.0 631.0 422.0 639.0 428.0 653.0 429.0 686.0 426.0 702.0 421.0 711.0 411.0 721.0 390.0 730.0 377.0 732.0 352.0 730.0 347.0 724.0 345.0 711.0 342.0 713.0 342.0 724.0 337.0 728.0 315.0 723.0 289.0 708.0 273.0 692.0 262.0 673.0 259.0 643.0 257.0 641.0 255.0 643.0 255.0 659.0 252.0 662.0 247.0 662.0 241.0 656.0 228.0 630.0 219.0 601.0 215.0 576.0 216.0 530.0 225.0 493.0 243.0 456.0 246.0 453.0 252.0 453.0 255.0 456.0 255.0 465.0 257.0 467.0 260.0 463.0 262.0 446.0 273.0 427.0 291.0 409.0 310.0 398.0 327.0 393.0 338.0 394.0 341.0 398.0 341.0 421.0 343.0 425.0 346.0 425.0 347.0 418.0 363.0 402.0 377.0 394.0 398.0 389.0 423.0 390.0 428.0 394.0 430.0 423.0 433.0 423.0 434.0 416.0 450.0 401.0 469.0 392.0 494.0 390.0 515.0 393.0 521.0 387.0 527.0 387.0 530.0 390.0 531.0 418.0 539.0 449.0 581.0 526.0 592.0 566.0 592.0 598.0 586.0 626.0 572.0 657.0 550.0 691.0 537.0 717.0 531.0 741.0 531.0 768.0 537.0 791.0 545.0 807.0 582.0 853.0 594.0 877.0 600.0 901.0 602.0 903.0 604.0 901.0 604.0 877.0 609.0 870.0 610.0 640.0 605.0 630.0 605.0 514.0 609.0 508.0 610.0 387.0 609.0 300.0 604.0 293.0 604.0 249.0 602.0 247.0 599.0 251.0 595.0 268.0 585.0 289.0 545.0 341.0 537.0 358.0 532.0 379.0 527.0 383.0 522.0 379.0 522.0 249.0 517.0 239.0 517.0 196.0Z",P:87,W:84,H:1108,w:693};

/* the Glasspiece mark: eight slats and the black shape that makes a G. markGroup draws it in poster colours. */
var mkN=0;
var MK={d:"M485.7 676L478.8 688.2L467.7 701L459.7 706.3L448.6 711L437.4 712.1L413.6 707.8L404.6 701.5L400.8 702.5L399.8 706.8L399.8 835.1L403 861.6L410.9 881.2L425.2 899.3L448.6 922.6L463.9 942.7L475.6 964.5L487.8 999.5L489.9 994.7L487.8 677.1ZM583.8 617.7L571.6 647.9L556.7 669.7L546.1 680.3L532.9 689.8L517 697.8L503.2 702L500 706.3L499.5 806.5L501.1 818.7L504.2 828.7L513.8 845.2L522.3 854.2L551.4 874.9L565.7 888.1L574.8 900.8L583.8 919.4L585.9 919.9L587 914.1L587 887.6L585.9 881.8L585.4 618.2ZM301.7 585.9L300.6 588.5L300.6 897.1L301.7 899.3L304.3 897.7L310.7 885.5L319.7 877L330.9 872.7L343.6 873.8L360 882.3L368 890.2L378 905.1L382.8 914.1L386 924.2L388.1 926.3L390.2 923.6L389.7 689.8L388.7 672.3L386 670.7L376.5 680.8L368.5 681.3L359.5 679.2L347.3 671.3L331.9 654.3L319.2 633.6L307.5 603.4L304.3 588.5ZM575.8 487.8L563.6 492.6L540.8 504.2L533.9 514.3L531.8 524.9L535.5 537.6L547.7 550.4L564.2 558.3L573.7 561L582.2 561L585.9 558.3L587 554.1L587 495.8L585.9 491.5L582.7 488.3ZM609.2 487.3L599.2 491L596.5 496.3L596.5 745L598.6 763.5L602.9 776.2L611.9 790.6L627.8 805.9L652.2 824L664.9 836.7L676 852.6L683.5 868.5L686.1 869.6L687.2 849.9L686.1 840.4L686.1 493.1L682.4 487.8L678.7 486.7ZM2.7 290L1.1 292.2L0 318.1L0 710L1.1 713.7L3.2 712.6L11.1 675.5L19.1 653.2L32.3 626.7L57.8 584.3L68.9 559.4L76.4 532.9L79.5 501.1L76.9 466.1L73.7 449.6L68.9 434.8L59.4 413L29.2 368.5L19.1 349.4L10.6 325.6L4.2 292.7ZM881.8 281L875.4 316L865.9 348.4L848.4 383.4L821.8 425.2L812.3 448.6L809.1 461.3L806.5 482L806.5 509.5L809.7 532.9L816 556.2L827.7 582.2L852.1 624.1L867.4 655.4L874.9 675.5L881.8 706.8L883.9 708.4L884.9 703.6L884.9 308.6L883.9 283.7ZM102.3 210L100.2 212.6L99.2 241.8L99.2 785.3L100.2 796.4L101.8 799.6L103.4 798L107.1 785.3L114 768.8L125.7 749.2L134.7 738.1L164.4 707.3L177.6 688.2L185.6 667.6L188.2 644.8L188.2 349.4L185.6 325L180.3 309.7L171.8 294.8L159.1 280L134.1 259.3L119.8 243.9L108.2 224.8L105 214.2ZM783.1 172.9L775.2 205.2L766.7 225.9L751.3 249.2L728.5 277.3L711.6 295.9L703.6 311.2L698.8 329.3L697.2 349.9L698.3 361.6L698.8 478.3L698.3 647.9L702 674.4L710.5 695.1L720 708.9L741.8 731.7L764.1 760.3L774.1 779.4L781 799L783.7 810.7L785.8 813.4L787.4 803.3L786.3 774.7L785.8 190.3L784.2 173.9ZM682.9 129.9L680.3 133.1L673.9 148.5L662.8 163.8L655.4 171.3L630.4 188.2L605.5 210L599.2 221.6L594.9 239.1L595.4 378.6L597.6 381.8L601.8 381.8L619.3 375.9L631.5 375.4L650.1 379.1L661.7 384.4L672.3 391.8L681.3 401.4L684 401.9L686.1 397.1L684.5 132.6ZM287.4 118.2L285.3 120.4L281.5 134.1L275.2 149.5L267.8 162.2L246.6 185.6L225.3 202.5L210 218.5L204.7 228.5L199.9 248.1L200.4 849.9L201.5 865.3L202.5 866.9L205.2 865.9L215.3 841.5L225.9 826.6L239.1 813.4L265.6 793.2L277.8 780L285.3 766.2L289 748.7L288.4 120.4ZM581.7 82.2L572.6 100.2L566.8 108.2L552 122.5L527 139.4L506.4 158L501.1 168.6L497.9 180.8L496.8 219L497.9 224.3L498.4 310.2L501.6 312.8L520.1 317.1L531.3 321.3L553 334.6L566.3 347.8L575.3 361.1L580.1 371.7L582.7 373.8L584.8 371.2L585.4 255L584.3 249.2L584.3 84.8L583.2 82.2ZM384.9 58.9L381.8 63.1L371.7 87L355.8 106.6L335.1 120.9L309.1 129.9L302.8 136.3L300.6 141.6L299.6 153.2L299.6 396.6L301.7 416.2L304.3 413L310.7 391.8L319.2 373.3L329.8 357.4L342 344.1L351.5 336.7L363.2 331.9L371.2 331.4L375.9 332.4L386 340.4L388.1 337.2L386.5 64.7ZM484.6 0L473.5 32.3L462.9 53.6L449.1 72.6L439.6 82.2L437.4 85.9L414.1 106.6L404.6 123L400.3 135.7L397.7 152.7L398.7 312.8L400.3 314.4L403 313.9L414.1 307L430 302.2L443.8 301.7L457.6 304.9L466.1 309.1L476.7 319.2L483 329.3L486.2 330.9L487.8 324.5L486.2 1.1Z",w:885.5};
function markGroup(x,y,h,fg){return '<g transform="translate('+x+' '+y+') scale('+(h/1000).toFixed(5)+')"><path fill="'+fg+'" d="'+MK.d+'"/></g>';}
function markW(h){return h*MK.w/1000;}
function openAbout(){var a=$("about");if(!a.hidden&&!a._shut)return;state.aboutPrev=document.activeElement;reveal(a);document.body.classList.add("more-open");$("aboutClose").focus({preventScroll:true});}
function closeAbout(){var a=$("about");if(a.hidden||a._shut)return;shut(a);if($("more").hidden||$("more")._shut)document.body.classList.remove("more-open");if(state.aboutPrev&&state.aboutPrev.focus)state.aboutPrev.focus({preventScroll:true});}
function reloadAll(){placeSync();state.editing=null;state.hover=null;clearSel();state.copyOpen=false;state.moving=null;loadRange();drawBoard();renderDetail();renderSheet();refresh();renderAgenda();renderSearch();}
function shift(delta){
  var a=state.anchor;hidePeek();
  if(state.view==="year"||state.tab==="reflect"){state.anchor=new Date(a.getFullYear()+delta,a.getMonth(),Math.min(a.getDate(),28));}
  else if(state.view==="day"||state.tab==="sky")state.anchor=addDays(a,delta);
  else if(state.view==="month"){
    var t=new Date(a.getFullYear(),a.getMonth()+delta,1),last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();
    state.anchor=new Date(t.getFullYear(),t.getMonth(),Math.min(a.getDate(),last));
  }else state.anchor=addDays(a,7*delta);
  if(state.view==="year"&&state.tab==="glass")state.ySel=state.anchor.getMonth();
  reloadAll();if(state.tab==="glass")playSlide(delta);
}
$("prev").addEventListener("click",function(){shift(-1);});
$("next").addEventListener("click",function(){shift(1);});
$("backWeek").addEventListener("click",function(){var dd=days[state.sel-1];setLevel("week",dd?dd.date:null,"out");var bd0=document.querySelector(".board-col");if(bd0)bd0.scrollIntoView({block:"start",behavior:RM?"auto":"smooth"});});
$("today").addEventListener("click",function(){var t=tnow(),d=new Date(t.getFullYear(),t.getMonth(),t.getDate());if(state.tool){state.anchor=d;loadRange();renderTool();return;}if(state.view==="day"&&sameDay(state.anchor,d))return;setLevel("day",d,state.view==="day"?null:"in");});
/* ---------- v4 tabs, lenses and the Open day control ---------- */
var LV=["year","month","week","day"];
/* Sky, Reflection and Studio open over the calendar and use its date and place */
var TOOLN={sky:"Sky",reflect:"Reflection",studio:"Studio"};
function setTab(t){if(t==="glass"||!TOOLN[t])closeTool();else openTool(t);}
(function(){var b=document.body;["pointerdown","touchstart","mousedown"].forEach(function(e){document.addEventListener(e,function(){b.classList.add("ptr");},true);});document.addEventListener("keydown",function(e){if(e.key==="Tab"||e.key.indexOf("Arrow")===0)b.classList.remove("ptr");},true);})();
function openTool(t){
  if(!TOOLN[t])return;hidePeek();closeMore();if($("tour").hidden===false)tourEnd();
  var wasUp=!$("tool").hidden&&!$("tool")._shut,swap=wasUp&&state.tool!==t?lqLeave($("tool")):null;state.tool=t;if(t==="studio"&&!state.studio)state.studio={comp:"year",pal:"stone",fmt:"print",y:state.anchor.getFullYear(),sample:false};
  if(t==="studio")state.studio.y=state.studio.y||state.anchor.getFullYear();
  reveal($("tool"));document.body.classList.add("tool-open");$("toolT").textContent=TOOLN[t];
  document.querySelectorAll(".dock [data-tool]").forEach(function(b){if(b.dataset.tool===t)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  renderTool();$("toolBody").parentNode.scrollTop=0;if(swap){var ov=$("tool");swap();stopAnims(ov);ov._bead='.dock [data-tool="'+t+'"]';lqShowCard(ov,true);}$("toolBack").focus({preventScroll:true});dockSync();
}
function closeTool(){
  if(!state.tool)return;state.tool=null;shut($("tool"));document.body.classList.remove("tool-open");
  document.querySelectorAll(".dock [data-tool]").forEach(function(b){b.removeAttribute("aria-current");});
  reloadAll();dockSync();
}
function renderTool(){
  var t=state.tool;if(!t)return;var a=state.anchor,c=$("toolCtx");
  if(t==="sky"){c.innerHTML='<button type="button" data-tstep="-1" aria-label="Previous day">‹</button><b>'+DOW[a.getDay()].slice(0,3)+' '+MON[a.getMonth()].slice(0,3)+' '+a.getDate()+'</b><button type="button" data-tstep="1" aria-label="Next day">›</button>';renderSky();}
  else if(t==="reflect"){c.innerHTML='<button type="button" data-tstep="-1" aria-label="Previous year">‹</button><b>'+a.getFullYear()+'</b><button type="button" data-tstep="1" aria-label="Next year">›</button>';renderReflect();}
  else{c.innerHTML='<b>'+esc(NY.n)+'</b>';renderStudio();}
}
$("toolBack").addEventListener("click",closeTool);
$("tool").addEventListener("click",function(e){if(e.target===$("tool"))closeTool();});
$("toolCtx").addEventListener("click",function(e){var b=e.target.closest("[data-tstep]");if(!b)return;var d=+b.dataset.tstep,a=state.anchor;
  state.anchor=state.tool==="reflect"?new Date(a.getFullYear()+d,a.getMonth(),Math.min(a.getDate(),28)):addDays(a,d);loadRange();renderTool();});
$("toolBody").addEventListener("click",function(e){if(studioClick(e))return;if(e.target.closest("[data-act]"))detailClick(e);});
/* the glass is one surface: year, month, week and day are zoom levels of it */
function setLevel(lv,date,dir){
  var z=dir==="in"?zoomFrom():null;
  if(date)state.anchor=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  if(state.tab!=="glass"){state.tab="glass";document.body.setAttribute("data-tab","glass");document.querySelectorAll(".tabs [data-tab]").forEach(function(b){if(b.dataset.tab==="glass")b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});}
  if(lv==="year")state.ySel=state.anchor.getMonth();
  if(lv!==state.view)zoomLock=performance.now()+350;
  hidePeek();
  state.view=lv;state.copyOpen=false;reloadAll();
  if(dir==="in")playZoom(z);else if(dir==="out")playOut();
}
function zoomIn(){var i=LV.indexOf(state.view);if(i<0||i>=3)return;if(state.view==="year"){var m=state.ySel!=null?state.ySel:state.anchor.getMonth();setLevel("month",new Date(state.anchor.getFullYear(),m,state.anchor.getMonth()===m?state.anchor.getDate():1),"in");return;}setLevel(LV[i+1],null,"in");}
function zoomOut(){var i=LV.indexOf(state.view);if(i<=0)return;setLevel(LV[i-1],null,"out");}
/* Day · Week · Month · Year: always at the top of the glass */
document.querySelector(".lvseg").addEventListener("click",function(e){var b=e.target.closest("[data-lv]");if(!b||b.dataset.lv===state.view)return;var to=LV.indexOf(b.dataset.lv),from=LV.indexOf(state.view);setLevel(b.dataset.lv,null,to>from?"in":"out");});
document.querySelector(".dock").addEventListener("click",function(e){var b=e.target.closest("[data-tool]");if(!b)return;if(state.tool===b.dataset.tool){closeTool();return;}openTool(b.dataset.tool);});
$("nightTog").addEventListener("click",function(){state.dayFull=!state.dayFull;drawBoard();});
function paintLens(){
  document.querySelectorAll(".lens [data-lens]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.lens===state.lens));});
  var lt=$("lgInk");if(lt)lt.textContent=state.lens==="committed"?"Wider = more committed":state.lens==="open"?"Wider = more open":"Planned · wider = busier";
}
$("moreBtn").addEventListener("click",openMore);
$("aboutBtn").addEventListener("click",openAbout);$("aboutClose").addEventListener("click",closeAbout);$("about").addEventListener("click",function(e){if(e.target===$("about"))closeAbout();});
$("moreClose").addEventListener("click",closeMore);
$("more").addEventListener("click",function(e){if(e.target===$("more")){closeMore();return;}detailClick(e);});

var lastW=0,lastH=0;
function onResize(){var w=Math.floor(wrap.clientWidth),h=window.innerHeight;if(w===lastW&&lastH&&Math.abs(h-lastH)<140)return;lastW=w;lastH=h;drawBoard();}
if(window.ResizeObserver)new ResizeObserver(onResize).observe(wrap);
window.addEventListener("resize",onResize);(function(){var lw=innerWidth;window.addEventListener("resize",function(){if(innerWidth!==lw){lw=innerWidth;fitTitle();}});})();window.addEventListener("orientationchange",onResize);

/* ---------- v5 spans: things that run over several days, drawn as a band under the glass ----------
   A span is {id,a,b,t,g?,i?,src?,cal?,nt?}: first day, last day (both inclusive), title,
   an optional weekly goal key, an optional intention id, "ics" when it came from a calendar file, and notes.
   The band is plain HTML under the slats. It uses the slats' own columns, so a bar covers exactly its days. */
var spLast={id:null,t:0},spd=null;
function spanDays(s){return Math.round((parseKey(s.b)-parseKey(s.a))/864e5)+1;}
function spGoal(s){return s.g&&(s.g in store.goals)?s.g:null;}
function spInt(s){if(!s.i)return null;var r=store.intents.filter(function(x){return x.id===s.i;});return r.length?r[0]:null;}
function spKind(s){return spGoal(s)?"goal":s.src==="ics"?"ics":"own";}
function spShort(k){var d=parseKey(k);return MON[d.getMonth()].slice(0,3)+" "+d.getDate();}
function spRange(s){return s.a===s.b?spShort(s.a):(s.a.slice(0,7)===s.b.slice(0,7)?spShort(s.a)+" – "+parseKey(s.b).getDate():spShort(s.a)+" – "+spShort(s.b));}
/* "day 2 of 4" while it runs, the dates before and after */
function spProg(s){var t=tnow(),k=dateKey(t),n=spanDays(s);
  if(k>=s.a&&k<=s.b)return "day "+(Math.round((parseKey(k)-parseKey(s.a))/864e5)+1)+" of "+n;
  return spRange(s)+(n>1?" · "+n+" days":"");}
/* in Day view: which day of the span the shown day is */
function spProgOn(s,k){var n=spanDays(s);if(k<s.a||k>s.b)return spRange(s);return "day "+(Math.round((parseKey(k)-parseKey(s.a))/864e5)+1)+" of "+n;}
function spSub(s){var p=spProg(s);
  if(spGoal(s))return "Goal · "+p;
  if(spInt(s))return "Intention · "+p;
  if(s.src==="ics")return (s.cal||"Calendar file")+" · "+p;
  return p;}
function spLabel(s){var g=spGoal(s),it=spInt(s);return s.t+", "+(g?"goal "+goalLabel(g)+", ":"")+(it?"intention "+it.t+", ":"")+(s.src==="ics"?"from "+(s.cal||"a calendar file")+", ":"")+spRange(s)+", "+spProg(s);}
function spById(id){var r=store.spans.filter(function(x){return x.id===id;});return r.length?r[0]:null;}
/* spans that touch the days on screen, with their first and last visible column */
function spVisible(){
  if(!days.length)return [];var d0=days[0].date,n=days.length,drag=state.spDrag,out=[];
  store.spans.forEach(function(s0){
    var s=drag&&drag.id===s0.id?{id:s0.id,a:drag.a,b:drag.b,t:s0.t,g:s0.g,i:s0.i,src:s0.src,cal:s0.cal,nt:s0.nt}:s0;
    var oa=Math.round((parseKey(s.a)-d0)/864e5),ob=Math.round((parseKey(s.b)-d0)/864e5);
    if(ob<0||oa>n-1)return;
    out.push({s:s,oa:oa,ob:ob,ia:Math.max(0,oa),ib:Math.min(n-1,ob)});
  });
  out.sort(function(x,y){return x.ia-y.ia||(y.ib-y.ia)-(x.ib-x.ia)||(x.s.t<y.s.t?-1:1);});
  return out;
}
function spGeom(){var g=geo;return g&&!g.day&&state.view!=="year"?g:null;}
function spX(g,i){return g.G+i*g.pitch+(g.pitch-g.sw)/2;}
/* pack the spans into rows. A label that does not fit inside its bar takes room beside it (and is cut with an ellipsis if there is none), so two labels never overlap. */
function spLayout(vis,g,W,month,open){
  var tw=function(t){return Math.ceil(t.length*(month?7.4:8));},sw=function(t){return Math.ceil(t.length*6.4);};
  var rows=[],gap=month?4:8;
  vis.forEach(function(v){
    var L=spX(g,v.ia),R=spX(g,v.ib)+g.sw,bw=R-L,t=tw(v.s.t),fw=month?t:Math.max(t,sw(spSub(v.s))),inside=open&&!month&&bw>=Math.min(t+30,120),lo=L,hi=R,ar=W-2-(R+8),al=L-8;
    v.L=L;v.R=R;v.side="in";v.lw=0;
    if(open&&!inside){
      if(ar>=fw){v.side="r";v.lw=fw;}
      else if(al>=fw){v.side="l";v.lw=fw;}
      else if(ar>=al){v.side="r";v.lw=Math.max(0,ar);}
      else{v.side="l";v.lw=Math.max(0,al);}
      if(v.side==="r")hi=R+8+v.lw;else lo=L-8-v.lw;
    }
    v.lo=lo;v.hi=hi;
    var r=0;while(rows[r]!=null&&rows[r]+gap>lo)r++;rows[r]=hi;v.row=r;
  });
  return rows.length;
}
function spCount(vis){return vis.length;}
function renderSpans(){
  var box=$("spans"),chips=$("spchips");if(!box||!chips)return;
  var inDay=state.view==="day"&&state.tab==="glass"&&!state.tool;
  chips.hidden=!inDay;box.hidden=inDay||state.view==="year"||!spGeom();
  if(inDay){renderSpanChips(chips);box.innerHTML="";return;}
  chips.innerHTML="";
  var g=spGeom();if(!g||box.hidden){box.innerHTML="";return;}
  var month=state.view==="month",vis=spVisible(),W=Math.floor(box.clientWidth)||g.W,open=month?state.spOpen.m:state.spOpen.w,h="",unit=month?"this month":"this week";
  if(state.spPick&&!vis.some(function(v){return v.s.id===state.spPick;}))state.spPick=null;
  if(!vis.length){
    box.innerHTML='<div class="sp-wrap"><div class="sp-head"><b>Spans</b><span class="sp-none">None '+unit+'</span><button type="button" class="sp-add" data-sp="add">+ Add a span</button></div></div>';return;
  }
  var cnt=vis.length,head='<div class="sp-head"><b>Spans · '+cnt+' '+unit+'</b>'+(open?'<button type="button" class="sp-tog" data-sp="fold" aria-expanded="true">Less &#9652;</button>':'')+'</div>';
  if(!open){
    var rowsN=spLayout(vis,g,W,true,false),names=vis.slice(0,3).map(function(v){return v.s.t;}).join(", ")+(cnt>3?" +"+(cnt-3):"");
    h+='<div class="sp-lines" style="height:'+(rowsN*8+2)+'px" aria-hidden="true">';
    vis.forEach(function(v){h+='<i class="spline '+spKind(v.s)+'" style="left:'+v.L.toFixed(1)+'px;width:'+(v.R-v.L).toFixed(1)+'px;top:'+(v.row*8)+'px"></i>';});
    h+='</div><button type="button" class="sp-fold" data-sp="open" aria-expanded="false"><b>Spans</b><span>'+cnt+' '+unit+' · '+esc(names)+'</span><i aria-hidden="true">&#8250;</i></button>';
    box.innerHTML='<div class="sp-wrap">'+h+'</div>';return;
  }
  var rowsN=spLayout(vis,g,W,month,true),RH=month?24:50,BH=month?14:44,pick=state.spPick,ps=pick?spById(pick):null;
  h+=head+'<div class="sp-rows'+(month?' spm':'')+'" style="height:'+(rowsN*RH)+'px">';
  vis.forEach(function(v){
    var s=v.s,top=v.row*RH+(RH-BH)/2,k=spKind(s),isP=s.id===pick,cl=(v.oa<0?' clipl':'')+(v.ob>g.n-1?' clipr':'');
    var lab='<span class="spl '+v.side+'" style="'+(v.side==="in"?'left:'+(v.oa<0?10:16)+'px;right:'+(v.ob>g.n-1?20:14)+'px':v.side==="r"?'left:calc(100% + 8px);width:'+v.lw+'px':'right:calc(100% + 8px);width:'+v.lw+'px')+'"><b>'+esc(s.t)+(v.oa<0?'':'')+'</b>'+(month?'':'<small>'+esc(spSub(s))+'</small>')+'</span>';
    h+='<div class="sp '+k+(isP?' pick':'')+cl+'" role="button" tabindex="0" data-id="'+esc(s.id)+'" aria-label="'+esc(spLabel(s))+(isP?'. Picked out. Press Enter to open. Arrow keys move it, Shift with arrows changes the end.':'. Tap to pick it out, tap again to open.')+'" style="left:'+v.L.toFixed(1)+'px;top:'+top+'px;width:'+(v.R-v.L).toFixed(1)+'px;height:'+BH+'px"><span class="spb"></span>'+lab+
      (v.oa<0?'<i class="spm-l" aria-hidden="true">&#8249;</i>':'')+(v.ob>g.n-1?'<i class="spm-r" aria-hidden="true">&#8250;</i>':'')+
      (isP&&v.oa>=0?'<button type="button" class="hd a" data-edge="a" tabindex="-1" aria-label="Drag the start of '+esc(s.t)+'"></button>':'')+(isP&&v.ob<=g.n-1?'<button type="button" class="hd b" data-edge="b" tabindex="-1" aria-label="Drag the end of '+esc(s.t)+'"></button>':'')+'</div>';
  });
  h+='</div>';
  if(ps)h+='<p class="sp-hint">Picked out: <b>'+esc(ps.t)+'</b> · '+esc(spRange(ps))+' · tap again to open</p>';
  h+='<button type="button" class="sp-add" data-sp="add">+ Add a span</button>';
  box.innerHTML='<div class="sp-wrap">'+h+'</div>';
}
/* Day view: one slim chip per span that covers the day */
function renderSpanChips(el){
  var dd=days[state.sel-1];if(!dd){el.innerHTML="";return;}var k=dateKey(dd.date),on=store.spans.filter(function(s){return s.a<=k&&k<=s.b;}),h="";
  on.slice(0,3).forEach(function(s){h+='<button type="button" class="sp-chip '+spKind(s)+'" data-id="'+esc(s.id)+'" aria-label="'+esc(spLabel(s))+'. Open it."><b>'+esc(s.t)+'</b><span>'+esc(spProgOn(s,k))+'</span></button>';});
  if(on.length>3)h+='<button type="button" class="sp-chip more" data-sp="week">+'+(on.length-3)+' more</button>';
  h+='<button type="button" class="sp-chip add" data-sp="add" aria-label="Add a span">+ Span</button>';
  el.innerHTML='<div class="sp-chips">'+h+'</div>';
}
function spSetOpen(v){if(state.view==="month")state.spOpen.m=v;else state.spOpen.w=v;try{localStorage.setItem("glassplanner.v10.sp",JSON.stringify(state.spOpen));}catch(x){}renderSpans();}
/* picking, opening, moving */
function tapSpan(id){
  var now=performance.now(),dbl=spLast.id===id&&now-spLast.t<450;spLast={id:id,t:dbl?0:now};
  if(dbl){state.spPick=null;renderSpans();openSpan(id);return;}
  if(state.spEd)closeSpan();
  state.spPick=id;renderSpans();
}
function spIdx(x){var g=geo,r=$("spans").getBoundingClientRect();return Math.floor((x-r.left-g.G)/g.pitch);}
function spKey(off){return dateKey(addDays(days[0].date,off));}
function spDragMove(e){
  var D=spd;if(!D||!D.on)return;var g=geo,n=g.n,delta=spIdx(e.clientX)-D.i0,oa=D.oa,ob=D.ob;
  if(D.edge==="a")oa=clamp(D.oa+delta,0,D.ob);
  else if(D.edge==="b")ob=clamp(D.ob+delta,D.oa,n-1);
  else{delta=clamp(delta,-D.ob,n-1-D.oa);oa=D.oa+delta;ob=D.ob+delta;}
  var a=spKey(oa),b=spKey(ob);if(state.spDrag&&state.spDrag.a===a&&state.spDrag.b===b)return;
  state.spDrag={id:D.id,a:a,b:b};renderSpans();
}
function spDragEnd(commit){
  var D=spd;spd=null;var dr=state.spDrag;state.spDrag=null;if(!D||!D.on){return;}
  var s=spById(D.id);if(!s||!commit||!dr||(dr.a===s.a&&dr.b===s.b)){renderSpans();return;}
  snapshot();s.a=dr.a;s.b=dr.b;saveStore();touchUpAt=-1e9;/* a drag is not followed by a click, so the sheet needs no ghost-click guard */renderSpans();
  toast((D.edge==="m"?"Moved ":"Changed ")+esc(s.t)+" · "+esc(spRange(s)),true);
}
(function(){
  var el=$("spans"),ch=$("spchips");if(!el||!ch)return;
  var tp=null;
  el.addEventListener("pointerdown",function(e){
    var w=e.target.closest(".sp");if(!w)return;var id=w.dataset.id,s=spById(id);if(!s||!spGeom())return;
    var hd=e.target.closest(".hd"),vis=spVisible().filter(function(v){return v.s.id===id;})[0];if(!vis)return;
    tp={id:id,x:e.clientX,y:e.clientY,pid:e.pointerId,moved:false,pointer:e.pointerType};
    if(hd||state.spPick===id){/* a picked bar can be dragged: by an end to resize, by its body to move */
      spd={id:id,edge:hd?hd.dataset.edge:"m",i0:spIdx(e.clientX),oa:vis.oa,ob:vis.ob,x0:e.clientX,y0:e.clientY,on:false,handle:!!hd,pid:e.pointerId};
      if(hd){spd.on=true;try{el.setPointerCapture(e.pointerId);}catch(x){}e.preventDefault();}
    }
  });
  el.addEventListener("pointermove",function(e){
    if(!spd||e.pointerId!==spd.pid)return;
    if(!spd.on){if(Math.abs(e.clientX-spd.x0)>7&&Math.abs(e.clientX-spd.x0)>Math.abs(e.clientY-spd.y0)){spd.on=true;if(tp)tp.moved=true;try{el.setPointerCapture(e.pointerId);}catch(x){}}else return;}
    if(tp)tp.moved=true;spDragMove(e);
  });
  el.addEventListener("pointerup",function(e){
    if(e.pointerType!=="mouse")touchUpAt=performance.now();
    var d0=spd,t0=tp;tp=null;
    if(d0&&d0.on){spDragEnd(true);return;}
    spd=null;
    if(t0&&t0.pid===e.pointerId&&!t0.moved&&Math.abs(e.clientX-t0.x)+Math.abs(e.clientY-t0.y)<10&&!e.target.closest(".hd"))tapSpan(t0.id);
  });
  el.addEventListener("pointercancel",function(e){tp=null;if(spd&&spd.on)spDragEnd(false);spd=null;state.spDrag=null;});
  el.addEventListener("click",function(e){
    var b=e.target.closest("[data-sp]");
    if(b){var a=b.dataset.sp;if(a==="add")openSpan(null);else if(a==="fold")spSetOpen(false);else if(a==="open")spSetOpen(true);return;}
    if(!e.target.closest(".sp")&&state.spPick){state.spPick=null;renderSpans();}
  });
  el.addEventListener("keydown",function(e){
    var w=e.target.closest(".sp");if(!w||e.target!==w)return;var id=w.dataset.id,s=spById(id);if(!s)return;
    if(e.key==="Enter"||e.key===" "){e.preventDefault();if(state.spPick===id)openSpan(id);else{state.spPick=id;renderSpans();}spFocus(id);return;}
    if(e.key==="Escape"&&state.spPick){state.spPick=null;renderSpans();spFocus(id);return;}
    if((e.key==="ArrowLeft"||e.key==="ArrowRight")&&state.spPick===id){
      e.preventDefault();var d=e.key==="ArrowLeft"?-1:1,a=parseKey(s.a),b=parseKey(s.b),n=days.length,d0=days[0].date,na=a,nb=b;
      if(e.shiftKey)nb=addDays(b,d);else if(e.altKey)na=addDays(a,d);else{na=addDays(a,d);nb=addDays(b,d);}
      if(nb<na)return;var oa=Math.round((na-d0)/864e5),ob=Math.round((nb-d0)/864e5);if(ob<0||oa>n-1)return;
      snapshot();s.a=dateKey(na);s.b=dateKey(nb);saveStore();renderSpans();spFocus(id);
    }
  });
  function spFocus(id){var x=el.querySelector('.sp[data-id="'+(window.CSS&&CSS.escape?CSS.escape(id):id)+'"]');if(x)x.focus({preventScroll:true});}
  ch.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;
    if(b.dataset.id)openSpan(b.dataset.id);else if(b.dataset.sp==="add")openSpan(null);else if(b.dataset.sp==="week")setLevel("week",null,"out");});
  /* a new day's span chip row */
})();
/* the span sheet */
function openSpan(id,pre){
  ghostOff=true;if(state.blk)closeBlock();ghostOff=false;state.intEd=null;state.newAct=false;state.pick=null;state.pickSug=null;
  var sq=String(id||"").replace(/["\\]/g,"");setOrigin(null,id?'#spans .sp[data-id="'+sq+'"], #spchips button[data-id="'+sq+'"]':'#spans [data-sp="add"], #spchips [data-sp="add"]');
  var s=id?spById(id):null,dd=days[state.sel-1],k=dd?dateKey(dd.date):dateKey(tnow());
  if(id&&!s)return;
  state.spEd=s?{mode:"edit",id:s.id,t:s.t,a:s.a,b:s.b,g:s.g||"",i:s.i||"",nt:s.nt||"",src:s.src||"",cal:s.cal||""}
    :{mode:"new",id:null,t:(pre&&pre.t)||"",a:(pre&&pre.a)||k,b:(pre&&pre.b)||(pre&&pre.a)||k,g:"",i:"",nt:"",src:"",cal:""};
  renderSheet();
  if(!s)setTimeout(function(){var q=$("spT");if(q&&!q.value)q.focus({preventScroll:true});},40);
}
function closeSpan(){state.spEd=null;renderSheet();}
function intLabel(it){var s=it.sc==="d"?spShort(it.key):it.sc==="w"?"week of "+spShort(it.key):MON[+it.key.slice(5,7)-1];return it.t+" · "+s;}
function spanForm(){
  var E=state.spEd,s="",gk=Object.keys(store.goals),its=store.intents.slice().sort(function(a,b){return a.key<b.key?1:a.key>b.key?-1:a.p-b.p;}).slice(0,60);
  var n=KEYRE.test(E.a)&&KEYRE.test(E.b)&&E.b>=E.a?spanDays({a:E.a,b:E.b}):0;
  s+='<form id="spForm" class="nform blk" novalidate><div class="sh-top"><b>'+(E.mode==="new"?"New span":"Span")+'</b><span id="spWhen">'+esc(n?spRange({a:E.a,b:E.b})+" · "+n+(n===1?" day":" days"):"pick an end on or after the start")+'</span><button type="button" class="xclose sm" data-sh="spclose" aria-label="Close">&times;</button></div>';
  s+='<label for="spT" class="blab">What runs over these days?</label><div class="qarow"><input id="spT" type="text" maxlength="80" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Portfolio sprint, Trip to Montreal" value="'+esc(E.t)+'"></div>';
  s+='<div class="btime sp2"><label>Starts<input id="spA" type="date" value="'+esc(E.a)+'"></label><label>Ends<input id="spB" type="date" value="'+esc(E.b)+'"></label></div>';
  s+='<div class="brow2"><label class="blab" for="spG">Weekly goal</label><select id="spG"><option value="">No goal</option>'+gk.map(function(k){return '<option value="'+esc(k)+'"'+(E.g===k?' selected':'')+'>'+esc(goalLabel(k)+" ("+store.goals[k]+" h a week)")+'</option>';}).join("")+'</select></div>';
  s+='<div class="brow2"><label class="blab" for="spI">Intention</label><select id="spI"'+(its.length?'':' disabled')+'><option value="">'+(its.length?'No intention':'None yet. Add one on the slate.')+'</option>'+its.map(function(it){return '<option value="'+esc(it.id)+'"'+(E.i===it.id?' selected':'')+'>'+esc(intLabel(it))+'</option>';}).join("")+'</select></div>';
  s+='<label class="blab" for="spN">Notes</label><textarea id="spN" class="bnt" rows="3" maxlength="2000" placeholder="What done looks like, who is involved">'+esc(E.nt)+'</textarea>';
  if(E.src==="ics")s+='<p class="note">Imported from '+esc(E.cal||"a calendar file")+'. It shows dashed on the glass.</p>';
  s+='<p class="note bmsg" id="spMsg" role="alert"></p><div class="arow"><button type="submit" class="solid">'+(E.mode==="new"?"Add span":"Save")+'</button>'+(E.mode==="edit"?'<button type="button" data-sh="spdel">Delete</button>':'<button type="button" data-sh="spclose">Cancel</button>')+'</div></form>';
  return s;
}
function wireSpan(){
  var E=state.spEd,when=function(){var w=$("spWhen");if(!w)return;var n=KEYRE.test(E.a)&&KEYRE.test(E.b)&&E.b>=E.a?spanDays({a:E.a,b:E.b}):0;w.textContent=n?spRange({a:E.a,b:E.b})+" · "+n+(n===1?" day":" days"):"pick an end on or after the start";};
  $("spT").addEventListener("input",function(){E.t=this.value;});
  $("spT").addEventListener("keydown",function(e){if(e.key==="Escape")closeSpan();});
  $("spA").addEventListener("change",function(){if(!KEYRE.test(this.value))return;E.a=this.value;if(KEYRE.test(E.b)&&E.b<E.a){E.b=E.a;$("spB").value=E.b;}when();});
  $("spB").addEventListener("change",function(){if(KEYRE.test(this.value)){E.b=this.value;when();}});
  $("spG").addEventListener("change",function(){E.g=this.value;});
  $("spI").addEventListener("change",function(){E.i=this.value;});
  $("spN").addEventListener("input",function(){E.nt=this.value;});
}
function saveSpan(){
  var E=state.spEd,msg=$("spMsg");if(!E)return;
  var t=String(E.t||"").trim();
  if(!t){msg.textContent="Give it a name.";$("spT").focus();return;}
  if(!KEYRE.test(E.a)||!KEYRE.test(E.b)||E.b<E.a){msg.textContent="The end has to be on or after the start.";$("spB").focus();return;}
  if(spanDays({a:E.a,b:E.b})>730){msg.textContent="A span can run for two years at most.";$("spB").focus();return;}
  var o=normSpan({id:E.id||newId(),a:E.a,b:E.b,t:t,g:E.g,i:E.i,src:E.src,cal:E.cal,nt:E.nt});if(!o)return;
  if(E.mode==="new"&&store.spans.length>=SPAN_MAX){msg.textContent="That is the most spans for now ("+SPAN_MAX+").";return;}
  snapshot();
  if(E.mode==="new")store.spans.push(o);else store.spans=store.spans.map(function(x){return x.id===o.id?o:x;});
  saveStore();state.spEd=null;state.spPick=o.id;
  var d=parseKey(o.a);if(state.view==="day"||!days.some(function(x){return dateKey(x.date)===o.a;}))state.anchor=state.view==="day"?state.anchor:d;
  reloadAll();toast((E.mode==="new"?"Added ":"Saved ")+esc(o.t)+" · "+esc(spRange(o)),true);
}
$("sheet").addEventListener("click",function(e){
  var b=e.target.closest("button");if(!b||!b.dataset.sh)return;var sh=b.dataset.sh;
  if(sh==="spclose"){closeSpan();return;}
  if(sh==="spdel"&&state.spEd&&state.spEd.id){var s=spById(state.spEd.id);if(!s){closeSpan();return;}snapshot();store.spans=store.spans.filter(function(x){return x.id!==s.id;});saveStore();state.spEd=null;state.spPick=null;reloadAll();toast("Deleted "+esc(s.t),true);}
});
/* ---------- v5 calendar file import (.ics) ----------
   Timed events become blocks. All-day and multi-day events become dashed spans. Simple repeats become repeating blocks.
   Other repeats are written out for the next year. The same file can be imported twice: every item has a fixed id, so nothing doubles. */
function icsHash(s){var h=5381,i;for(i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return (h>>>0).toString(36);}
function icsUnfold(t){return String(t).replace(/\r\n|\r/g,"\n").replace(/\n[ \t]/g,"").split("\n");}
function icsText(v){return String(v||"").replace(/\\[nN]/g,"\n").replace(/\\([,;\\])/g,"$1");}
function icsProp(line){
  var i=-1,q=false,k,c;for(k=0;k<line.length;k++){c=line.charAt(k);if(c==='"')q=!q;else if(c===":"&&!q){i=k;break;}}
  if(i<1)return null;var parts=line.slice(0,i).split(";"),par={},j,e;
  for(j=1;j<parts.length;j++){e=parts[j].indexOf("=");if(e>0)par[parts[j].slice(0,e).toUpperCase()]=parts[j].slice(e+1).replace(/^"|"$/g,"");}
  return {n:parts[0].toUpperCase(),p:par,v:line.slice(i+1)};
}
function zonedToMs(y,mo,d,h,mi,s,tz){
  try{
    var f=new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",second:"numeric"});
    var off=function(t){var p={};f.formatToParts(new Date(t)).forEach(function(x){p[x.type]=x.value;});return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour%24,+p.minute,+p.second)-t;};
    var g=Date.UTC(y,mo,d,h,mi,s),t1=g-off(g);return g-off(t1);
  }catch(e){return null;}
}
/* a date or date-time: {allDay,y,mo,d} or {ms, wall, tz} (wall is the clock reading in the event's own zone) */
function icsWhen(v,par){
  var m=/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(String(v).trim());if(!m)return null;par=par||{};
  var y=+m[1],mo=+m[2]-1,d=+m[3];
  if(par.VALUE==="DATE"||m[4]==null)return {allDay:true,y:y,mo:mo,d:d};
  var h=+m[4],mi=+m[5],s=+(m[6]||0),ms,tz=null;
  if(m[7])ms=Date.UTC(y,mo,d,h,mi,s);
  else if(par.TZID&&(ms=zonedToMs(y,mo,d,h,mi,s,par.TZID))!=null)tz=par.TZID;
  else ms=new Date(y,mo,d,h,mi,s).getTime();
  return {ms:ms,wall:{y:y,mo:mo,d:d,h:h,mi:mi,s:s},tz:tz,utc:!!m[7]};
}
function icsDur(v){
  var m=/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v).trim());if(!m)return null;
  var s=((+m[2]||0)*604800+(+m[3]||0)*86400+(+m[4]||0)*3600+(+m[5]||0)*60+(+m[6]||0))*1000;return m[1]==="-"?-s:s;
}
function icsParse(text){
  var evs=[],cur=null,cal="",alarm=0;
  icsUnfold(text).forEach(function(l){
    if(!l)return;var u=l.toUpperCase();
    if(u==="BEGIN:VEVENT"){cur={ex:[]};alarm=0;return;}
    if(u==="END:VEVENT"){if(cur)evs.push(cur);cur=null;return;}
    if(u==="BEGIN:VALARM"){alarm++;return;}if(u==="END:VALARM"){alarm=Math.max(0,alarm-1);return;}
    var pr=icsProp(l);if(!pr)return;
    if(!cur){if(pr.n==="X-WR-CALNAME"&&!cal)cal=icsText(pr.v).slice(0,30);return;}
    if(alarm)return;var n=pr.n;
    if(n==="SUMMARY")cur.t=icsText(pr.v);else if(n==="DESCRIPTION")cur.nt=icsText(pr.v);else if(n==="UID")cur.uid=pr.v.slice(0,200);
    else if(n==="DTSTART")cur.s=icsWhen(pr.v,pr.p);else if(n==="DTEND")cur.e=icsWhen(pr.v,pr.p);else if(n==="DURATION")cur.du=icsDur(pr.v);
    else if(n==="RRULE")cur.rr=pr.v;else if(n==="STATUS")cur.st=pr.v.toUpperCase();else if(n==="RECURRENCE-ID")cur.rid=icsWhen(pr.v,pr.p);
    else if(n==="URL")cur.url=pr.v;else if(n==="LOCATION")cur.loc=icsText(pr.v);
    else if(n==="EXDATE")pr.v.split(",").forEach(function(x){var w=icsWhen(x,pr.p);if(w)cur.ex.push(w);});
  });
  return {evs:evs,cal:cal};
}
var ICS_WD={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};
function icsRuleOf(rr){var o={};String(rr).split(";").forEach(function(p){var e=p.indexOf("=");if(e>0)o[p.slice(0,e).toUpperCase()]=p.slice(e+1);});return o;}
/* the wall-clock dates a repeat lands on, as UTC day numbers, from the first one up to the end of the window */
function icsDates(base,R,toDn,fromDn){
  var out=[],iv=Math.max(1,+R.INTERVAL||1),count=R.COUNT?+R.COUNT:0,untilDn=null,n=0,stop=false,guard=0;
  if(R.UNTIL){var u=icsWhen(R.UNTIL,{});if(u)untilDn=u.allDay?Date.UTC(u.y,u.mo,u.d)/864e5:Math.floor(u.ms/864e5);}
  var b0=Date.UTC(base.y,base.mo,base.d)/864e5,bd=new Date(b0*864e5),bwd=bd.getUTCDay();
  var by=R.BYDAY?R.BYDAY.split(","):null;
  var add=function(dn){if(dn<b0||stop)return;if(untilDn!=null&&dn>untilDn){stop=true;return;}if(dn>toDn){stop=true;return;}n++;if(dn>=fromDn)out.push(dn);if(count&&n>=count)stop=true;};
  var f=R.FREQ;
  if(f==="DAILY"){for(var k=0;!stop&&guard<4000;k++,guard++)add(b0+k*iv);}
  else if(f==="WEEKLY"){
    var wds=(by?by.map(function(x){return ICS_WD[x.slice(-2)];}).filter(function(x){return x!=null;}):[bwd]).sort(function(a,b){return a-b;});
    for(var w=0;!stop&&guard<2000;w++,guard++){var ws=b0-bwd+w*iv*7;wds.forEach(function(wd){add(ws+wd);});}
  }else if(f==="MONTHLY"){
    for(var mm=0;!stop&&guard<600;mm++,guard++){
      var tot=base.mo+mm*iv,yy=base.y+Math.floor(tot/12),mo=((tot%12)+12)%12,dim=new Date(Date.UTC(yy,mo+1,0)).getUTCDate(),days=[];
      if(by&&by.length&&/^[+-]?\d+[A-Z]{2}$/.test(by[0])){
        by.forEach(function(x){var m=/^([+-]?\d+)([A-Z]{2})$/.exec(x);if(!m||ICS_WD[m[2]]==null)return;var wd=ICS_WD[m[2]],nth=+m[1],cand=[],d;
          for(d=1;d<=dim;d++)if(new Date(Date.UTC(yy,mo,d)).getUTCDay()===wd)cand.push(d);
          var pick=nth>0?cand[nth-1]:cand[cand.length+nth];if(pick)days.push(pick);});
      }else if(R.BYMONTHDAY)R.BYMONTHDAY.split(",").forEach(function(x){var d=+x;if(d<0)d=dim+1+d;if(d>=1&&d<=dim)days.push(d);});
      else if(base.d<=dim)days.push(base.d);
      days.sort(function(a,b){return a-b;}).forEach(function(d){add(Date.UTC(yy,mo,d)/864e5);});
    }
  }else if(f==="YEARLY"){
    for(var yk=0;!stop&&guard<200;yk++,guard++){var yy2=base.y+yk*iv;if(base.mo===1&&base.d===29&&new Date(Date.UTC(yy2,2,0)).getUTCDate()!==29)continue;add(Date.UTC(yy2,base.mo,base.d)/864e5);}
  }else add(b0);
  return out;
}
function icsSimple(x,R){/* a repeat the planner already has: every day, weekday, week, month or year, with no end */
  if(!R||R.COUNT||R.UNTIL||R.BYSETPOS||(R.INTERVAL&&+R.INTERVAL!==1))return "";
  var f=R.FREQ,by=R.BYDAY||"",w=x.s.wall,wd=new Date(Date.UTC(w.y,w.mo,w.d)).getUTCDay(),WK="MO,TU,WE,TH,FR";
  var norm=by.split(",").sort().join(","),wk=WK.split(",").sort().join(",");
  if(f==="DAILY")return !by?"d":norm===wk?"x":"";
  if(f==="WEEKLY")return !by||by===["SU","MO","TU","WE","TH","FR","SA"][wd]?"w":norm===wk?"x":"";
  if(f==="MONTHLY")return !by&&(!R.BYMONTHDAY||+R.BYMONTHDAY===w.d)?"m":"";
  if(f==="YEARLY")return !by&&!R.BYMONTH?"y":"";
  return "";
}
function icsBuild(P){
  var t=tnow(),from=addDays(new Date(t.getFullYear(),t.getMonth(),t.getDate()),-90),to=addDays(from,490),fromDn=Date.UTC(from.getFullYear(),from.getMonth(),from.getDate())/864e5,toDn=Date.UTC(to.getFullYear(),to.getMonth(),to.getDate())/864e5;
  var out={ev:[],sp:[],se:[],dropped:0},cap=1500,ovr={};
  P.evs.forEach(function(x){if(x.rid&&x.uid){var w=x.rid;(ovr[x.uid]=ovr[x.uid]||{})[w.allDay?w.y+"-"+w.mo+"-"+w.d:w.wall.y+"-"+w.wall.mo+"-"+w.wall.d]=1;}});
  var count=function(){return out.ev.length+out.sp.length+out.se.length;};
  var span=function(x,a,b,key){if(count()>=cap){out.dropped++;return;}
    var o=normSpan({id:"ics-"+icsHash((x.uid||x.t||"")+"|"+key),a:dateKey(a),b:dateKey(b),t:x.t||"Event",src:"ics",cal:P.cal,nt:[x.loc?x.loc:"",x.nt||"",x.url||""].filter(Boolean).join("\n")});if(o)out.sp.push(o);};
  var block=function(x,key,day,s,e,part){if(count()>=cap){out.dropped++;return;}
    var label=String(x.t||"Event").slice(0,80),k=kindOf(label),o={id:"ics-"+icsHash((x.uid||label)+"|"+key+"|"+part),date:dateKey(day),k:k,label:label,f:ACTS[k]?ACTS[k].flow:.6,s:s,e:e,st:0,g:""};
    var nt=[x.loc?x.loc:"",x.nt||"",x.url||""].filter(Boolean).join("\n").slice(0,2000);if(nt)o.nt=nt;
    var ev=normEv(o);if(ev){if(o.nt)ev.nt=o.nt;out.ev.push(ev);}};
  P.evs.forEach(function(x){
    if(!x.s||x.st==="CANCELLED")return;
    var R=x.rr?icsRuleOf(x.rr):null,exs={};x.ex.forEach(function(w){exs[w.allDay?w.y+"-"+w.mo+"-"+w.d:w.wall.y+"-"+w.wall.mo+"-"+w.wall.d]=1;});
    if(x.uid&&ovr[x.uid]&&!x.rid)Object.keys(ovr[x.uid]).forEach(function(k){exs[k]=1;});
    if(x.s.allDay){
      var s0=new Date(x.s.y,x.s.mo,x.s.d),len=1;
      if(x.e&&x.e.allDay){len=Math.max(1,Math.round((Date.UTC(x.e.y,x.e.mo,x.e.d)-Date.UTC(x.s.y,x.s.mo,x.s.d))/864e5));}
      else if(x.du>0)len=Math.max(1,Math.ceil(x.du/864e5));
      if(!R){span(x,s0,addDays(s0,len-1),dateKey(s0));return;}
      icsDates(x.s,R,toDn,fromDn).slice(0,120).forEach(function(dn){var d=new Date(dn*864e5),a=new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
        if(exs[d.getUTCFullYear()+"-"+d.getUTCMonth()+"-"+d.getUTCDate()])return;span(x,a,addDays(a,len-1),dateKey(a));});
      return;
    }
    var durMs=x.e&&x.e.ms!=null?x.e.ms-x.s.ms:x.du>0?x.du:3600000;if(!(durMs>0))durMs=3600000;
    var place=function(startMs,key){
      var s=new Date(startMs),e=new Date(startMs+durMs),day=new Date(s.getFullYear(),s.getMonth(),s.getDate()),sm=s.getHours()*60+s.getMinutes();
      var eDay=new Date(e.getFullYear(),e.getMonth(),e.getDate()),em=e.getHours()*60+e.getMinutes();
      if(durMs>=86400000){var lastD=em===0?addDays(eDay,-1):eDay;span(x,day,lastD<day?day:lastD,key);return;}
      if(eDay.getTime()===day.getTime()&&em>sm){block(x,key,day,sm,em,0);return;}
      if(em===0&&eDay.getTime()===addDays(day,1).getTime()){block(x,key,day,sm,1440,0);return;}
      block(x,key,day,sm,1440,0);if(em>0)block(x,key,eDay,0,em,1);
    };
    if(!R){place(x.s.ms,String(x.s.ms));return;}
    /* a repeat in this device's own clock becomes one repeating block; anything else is written out for the window */
    var rep=icsSimple(x,R),sameClock=!x.s.utc&&(!x.s.tz||x.s.tz===devTz());
    if(rep&&sameClock&&durMs<86400000){
      var s1=new Date(x.s.ms),m1=s1.getHours()*60+s1.getMinutes(),e1=m1+Math.round(durMs/60000);
      if(e1<=1440&&count()<cap){var label=String(x.t||"Event").slice(0,80),k=kindOf(label),skip=[];
        x.ex.forEach(function(w){if(w.allDay)skip.push(dateKey(new Date(w.y,w.mo,w.d)));else{var z=new Date(w.ms);skip.push(dateKey(z));}});
        Object.keys(exs).forEach(function(q){var p=q.split("-");skip.push(dateKey(new Date(+p[0],+p[1],+p[2])));});
        var sr=normSer({id:"ics-s-"+icsHash(x.uid||label+x.s.ms),k:k,label:label,f:ACTS[k]?ACTS[k].flow:.6,s:m1,e:e1,rep:rep,from:dateKey(s1),skip:skip,st:{},g:""});
        if(sr){var nt=[x.loc?x.loc:"",x.nt||"",x.url||""].filter(Boolean).join("\n").slice(0,2000);if(nt)sr.nt=nt;out.se.push(sr);return;}}
    }
    icsDates(x.s.wall,R,toDn,fromDn).slice(0,400).forEach(function(dn){
      var d=new Date(dn*864e5),y=d.getUTCFullYear(),mo=d.getUTCMonth(),dd=d.getUTCDate(),w=x.s.wall;
      if(exs[y+"-"+mo+"-"+dd])return;
      var ms=x.s.utc?Date.UTC(y,mo,dd,w.h,w.mi,w.s):x.s.tz?zonedToMs(y,mo,dd,w.h,w.mi,w.s,x.s.tz):new Date(y,mo,dd,w.h,w.mi,w.s).getTime();
      if(ms!=null)place(ms,String(ms));
    });
  });
  return out;
}
function importIcs(text){
  if(!/BEGIN:VCALENDAR/i.test(text)){toast("That file isn’t a calendar (.ics).",false);return;}
  var P=icsParse(text),B=icsBuild(P),a=0,b=0,c=0,have=function(arr,id){return arr.some(function(x){return x.id===id;});};
  snapshot();
  B.ev.forEach(function(ev){if(!have(store.events,ev.id)){store.events.push(ev);a++;}});
  B.sp.forEach(function(sp){if(!have(store.spans,sp.id)&&store.spans.length<SPAN_MAX&&!store.spans.some(function(x){return x.t===sp.t&&x.a===sp.a&&x.b===sp.b;})){store.spans.push(sp);b++;}});
  B.se.forEach(function(sr){if(!have(store.series,sr.id)){store.series.push(sr);c++;}});
  var dd=dedupe();a=Math.max(0,a-dd);
  if(!(a+b+c)){state.undo=null;toast(B.dropped?"That calendar is too big to import.":"Nothing new in that calendar.",false);return;}
  saveStore();reloadAll();
  var bits=[];if(a)bits.push(a+(a===1?" event":" events"));if(b)bits.push(b+(b===1?" span":" spans"));if(c)bits.push(c+(c===1?" repeating event":" repeating events"));
  toast("Imported "+bits.join(", ")+(P.cal?" from "+esc(P.cal):"")+(B.dropped?" · "+B.dropped+" more were left out":""),true);
}
$("icsFile").addEventListener("change",function(e){
  var fl=e.target.files&&e.target.files[0];if(!fl)return;
  if(fl.size>3*1024*1024){toast("That file is over 3 MB. Export a shorter range.",false);return;}
  var r=new FileReader();r.onload=function(){try{importIcs(String(r.result||""));}catch(x){toast("Couldn’t read that calendar file.",false);}};
  r.onerror=function(){toast("Couldn’t read that file.",false);};r.readAsText(fl);
});

$("impFile").addEventListener("change",function(e){
  var fl=e.target.files&&e.target.files[0];if(!fl)return;var r=new FileReader();
  r.onload=function(){try{var o=JSON.parse(r.result);snapshot();var n=mergeData(o);saveStore();reloadAll();toast(n?"Imported "+n+(n===1?" item":" items"):"Nothing new to import",!!n);}catch(x){toast("That file isn’t a planner backup.",false);}};
  r.onerror=function(){toast("Couldn’t read that file.",false);};r.readAsText(fl);
});
initMoon();loadStore();placeSync();document.body.setAttribute("data-tab",state.tab);paintLens();(function(){var t=tnow();state.anchor=new Date(t.getFullYear(),t.getMonth(),t.getDate());})();loadRange();drawBoard();renderDetail();renderSheet();refresh();renderAgenda();
(function(){var seen=false;try{seen=localStorage.getItem("glassplanner.v10.tour")==="1";}catch(x){}if(!seen&&(!navigator.webdriver||/[?&]tour/.test(location.search)))setTimeout(function(){if($("sheet").hidden)tourShow();},1200);})();
if(dupN){toast("Removed "+dupN+" duplicate"+(dupN===1?"":"s"),false);}
setTimeout(initSync,0);
tzCheck();
setInterval(function(){drawOverlay();},60000);
window.__glass={V9:true,V8:true,V4:true,V5:true,V6:true,V7:true,posterSVG:posterSVG,studioSVG:studioSVG,spanDays:spanDays,spById:spById,importIcs:importIcs,icsParse:icsParse,icsBuild:icsBuild,renderSpans:renderSpans,openSpan:openSpan,openTool:openTool,closeTool:closeTool,openBlock:openBlock,goalWeek:goalWeek,studioSVG:studioSVG,geo:function(){return geo;},setLevel:setLevel,zoomIn:zoomIn,zoomOut:zoomOut,shift:shift,reloadAll:reloadAll,nextFree:nextFree,setTab:setTab,lensF:lensF,tzCheck:tzCheck,moonTonight:moonTonight,nextPhases:nextPhases,state:state,moonOf:moonOf,sunOf:sunOf,buildDay:buildDay,fmtClock:fmtClock,parseQuick:parseQuick,mg:mg,skyAt:skyAt,fd:fd,fmtRange:fmtRange,effective:effective,store:store,storeData:storeData,openWindow:openWindow,searchResults:searchResults,yearStats:yearStats,posterSVG:posterSVG,egoalStats:egoalStats,applyData:applyData,eventsOn:eventsOn,occurs:occurs,sync:sync,onRemote:onRemote,mergeData:mergeData,APP:APP,lv:lv,CITIES:CITIES,NY:NY,tnow:tnow,stepDay:stepDay,saveEdit:saveEdit,placeSync:placeSync};

/* ---------- v10: clear glass and a sky that follows the hour and the moon ---------- */
/* slat material: the sky shows through the middle, light gathers on both edges */
/* selection is light, not ink: a wide sky-tinted bloom under a fine white edge */
function shdw(x,y,w,h,rx,dy,sp,al){x=+x;y=+y;w=+w;h=+h;rx=+rx;var o="",i,k=[1,.62,.34];for(i=0;i<3;i++){var e=sp*k[i];o+='<rect x="'+(x-e).toFixed(1)+'" y="'+(y+dy-e*.6).toFixed(1)+'" width="'+(w+2*e).toFixed(1)+'" height="'+(h+2*e).toFixed(1)+'" rx="'+(rx+e).toFixed(1)+'" fill="#303a60" fill-opacity="'+al+'" pointer-events="none"/>';}return o;}
function haloSVG(x,y,w,h,pad){
  var r=function(extra){return '<rect x="'+(x-pad).toFixed(1)+'" y="'+(y-pad).toFixed(1)+'" width="'+(w+2*pad).toFixed(1)+'" height="'+(h+2*pad).toFixed(1)+'" rx="'+(w/2+pad).toFixed(1)+'" fill="none" pointer-events="none" '+extra+'/>';};
  return r('style="fill:rgb(var(--glow,70,150,235))" filter="url(#halo)"')+r('stroke="#fff" stroke-width="1.8"');
}
function glassDefs(){
  var st=function(o,c,a){return '<stop offset="'+o+'" style="stop-color:'+c+';stop-opacity:'+a+'"/>';};
  var g=function(id,stops){return '<linearGradient id="'+id+'" x1="0" x2="1" y1="0" y2="0">'+stops+'</linearGradient>';};
  var W="#fff",B="rgb(var(--sky2,150,190,232))",T="rgb(var(--sky1,130,200,196))",E="rgb(var(--edge,108,124,160))";
  return g("glass",st(0,W,.95)+st(.3,B,.16)+st(.68,T,.2)+st(1,W,.82))+
    g("gloss",st(0,W,.75)+st(.16,W,.12)+st(.5,W,0)+st(.84,W,.04)+st(.95,W,.5)+st(1,W,.15))+
    '<linearGradient id="rim" x1="0" x2="1" y1="0" y2="1">'+st(0,W,1)+st(.3,E,.34)+st(.62,W,.9)+st(1,E,.3)+'</linearGradient>'+
    '<filter id="halo" x="-180%" y="-40%" width="460%" height="180%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="4.6" result="b"/><feComponentTransfer in="b" result="s"><feFuncA type="linear" slope="2.6"/></feComponentTransfer><feComposite in="s" in2="SourceGraphic" operator="out"/></filter>'+
    '<filter id="lift" x="-60%" y="-8%" width="220%" height="122%"><feDropShadow dx="1" dy="4" stdDeviation="3.2" flood-color="#303a60" flood-opacity=".16"/></filter>';
}
/* page colour, then three lights. Every base stays pale so ink text keeps its contrast. */
var SKIES={
  night:["#dfe0ea",[128,140,205],[168,150,205],[132,178,205]],
  dawn:["#f4ebea",[240,158,160],[250,196,140],[170,180,225]],
  day:["#f1f1ed",[130,200,196],[150,190,232],[248,212,150]],
  gold:["#f5ede2",[248,180,110],[240,150,140],[140,195,190]],
  dusk:["#ece5ec",[190,140,200],[240,145,140],[125,145,210]]
};
function glassSkyAt(t){
  var s=sunOf(t.getFullYear(),t.getMonth(),t.getDate()),h=t.getHours()+t.getMinutes()/60;
  var len=((s.set-s.rise)%24+24)%24,u=((h-s.rise)%24+24)%24;
  if(s.polar)return {a:s.polar,b:s.polar,f:0};
  var keys=[[-1.4,"night"],[0,"dawn"],[2,"day"],[Math.max(2.2,len-2),"day"],[len-.5,"gold"],[len+.5,"dusk"],[len+1.6,"night"]];
  if(u>24-1.4)u-=24;
  for(var i=1;i<keys.length;i++)if(u<=keys[i][0])return {a:keys[i-1][1],b:keys[i][1],f:Math.max(0,(u-keys[i-1][0])/(keys[i][0]-keys[i-1][0]))};
  return {a:"night",b:"night",f:0};
}
function paintSky(){
  var t=tnow(),k=glassSkyAt(t),A=SKIES[k.a],B=SKIES[k.b],f=k.f,root=document.documentElement;
  var mix=function(p,q){return p.map(function(v,i){return Math.round(v+(q[i]-v)*f);});};
  var hex=function(c){return [1,3,5].map(function(i){return parseInt(c.substr(i,2),16);});};
  var base="#"+mix(hex(A[0]),hex(B[0])).map(function(v){return (v<16?"0":"")+v.toString(16);}).join("");
  var night=(k.a==="night"?1-f:0)+(k.b==="night"?f:0),ill=moonOf(t.getFullYear(),t.getMonth(),t.getDate()).ill;
  root.style.setProperty("--paper",base);
  for(var i=1;i<=3;i++)root.style.setProperty("--sky"+i,mix(A[i],B[i]).join(","));
  root.style.setProperty("--edge",mix(A[2],B[2]).map(function(v){return Math.round(v*.55);}).join(","));
  var lt=mix(A[2],B[2]),av=(lt[0]+lt[1]+lt[2])/3;
  root.style.setProperty("--glow",lt.map(function(v){return Math.max(0,Math.min(255,Math.round(av+(v-av)*2.1-18)));}).join(","));
  root.style.setProperty("--paper-rgb",hex(base).join(","));
  root.style.setProperty("--moonlight",(night*ill*.95).toFixed(3));
  root.dataset.sky=f<.5?k.a:k.b;
  var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",base);
}
paintSky();setInterval(paintSky,60000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)paintSky();});
document.addEventListener("click",function(){setTimeout(paintSky,60);},true);

/* ---------- long agenda: day headers stack under the top edge as you scroll, and a pill jumps back to the top of the board ---------- */
(function(){
  var pill=document.createElement("button");pill.type="button";pill.id="toTop";pill.hidden=true;pill.setAttribute("aria-label","Back to the top of the board");
  pill.innerHTML='<span aria-hidden="true">&#8593;</span> <b id="toTopL">This week</b>';document.body.appendChild(pill);
  var raf=0;
  function stackHeads(){var hs=document.querySelectorAll("#agList li.ag-day");for(var i=0;i<hs.length;i++)hs[i].style.setProperty("--si",Math.min(i,2));}
  function pillUpdate(){raf=0;var b=document.querySelector(".board-col"),ag=$("agenda");
    var on=!!b&&!!ag&&!ag.hidden&&(state.view==="week"||state.view==="month")&&state.tab==="glass"&&b.getBoundingClientRect().bottom<-40;
    if(on){$("toTopL").textContent=state.view==="week"?"This week":"This month";}
    pill.hidden=!on;pill.classList.toggle("in",on);}
  function queue(){if(!raf)raf=requestAnimationFrame(pillUpdate);}
  window.addEventListener("scroll",queue,{passive:true});window.addEventListener("resize",queue);
  pill.addEventListener("click",function(){var b=document.querySelector(".board-col");if(b)b.scrollIntoView({block:"start",behavior:RM?"auto":"smooth"});});
  var ra=renderAgenda;renderAgenda=function(){ra.apply(this,arguments);stackHeads();queue();};
  stackHeads();queue();
  document.querySelector(".lvseg").addEventListener("click",function(){setTimeout(queue,400);});
})();

/* ---------- Moonlighting: an ambient glow from the moon's live phase, or from a mood ---------- */
(function(){
  var KEY="gp.moonlight.v1",TAU=Math.PI*2;
  var MOODS={calm:{n:"Calm",a:[120,196,192],b:[150,190,232],s:10},focus:{n:"Focus",a:[128,140,205],b:[168,150,205],s:7.5},energy:{n:"Energy",a:[248,176,104],b:[240,140,134],s:4.5},rest:{n:"Rest",a:[190,140,200],b:[125,145,210],s:12},bright:{n:"Bright",a:[250,212,140],b:[255,238,196],s:6}};
  var ORDER=["calm","focus","energy","rest","bright"],PN=["New Moon","Waxing Crescent","First Quarter","Waxing Gibbous","Full Moon","Waning Gibbous","Last Quarter","Waning Crescent"];
  var cfg={mode:"moon",mood:"auto",amt:80,lit:true,move:true,react:true},testP=null,testH=null,cur={},el,glow,btn;
  try{var sv=JSON.parse(localStorage.getItem(KEY));if(sv&&typeof sv==="object"){if(sv.mode==="off"||sv.mode==="moon"||sv.mode==="mood"||sv.mode==="day")cfg.mode=sv.mode;["lit","move","react"].forEach(function(k){if(typeof sv[k]==="boolean")cfg[k]=sv[k];});if(sv.mood==="auto"||MOODS[sv.mood])cfg.mood=sv.mood;var av=+sv.amt;if(av>=20&&av<=100)cfg.amt=av;}}catch(e){}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(cfg));}catch(e){}}
  function lerp(a,b,u){return a.map(function(v,i){return Math.round(v+(b[i]-v)*u);});}
  function nightW(){var k=glassSkyAt(tnow());return (k.a==="night"?1-k.f:0)+(k.b==="night"?k.f:0);}
  function phaseNow(){var p=testP!=null?testP:phaseAt(Date.now());return ((p%1)+1)%1;}
  /* a mood suggested from today: what is planned, what is done, how many top 3 are met, how late it is */
  function dayMood(){
    var t=tnow(),key=dateKey(t),nowM=t.getHours()*60+t.getMinutes(),plan=0,done=0,left=0,evs=[];
    try{evs=eventsOn(key).filter(function(e){return e.st!==2;});}catch(e){}
    evs.forEach(function(e){var d=e.e-e.s;plan+=d;if(e.st===1)done+=evMins(e);if(e.e>nowM)left+=e.e-Math.max(e.s,nowM);});
    var top=[],met=0;try{top=intsOf("d",key);met=top.filter(intMet).length;}catch(e){}
    var hp=fmtH(plan/60)+" h planned",tp=top.length?met+" of "+top.length+" top priorities met":"";
    if(top.length&&met===top.length)return {key:"bright",why:"All "+top.length+" top priorities are met."};
    if(!plan&&!top.length)return {key:"calm",why:"An open day, nothing planned yet."};
    if(nowM>=21*60||(plan&&!left))return {key:"rest",why:"The day's plan is behind you."+(tp?" "+tp+".":"")};
    if(left>=240||(left>0&&left>=plan*.6&&nowM>=6*60))return {key:"focus",why:fmtH(left/60)+" h still ahead of you ("+hp+")"+(tp?"; "+tp:"")+"."};
    if(plan&&done>=plan*.4)return {key:"energy",why:"Momentum: "+fmtH(done/60)+" of "+hp+" done"+(tp?"; "+tp:"")+"."};
    return {key:"calm",why:(plan?hp:"")+(tp?(plan?"; ":"")+tp:"")+"."};
  }
  /* the sky through the day: colour keyframes by hour, light travels with the sun */
  var TOD=[[0,[120,128,222],[96,140,214]],[4.8,[132,126,214],[112,142,216]],[6,[255,150,134],[255,204,128]],[7.8,[255,206,140],[255,176,150]],[9.5,[160,214,255],[255,236,176]],[12.5,[120,208,255],[255,244,184]],[15.5,[150,212,255],[255,222,150]],[17,[255,184,84],[255,140,116]],[18.6,[255,150,104],[226,120,190]],[19.8,[226,128,206],[132,124,226]],[21.4,[140,124,222],[104,136,214]],[24,[120,128,222],[96,140,214]]];
  function todAt(){
    var t=tnow(),h=testH!=null?testH:t.getHours()+t.getMinutes()/60,i=0;
    while(i<TOD.length-2&&h>=TOD[i+1][0])i++;
    var A=TOD[i],B=TOD[i+1],u=clamp((h-A[0])/(B[0]-A[0]),0,1);u=u*u*(3-2*u);
    var name=h<4.8||h>=21.4?"Night":h<7.8?"Dawn":h<11?"Morning":h<15.5?"Midday":h<18.6?"Golden hour":"Dusk";
    var x=h>=5.5&&h<=19?12+76*(h-5.5)/13.5:50+34*Math.sin(phaseNow()*TAU);
    return {a:lerp(A[1],B[1],u),b:lerp(A[2],B[2],u),name:name,x:x,h:h,night:name==="Night"};
  }
  function paint(){
    var root=document.documentElement,p=phaseNow(),ill=(1-Math.cos(p*TAU))/2,nt=nightW(),amt=cfg.amt/100,a,b,x=50,k,sp=10;
    cur={mode:cfg.mode,p:p,ill:ill,name:PN[Math.floor(p*8+.5)%8]};
    if(cfg.mode==="off"){k=0;a=[200,205,230];b=[170,200,235];}
    else if(cfg.mode==="moon"){
      var wax=p<.5;a=lerp([84,92,168],[214,228,255],Math.pow(ill,.8));
      a=[clamp(a[0]+(wax?-6:8),0,255),clamp(a[1]+(wax?3:-3),0,255),clamp(a[2]+(wax?6:2),0,255)];
      b=lerp(a,[150,190,232],.5);x=50+34*Math.sin(p*TAU);k=Math.min(1,amt*1.3*(.4+.6*ill)*(.75+.25*nt));sp=11;
    }else if(cfg.mode==="day"){
      var T=todAt();a=T.a;b=T.b;x=T.x;k=Math.min(1,amt*1.18*(T.night?.9:1));sp=T.night?13:8;cur.tod=T.name;
    }else{
      var dm=dayMood(),mk=cfg.mood==="auto"?dm.key:cfg.mood,M=MOODS[mk];
      a=M.a;b=M.b;k=amt*(.78+.22*ill)*(.85+.15*nt);sp=M.s;cur.mood=mk;cur.why=cfg.mood==="auto"?dm.why:"";cur.sug=dm.key;
    }
    root.style.setProperty("--ml-a",a.join(","));root.style.setProperty("--ml-b",b.join(","));
    root.style.setProperty("--ml-x",x.toFixed(1)+"%");root.style.setProperty("--ml-k",k.toFixed(3));root.style.setProperty("--ml-s",sp+"s");
    root.style.setProperty("--ml-mv",cfg.move&&cfg.mode!=="off"?"1":"0");
    root.classList.toggle("ml-lit",!!cfg.lit&&cfg.mode!=="off");root.classList.toggle("ml-beam",cfg.mode==="moon"||cfg.mode==="day");
    root.style.setProperty("--ml-l1",(k*.9).toFixed(3));root.style.setProperty("--ml-l2",(k*.38).toFixed(3));root.style.setProperty("--ml-l3",(k*.62).toFixed(3));
    document.dispatchEvent(new CustomEvent("ml:paint"));
    cur.k=k;cur.a=a;cur.b=b;cur.x=x;
        if(el&&!el.hidden)renderPanel();
  }
  function sw(m){var M=MOODS[m];return 'linear-gradient(135deg,rgb('+M.a.join(",")+'),rgb('+M.b.join(",")+'))';}
  function renderPanel(){
    var q=function(s){return el.querySelector(s);};
    el.querySelectorAll("[data-ml-mode]").forEach(function(b){b.setAttribute("aria-pressed",String(b.dataset.mlMode===cfg.mode));});
    var line=q("#mlLine"),mo=q("#mlMoods");mo.hidden=cfg.mode!=="mood";
    if(cfg.mode==="off")line.innerHTML="The glow is off.";
    else if(cfg.mode==="day")line.innerHTML=esc(cur.tod)+"<small>The light follows the sun across the day: rose at dawn, bright at midday, amber near sunset, violet at dusk.</small>";
    else if(cfg.mode==="moon"){var side=cur.p<.45?"leans right, where the waxing moon is lit":cur.p>.55?"leans left, where the waning moon is lit":"sits centred";line.innerHTML=esc(cur.name)+" · "+Math.round(cur.ill*100)+"% lit<small>Tonight's real phase. The glow "+side+(Math.abs(cur.ill-.5)>.49&&cur.p<.1||cur.p>.9?"":"")+", and it warms up after dark.</small>";}
    else{var M=MOODS[cur.mood];line.innerHTML=(cfg.mood==="auto"?"Auto · "+M.n+"<small>"+esc(cur.why)+"</small>":"You chose "+M.n+"<small>The phase still sets the brightness a little.</small>");}
    mo.innerHTML='<button type="button" class="ml-chip" data-ml-mood="auto" aria-pressed="'+(cfg.mood==="auto")+'"><i style="background:'+sw(cur.sug||"calm")+'"></i>Auto'+(cfg.mood==="auto"&&cur.sug?" · "+MOODS[cur.sug].n:"")+'</button>'+ORDER.map(function(m){return '<button type="button" class="ml-chip" data-ml-mood="'+m+'" aria-pressed="'+(cfg.mood===m)+'"><i style="background:'+sw(m)+'"></i>'+MOODS[m].n+'</button>';}).join("");
    el.querySelectorAll("[data-ml-fx]").forEach(function(b){b.setAttribute("aria-pressed",String(!!cfg[b.dataset.mlFx]));});
    q("#mlAmt").value=cfg.amt;q("#mlAmtV").textContent=cfg.amt+"%";
    q(".ml-prev span").textContent=cfg.mode==="off"?"Off":cfg.mode==="moon"?cur.name:cfg.mode==="day"?cur.tod:MOODS[cur.mood].n;
  }
  function open(){if(!el.hidden&&!el._shut)return;paint();reveal(el);renderPanel();el.querySelector("#mlClose").focus({preventScroll:true});}
  function close(){if(el.hidden||el._shut)return;shut(el);}
  function init(){
    glow=document.createElement("div");glow.id="mlGlow";glow.setAttribute("aria-hidden","true");document.body.insertBefore(glow,document.body.firstChild);
    btn=document.createElement("button");btn.type="button";btn.id="mlBtn";btn.className="srchb";btn.setAttribute("aria-label","Moonlighting: ambient light");btn.setAttribute("aria-haspopup","dialog");btn.setAttribute("aria-controls","moonlit");
    btn.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.6A8.2 8.2 0 1 1 9.4 4.5a6.6 6.6 0 0 0 10.1 10.1z" fill="currentColor"/><g stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M18 3v3M16.5 4.5h3"/></g></svg>';
    var ttl=document.querySelector(".ttl");if(ttl)ttl.appendChild(btn);else document.querySelector(".segrow").appendChild(btn);
    el=document.createElement("div");el.id="moonlit";el.className="more";el.hidden=true;
    el.innerHTML='<div class="more-card" role="dialog" aria-modal="true" aria-labelledby="mlT"><div class="fd-head"><h2 id="mlT">Moonlighting</h2><button type="button" id="mlClose" class="xclose" aria-label="Close moonlighting">&times;</button></div><div class="ml-prev" aria-hidden="true"><span></span></div><div class="ml-seg" role="group" aria-label="Light source"><button type="button" data-ml-mode="off">Off</button><button type="button" data-ml-mode="moon">Moon</button><button type="button" data-ml-mode="mood">Mood</button><button type="button" data-ml-mode="day">Sky</button></div><p class="ml-line" id="mlLine" role="status" aria-live="polite"></p><div class="ml-moods" id="mlMoods" role="group" aria-label="Mood" hidden></div><div class="ml-fx" role="group" aria-label="Effects"><button type="button" data-ml-fx="lit">Lit glass</button><button type="button" data-ml-fx="move">Drifting light</button><button type="button" data-ml-fx="react">Reacts to you</button></div><label class="ml-amt">Glow <span id="mlAmtV"></span><input type="range" id="mlAmt" min="20" max="100" step="5"></label><p class="ml-note">Ambient light only: it tints the glass and the sky behind it, never the ink. Touch the moon and it glows with a ring.</p></div>';
    document.body.appendChild(el);
    btn.addEventListener("click",open);
    el.addEventListener("click",function(e){
      if(e.target===el||e.target.closest("#mlClose")){close();return;}
      var m=e.target.closest("[data-ml-mode]");if(m){cfg.mode=m.dataset.mlMode;save();paint();return;}
      var fx=e.target.closest("[data-ml-fx]");if(fx){cfg[fx.dataset.mlFx]=!cfg[fx.dataset.mlFx];save();paint();return;}
      var d=e.target.closest("[data-ml-mood]");if(d){cfg.mood=d.dataset.mlMood;save();paint();}
    });
    el.addEventListener("input",function(e){if(e.target.id==="mlAmt"){cfg.amt=+e.target.value;paint();}});
    el.addEventListener("change",function(e){if(e.target.id==="mlAmt")save();});
    document.addEventListener("keydown",function(e){if(e.key==="Escape"&&!el.hidden&&!el._shut)close();});
    paint();setInterval(paint,60000);
    document.addEventListener("visibilitychange",function(){if(!document.hidden)paint();});
    document.addEventListener("click",function(){setTimeout(paint,90);},true);
    window.__glass.moonlight={cfg:cfg,paint:paint,state:function(){return cur;},phase:function(p){testP=p;paint();},hour:function(h){testH=h;paint();},dayMood:dayMood,open:open,close:close};
  }
  init();
})();
/* ---------- Light play: lit glass columns, drifting light, reactions, and the moon's halo ---------- */
(function(){
  var root=document.documentElement,svg=document.getElementById("svg"),RMQ=null,lastPt={x:innerWidth/2,y:innerHeight*.3};
  try{RMQ=window.matchMedia("(prefers-reduced-motion: reduce)");}catch(e){}
  function mk(id){var d=document.createElement("div");d.id=id;d.setAttribute("aria-hidden","true");document.body.insertBefore(d,document.body.firstChild);return d;}
  mk("mlBeam");mk("mlDrift");var pulseEl=mk("mlPulse");
  /* 1. lit glass: an overlay in each glass column, re-added whenever the board is redrawn */
  var busy=false;
  function dress(){
    if(!svg||busy)return;busy=true;
    try{
      var d=svg.querySelector("defs");
      if(d&&!svg.querySelector("#mlLiteG"))d.insertAdjacentHTML("beforeend",'<linearGradient id="mlLiteG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:rgb(var(--ml-a,200,205,230));stop-opacity:var(--ml-l1,0)"/><stop offset=".55" style="stop-color:rgb(var(--ml-b,170,200,235));stop-opacity:var(--ml-l2,0)"/><stop offset="1" style="stop-color:rgb(var(--ml-b,170,200,235));stop-opacity:var(--ml-l3,0)"/></linearGradient>');
      svg.querySelectorAll('rect[fill="url(#glass)"]').forEach(function(r){
        var n=r.nextElementSibling;if(n&&n.classList.contains("ml-lite"))return;
        var c=document.createElementNS("http://www.w3.org/2000/svg","rect");
        ["x","y","width","height","rx"].forEach(function(k){if(r.hasAttribute(k))c.setAttribute(k,r.getAttribute(k));});
        c.setAttribute("fill","url(#mlLiteG)");c.setAttribute("class","ml-lite");c.setAttribute("pointer-events","none");
        r.parentNode.insertBefore(c,r.nextSibling);
      });
    }catch(e){}
    busy=false;
  }
  if(svg){var q=0;new MutationObserver(function(){if(busy||q)return;q=requestAnimationFrame(function(){q=0;dress();});}).observe(svg,{childList:true,subtree:true});dress();}
  /* 2. reactions: a ripple of light from where you tapped, when a block or a top priority is completed */
  function sig(){var key=dateKey(tnow()),d=0,m=0,t=0;try{eventsOn(key).forEach(function(e){if(e.st===1)d++;});var top=intsOf("d",key);t=top.length;m=top.filter(intMet).length;}catch(e){}return {d:d,m:m,t:t};}
  var last=sig(),ptimer=0;
  function pulse(x,y,rgb,big){
    var ml=window.__glass.moonlight;if(!ml||ml.cfg.mode==="off"&&!big&&!rgb)return;
    pulseEl.style.setProperty("--px",x+"px");pulseEl.style.setProperty("--py",y+"px");
    pulseEl.style.setProperty("--pc",(rgb||ml.state().a||[200,205,230]).join(","));
    pulseEl.className="";void pulseEl.offsetWidth;pulseEl.className=big?"go big":"go";
    clearTimeout(ptimer);ptimer=setTimeout(function(){pulseEl.className="";},1900);
  }
  document.addEventListener("pointerdown",function(e){lastPt={x:e.clientX,y:e.clientY};},true);
  function check(){
    var s=sig(),ml=window.__glass.moonlight;
    if(ml&&ml.cfg.react&&ml.cfg.mode!=="off"){
      if(s.t>0&&s.m===s.t&&s.m>last.m)pulse(lastPt.x,lastPt.y,[255,214,112],true);
      else if(s.m>last.m)pulse(lastPt.x,lastPt.y,[255,196,128],false);
      else if(s.d>last.d)pulse(lastPt.x,lastPt.y,[132,226,184],false);
    }
    last=s;
  }
  ["click","keyup","change"].forEach(function(t){document.addEventListener(t,function(){setTimeout(check,220);},true);});
  /* 3. the moon's ring: a simple glow ring while you touch or turn the moon */
  var mb=document.getElementById("moonbox"),wrap=mb&&mb.querySelector(".moonwrap"),halo=null,ht=0;
  if(wrap){
    halo=document.createElement("div");halo.id="moonHalo";halo.setAttribute("aria-hidden","true");wrap.insertBefore(halo,wrap.firstChild);
    mb.addEventListener("pointerdown",function(){clearTimeout(ht);halo.classList.add("on");},true);
    var fade=function(){clearTimeout(ht);ht=setTimeout(function(){halo.classList.remove("on");},1400);};
    ["pointerup","pointercancel"].forEach(function(t){document.addEventListener(t,fade,true);});
  }
  window.__glass.lightplay={pulse:pulse,dress:dress,halo:function(){return halo&&halo.classList.contains("on");}};
})();
/* ---------- Intro: first open of the day. Soft chime with the logo, a greeting, today's agenda, lit by the weight of the day ---------- */
(function(){
  var DKEY="gp.intro.v1",NKEY="gp.name.v1",SKEY="gp.intro.mute";
  var WT=[
    {key:"calm",name:"Open day",line:"Wide open. Room to breathe, and to start something you have been meaning to.",a:[120,196,192],b:[150,190,232]},
    {key:"bright",name:"Light day",line:"A light, bright day. Easy wins, and space to enjoy them.",a:[250,212,140],b:[255,238,196]},
    {key:"energy",name:"Good rhythm",line:"A day with momentum. Start the first block and the rest follows.",a:[248,176,104],b:[240,140,134]},
    {key:"focus",name:"Full day",line:"A full day, and you are built for it. One block at a time.",a:[128,140,205],b:[168,150,205]},
    {key:"rest",name:"Big day",line:"A big day. Pace it: a breath between blocks keeps you strong.",a:[190,140,200],b:[125,145,210]}
  ];
  var DOWN=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],MONN=["January","February","March","April","May","June","July","August","September","October","November","December"];
  var el,timer,prevFocus,audio=null,played=0,nm={n:"",asked:false},muted=false,rm=false;
  function jget(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}}
  function jset(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
  function sw(w){return "linear-gradient(135deg,rgb("+w.a.join(",")+"),rgb("+w.b.join(",")+"))";}
  /* the weight of the day: planned hours, plus a little for each top-3 intention */
  function dayData(){
    var t=tnow(),key=dateKey(t),nowM=t.getHours()*60+t.getMinutes(),evs=[],top=[];
    try{evs=eventsOn(key).filter(function(e){return e.st!==2;}).sort(function(a,b){return a.s-b.s;});}catch(e){}
    try{top=intsOf("d",key);}catch(e){}
    var plan=0;evs.forEach(function(e){plan+=e.e-e.s;});
    var w=plan/60+top.length*.5,i=w<.75?0:w<3.5?1:w<6.5?2:w<9?3:4;
    return {t:t,key:key,nowM:nowM,evs:evs,top:top,plan:plan,w:w,wt:WT[i]};
  }
  function chime(){
    if(muted||played)return;
    try{
      var AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
      audio=new AC();if(audio.state==="suspended"&&audio.resume)audio.resume().catch(function(){});
      setTimeout(function(){
        if(!audio||audio.state!=="running"||played)return;played=1;
        var t0=audio.currentTime+.02,m=audio.createGain();m.gain.value=.5;m.connect(audio.destination);
        [[1046.5,0],[1318.5,.17],[1568,.34]].forEach(function(n){
          [[1,1],[2.76,.18],[5.4,.06]].forEach(function(p){
            var o=audio.createOscillator(),g=audio.createGain();o.type="sine";o.frequency.value=n[0]*p[0];
            g.gain.setValueAtTime(0,t0+n[1]);g.gain.linearRampToValueAtTime(.09*p[1],t0+n[1]+.012);g.gain.exponentialRampToValueAtTime(.0001,t0+n[1]+(p[0]===1?2.2:.9));
            o.connect(g);g.connect(m);o.start(t0+n[1]);o.stop(t0+n[1]+2.4);
          });
        });
      },120);
    }catch(e){}
  }
  function stage(s){
    el.dataset.stage=s;
    el.querySelectorAll(".in-stage").forEach(function(x){x.hidden=!x.classList.contains("in-"+s);});
    var f=s==="name"?el.querySelector("#inNm"):s==="day"?el.querySelector("#inGo"):null;
    if(f)f.focus({preventScroll:true});
    if(s==="day")paintDay();
  }
  function afterLogo(){stage(nm.asked?"day":"name");if(!nm.asked){nm.asked=true;jset(NKEY,nm);}}
  function paintDay(){
    var d=dayData(),w=d.wt,q=function(s){return el.querySelector(s);};
    el.style.setProperty("--in-a",w.a.join(","));el.style.setProperty("--in-b",w.b.join(","));
    q("#inHi").textContent=nm.n?"Hello, "+nm.n:"Hello";
    q(".in-date").textContent=DOWN[d.t.getDay()]+", "+MONN[d.t.getMonth()]+" "+d.t.getDate()+". Here is what is on today.";
    var mo=q(".in-mood");mo.querySelector("i").style.background=sw(w);mo.querySelector("b").textContent=w.name;mo.querySelector("p").textContent=w.line;
    var t3=q(".in-t3"),h="";
    d.top.forEach(function(it,i){var met=false;try{met=intMet(it);}catch(e){}h+='<li class="'+(met?"met":"")+'"><i aria-hidden="true">'+(met?"&#10003;":i+1)+'</i><span>'+esc(it.t)+(met?' <small class="vh">(met)</small>':"")+'</span></li>';});
    t3.innerHTML=h;q(".in-t3h").hidden=q(".in-t3").hidden=!d.top.length;
    var ag=q(".in-ag"),shown=d.evs.slice(0,6),nxt=-1;
    d.evs.forEach(function(e,i){if(nxt<0&&e.e>d.nowM)nxt=i;});
    ag.innerHTML=shown.length?shown.map(function(e,i){var past=e.e<=d.nowM,now=e.s<=d.nowM&&e.e>d.nowM,tag=now?"Now":i===nxt?"Next":"";return '<li class="'+(past?"past":"")+'"><span>'+esc(fmtRange(e.s,e.e))+'</span><span>'+esc(e.label)+'</span>'+(tag?'<em>'+tag+'</em>':"")+'</li>';}).join("")+(d.evs.length>6?'<li class="past"><span></span><span>+ '+(d.evs.length-6)+' more on your calendar</span></li>':""):"";
    q(".in-empty").hidden=!!shown.length;ag.hidden=!shown.length;
    q(".in-leg").innerHTML=WT.map(function(x){return '<li class="'+(x===w?"cur":"")+'"><i style="background:'+sw(x)+'"></i><span><b>'+x.name+'</b> '+x.line+'</span></li>';}).join("");
    el.dataset.weight=w.key;
  }
  function close(){
    if(!el||el._gone)return;el._gone=true;clearTimeout(timer);
    try{if(audio&&audio.close)audio.close();}catch(e){}
    el.classList.add("out");
    setTimeout(function(){el.remove();if(prevFocus&&prevFocus.focus)prevFocus.focus({preventScroll:true});},rm?0:460);
    if(location.hash==="#intro")try{history.replaceState(null,"",location.pathname+location.search);}catch(e){}
  }
  function build(){
    var src="intro-mark.png"; /* sharp vector mark: the small header bitmap would blur at this size */
    el=document.createElement("div");el.id="intro";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","inHi");el.dataset.stage="logo";
    el.innerHTML='<div class="in-glow" aria-hidden="true"></div>'+
     '<div class="in-top"><button type="button" id="inSnd" aria-pressed="'+(!muted)+'" aria-label="Chime sound">'+(muted?"Sound off":"Sound on")+'</button><button type="button" id="inSkip">Skip</button></div>'+
     '<div class="in-stage in-logo"><img class="in-mk" alt="" src="'+src+'"><b>Glasspiece</b></div>'+
     '<form class="in-stage in-name" hidden><label for="inNm">What should I call you?</label><input id="inNm" maxlength="30" autocomplete="given-name" enterkeyhint="done" placeholder="Your name"><div class="in-row"><button type="submit" class="in-btn">Continue</button><button type="button" class="in-ghost" id="inNmSkip">Skip</button></div></form>'+
     '<section class="in-stage in-day" hidden aria-live="polite"><h1 id="inHi" style="--d:0"></h1><p class="in-date" style="--d:1"></p><div class="in-mood" style="--d:2"><i aria-hidden="true"></i><div><b></b><p></p></div></div><h2 class="in-t3h" style="--d:3">Top 3 today</h2><ol class="in-t3" style="--d:3"></ol><h2 style="--d:4">Agenda</h2><p class="in-empty" style="--d:4">Nothing planned yet. A clear page is a good place to start.</p><ul class="in-ag" style="--d:4"></ul><details style="--d:5"><summary>What the light means</summary><ul class="in-leg"></ul></details><div class="in-go" style="--d:6"><button type="button" class="in-btn" id="inGo">Start my day</button><button type="button" class="in-edit" id="inEdit">Change name</button></div></section>';
    document.body.appendChild(el);
    el.addEventListener("click",function(e){
      var t=e.target;
      if(t.closest("#inSkip")||t.closest("#inGo")){close();return;}
      if(t.closest("#inSnd")){muted=!muted;try{localStorage.setItem(SKEY,muted?"1":"0");}catch(x){}var b=t.closest("#inSnd");b.setAttribute("aria-pressed",String(!muted));b.textContent=muted?"Sound off":"Sound on";if(muted&&audio&&audio.suspend)audio.suspend();return;}
      if(t.closest("#inNmSkip")){stage("day");return;}
      if(t.closest("#inEdit")){stage("name");el.querySelector("#inNm").value=nm.n;return;}
      if(el.dataset.stage==="logo"&&t.closest(".in-logo")){clearTimeout(timer);afterLogo();}
    });
    el.querySelector(".in-name").addEventListener("submit",function(e){e.preventDefault();var v=el.querySelector("#inNm").value.replace(/\s+/g," ").trim().slice(0,30);nm.n=v;nm.asked=true;jset(NKEY,nm);stage("day");});
    el.addEventListener("keydown",function(e){if(e.key==="Escape")close();});
  }
  function play(force){
    if(el&&!el._gone)return;
    var t=tnow(),key=dateKey(t),seen=jget(DKEY);
    if(!force&&seen&&seen.day===key)return;
    jset(DKEY,{day:key});
    var sv=jget(NKEY);if(sv&&typeof sv==="object")nm={n:String(sv.n||"").slice(0,30),asked:!!sv.asked};
    try{muted=localStorage.getItem(SKEY)==="1";}catch(e){}
    rm=window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches;
    prevFocus=document.activeElement;build();chime();
    timer=setTimeout(afterLogo,rm?400:2600);
    el.querySelector("#inSkip").focus({preventScroll:true});
  }
  /* replay from About, or open the page at #intro */
  (function(){var a=document.querySelector("#about .about-card");if(!a)return;var b=document.createElement("button");b.type="button";b.id="inReplay";b.className="chipb";b.textContent="Replay intro";b.style.margin="10px 0 0";a.appendChild(b);b.addEventListener("click",function(){closeAbout();setTimeout(function(){play(true);},60);});})();
  window.addEventListener("hashchange",function(){if(location.hash==="#intro")play(true);});
  window.__glass.intro={play:play,close:close,dayData:dayData,WT:WT};
  play(true); /* lab build: intro on every page load */
})();
})();
