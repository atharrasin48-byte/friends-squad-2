(function(){
"use strict";
const cfg=window.FIREBASE_CONFIG;if(!cfg||!cfg.apiKey){document.body.innerHTML="<p style='padding:24px;color:white'>Firebase configuration missing.</p>";return;}
if(!firebase.apps.length)firebase.initializeApp(cfg);
const auth=firebase.auth(),db=firebase.firestore(),$=id=>document.getElementById(id);
let me=null,myProfile=null,people=[],friends=[],incoming=[];
const fallback=(name)=>"https://ui-avatars.com/api/?name="+encodeURIComponent(name||"User")+"&background=102b49&color=ffffff";
function say(msg){$("appStatus").textContent=msg;$("appStatus").classList.add("show");}
function escapeHtml(v){return String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function personCard(p,action,label,disabled){return '<article class="person"><img src="'+escapeHtml(p.photoURL||fallback(p.name))+'" alt=""><div class="person-info"><b>'+escapeHtml(p.name)+'</b><small>@'+escapeHtml(p.username||"")+'</small></div><button class="person-action" '+(disabled?'disabled':'')+' data-action="'+action+'" data-uid="'+escapeHtml(p.uid)+'">'+label+'</button></article>';}
function switchView(name){document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+name));document.querySelectorAll(".nav-item").forEach(v=>v.classList.toggle("active",v.dataset.view===name));if(name==="friends")renderFriends();if(name==="requests")renderRequests();}
async function loadAll(){
 const [directorySnap,friendSnap,requestSnap,sentSnap]=await Promise.all([
  db.collection("publicProfiles").limit(100).get(),
  db.collection("friendships").where("memberUids","array-contains",me.uid).get(),
  db.collection("friendRequests").where("recipientUid","==",me.uid).get(),
  db.collection("friendRequests").where("senderUid","==",me.uid).get()
 ]);
 people=directorySnap.docs.map(d=>d.data()).filter(p=>p.uid!==me.uid);
 const friendUids=new Set();friends=[];
 friendSnap.docs.forEach(d=>{const x=d.data(),uid=(x.memberUids||[]).find(v=>v!==me.uid);if(uid){friendUids.add(uid);}});
 const profiles=new Map(people.map(p=>[p.uid,p]));
 for(const uid of friendUids){let p=profiles.get(uid);if(!p){try{const s=await db.collection("publicProfiles").doc(uid).get();if(s.exists)p=s.data();}catch(_){}}if(p)friends.push(p);}
 incoming=requestSnap.docs.filter(d=>d.data().status==="pending").map(d=>({id:d.id,...d.data()}));
 const sent=new Set(sentSnap.docs.filter(d=>d.data().status==="pending").map(d=>d.data().recipientUid));
 $("friendCount").textContent=friends.length;$("requestCount").textContent=incoming.length;
 renderDirectory(sent,friendUids);
 renderFriends();renderRequests();
}
function renderDirectory(sent=new Set(),friendUids=new Set()){
 const q=$("searchInput").value.trim().toLowerCase();
 const rows=people.filter(p=>(p.name||"").toLowerCase().includes(q)||(p.username||"").toLowerCase().includes(q));
 $("directory").innerHTML=rows.length?rows.map(p=>personCard(p,friendUids.has(p.uid)?"none":sent.has(p.uid)?"pending":"send",friendUids.has(p.uid)?"Friends":sent.has(p.uid)?"Requested":"Add Friend",friendUids.has(p.uid)||sent.has(p.uid))).join(""):'<p class="muted">কোনো সদস্য পাওয়া যায়নি।</p>';
}
function renderFriends(){$("friendsList").innerHTML=friends.length?friends.map(p=>personCard(p,"chat","Chat",false)).join(""):'<p class="muted">এখনো কোনো বন্ধু যুক্ত হয়নি। Find Friends থেকে বন্ধু খুঁজে নাও।</p>';}
function renderRequests(){$("requestsList").innerHTML=incoming.length?incoming.map(r=>{const p=people.find(x=>x.uid===r.senderUid)||{uid:r.senderUid,name:"Friends Squad Member",username:"",photoURL:""};return '<article class="person"><img src="'+escapeHtml(p.photoURL||fallback(p.name))+'" alt=""><div class="person-info"><b>'+escapeHtml(p.name)+'</b><small>@'+escapeHtml(p.username||"")+' • Friend Request</small></div><button class="person-action" data-action="accept" data-id="'+escapeHtml(r.id)+'" data-uid="'+escapeHtml(r.senderUid)+'">Accept</button><button class="person-action" data-action="reject" data-id="'+escapeHtml(r.id)+'" data-uid="'+escapeHtml(r.senderUid)+'">Reject</button></article>';}).join(""):'<p class="muted">নতুন Friend Request নেই।</p>';}
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.view)));
$("searchInput").addEventListener("input",()=>{const sent=new Set();db.collection("friendRequests").where("senderUid","==",me.uid).get().then(s=>{s.docs.filter(d=>d.data().status==="pending").forEach(d=>sent.add(d.data().recipientUid));return db.collection("friendships").where("memberUids","array-contains",me.uid).get();}).then(s=>{const ids=new Set();s.docs.forEach(d=>(d.data().memberUids||[]).forEach(u=>{if(u!==me.uid)ids.add(u);}));renderDirectory(sent,ids);}).catch(()=>renderDirectory());});
$("reloadBtn").onclick=()=>loadAll().catch(e=>say("তালিকা লোড হয়নি: "+e.message));
document.addEventListener("click",async e=>{const b=e.target.closest("[data-action]");if(!b)return;const action=b.dataset.action,uid=b.dataset.uid;b.disabled=true;
 try{
  if(action==="send"){
   if(!uid||uid===me.uid)throw new Error("এই সদস্যকে অনুরোধ পাঠানো যাবে না।");
   const ref=db.collection("friendRequests").doc(me.uid+"_"+uid);
   await ref.set({senderUid:me.uid,recipientUid:uid,status:"pending",createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
   say("Friend Request পাঠানো হয়েছে।");await loadAll();
  }else if(action==="accept"){
   const requestRef=db.collection("friendRequests").doc(b.dataset.id),friendId=[me.uid,uid].sort().join("_"),friendRef=db.collection("friendships").doc(friendId);
   await db.runTransaction(async tx=>{const snap=await tx.get(requestRef);if(!snap.exists||snap.data().recipientUid!==me.uid||snap.data().status!=="pending")throw new Error("এই অনুরোধটি আর সক্রিয় নেই।");tx.update(requestRef,{status:"accepted",updatedAt:firebase.firestore.FieldValue.serverTimestamp()});tx.set(friendRef,{memberUids:[me.uid,uid].sort(),createdAt:firebase.firestore.FieldValue.serverTimestamp(),requestId:requestRef.id});});
   say("Friend Request গ্রহণ করা হয়েছে।");await loadAll();
  }else if(action==="reject"){
   await db.collection("friendRequests").doc(b.dataset.id).update({status:"rejected",updatedAt:firebase.firestore.FieldValue.serverTimestamp()});say("অনুরোধটি বাতিল করা হয়েছে।");await loadAll();
  }else if(action==="chat"){say("ব্যক্তিগত Chat পরবর্তী ধাপে যুক্ত করা হচ্ছে।");switchView("chats");}
 }catch(err){say(err.message||"কাজটি সম্পন্ন হয়নি।");b.disabled=false;}
});
$("logoutBtn").onclick=()=>auth.signOut().then(()=>location.href="./profile.html");
auth.onAuthStateChanged(async user=>{
 if(!user){location.href="./profile.html";return;}
 await user.reload();if(!user.emailVerified){location.href="./profile.html";return;}
 me=user;
 try{
  const snap=await db.collection("userProfiles").doc(user.uid).get();if(!snap.exists)throw new Error("প্রোফাইল পাওয়া যায়নি।");
  myProfile=snap.data();
  await db.collection("publicProfiles").doc(user.uid).set({uid:user.uid,name:myProfile.name,username:myProfile.username,photoURL:myProfile.photoURL||"",createdAt:myProfile.createdAt||firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
  $("myAvatar").src=myProfile.photoURL||fallback(myProfile.name);$("profileAvatar").src=myProfile.photoURL||fallback(myProfile.name);
  $("myName").textContent=myProfile.name;$("profileName").textContent=myProfile.name;$("myUsername").textContent="@"+myProfile.username;$("profileUsername").textContent="@"+myProfile.username;
  await loadAll();
 }catch(err){say("Connect চালু করা যায়নি: "+err.message);}
});
})();