import * as THREE from 'three';

const $ = (s) => document.querySelector(s);
const ui = {
  home: $('#screen-home'), setup: $('#screen-setup'), missions: $('#screen-missions'), settings: $('#screen-settings'), tutorial: $('#screen-tutorial'), pause: $('#screen-pause'), result: $('#screen-result'),
  hud: $('#hud'), canvas: $('#game-canvas'), wave: $('#wave-number'), waveStatus: $('#wave-status'), health: $('#health-value'), healthFill: $('#health-fill'), base: $('#base-value'), baseFill: $('#base-fill'), ammo: $('#ammo-value'), location: $('#location-name'), toast: $('#toast'), center: $('#center-message'),
};
const locations = [
  ['THE OUTSKIRTS','GAS STATION','DUSK · OPEN ROAD'],['MILE 09','HIGHWAY REST STOP','NIGHT · LONG SIGHTLINES'],['PINEFALL','FOREST CAMP','DUSK · DENSE TREES'],['THE ARCADE','ABANDONED MALL','NIGHT · CLOSE QUARTERS'],['REDROCK','MOTEL RUINS','DUST · EXPOSED YARDS'],['RIVERBEND','FLOODED CROSSING','FOG · BROKEN BRIDGES'],['COLD STORAGE','FREIGHT DEPOT','NIGHT · DARK CORNERS'],['OLD TOWN','CHURCH SQUARE','DUSK · NARROW STREETS'],['BLACKWATER','POWER STATION','STORM · NO COVER'],['LAST EXIT','THE TUNNEL','NIGHT · FINAL STAND']
];
const translations = {
  en:{play:'ENTER THE ROAD',missions:'MISSIONS',settings:'SETTINGS',choose:'PICK YOUR LANGUAGE',story:'Your story starts here. Choose a language.',go:'LET’S MOVE'},
  it:{play:'ENTRA NELLA STRADA',missions:'MISSIONI',settings:'IMPOSTAZIONI',choose:'SCEGLI LA LINGUA',story:'La tua storia inizia qui. Scegli una lingua.',go:'SI PARTE'},
  fr:{play:'PRENDRE LA ROUTE',missions:'MISSIONS',settings:'OPTIONS',choose:'CHOISIS TA LANGUE',story:'Ton histoire commence ici. Choisis une langue.',go:'ON Y VA'},
  es:{play:'SAL A LA CARRETERA',missions:'MISIONES',settings:'AJUSTES',choose:'ELIGE TU IDIOMA',story:'Tu historia empieza aquí. Elige un idioma.',go:'VAMOS'},
  de:{play:'AUF DIE STRASSE',missions:'MISSIONEN',settings:'EINSTELLUNGEN',choose:'SPRACHE WÄHLEN',story:'Deine Geschichte beginnt hier. Wähle eine Sprache.',go:'LOS GEHT’S'}
};
const state = {lang:'en',name:'ROOKIE',selected:0,unlocked:0,setup:false,started:false,paused:false,wave:0,health:100,base:100,ammo:12,reserve:48,kills:0,score:0,between:false,gameOver:false,sensitivity:1,shake:true,hints:true, tutorial:false};
let scene,camera,renderer,clock,raycaster,player,flashlight,ambient,ground,gameActive=false;
const zombies=[], pickups=[], particles=[], obstacles=[], keys=new Set();
const tmp=new THREE.Vector3();
let yaw=0,pitch=.12,fireHeld=false,isReloading=false,sprintHeld=false,lastShot=0,lastSpawn=0,waveRemaining=0,toastTimer=0,centerTimer=0,shakeTime=0,mouseLook=false,pointerStart=null,moveVector={x:0,y:0},joystickPointer=null;

function applyLanguage(){const t=translations[state.lang]||translations.en;$('#play-btn span').textContent=t.play;$('#missions-btn').childNodes[0].textContent=t.missions+' ';$('#settings-btn').childNodes[0].textContent=t.settings+' ';$('#setup-title').textContent=t.choose;$('#setup-copy').textContent=t.story;$('#setup-continue span').textContent=t.go;document.documentElement.lang=state.lang;}
function showToast(message,duration=1900){ui.toast.textContent=message;ui.toast.classList.add('show');toastTimer=duration;}
function showCenter(title,sub='',duration=1900){ui.center.innerHTML=`${title}${sub?`<small>${sub}</small>`:''}`;ui.center.classList.add('show');centerTimer=duration;}
function renderMissions(){const host=$('#mission-list');host.innerHTML='';locations.forEach((loc,i)=>{const b=document.createElement('button');b.className='mission-card'+(i>state.unlocked?' locked':'')+(i===state.selected?' selected':'');b.dataset.index=String(i+1).padStart(2,'0');b.innerHTML=`<strong>${loc[0]}</strong><small>${loc[1]}</small><span class="mission-state">${i>state.unlocked?'▣':i<state.unlocked?'★':'↗'}</span>`;b.addEventListener('click',()=>{if(i>state.unlocked){showToast('SURVIVE THE PREVIOUS ROUTE TO UNLOCK');return;}state.selected=i;renderMissions();});host.append(b);});const deploy=document.createElement('button');deploy.className='primary-btn mission-deploy';deploy.innerHTML='<span>DEPLOY TO SELECTED ROUTE</span><b>→</b>';deploy.addEventListener('click',startSelected);host.append(deploy);}
function openModal(el){el.classList.add('open');}
function closeModals(){document.querySelectorAll('.modal-screen.open').forEach(el=>el.classList.remove('open'));}
function toggleHome(show){ui.home.classList.toggle('visible',show);ui.hud.classList.toggle('hidden',!gameActive||show);}

function init3D(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x887b6c);scene.fog=new THREE.FogExp2(0x887b6c,.013);
  camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,180);camera.rotation.order='YXZ';
  renderer=new THREE.WebGLRenderer({canvas:ui.canvas,antialias:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  clock=new THREE.Clock();raycaster=new THREE.Raycaster();raycaster.far=54;buildWorld();createPlayer();window.addEventListener('resize',resize);animate();
}
function material(color,roughness=1){return new THREE.MeshStandardMaterial({color,roughness,flatShading:true});}
function addBox(x,y,z,sx,sy,sz,color,rot=0){const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material(color));mesh.position.set(x,y,z);mesh.rotation.y=rot;mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);obstacles.push(mesh);return mesh;}
function buildWorld(){
  ambient=new THREE.HemisphereLight(0xb9c3c0,0x35312b,1.25);scene.add(ambient);
  const sun=new THREE.DirectionalLight(0xffbd8a,2.1);sun.position.set(-15,25,-10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-34;sun.shadow.camera.right=34;sun.shadow.camera.top=34;sun.shadow.camera.bottom=-34;scene.add(sun);
  const moon=new THREE.DirectionalLight(0x9caec6,.55);moon.position.set(17,11,15);scene.add(moon);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(150,150),material(0x4c5043));floor.rotation.x=-Math.PI/2;floor.position.y=-.12;floor.receiveShadow=true;scene.add(floor);
  // Broken asphalt approach and the refuge's low concrete perimeter.
  const road=new THREE.Mesh(new THREE.PlaneGeometry(14,86),material(0x343a36));road.rotation.x=-Math.PI/2;road.position.set(0,-.09,-16);scene.add(road);
  for(let i=0;i<12;i++){const dash=new THREE.Mesh(new THREE.BoxGeometry(.12,.025,2.1),material(0xb6a77a));dash.position.set(0,-.06,22-i*6);scene.add(dash);}
  // Safe-zone fence, gates and warm work lights.
  for(let a=0;a<24;a++){const angle=(a/24)*Math.PI*2;const x=Math.cos(angle)*9,z=Math.sin(angle)*9;if(Math.abs(x)<2.3&&z>7.5)continue;const post=addBox(x,1.05,z,.22,2.1,.22,0x666557);post.material=material(0x777566);const panel=addBox(x*.97,.82,z*.97,.1,1.45,.12,0x514f43);panel.material=material(0x5c5a4b);}
  // Gate and stacked barricade segments.
  for(let i=-1;i<=1;i++){addBox(i*1.25,.68,8.7,1.12,1.3,.34,0x817459);}
  // A road-side service stop, depot, crates and improvised lights.
  addBox(-14,2,-7,11,4,8,0x65594b);addBox(-14,4.2,-7,12,.5,9,0x403e36);addBox(-8,.45,3,2.2,.9,1.3,0x7d6948);addBox(-19,.8,-1,1.2,1.6,1.2,0x4d564c);
  const canopy=addBox(14,4,-12,10,.45,7,0x8b6848);addBox(14,2,-12,.4,4,.4,0x3e403a);addBox(9,2,-12,.4,4,.4,0x3e403a);addBox(19,2,-12,.4,4,.4,0x3e403a);
  for(const [x,z] of [[-13,-15],[13,-20],[-20,12],[21,6],[4,-34],[-7,-31]]){const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.13,.25,2.8,5),material(0x433d32));trunk.position.set(x,1.3,z);trunk.castShadow=true;scene.add(trunk);const crown=new THREE.Mesh(new THREE.DodecahedronGeometry(1.7,0),material(0x3e5144));crown.scale.set(1,1.2,1);crown.position.set(x,3.2,z);crown.castShadow=true;scene.add(crown);}
  for(const [x,z] of [[-6,5],[6,5],[-10,-10],[10,-20]]){const light=new THREE.PointLight(0xffa45d,9,11,2);light.position.set(x,3,z);scene.add(light);const bulb=new THREE.Mesh(new THREE.SphereGeometry(.12,6,5),new THREE.MeshBasicMaterial({color:0xffbb75}));bulb.position.copy(light.position);scene.add(bulb);}
  // Distant low-poly silhouettes frame the horizon.
  for(let i=0;i<34;i++){const a=i/34*Math.PI*2,r=39+Math.random()*12,x=Math.sin(a)*r,z=Math.cos(a)*r,h=3+Math.random()*8;const silhouette=new THREE.Mesh(new THREE.ConeGeometry(2+Math.random()*2,h,5),material(i%2?0x39413b:0x51493e));silhouette.position.set(x,h/2-1,z);silhouette.rotation.y=Math.random()*6;scene.add(silhouette);}
  const stars=new THREE.Group();for(let i=0;i<100;i++){const dot=new THREE.Mesh(new THREE.SphereGeometry(.035,4,3),new THREE.MeshBasicMaterial({color:0xe6d7bd,transparent:true,opacity:.35+Math.random()*.5}));dot.position.set((Math.random()-.5)*100,17+Math.random()*22,(Math.random()-.5)*100);stars.add(dot);}scene.add(stars);
}
function createPlayer(){
  player=new THREE.Group();scene.add(player);player.position.set(0,0,3.5);
  const torso=new THREE.Mesh(new THREE.BoxGeometry(.75,1.05,.42),material(0x4b5a4e));torso.position.y=1.28;torso.castShadow=true;player.add(torso);
  const vest=new THREE.Mesh(new THREE.BoxGeometry(.78,.68,.46),material(0x656454));vest.position.set(0,1.38,0);vest.castShadow=true;player.add(vest);
  const head=new THREE.Mesh(new THREE.IcosahedronGeometry(.27,0),material(0xb28e70));head.position.y=2.02;head.castShadow=true;player.add(head);
  for(const side of [-1,1]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.26,.65,.3),material(0x353d37));leg.position.set(side*.2,.36,0);leg.castShadow=true;player.add(leg);const arm=new THREE.Mesh(new THREE.BoxGeometry(.22,.7,.25),material(0x4b5a4e));arm.position.set(side*.48,1.35,.02);arm.rotation.z=side*.16;arm.castShadow=true;player.add(arm);}
  const rifle=new THREE.Mesh(new THREE.BoxGeometry(.14,.16,1.05),material(0x222522));rifle.position.set(.32,1.48,-.62);rifle.rotation.x=-.04;rifle.castShadow=true;player.add(rifle);
  flashlight=new THREE.SpotLight(0xffe6bf,25,34,Math.PI/7,.48,1.5);flashlight.position.set(.3,1.65,-.35);player.add(flashlight);player.add(flashlight.target);flashlight.target.position.set(.3,1.25,-13);
  const lamp=new THREE.PointLight(0xffd49a,1.2,3);lamp.position.set(.32,1.6,-.3);player.add(lamp);
}

function createZombie(x,z,boss=false,dummy=false){
  const root=new THREE.Group();root.position.set(x,0,z);scene.add(root);const scale=boss?1.55:dummy?.8:1;root.scale.setScalar(scale);
  const skin=material(boss?0x6a5946:dummy?0x77836b:0x817c65),rag=material(boss?0x342d2a:0x493f38),blood=material(0x642e28);
  const torso=new THREE.Mesh(new THREE.BoxGeometry(.78,1.05,.42),rag);torso.position.y=1.15;torso.rotation.z=(Math.random()-.5)*.24;torso.castShadow=true;root.add(torso);
  const head=new THREE.Mesh(new THREE.IcosahedronGeometry(.29,0),skin);head.position.set(.03,1.91,-.02);head.rotation.z=-.12;head.castShadow=true;root.add(head);
  const jaw=new THREE.Mesh(new THREE.BoxGeometry(.28,.11,.2),blood);jaw.position.set(.02,1.73,-.17);root.add(jaw);
  for(const side of [-1,1]){const arm=new THREE.Mesh(new THREE.BoxGeometry(.22,.74,.24),skin);arm.position.set(side*.52,1.26,-.12);arm.rotation.z=side===-1?-.38:.18;arm.castShadow=true;root.add(arm);const leg=new THREE.Mesh(new THREE.BoxGeometry(.28,.68,.3),rag);leg.position.set(side*.2,.36,.02);leg.castShadow=true;root.add(leg);}
  const target=new THREE.Object3D();target.position.set(x,1.45,z);scene.add(target);
  const zed={root,target,hp:boss?7:dummy?1:2,maxHp:boss?7:dummy?1:2,boss,dummy,speed:dummy?1.15:(1.25+state.wave*.045)*(boss?.72:1),attack:0,walk:Math.random()*6};zombies.push(zed);return zed;
}
function spawnWave(){
  if(!gameActive||state.gameOver)return;state.wave++;state.between=false;state.waveRemaining=state.tutorial?3:Math.min(5+state.wave*2,45);waveRemaining=state.waveRemaining;lastSpawn=performance.now()+800;
  ui.wave.textContent=String(state.wave).padStart(2,'0');ui.waveStatus.textContent=state.wave%5===0?'BOSS SIGHTED':'INCOMING';$('#banner-wave').textContent=String(state.wave).padStart(2,'0');const banner=$('#screen-wave');banner.classList.remove('hidden');setTimeout(()=>banner.classList.add('hidden'),1800);showCenter(state.tutorial?'FIELD TRAINING':`WAVE ${String(state.wave).padStart(2,'0')}`,state.wave%5===0?'HEAVY SIGNATURE DETECTED':'HOLD THE REFUGE',1650);
}
function spawnOne(){
  if(waveRemaining<=0)return;const boss=!state.tutorial&&state.wave%5===0&&waveRemaining===Math.ceil((5+state.wave*2)/2);const a=Math.random()*Math.PI*2,r=25+Math.random()*5;createZombie(Math.sin(a)*r,Math.cos(a)*r,boss,state.tutorial);waveRemaining--;state.waveRemaining=waveRemaining;
}
function makePickup(pos,type){const color=type==='med'?0x7fae80:type==='ammo'?0xe2b45e:0x90a7bf;const mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.28,0),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.3,flatShading:true}));mesh.position.set(pos.x,.6,pos.z);mesh.castShadow=true;scene.add(mesh);pickups.push({mesh,type,life:30});}
function killZombie(zed){
  const idx=zombies.indexOf(zed);if(idx<0)return;zombies.splice(idx,1);scene.remove(zed.root);scene.remove(zed.target);state.kills++;state.score+=zed.boss?150:25;
  spawnBurst(zed.root.position,zed.boss?0x9b4435:0x77372d,zed.boss?12:6);if(Math.random()<.32)makePickup(zed.root.position,Math.random()<.4?'med':'ammo');
  if(zombies.length===0&&waveRemaining===0&&gameActive){if(state.tutorial){finishTutorial();return;}finishWave();}
}
function finishWave(){
  state.between=true;ui.waveStatus.textContent='ROUTE CLEAR';showCenter('ROUTE CLEAR','SUPPLIES INBOUND · NEXT WAVE SOON',2100);makePickup({x:player.position.x+2,z:player.position.z+1},'ammo');if(Math.random()<.5)makePickup({x:player.position.x-2,z:player.position.z-1},'med');state.reserve=Math.min(96,state.reserve+Math.min(12,4+Math.floor(state.wave/2)));state.ammo=Math.min(12,state.ammo+3);updateHud();setTimeout(()=>{if(gameActive&&!state.gameOver)spawnWave();},5000);
}
function finishTutorial(){
  state.tutorial=false;state.between=true;showCenter('TRAINING COMPLETE','THE REAL ROAD STARTS NOW',2600);showToast('BARRICADE BUILT · +20 REFUGE INTEGRITY',2300);state.base=Math.min(100,state.base+20);setTimeout(()=>{if(gameActive){state.wave=0;state.kills=0;state.ammo=12;state.reserve=48;state.health=100;state.base=100;spawnWave();}},2800);
}
function spawnBurst(position,color,count=8){for(let i=0;i<count;i++){const mesh=new THREE.Mesh(new THREE.TetrahedronGeometry(.07+Math.random()*.09,0),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));mesh.position.set(position.x,.7+Math.random()*1.3,position.z);scene.add(mesh);particles.push({mesh,vel:new THREE.Vector3((Math.random()-.5)*4,Math.random()*4,(Math.random()-.5)*4),life:.4+Math.random()*.5});}}
function muzzleFlash(){const f=new THREE.PointLight(0xff9a4e,9,5);f.position.copy(player.position).add(new THREE.Vector3(.3,1.55,-.7).applyAxisAngle(new THREE.Vector3(0,1,0),yaw));scene.add(f);setTimeout(()=>scene.remove(f),55);spawnBurst(player.position.clone().add(new THREE.Vector3(0,1.5,0)),0xffaa55,2);}
function shoot(){
  if(!gameActive||state.paused||state.gameOver||isReloading)return;const now=performance.now();if(now-lastShot<220)return;lastShot=now;
  if(state.ammo<=0){showToast('MAGAZINE EMPTY · PRESS R TO RELOAD',1100);return;}state.ammo--;updateHud();muzzleFlash();raycaster.setFromCamera(new THREE.Vector2(0,0),camera);const hit=raycaster.intersectObjects(zombies.flatMap(z=>z.root.children),false)[0];
  if(hit){const zed=zombies.find(z=>z.root===hit.object.parent||z.root===hit.object.parent?.parent);if(zed){zed.hp--;spawnBurst(hit.point,0x9e4437,4);const marker=$('.hit-marker');marker.classList.remove('hit');void marker.offsetWidth;marker.classList.add('hit');if(zed.hp<=0)killZombie(zed);}}
  if(state.ammo===0)showToast('LAST ROUND',800);
}
function reload(){if(!gameActive||isReloading||state.ammo>=12||state.reserve<=0)return;isReloading=true;showToast('RELOADING…',1050);setTimeout(()=>{if(gameActive){const count=Math.min(12-state.ammo,state.reserve);state.ammo+=count;state.reserve-=count;updateHud();}isReloading=false;},1050);}
function buildBarricade(){
  if(!gameActive||state.paused)return;const here=player.position.clone().add(new THREE.Vector3(0,0,-2.4).applyAxisAngle(new THREE.Vector3(0,1,0),yaw));if(Math.hypot(here.x,here.z)>17){showToast('TOO FAR FROM THE REFUGE TO BUILD');return;}
  const wall=addBox(here.x,.55,here.z,2.4,1.1,.38,0x987653,yaw);wall.material=material(0x827356);setTimeout(()=>{const i=obstacles.indexOf(wall);if(i>=0)obstacles.splice(i,1);scene.remove(wall);},45000);state.base=Math.min(100,state.base+8);showToast('BARRICADE SET · REFUGE +8');updateHud();
}
function updateHud(){ui.health.textContent=Math.max(0,Math.ceil(state.health));ui.healthFill.style.width=`${Math.max(0,state.health)}%`;ui.base.textContent=Math.max(0,Math.ceil(state.base));ui.baseFill.style.width=`${Math.max(0,state.base)}%`;ui.ammo.innerHTML=`${state.ammo} <i>/ ${state.reserve}</i>`;}
function damagePlayer(amount){state.health=Math.max(0,state.health-amount);updateHud();$('.damage-flash').classList.add('on');setTimeout(()=>$('.damage-flash').classList.remove('on'),180);if(state.health<=0||state.base<=0)endRun(false);}
function endRun(won){if(state.gameOver)return;state.gameOver=true;gameActive=false;ui.hud.classList.add('hidden');closeModals();$('#result-eyebrow').textContent=won?'ROUTE SECURED':'SIGNAL LOST';$('#result-title').innerHTML=won?'THE ROAD<br/>IS YOURS.':'ROAD<br/>ENDS HERE.';const stars=won?3:state.wave>=10?2:state.wave>=4?1:0;$('#result-stars').innerHTML='★'.repeat(stars)+'<span class="dim">'+'★'.repeat(3-stars)+'</span>';$('#result-copy').textContent=won?'The dead are quiet. For now. The refuge stands because you did.':state.base<=0?'The refuge fell. The road is all that remains.':'You gave them everything you had. It still wasn’t enough.';$('#result-wave').textContent=String(state.wave).padStart(2,'0');$('#result-base').textContent=`${Math.max(0,Math.ceil(state.base))}%`;$('#result-kills').textContent=state.kills;openModal(ui.result);if(state.wave>state.unlocked)state.unlocked=Math.min(9,state.wave);saveState();}

function startRun(tutorial=false){
  closeModals();ui.home.classList.remove('visible');ui.hud.classList.remove('hidden');gameActive=true;state.paused=false;state.gameOver=false;state.tutorial=tutorial;state.wave=0;state.health=100;state.base=100;state.ammo=12;state.reserve=48;state.kills=0;state.score=0;state.between=false;state.waveRemaining=0;
  for(const z of zombies){scene.remove(z.root);scene.remove(z.target);}zombies.length=0;for(const p of pickups)scene.remove(p.mesh);pickups.length=0;for(const p of particles)scene.remove(p.mesh);particles.length=0;
  player.position.set(0,0,3.5);yaw=0;pitch=.12;state.selected=Math.min(state.selected,state.unlocked);ui.location.textContent=locations[state.selected][0];
  const palettes=[0x887b6c,0x555d64,0x53624e,0x454954,0x71624d,0x536568,0x4c5052,0x716454,0x4a4b53,0x343b47];scene.background.setHex(palettes[state.selected]);scene.fog.color.setHex(palettes[state.selected]);scene.fog.density=state.selected===5?.019:.013;
  showToast(tutorial?'TRAINING: CLEAR THE WALKERS, THEN BUILD (E)':'SCAVENGE BETWEEN WAVES · SURVIVE 20 TO WIN',2600);updateHud();
  for(const [x,z,type] of [[-5,1,'ammo'],[5,-2,'med'],[2,6,'ammo']])makePickup({x,z},type);
  spawnWave();
}
function startSelected(){startRun(false);}
function pauseRun(){if(!gameActive||state.gameOver)return;state.paused=true;openModal(ui.pause);}
function resumeRun(){state.paused=false;closeModals();}
function saveState(){localStorage.setItem('lastRoadSave',JSON.stringify({lang:state.lang,name:state.name,unlocked:state.unlocked,setup:state.setup,sensitivity:state.sensitivity,shake:state.shake,hints:state.hints}));}
function loadState(){try{const saved=JSON.parse(localStorage.getItem('lastRoadSave')||'null');if(saved){Object.assign(state,saved);}}catch{}$('#survivor-name').textContent=state.name||'ROOKIE';$('#name-input').value=state.name||'';$('#sensitivity').value=state.sensitivity||1;$('#shake-toggle').classList.toggle('active',state.shake!==false);$('#shake-toggle').textContent=state.shake===false?'OFF':'ON';$('#hints-toggle').classList.toggle('active',state.hints!==false);$('#hints-toggle').textContent=state.hints===false?'OFF':'ON';applyLanguage();renderMissions();if(!state.setup)openModal(ui.setup);}

function update(dt,time){
  if(!scene)return;const frozen=!gameActive||state.paused||state.gameOver;const d=Math.min(dt,.045);
  if(gameActive&&!state.paused&&!state.gameOver){
    // Keyboard and left-stick movement are relative to the camera heading.
    let mx=moveVector.x,my=moveVector.y; if(keys.has('KeyA')||keys.has('ArrowLeft'))mx-=1;if(keys.has('KeyD')||keys.has('ArrowRight'))mx+=1;if(keys.has('KeyW')||keys.has('ArrowUp'))my-=1;if(keys.has('KeyS')||keys.has('ArrowDown'))my+=1;
    const len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}const sprint=sprintHeld||keys.has('Space');const speed=sprint?7.1:4.15;
    const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));player.position.addScaledVector(forward,-my*speed*d);player.position.addScaledVector(right,mx*speed*d);player.position.x=THREE.MathUtils.clamp(player.position.x,-20,20);player.position.z=THREE.MathUtils.clamp(player.position.z,-35,16);player.rotation.y=yaw;
    if(fireHeld&&time-lastShot>225)shoot();
    if(waveRemaining>0&&time-lastSpawn>1150){spawnOne();lastSpawn=time;}
    for(let i=zombies.length-1;i>=0;i--){const z=zombies[i],pos=z.root.position;z.walk+=d*(z.speed*4);const dx=player.position.x-pos.x,dz=player.position.z-pos.z,dist=Math.hypot(dx,dz);let tx=0,tz=0;
      if(dist<5.4){tx=dx/(dist||1);tz=dz/(dist||1);}else{const bd=Math.hypot(pos.x,pos.z);tx=-pos.x/(bd||1);tz=-pos.z/(bd||1);}
      if(dist>1.18){pos.x+=tx*z.speed*d;pos.z+=tz*z.speed*d;}z.root.rotation.y=Math.atan2(tx,tz)+Math.PI;z.root.children.forEach((part,j)=>{if(j>2&&j%2===0)part.rotation.x=Math.sin(z.walk+(j%3))*0.3;});
      const baseDist=Math.hypot(pos.x,pos.z);if(baseDist<8.9){z.attack+=d;if(z.attack>1.25){state.base=Math.max(0,state.base-(z.boss?5:1.9));z.attack=0;updateHud();if(state.base<=0){endRun(false);break;}}}
      if(dist<1.12){z.attack+=d;if(z.attack>1.05){damagePlayer(z.boss?18:9);z.attack=0;if(state.gameOver)break;}}
    }
    for(let i=pickups.length-1;i>=0;i--){const p=pickups[i];p.life-=d;p.mesh.rotation.y+=d*1.6;p.mesh.position.y=.6+Math.sin(time/270+i)*.12;if(Math.hypot(player.position.x-p.mesh.position.x,player.position.z-p.mesh.position.z)<1.25){if(p.type==='med'){state.health=Math.min(100,state.health+32);showToast('MEDKIT · VITALS RESTORED');}else{state.reserve=Math.min(120,state.reserve+18);showToast('AMMO PICKED UP · +18');}updateHud();scene.remove(p.mesh);pickups.splice(i,1);}else if(p.life<=0){scene.remove(p.mesh);pickups.splice(i,1);}}
  }
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=d;p.mesh.position.addScaledVector(p.vel,d);p.vel.y-=7*d;p.mesh.material.opacity=Math.max(0,p.life);if(p.life<=0){scene.remove(p.mesh);particles.splice(i,1);}}
  const camDist=innerWidth<760?7.2:6.4;const desired=new THREE.Vector3(player.position.x+Math.sin(yaw)*camDist,player.position.y+(innerWidth<760?3.4:3.1),player.position.z+Math.cos(yaw)*camDist);
  if(state.shake&&shakeTime>0&&!frozen){shakeTime-=d;desired.x+=(Math.random()-.5)*.11;desired.y+=(Math.random()-.5)*.1;}
  camera.position.lerp(desired,1-Math.exp(-8*d));const target=new THREE.Vector3(player.position.x+Math.sin(yaw)*22,player.position.y+1.35+Math.sin(pitch)*12,player.position.z-Math.cos(yaw)*22);camera.lookAt(target);
  const walking=gameActive&&!state.paused&&Math.hypot(moveVector.x,moveVector.y)>.04||gameActive&&(keys.has('KeyW')||keys.has('KeyA')||keys.has('KeyS')||keys.has('KeyD'));player.children.forEach((part,i)=>{if(i===4||i===5)part.rotation.x=walking?Math.sin(time/90+i)*.38:0;});
  if(toastTimer>0){toastTimer-=d*1000;if(toastTimer<=0)ui.toast.classList.remove('show');}if(centerTimer>0){centerTimer-=d*1000;if(centerTimer<=0)ui.center.classList.remove('show');}
}
function animate(){requestAnimationFrame(animate);const dt=clock.getDelta(),time=performance.now();update(dt,time);renderer.render(scene,camera);}
function resize(){if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);}
