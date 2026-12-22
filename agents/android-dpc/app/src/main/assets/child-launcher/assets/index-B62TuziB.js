(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const u of document.querySelectorAll('link[rel="modulepreload"]'))e(u);new MutationObserver(u=>{for(const l of u)if(l.type==="childList")for(const h of l.addedNodes)h.tagName==="LINK"&&h.rel==="modulepreload"&&e(h)}).observe(document,{childList:!0,subtree:!0});function s(u){const l={};return u.integrity&&(l.integrity=u.integrity),u.referrerPolicy&&(l.referrerPolicy=u.referrerPolicy),u.crossOrigin==="use-credentials"?l.credentials="include":u.crossOrigin==="anonymous"?l.credentials="omit":l.credentials="same-origin",l}function e(u){if(u.ep)return;u.ep=!0;const l=s(u);fetch(u.href,l)}})();const Q={name:"AegisQuest",tagline:"Štít pre rodičov, dobrodružstvo pre deti."},V={save:"Uložiť",cancel:"Zrušiť",approve:"Schváliť",deny:"Zamietnuť",loading:"Načítavam...",offline:"Offline režim",online:"Online"},W={title:"AegisQuest Guard",overview:"Prehľad rodiny",devices:"Zariadenia",timePools:"Časové limity",rules:"Pravidlá a zámky",quests:"Úlohy na schválenie",location:"Poloha a zóny",tamperAlerts:"Bezpečnostné upozornenia",gdprExport:"Exportovať dáta (GDPR)",gdprErase:"Vymazať všetky dáta",offlineOverdraftAlert:"Offline čerpanie prekročilo limit o {{minutes}} min."},K={title:"AegisQuest Launcher",level:"Úroveň {{level}}",coins:"Mince",streak:"Séria {{days}} dní",remainingTime:"Zostávajúci čas",quests:"Moje úlohy",shop:"Obchod s odmenami",submitProof:"Odoslať dôkaz",lockedBedtime:"Čas na spánok. Aplikácie sú uzamknuté.",lockedSchool:"Školský režim. Hry sú počas školy uzamknuté.",lockedBudget:"Dnešný limit vypršal."},J={brand:Q,common:V,parent:W,child:K},X={name:"AegisQuest",tagline:"Shield for Parents, Adventure for Kids."},Y={save:"Save",cancel:"Cancel",approve:"Approve",deny:"Deny",loading:"Loading...",offline:"Offline mode",online:"Online"},Z={title:"AegisQuest Guard",overview:"Family overview",devices:"Devices",timePools:"Time pools",rules:"Rules & gates",quests:"Quest approvals",location:"Location & zones",tamperAlerts:"Security alerts",gdprExport:"Export data (GDPR)",gdprErase:"Erase all data",offlineOverdraftAlert:"Offline usage exceeded the limit by {{minutes}} min."},ee={title:"AegisQuest Launcher",level:"Level {{level}}",coins:"Coins",streak:"{{days}}-day streak",remainingTime:"Time remaining",quests:"My quests",shop:"Reward shop",submitProof:"Submit proof",lockedBedtime:"Bedtime. Apps are locked.",lockedSchool:"School mode. Games are locked during school.",lockedBudget:"Today's limit has run out."},te={brand:X,common:Y,parent:Z,child:ee},_={sk:J,en:te};function ae(i,t){const s=t.split(".");let e=i;for(const u of s){if(!e||typeof e!="object"||Array.isArray(e))return;e=e[u]}return typeof e=="string"?e:void 0}function g(i,t,s){const e=ae(_[i]??_.en,t)??t;return s?e.replace(/\{\{(\w+)\}\}/g,(u,l)=>s[l]!==void 0?String(s[l]):`{{${l}}}`):e}const se={sk:{apps:"Moje aplikácie",sharedLeft:"Zdieľaný čas",deviceLeft:"Čas zariadenia",launch:"Spustiť",askParent:"Opýtať sa rodiča",askTitle:"Požiadať rodiča o čas",askPlaceholder:"Napíš krátky dôvod...",sendRequest:"Odoslať žiadosť",photoAttached:"Fotka priložená",attachPhoto:"Priložiť fotku",pendingApproval:"Čaká na rodiča",redeem:"Vyzdvihnúť",redeemed:"Aktivované!",dailyCapReached:"Denný limit vyčerpaný",instantReward:"Okamžitá odmena",realWorldReward:"Odmena s potvrdením",allQuests:"Všetky",liveConnected:"Live",offlinePreview:"Offline náhľad",demoConnect:"Pripojiť demo",pairDevice:"Spárovať",pairTitle:"Spárovať detský token",pairPlaceholder:"Vložte detský token...",saveToken:"Pripojiť",disconnect:"Odpojiť",choosePhoto:"Odfotiť / nahrať",agentOnline:"Agent pripojený",agentOffline:"Agent nedostupný",sseLive:"Live synchronizácia",shieldStatusBtn:"Stav štítu",shieldTierLabel:"Ochrana"},en:{apps:"My Apps",sharedLeft:"Shared time",deviceLeft:"Device time",launch:"Launch",askParent:"Ask Parent",askTitle:"Request More Time",askPlaceholder:"Write a quick reason...",sendRequest:"Send Request",photoAttached:"Photo attached",attachPhoto:"Attach photo",pendingApproval:"Waiting for parent",redeem:"Redeem",redeemed:"Claimed!",dailyCapReached:"Daily cap reached",instantReward:"Instant reward",realWorldReward:"Parent approval reward",allQuests:"All",liveConnected:"Live",offlinePreview:"Offline preview",demoConnect:"Demo Connect",pairDevice:"Pair",pairTitle:"Pair Child Token",pairPlaceholder:"Paste child token...",saveToken:"Connect",disconnect:"Disconnect",choosePhoto:"Camera / Photo",agentOnline:"Agent connected",agentOffline:"Agent offline",sseLive:"Live sync",shieldStatusBtn:"Shield status",shieldTierLabel:"Protection"}};function d(i,t){return se[i][t]??t}function y(i,t=18){return`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${i}</svg>`}const v={shield:(i=22)=>y('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',i),flame:(i=15)=>y('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',i),coin:(i=15)=>y('<circle cx="12" cy="12" r="9"/><path d="M12 7v10"/><path d="M9.5 9.5h5"/>',i),sparkles:(i=15)=>y('<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',i),grid:(i=16)=>y('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',i),trophy:(i=16)=>y('<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',i),gift:(i=16)=>y('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',i),lock:(i=18)=>y('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',i),play:(i=16)=>y('<polygon points="6 3 20 12 6 21 6 3"/>',i),camera:(i=16)=>y('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',i),message:(i=16)=>y('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',i),check:(i=15)=>y('<path d="M20 6 9 17l-5-5"/>',i)},ie="127.0.0.1",ne=47821;class oe{port;token;fetchImpl;binder;androidBridge;constructor(t={}){this.port=t.loopbackPort??ne;const s=typeof globalThis<"u"?globalThis.__AEGIS_BRIDGE_TOKEN__:void 0;this.token=t.csprngToken??s??"",this.fetchImpl=t.fetchImpl??(typeof fetch=="function"?fetch:void 0),this.androidBridge=t.androidBridge??(typeof globalThis<"u"?globalThis.AegisQuestAndroid:void 0),this.binder=t.binder??(typeof globalThis<"u"?globalThis.AegisBinder:void 0)}get loopbackUrl(){return`http://${ie}:${this.port}`}detectTransport(){return this.androidBridge?"android-webview":this.binder?"android-binder":this.token.length>=32?"loopback-http":"web-preview"}getProtectionTier(){if(this.androidBridge)try{return this.androidBridge.getProtectionTier()||"STANDARD_GUARD"}catch{return"STANDARD_GUARD"}return this.detectTransport()==="loopback-http"?"OS_SERVICE":"WEB_PREVIEW"}openEnrollmentWizard(){if(this.androidBridge)try{return this.androidBridge.openEnrollmentWizard(),!0}catch{return!1}return!1}buildHeaders(){if(!this.token||this.token.length<32)throw new Error("Missing CSPRNG bearer token for 127.0.0.1 IPC");return{"Content-Type":"application/json","X-Aegis-Token":this.token}}async getStatus(){const t=this.detectTransport();if(t==="android-webview"&&this.androidBridge){const s=JSON.parse(this.androidBridge.getStatusJson());return{...s,transport:"android-webview",protectionTier:s.protectionTier??this.getProtectionTier()}}if(t==="android-binder"&&this.binder)return{...JSON.parse(this.binder.getStatus()),transport:"android-binder"};if(t==="loopback-http"&&this.fetchImpl){const s=await this.fetchImpl(`${this.loopbackUrl}/v1/status`,{method:"GET",headers:this.buildHeaders()});if(!s.ok)throw new Error(`Local agent status check failed (${s.status})`);return{...await s.json(),transport:"loopback-http"}}return{connected:!0,transport:"web-preview",remainingSharedMinutes:42,remainingDeviceMinutes:35,enforcedProfileId:"profile-mia-kiosk"}}async requestLaunchApp(t){const s=this.detectTransport();if(s==="android-webview"&&this.androidBridge)return JSON.parse(this.androidBridge.launchApp(t));if(s==="android-binder"&&this.binder)return JSON.parse(this.binder.requestLaunchApp(t));if(s==="loopback-http"&&this.fetchImpl){const e=await this.fetchImpl(`${this.loopbackUrl}/v1/launch`,{method:"POST",headers:this.buildHeaders(),body:JSON.stringify({appId:t})});return e.ok?await e.json():{allowed:!1,reason:`AGENT_HTTP_${e.status}`}}return{allowed:!0}}}const re={BASE_URL:"./",DEV:!1,MODE:"production",PROD:!0,SSR:!1},E="aegisquest.child.token";function le(){try{const i=globalThis.AegisQuestAndroid;if(i){const t=typeof i.getBackendUrl=="function"?i.getBackendUrl():"";return t&&t.trim().length>0?t.replace(/\/+$/,""):"http://10.0.2.2:4000"}}catch{}try{const t=re?.VITE_API_URL;if(t&&t.trim().length>0)return t.replace(/\/+$/,"")}catch{}return"http://localhost:4000"}function de(){try{if(typeof globalThis.localStorage<"u")return globalThis.localStorage}catch{}return null}class ce{baseUrl;fetchImpl;storage;eventSourceFactory;childToken=null;constructor(t={}){this.baseUrl=(t.baseUrl??le()).replace(/\/+$/,""),this.fetchImpl=t.fetchImpl??(typeof fetch=="function"?fetch:void 0),this.storage=t.storage??de(),this.eventSourceFactory=t.eventSourceFactory,this.childToken=this.loadToken()}loadToken(){if(!this.storage)return null;try{const t=this.storage.getItem(E);return t&&t.length>0?t:null}catch{return null}}getChildToken(){return this.childToken}setChildToken(t){const s=t&&t.trim().length>0?t.trim():null;if(this.childToken=s,!!this.storage)try{s?this.storage.setItem(E,s):this.storage.removeItem(E)}catch{}}async request(t,s,e,u=!0){if(!this.fetchImpl)return{ok:!1,offline:!0,status:0,error:"FETCH_UNAVAILABLE"};const l={Accept:"application/json"};if(e!==void 0&&(l["Content-Type"]="application/json"),this.childToken)l.Authorization=`Bearer ${this.childToken}`;else if(u)return{ok:!1,status:401,error:"CHILD_NOT_PAIRED"};try{const h=await this.fetchImpl(`${this.baseUrl}${s}`,{method:t,headers:l,body:e!==void 0?JSON.stringify(e):void 0}),$=h.headers.get?.("content-type")??"";let m;if($.includes("application/json"))m=await h.json();else{const T=await h.text();if(T)try{m=JSON.parse(T)}catch{m=T}}if(!h.ok){const T=m&&typeof m=="object"&&"error"in m?String(m.error):`HTTP_${h.status}`;return{ok:!1,status:h.status,data:m,error:T}}return{ok:!0,status:h.status,data:m}}catch(h){return{ok:!1,offline:!0,status:0,error:h instanceof Error?h.message:"NETWORK_ERROR"}}}health(){return this.request("GET","/api/health",void 0,!1)}async connectDemoChild(){const t=await this.request("POST","/api/demo/seed",{},!1);if(!t.ok||!t.data)return{ok:!1,offline:t.offline,status:t.status,error:t.error};const s=String(t.data.childToken??(t.data.child&&typeof t.data.child=="object"?t.data.child.childToken??t.data.child.token??"":""));return s?(this.setChildToken(s),{ok:!0,status:t.status,data:{childToken:s}}):{ok:!1,status:t.status,error:"NO_CHILD_TOKEN_RETURNED"}}getMe(){return this.request("GET","/api/child/me")}submitQuest(t,s){return this.request("POST",`/api/quests/${encodeURIComponent(t)}/submit`,s)}redeemReward(t){return this.request("POST","/api/shop/redeem",{itemId:t})}requestException(t,s,e){return this.request("POST","/api/exceptions/request",{appName:t,requestedMinutes:s,reason:e})}subscribeRealtime(t,s){const e=this.eventSourceFactory??(typeof EventSource=="function"?h=>new EventSource(h):void 0);if(!this.childToken||!e)return s?.(!1),()=>{};const u=`${this.baseUrl}/api/realtime/stream?token=${encodeURIComponent(this.childToken)}`;let l=null;try{l=e(u),l.onopen=()=>s?.(!0),l.onerror=()=>s?.(!1),l.onmessage=h=>{try{const $=JSON.parse(String(h.data));$&&typeof $.type=="string"&&t($)}catch{}}}catch{return s?.(!1),()=>{}}return()=>{try{l?.close()}catch{}s?.(!1)}}}function pe(){return{locale:"sk",activeTab:"apps",questFilter:"ALL",heroName:"Mia",level:7,xp:640,xpToNextLevel:1e3,streakDays:12,coins:340,sharedRemainingMinutes:42,sharedLimitMinutes:120,deviceRemainingMinutes:35,deviceLimitMinutes:90,apps:[{id:"khan",name:"Khan Academy",category:"Education",locked:!1},{id:"duolingo",name:"Duolingo",category:"Education",locked:!1},{id:"minecraft",name:"Minecraft",category:"Creative Game",locked:!1},{id:"youtube",name:"YouTube",category:"Video",locked:!0,lockReason:"lockedSchool"},{id:"roblox",name:"Roblox",category:"Gaming",locked:!0,lockReason:"lockedBudget"},{id:"discord",name:"Discord",category:"Messaging",locked:!0,lockReason:"lockedBedtime"}],quests:[{id:"q-daily-1",title:"Water plants & pack backpack",type:"DAILY",rewardCoins:30,rewardXp:80,rewardMinutes:10,status:"available",photoAttached:!1,progressPercent:0},{id:"q-photo-1",title:"Tidy study desk (photo proof)",type:"PHOTO_PROOF",rewardCoins:45,rewardXp:120,rewardMinutes:15,status:"available",photoAttached:!1,progressPercent:0},{id:"q-edu-1",title:"Finish 2 Khan Academy math lessons",type:"EDUCATION",rewardCoins:60,rewardXp:160,rewardMinutes:20,status:"available",photoAttached:!1,progressPercent:50}],rewards:[{id:"rw-bonus-15",title:"+15 min Bonus Screen Time",costCoins:80,kind:"instant",dailyCap:2,claimedToday:0,pendingApproval:!1,bonusMinutes:15},{id:"rw-weekend-30",title:"+30 min Creative Mode Pass",costCoins:140,kind:"instant",dailyCap:1,claimedToday:0,pendingApproval:!1,bonusMinutes:30},{id:"rw-movie",title:"Family Movie Night Pick",costCoins:200,kind:"real_world",dailyCap:1,claimedToday:0,pendingApproval:!1},{id:"rw-pizza",title:"Choose Friday Dinner",costCoins:260,kind:"real_world",dailyCap:1,claimedToday:0,pendingApproval:!1}],askModalOpen:!1,askTargetApp:"General",askMessage:"",askSentCount:0,agentTransport:"web-preview",toast:null}}function ue(i){return i.xpToNextLevel<=0?100:Math.min(100,Math.round(i.xp/i.xpToNextLevel*100))}function he(i,t){return t?g(i,`child.${t}`):""}function ve(i,t){return i.map(s=>s.id===t?{...s,status:"pending",photoAttached:!0,progressPercent:100}:s)}function fe(i,t){const s=i.rewards.find(l=>l.id===t);if(!s)return{ok:!1,reason:"NOT_FOUND",state:i};if(s.claimedToday>=s.dailyCap)return{ok:!1,reason:"DAILY_CAP_REACHED",state:i};if(i.coins<s.costCoins)return{ok:!1,reason:"NOT_ENOUGH_COINS",state:i};const e=i.rewards.map(l=>l.id===t?{...l,claimedToday:l.claimedToday+1,pendingApproval:l.kind==="real_world"}:l),u=s.kind==="instant"?s.bonusMinutes??0:0;return{ok:!0,state:{...i,coins:i.coins-s.costCoins,sharedRemainingMinutes:i.sharedRemainingMinutes+u,deviceRemainingMinutes:i.deviceRemainingMinutes+u,rewards:e}}}function n(i){return i.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}function N(i){return Array.isArray(i)?i:[]}function me(i){return new Promise((t,s)=>{const e=new FileReader;e.onload=()=>{const u=String(e.result??""),l=u.indexOf(","),h=l>=0?u.slice(l+1):u;t({dataUrl:u,base64:h,mime:i.type||"image/jpeg"})},e.onerror=()=>s(new Error("FILE_READ_ERROR")),e.readAsDataURL(i)})}function ge(i){const t=new oe,s=new ce;let e={...pe(),agentTransport:t.detectTransport()},u,l=!1,h=!1,$=!1,m=null,T=!1,R=null;const b=a=>{e={...e,toast:a},f(),u&&window.clearTimeout(u),u=window.setTimeout(()=>{e={...e,toast:null},f()},2600)},M=()=>{m&&(m(),m=null),h=!1},A=async(a=!1)=>{if(!s.getChildToken())return;const o=await s.getMe();if(!o.ok||!o.data){o.offline?(l=!1,a||b(d(e.locale,"offlinePreview"))):o.status===401&&(s.setChildToken(null),M(),l=!1),f();return}l=!0;const c=o.data,r=c.child&&typeof c.child=="object"?c.child:c,k=N(c.apps),C=k.length>0?k.map((p,P)=>({id:String(p.id??`app-${P}`),name:String(p.name??"App"),category:String(p.category??"General"),locked:!!p.locked,lockReason:p.lockReason==="lockedBedtime"||p.lockReason==="lockedSchool"||p.lockReason==="lockedBudget"?p.lockReason:p.locked?"lockedBudget":void 0})):e.apps,w=N(c.quests),H=w.length>0?w.map((p,P)=>{const L=String(p.type??"DAILY").toUpperCase(),G=L==="PHOTO_PROOF"||L==="CHORE"?"PHOTO_PROOF":L==="EDUCATION"||L==="HOMEWORK"||L==="READING"?"EDUCATION":"DAILY",x=String(p.status??"available").toLowerCase(),S=x==="pending"?"pending":x==="completed"||x==="approved"?"completed":"available";return{id:String(p.questId??p.id??`q-${P}`),title:String(p.title??"Quest"),type:G,rewardCoins:Number(p.coinsReward??p.rewardCoins??30),rewardXp:Number(p.xpReward??p.rewardXp??60),rewardMinutes:Number(p.minutesReward??p.rewardMinutes??15),status:S,photoAttached:!!(p.photoAttached||S==="pending"),progressPercent:S==="available"?Number(p.progressPercent??0):100}}):e.quests,D=N(c.rewards??c.shopItems),F=D.length>0?D.map((p,P)=>({id:String(p.id??`rw-${P}`),title:String(p.title??"Reward"),costCoins:Number(p.costCoins??50),kind:String(p.kind??"").toUpperCase()==="REAL_WORLD"||p.kind==="real_world"?"real_world":"instant",dailyCap:Number(p.dailyCapPerChild??p.dailyCap??1),claimedToday:Number(p.claimedToday??0),pendingApproval:!!p.pendingApproval,bonusMinutes:typeof p.minutesDelta=="number"?p.minutesDelta:typeof p.bonusMinutes=="number"?p.bonusMinutes:void 0})):e.rewards;e={...e,heroName:String(r.name??e.heroName),level:Number(r.level??e.level),xp:Number(r.xp??e.xp),xpToNextLevel:Number(r.xpToNextLevel??e.xpToNextLevel),streakDays:Number(r.streakDays??e.streakDays),coins:Number(r.coins??e.coins),sharedRemainingMinutes:Number(c.sharedRemainingMinutes??r.sharedRemainingMinutes??e.sharedRemainingMinutes),sharedLimitMinutes:Number(c.sharedLimitMinutes??r.sharedLimitMinutes??e.sharedLimitMinutes),deviceRemainingMinutes:Number(c.deviceRemainingMinutes??r.deviceRemainingMinutes??e.deviceRemainingMinutes),deviceLimitMinutes:Number(c.deviceLimitMinutes??r.deviceLimitMinutes??e.deviceLimitMinutes),apps:C,quests:H,rewards:F},f()},O=()=>{M(),s.getChildToken()&&(m=s.subscribeRealtime(()=>{A(!0)},a=>{h=a,f()}))},B=async()=>{try{const a=await t.getStatus();$=a.connected,e={...e,agentTransport:a.transport}}catch{$=!1}f()},q=()=>{const a=e.locale;return`
      <section class="grid-3" aria-label="${n(d(a,"apps"))}">
        ${e.apps.map(o=>`
              <article class="card ${o.locked?"locked":""}">
                <div class="row">
                  <div class="row-wrap">
                    <div class="app-icon">${o.locked?v.lock(20):v.play(18)}</div>
                    <div>
                      <div style="font-weight:700;font-size:15px">${n(o.name)}</div>
                      <div style="font-size:12px;color:var(--text-muted)">${n(o.category)}</div>
                    </div>
                  </div>
                </div>

                ${o.locked?`
                      <div class="lock-reason">${n(he(a,o.lockReason))}</div>
                      <button class="btn" data-action="open-ask" data-app="${n(o.name)}">
                        ${v.message(15)} ${n(d(a,"askParent"))}
                      </button>
                    `:`
                      <button class="btn btn-victory" data-action="launch-app" data-app="${n(o.id)}" data-name="${n(o.name)}">
                        ${v.play(14)} ${n(d(a,"launch"))}
                      </button>
                    `}
              </article>
            `).join("")}
      </section>
    `},U=()=>{const a=e.locale,o=["ALL","DAILY","PHOTO_PROOF","EDUCATION"],c=e.questFilter==="ALL"?e.quests:e.quests.filter(r=>r.type===e.questFilter);return`
      <div class="row-wrap">
        ${o.map(r=>`<button class="tab-btn ${e.questFilter===r?"active":""}" data-action="filter-quest" data-filter="${r}">${n(r==="ALL"?d(a,"allQuests"):r.replace("_"," "))}</button>`).join("")}
      </div>

      <section class="grid-2" aria-label="${n(g(a,"child.quests"))}">
        ${c.map(r=>`
              <article class="card">
                <div class="row">
                  <span class="quest-badge">${n(r.type.replace("_"," "))}</span>
                  ${r.status==="pending"?`<span class="status-pending">${n(d(a,"pendingApproval"))}</span>`:r.status==="completed"?`<span class="status-done">${v.check(13)} Done</span>`:`<span class="tabular" style="font-size:12px;color:var(--coins);font-weight:700">+${r.rewardCoins} ${n(g(a,"child.coins"))} · +${r.rewardXp} XP</span>`}
                </div>

                <h3 style="margin:2px 0;font-size:16px">${n(r.title)}</h3>

                ${r.photoPreviewUrl?`<img src="${n(r.photoPreviewUrl)}" alt="${n(d(a,"photoAttached"))}" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px;border:1px solid var(--border)" />`:""}

                <div class="bar-box" style="padding:8px 10px">
                  <div class="bar-label">
                    <span>Progress</span>
                    <strong class="tabular">${r.progressPercent}%</strong>
                  </div>
                  <div class="track">
                    <div class="fill" style="width:${r.progressPercent}%;background:${r.status==="pending"?"var(--gold)":"var(--xp)"}"></div>
                  </div>
                </div>

                <div class="row-wrap" style="justify-content:space-between">
                  <span class="tabular" style="font-size:12px;color:var(--online);font-weight:600">+${r.rewardMinutes} min</span>
                  ${r.status==="available"?`<div class="row-wrap">
                           <label class="btn" style="position:relative;overflow:hidden">
                             ${v.camera(15)} ${n(d(a,"choosePhoto"))}
                             <input
                               type="file"
                               accept="image/*"
                               capture="environment"
                               data-photo-quest-id="${n(r.id)}"
                               style="position:absolute;inset:0;opacity:0;cursor:pointer"
                             />
                           </label>
                           <button class="btn btn-gold" data-action="submit-quest" data-id="${n(r.id)}">
                             ${v.check(15)} ${n(g(a,"child.submitProof"))}
                           </button>
                         </div>`:`<span style="font-size:12px;color:var(--text-muted)">${v.check(13)} ${n(d(a,"photoAttached"))}</span>`}
                </div>
              </article>
            `).join("")}
      </section>
    `},z=()=>{const a=e.locale;return`
      <section class="grid-2" aria-label="${n(g(a,"child.shop"))}">
        ${e.rewards.map(o=>{const c=o.claimedToday>=o.dailyCap,r=e.coins<o.costCoins;return`
              <article class="card">
                <div class="row">
                  <span class="stat-pill" style="color:${o.kind==="instant"?"var(--online)":"var(--gold)"}">
                    ${n(o.kind==="instant"?d(a,"instantReward"):d(a,"realWorldReward"))}
                  </span>
                  <span class="tabular" style="font-size:12px;color:var(--text-muted)">
                    ${o.claimedToday}/${o.dailyCap} today
                  </span>
                </div>

                <h3 style="margin:2px 0;font-size:16px">${n(o.title)}</h3>

                <div class="row">
                  <span class="stat-pill stat-coins tabular">${v.coin(14)} ${o.costCoins}</span>
                  ${o.pendingApproval?`<span class="status-pending">${n(d(a,"pendingApproval"))}</span>`:`<button
                           class="btn ${o.kind==="instant"?"btn-victory":"btn-gold"}"
                           data-action="redeem"
                           data-id="${n(o.id)}"
                           ${c||r?"disabled":""}
                         >
                           ${n(c?d(a,"dailyCapReached"):d(a,"redeem"))}
                         </button>`}
                </div>
              </article>
            `}).join("")}
      </section>
    `},f=()=>{const a=e.locale,o=ue(e),c=Math.min(100,Math.round(e.sharedRemainingMinutes/Math.max(1,e.sharedLimitMinutes)*100)),r=Math.min(100,Math.round(e.deviceRemainingMinutes/Math.max(1,e.deviceLimitMinutes)*100)),k=!!s.getChildToken(),C=e.activeTab==="apps"?q():e.activeTab==="quests"?U():z();i.innerHTML=`
      <div class="container">
        <header class="hero-header">
          <div class="hero-top">
            <div class="avatar-group">
              <div class="avatar">${v.shield(26)}</div>
              <div>
                <h1 class="hero-name">${n(e.heroName)} · ${n(g(a,"child.title"))}</h1>
                <div class="hero-meta">
                  <span class="stat-pill stat-xp tabular">${v.sparkles(13)} ${n(g(a,"child.level",{level:e.level}))}</span>
                  <span class="stat-pill stat-streak tabular">${v.flame(13)} ${n(g(a,"child.streak",{days:e.streakDays}))}</span>
                  <span class="stat-pill stat-coins tabular">${v.coin(13)} ${e.coins} ${n(g(a,"child.coins"))}</span>
                  <span class="stat-pill ${$?"stat-online":""}" style="${$?"":"color:var(--text-muted)"}">
                    IPC: ${n(e.agentTransport)} (${n($?d(a,"agentOnline"):d(a,"agentOffline"))})
                  </span>
                  <span class="stat-pill" style="color:${l?"var(--online)":"var(--gold)"}">
                    ${n(l?d(a,"liveConnected"):d(a,"offlinePreview"))}${h?" · SSE":""}
                  </span>
                </div>
              </div>
            </div>

            <div class="row-wrap">
              ${k?`<button class="btn" data-action="disconnect-child">${n(d(a,"disconnect"))}</button>`:`
                    <button class="btn btn-victory" data-action="demo-connect">${n(d(a,"demoConnect"))}</button>
                    <button class="btn" data-action="open-pair">${n(d(a,"pairDevice"))}</button>
                  `}
              <button
                class="btn"
                data-action="open-shield-wizard"
                title="${n(d(a,"shieldStatusBtn"))}"
                aria-label="${n(d(a,"shieldStatusBtn"))}"
                style="padding:0 10px"
              >
                ${v.shield(15)}
              </button>
              <button class="btn btn-gold" data-action="open-ask" data-app="General">
                ${v.message(15)} ${n(d(a,"askParent"))}
              </button>
              <div class="lang-switch" role="group" aria-label="Language switcher">
                <button class="lang-btn ${a==="sk"?"active":""}" data-action="set-locale" data-locale="sk">SK</button>
                <button class="lang-btn ${a==="en"?"active":""}" data-action="set-locale" data-locale="en">EN</button>
              </div>
            </div>
          </div>

          <div class="bars-grid">
            <div class="bar-box">
              <div class="bar-label">
                <span>XP</span>
                <strong class="tabular" style="color:var(--xp)">${e.xp} / ${e.xpToNextLevel}</strong>
              </div>
              <div class="track"><div class="fill" style="width:${o}%;background:var(--xp)"></div></div>
            </div>

            <div class="bar-box">
              <div class="bar-label">
                <span>${n(d(a,"sharedLeft"))}</span>
                <strong class="tabular" style="color:var(--online)">${e.sharedRemainingMinutes} min</strong>
              </div>
              <div class="track"><div class="fill" style="width:${c}%;background:var(--online)"></div></div>
            </div>

            <div class="bar-box">
              <div class="bar-label">
                <span>${n(d(a,"deviceLeft"))}</span>
                <strong class="tabular" style="color:var(--gold)">${e.deviceRemainingMinutes} min</strong>
              </div>
              <div class="track"><div class="fill" style="width:${r}%;background:var(--gold)"></div></div>
            </div>
          </div>
        </header>

        <div class="tabs-row">
          <nav class="tabs" aria-label="Launcher sections">
            <button class="tab-btn ${e.activeTab==="apps"?"active":""}" data-action="tab" data-tab="apps">
              ${v.grid(16)} ${n(d(a,"apps"))}
            </button>
            <button class="tab-btn ${e.activeTab==="quests"?"active":""}" data-action="tab" data-tab="quests">
              ${v.trophy(16)} ${n(g(a,"child.quests"))}
            </button>
            <button class="tab-btn ${e.activeTab==="shop"?"active":""}" data-action="tab" data-tab="shop">
              ${v.gift(16)} ${n(g(a,"child.shop"))}
            </button>
          </nav>
          <div style="font-size:12px;color:var(--text-muted)">${n(g(a,"brand.tagline"))}</div>
        </div>

        <main>${C}</main>
      </div>

      ${T?`<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 style="margin:0;font-size:18px">${n(d(a,"pairTitle"))}</h2>
                 <input id="pair-token-input" class="input" placeholder="${n(d(a,"pairPlaceholder"))}" />
                 ${R?`<div class="lock-reason">${n(R)}</div>`:""}
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="close-pair">${n(g(a,"common.cancel"))}</button>
                   <button class="btn btn-gold" data-action="save-pair">${n(d(a,"saveToken"))}</button>
                 </div>
               </div>
             </div>`:""}

      ${e.askModalOpen?`<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 style="margin:0;font-size:18px">${n(d(a,"askTitle"))} · ${n(e.askTargetApp)}</h2>
                 <textarea id="ask-input" class="textarea" placeholder="${n(d(a,"askPlaceholder"))}">${n(e.askMessage)}</textarea>
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="close-ask">${n(g(a,"common.cancel"))}</button>
                   <button class="btn btn-gold" data-action="send-ask">${n(d(a,"sendRequest"))}</button>
                 </div>
               </div>
             </div>`:""}

      ${e.toast?`<div class="toast" role="status">${n(e.toast)}</div>`:""}
    `,j()},j=()=>{i.querySelectorAll("[data-photo-quest-id]").forEach(a=>{a.addEventListener("change",()=>{const o=a.dataset.photoQuestId??"",c=a.files?.[0];!c||!o||(async()=>{try{const{dataUrl:r,base64:k,mime:C}=await me(c);if(e={...e,quests:e.quests.map(w=>w.id===o?{...w,status:"pending",photoAttached:!0,photoPreviewUrl:r,progressPercent:100}:w)},s.getChildToken()){const w=await s.submitQuest(o,{note:c.name,proofBase64:k,proofMime:C});if(!w.ok&&w.offline){b(d(e.locale,"offlinePreview"));return}}b(d(e.locale,"pendingApproval"))}catch{b("Could not read photo")}})()})}),i.querySelectorAll("[data-action]").forEach(a=>{a.addEventListener("click",()=>{const o=a.dataset.action;if(o==="tab")e={...e,activeTab:a.dataset.tab},f();else if(o==="set-locale")e={...e,locale:a.dataset.locale},f();else if(o==="filter-quest")e={...e,questFilter:a.dataset.filter},f();else if(o==="demo-connect")(async()=>{const c=await s.connectDemoChild();if(!c.ok){b(c.offline?d(e.locale,"offlinePreview"):c.error??"CONNECT_FAILED");return}O(),await A(!0),b(d(e.locale,"liveConnected"))})();else if(o==="open-pair")R=null,T=!0,f();else if(o==="close-pair")T=!1,f();else if(o==="save-pair"){const c=i.querySelector("#pair-token-input")?.value.trim()??"";if(!c){R="Token required",f();return}s.setChildToken(c),T=!1,O(),A(!1)}else if(o==="disconnect-child")s.setChildToken(null),M(),l=!1,b(d(e.locale,"offlinePreview"));else if(o==="launch-app"){const c=a.dataset.app??"",r=a.dataset.name??c;t.requestLaunchApp(c).then(k=>{b(k.allowed?`Launching ${r}`:`Blocked: ${k.reason??"POLICY"}`)})}else if(o==="submit-quest"){const c=a.dataset.id??"";e={...e,quests:ve(e.quests,c)},b(d(e.locale,"pendingApproval")),s.getChildToken()&&s.submitQuest(c,{note:"Completed quest"})}else if(o==="redeem"){const c=a.dataset.id??"",r=fe(e,c);r.ok?(e=r.state,b(d(e.locale,"redeemed")),s.getChildToken()&&s.redeemReward(c).then(k=>{k.ok&&A(!0)})):b(r.reason??"Cannot redeem")}else if(o==="open-shield-wizard")t.openEnrollmentWizard()||b(`${d(e.locale,"shieldTierLabel")}: ${t.getProtectionTier()}`);else if(o==="open-ask")e={...e,askModalOpen:!0,askTargetApp:a.dataset.app??"General",askMessage:""},f();else if(o==="close-ask")e={...e,askModalOpen:!1},f();else if(o==="send-ask"){const r=(i.querySelector("#ask-input")?.value??"").trim()||"Requesting extra time",k=e.askTargetApp;e={...e,askModalOpen:!1,askMessage:r,askSentCount:e.askSentCount+1},b(d(e.locale,"pendingApproval")),s.getChildToken()&&s.requestException(k,15,r)}})})};f(),B(),s.getChildToken()&&(O(),A(!0))}const I=document.getElementById("app");I&&ge(I);
