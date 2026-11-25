import { THREE, V, M, mesh, node, limbGeo, alongX, bodyGeo, sp, capGeo, lockGeo, taper, surfLock, decal, canvasTex, mergeGeometries } from './lib.js';

/* ---------- face painting ---------- */
function eyeTexture({iris='#7a4a3a',irisDark='#3d211b',irisLight='#d79a78',flip=false}={}){
  return canvasTex(256,320,(c,w,h)=>{
    c.clearRect(0,0,w,h); c.save(); if(flip){ c.translate(w,0); c.scale(-1,1); }
    const cx=w/2, cy=h/2+6;
    // sclera
    c.fillStyle='#fffaf6'; c.beginPath(); c.ellipse(cx,cy,112,138,0,0,Math.PI*2); c.fill();
    c.save(); c.beginPath(); c.ellipse(cx,cy,112,138,0,0,Math.PI*2); c.clip();
    // iris
    const g=c.createLinearGradient(0,cy-120,0,cy+130); g.addColorStop(0,irisDark); g.addColorStop(.45,iris); g.addColorStop(1,irisLight);
    c.fillStyle=g; c.beginPath(); c.ellipse(cx,cy+14,90,112,0,0,Math.PI*2); c.fill();
    // limbal ring
    c.strokeStyle='rgba(30,15,12,.55)'; c.lineWidth=7; c.beginPath(); c.ellipse(cx,cy+14,88,110,0,0,Math.PI*2); c.stroke();
    // pupil
    c.fillStyle='#1d0f0c'; c.beginPath(); c.ellipse(cx,cy+8,38,52,0,0,Math.PI*2); c.fill();
    // lid shadow
    const sg=c.createLinearGradient(0,cy-140,0,cy-40); sg.addColorStop(0,'rgba(60,30,24,.55)'); sg.addColorStop(1,'rgba(60,30,24,0)');
    c.fillStyle=sg; c.fillRect(0,cy-140,w,110);
    // highlights
    c.fillStyle='#fff'; c.beginPath(); c.ellipse(cx-34,cy-34,27,31,0,0,Math.PI*2); c.fill();
    c.beginPath(); c.arc(cx+36,cy+62,11,0,Math.PI*2); c.fill();
    c.globalAlpha=.55; c.beginPath(); c.arc(cx+46,cy+30,6,0,Math.PI*2); c.fill(); c.globalAlpha=1;
    c.restore();
    // upper lash line
    c.strokeStyle='#3a211c'; c.lineCap='round'; c.lineWidth=15;
    c.beginPath(); c.ellipse(cx,cy,110,136,0,Math.PI*1.08,Math.PI*1.95); c.stroke();
    c.lineWidth=11; c.beginPath(); c.moveTo(cx+98,cy-92); c.quadraticCurveTo(cx+122,cy-104,cx+128,cy-128); c.stroke();
    c.restore();
  });
}
function browTexture(color='#5b3a2e',flip=false){
  return canvasTex(256,96,(c,w,h)=>{ c.clearRect(0,0,w,h); c.save(); if(flip){c.translate(w,0);c.scale(-1,1);} c.strokeStyle=color; c.lineCap='round'; c.lineWidth=14;
    c.beginPath(); c.moveTo(30,64); c.quadraticCurveTo(120,20,226,52); c.stroke(); c.restore(); });
}
function blushTexture(){
  return canvasTex(128,96,(c,w,h)=>{ c.clearRect(0,0,w,h); const g=c.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2); g.addColorStop(0,'rgba(255,110,120,.62)'); g.addColorStop(1,'rgba(255,110,120,0)');
    c.fillStyle=g; c.save(); c.translate(w/2,h/2); c.scale(1,.72); c.translate(-w/2,-h/2); c.fillRect(0,0,w,h); c.restore(); });
}
function mouthTexture(color='#9a4c48'){
  return canvasTex(128,64,(c,w,h)=>{ c.clearRect(0,0,w,h); c.strokeStyle=color; c.lineCap='round'; c.lineWidth=7;
    c.beginPath(); c.moveTo(34,22); c.quadraticCurveTo(64,50,94,22); c.stroke(); });
}
function badgeTexture(){
  return canvasTex(128,96,(c,w,h)=>{ c.fillStyle='#ffffff'; c.fillRect(0,0,w,h); c.fillStyle='#e0455a'; c.fillRect(20,32,30,10); c.fillRect(30,22,10,30);
    c.fillStyle='#9fb3bd'; c.fillRect(64,28,46,8); c.fillRect(64,46,34,8); c.fillStyle='#4fc0ad'; c.fillRect(0,0,w,10); });
}
function maskTexture(){
  return canvasTex(256,128,(c,w,h)=>{ c.fillStyle='#e6f1f6'; c.fillRect(0,0,w,h); c.strokeStyle='rgba(120,160,185,.55)'; c.lineWidth=3;
    for(let i=1;i<=4;i++){ const y=i*h/5; c.beginPath(); c.moveTo(0,y); c.lineTo(w,y); c.stroke(); } 
    const g=c.createLinearGradient(0,0,0,h); g.addColorStop(0,'rgba(255,255,255,.25)'); g.addColorStop(1,'rgba(90,130,160,.18)'); c.fillStyle=g; c.fillRect(0,0,w,h); });
}

const smooth = pts => { const cv=new THREE.SplineCurve(pts.map(p=>new THREE.Vector2(p[0],p[1]))); return cv.getPoints(70); };
const latheProfile = (pts,seg=64)=>new THREE.LatheGeometry(smooth(pts),seg);
const ell=(rx,ry,rz,seg=36)=>{ const g=new THREE.SphereGeometry(1,seg,24); g.scale(rx,ry,rz); return g; };

/* surgical mask: pleated, bulged over nose/mouth, hugging cheeks */
function maskGeo(R){
  const seg=48,rows=28,pos=[],uv=[],idx=[];
  for(let i=0;i<=seg;i++){ const u=i/seg*2-1;
    for(let j=0;j<=rows;j++){ const v=j/rows;
      const half=.56+.18*Math.sin(Math.min(v*1.4,1)*Math.PI/2)-.08*Math.pow(v,3);
      const phi=Math.PI/2+u*half;
      const tTop=Math.PI/2+.47-.1*u*u, tBot=Math.PI/2+1.1-.22*u*u;
      const theta=tTop+(tBot-tTop)*v;
      const edge=Math.pow(Math.abs(u),3);
      const bulge=.045*(1-edge)*Math.sin(Math.PI*Math.min(1,v*1.1))+.012*(1-edge);
      const pleat=.0035*Math.sin(v*Math.PI*6)*(1-edge)*(v>.12&&v<.88?1:0);
      const p=sp(R*(1.012+bulge+pleat),phi,theta); pos.push(p.x,p.y,p.z); uv.push(i/seg,j/rows);
    } }
  const w=rows+1;
  for(let i=0;i<seg;i++) for(let j=0;j<rows;j++){ const a=i*w+j,b=(i+1)*w+j,c=(i+1)*w+j+1,d=i*w+j+1; idx.push(a,b,d, b,c,d); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/* ---------- main builder ---------- */
export function buildCharacter(o){
  const {name='character', skin='#f3cfb4', top='#4fc0ad', topDark='#3da896', pants='#3fae9b', shoe='#f6f6f6', hair='#2c2420', eye={}, kind='nurse', mask=false, R=.205} = o;
  const mSkin=M(skin,{roughness:.62,emissive:'#7a3f2c',emissiveIntensity:.10}), mTop=M(top,{roughness:.8}), mPants=M(pants,{roughness:.8}), mShoe=M(shoe,{roughness:.45}), mHair=M(hair,{roughness:.52}), mTopDark=M(topDark,{roughness:.8});
  const root=new THREE.Group(); root.name=name;

  const hips=node('hips',0,.5,0), spine=node('spine',0,.12,0), chest=node('chest',0,.12,0), neck=node('neck',0,.12,0), head=node('head',0,.06,0);
  root.add(hips); hips.add(spine); spine.add(chest); chest.add(neck); neck.add(head);

  /* pelvis + torso */
  const pelvis=mesh(ell(.15,.09,.12),mPants,'pelvis'); pelvis.position.set(0,-.03,0); hips.add(pelvis);
  const torsoG=latheProfile([[0.001,.47],[.13,.47],[.168,.48],[.178,.55],[.176,.6],[.168,.68],[.15,.765],[.122,.835],[.085,.876],[.06,.892]].map(([r,y])=>[r,y-.62]),72);
  torsoG.scale(1,1,.82);
  const torso=mesh(torsoG,mTop,'torso'); spine.add(torso);
  // neck
  const neckG=limbGeo(.06,.052,.05,28); const neckM=mesh(neckG,mSkin,'neckSkin'); neckM.position.set(0,.045,0); neck.add(neckM);

  /* arms */
  const sleeveLen = o.sleeve ?? .13;
  for(const [s,dir] of [['R',-1],['L',1]]){
    const ua=node('upperArm_'+s,dir*.14,.07,0), fa=node('foreArm_'+s,dir*.19,0,0), ha=node('hand_'+s,dir*.16,0,0);
    chest.add(ua); ua.add(fa); fa.add(ha);
    ua.add(mesh(alongX(limbGeo(.2,.05,.044),dir),mSkin,'armSkin_'+s));
    ua.add(mesh(alongX(limbGeo(sleeveLen,.066,.06),dir),mTop,'sleeve_'+s));
    fa.add(mesh(alongX(limbGeo(.17,.043,.037),dir),mSkin,'foreSkin_'+s));
    const palm=mesh(ell(.044,.034,.036),mSkin,'palm_'+s); palm.position.set(dir*.03,0,0); ha.add(palm);
    const thumb=mesh(ell(.018,.015,.016),mSkin,'thumb_'+s); thumb.position.set(dir*.025,-.004,.034); ha.add(thumb);
  }
  /* legs */
  for(const [s,dir] of [['R',-1],['L',1]]){
    const th=node('thigh_'+s,dir*.085,-.01,0), sh=node('shin_'+s,0,-.22,0), ft=node('foot_'+s,0,-.2,0);
    hips.add(th); th.add(sh); sh.add(ft);
    th.add(mesh(limbGeo(.22,.078,.064),mPants,'thighM_'+s));
    sh.add(mesh(limbGeo(.2,.064,.052),mPants,'shinM_'+s));
    const shoeM=mesh(ell(.056,.042,.098),mShoe,'shoe_'+s); shoeM.position.set(0,-.03,.03); ft.add(shoeM);
    const sole=mesh(ell(.058,.014,.1),M('#dfe6ea',{roughness:.6}),'sole_'+s); sole.position.set(0,-.066,.03); ft.add(sole);
  }

  /* head */
  const hs=new THREE.Group(); hs.name='headShape'; hs.position.set(0,.125,0); hs.scale.set(1.08,.97,1); head.add(hs);
  hs.add(mesh(new THREE.SphereGeometry(R,72,48),mSkin,'skull'));
  // jaw softening: lower puff
  const cheeks=mesh(ell(R*.93,R*.62,R*.9,48),mSkin,'cheeks'); cheeks.position.set(0,-R*.2,R*.04); hs.add(cheeks);
  for(const dir of [-1,1]){ const ear=mesh(ell(.03,.045,.022),mSkin,'ear'); ear.position.set(dir*R*.985,-.004,-.004); ear.rotation.z=dir*.1; hs.add(ear); }
  // face decals
  const E=(flip,side)=>{ const d=decal(eyeTexture({...eye,flip}),.108,.136,R,side*.5,.1,{name:'eye_'+(side<0?'R':'L')}); return d; };
  const eR=E(true,-1), eL=E(false,1); hs.add(eR.pivot,eL.pivot);
  for(const side of [-1,1]){
    const b=decal(browTexture(o.brow||'#5b3a2e',side<0),.085,.032,R,side*.52,-.2,{name:'brow_'+(side<0?'R':'L')}); hs.add(b.pivot);
    const bl=decal(blushTexture(),.07,.052,R,side*.74,.4,{name:'blush_'+(side<0?'R':'L')}); hs.add(bl.pivot);
  }
  if(!mask){ const mo=decal(mouthTexture(),.052,.026,R,0,.5,{name:'mouth'}); hs.add(mo.pivot); }

  /* hair + hats per kind */
  if(kind==='nurse'){
    // hair showing below cap
    const hairCap=mesh(capGeo(R*1.025,phi=>{const c=Math.cos(phi-Math.PI/2); return 1.05+1.4*Math.pow((1-c)/2,.8);}),mHair,'hairBase'); hs.add(hairCap);
    for(let i=0;i<7;i++){ const k=(i-3)/3; hs.add(mesh(surfLock({R:R*1.02,phi0:Math.PI/2+k*.8,th0:.9,phi1:Math.PI/2+k*.95+(k>0?.1:-.1),th1:1.18-.05*Math.abs(k),w:.03,th:.014,n:6,lift:.01}),mHair,'bang')); }
    for(const side of [-1,1]){ hs.add(mesh(surfLock({R:R*1.02,phi0:Math.PI/2+side*1.25,th0:1.0,phi1:Math.PI/2+side*1.35,th1:1.85,w:.036,th:.016,n:7,lift:.012}),mHair,'sideLock'));
      hs.add(mesh(surfLock({R:R*1.02,phi0:Math.PI/2+side*1.0,th0:1.0,phi1:Math.PI/2+side*1.1,th1:1.5,w:.034,th:.015,n:6,lift:.012}),mHair,'sideLock2')); }
    const bun=mesh(new THREE.SphereGeometry(.068,32,24),mHair,'bun'); bun.position.set(0,.045,-R*1.02); hs.add(bun);
    const tie=mesh(new THREE.TorusGeometry(.05,.008,10,32),M('#e0455a',{roughness:.5}),'hairTie'); tie.position.set(0,.01,-R*1.0); tie.rotation.x=Math.PI/2.4; hs.add(tie);
    // scrub cap
    const mCap=M(top,{roughness:.85});
    const cap=mesh(capGeo(R*1.075,phi=>{const c=Math.cos(phi-Math.PI/2); return .98+.8*Math.pow((1-c)/2,.8);},96,36),mCap,'scrubCap'); hs.add(cap);
    // hem band
    const bpts=[]; for(let i=0;i<48;i++){ const phi=i/48*Math.PI*2; const c=Math.cos(phi-Math.PI/2); const t=c>0? .98-.02*c : 1.5-.06*c; bpts.push(sp(R*1.078,phi,t)); }
    const band=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bpts,true),96,.0085,10,true); hs.add(mesh(band,mTopDark,'capBand'));
    // top button
    const bt=mesh(new THREE.SphereGeometry(.014,16,12),mTopDark,'capKnot'); bt.position.set(0,R*1.08,0); hs.add(bt);
    // stethoscope
    const sM=M('#3a4650',{roughness:.45,metalness:.2});
    const ring=mesh(new THREE.TorusGeometry(.105,.008,12,48),sM,'stethRing'); ring.rotation.x=Math.PI/2; ring.scale.set(1,.86,1); ring.position.set(0,-.012,.004); neck.add(ring);
    for(const side of [-1,1]){ const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(side*.092,-.012,.05),V(side*.07,-.09,.105),V(side*.025,-.19,.138),V(0,-.235,.146)]),24,.009,8); neck.add(mesh(tube,sM,'stethTube')); }
    const cp=mesh(new THREE.CylinderGeometry(.021,.021,.01,28),M('#c9d3d8',{roughness:.3,metalness:.6}),'stethPiece'); cp.rotation.x=Math.PI/2; cp.position.set(0,-.24,.145); neck.add(cp);
    // badge
    const bd=new THREE.Mesh(new THREE.PlaneGeometry(.06,.045),new THREE.MeshStandardMaterial({map:badgeTexture(),roughness:.5})); bd.name='badge'; bd.position.set(-.075,.005,.131); bd.rotation.y=-.5; chest.add(bd);
    // collar trim
    const col=mesh(new THREE.TorusGeometry(.066,.009,10,40),mTopDark,'collar'); col.rotation.x=Math.PI/2-.35; col.position.set(0,-.045,.012); col.scale.set(1,1,1.1); neck.add(col);
  } else {
    // patient: brown wavy hair
    const hairCap=mesh(capGeo(R*1.03,phi=>{const c=Math.cos(phi-Math.PI/2); return 1.05+.85*Math.pow((1-c)/2,.8);},96,36),mHair,'hairBase'); hs.add(hairCap);
    // fringe (curly sweep)
    for(let i=0;i<11;i++){ const k=(i-5)/5; const dir=k>=0?1:-1;
      hs.add(mesh(surfLock({R:R*1.03,phi0:Math.PI/2+k*.55,th0:.15,phi1:Math.PI/2+k*1.05+dir*.22,th1:1.08+.12*Math.abs(k)*(Math.abs(k)>.8?1:0)-.07*(1-Math.abs(k)),w:.034,th:.018,tip:.12,n:8,lift:.012,flick:.03,bend:dir*.1*Math.sin(i*1.7)}),mHair,'fringe')); }
    for(let i=0;i<8;i++){ const k=(i-3.5)/3.5; hs.add(mesh(surfLock({R:R*1.03,phi0:Math.PI/2+k*.9+Math.PI,th0:.5,phi1:Math.PI/2+k*1.0+Math.PI,th1:2.0,w:.05,th:.02,n:7,lift:.014,tip:.55}),mHair,'backLock')); }
    for(const side of [-1,1]){ for(let i=0;i<3;i++) hs.add(mesh(surfLock({R:R*1.03,phi0:Math.PI/2+side*(1.15+i*.14),th0:.85,phi1:Math.PI/2+side*(1.3+i*.17),th1:1.55+i*.1,w:.038,th:.017,n:7,lift:.013,tip:.5}),mHair,'sideLock')); }
    // hospital wristband
    const wb=mesh(new THREE.CylinderGeometry(.04,.04,.022,24,1,true),M('#ffffff',{roughness:.5,side:THREE.DoubleSide}),'wristband'); wb.rotation.z=Math.PI/2; wb.position.set(.07,0,0);
    const foreL=hips.getObjectByName('foreArm_L'); if(foreL){ wb.position.set(.13,0,0); foreL.add(wb); }
    if(mask){
      const mm=mesh(maskGeo(R),M('#cfe4ef',{roughness:.88,side:THREE.DoubleSide}),'mask'); hs.add(mm);
      // nose wire
      const wire=[]; for(let k=0;k<=16;k++){ const u=k/16*2-1; const half=.56; wire.push(sp(R*1.05,Math.PI/2+u*half,Math.PI/2+.47-.1*u*u)); }
      hs.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire),32,.0028,6),M('#b7d2e0',{roughness:.6}),'maskWire'));
      // ear loops: mask corners -> around the ear
      for(const side of [-1,1]){
        const ph=a=>Math.PI/2+side*a; // character left (+x) = phi<PI/2
        const path=[]; const run=(a,b,n,r0,r1)=>{ for(let k=0;k<n;k++){ const t=k/n; path.push(sp(R*(r0+(r1-r0)*t),ph(a[0]+(b[0]-a[0])*t),Math.PI/2+a[1]+(b[1]-a[1])*t)); } };
        run([.6,.5],[1.42,-.08],22,1.016,1.02);           // pojok atas masker -> atas telinga (menempel pipi)
        run([1.42,-.08],[1.66,0.02],8,1.02,1.075);         // melingkar di belakang telinga
        run([1.66,0.02],[1.44,.24],8,1.075,1.02);
        run([1.44,.24],[.64,1.06],24,1.02,1.016);          // bawah telinga -> pojok bawah masker
        path.push(sp(R*1.016,ph(.64),Math.PI/2+1.06));
        const loop=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),96,.0032,6);
        hs.add(mesh(loop,M('#e9f3f8',{roughness:.6}),'maskLoop'));
      }
    }
  }
  root.traverse(n=>{ if(n.isMesh){ n.castShadow=true; n.receiveShadow=true; n.userData.keep=true; } });
  root.userData.builtInFace=true;
  return root;
}

export const NURSE = { name:'nurse', kind:'nurse', skin:'#f4d2b8', top:'#56c7b3', topDark:'#3fae9b', pants:'#46b7a3', hair:'#2a2220', eye:{iris:'#6e4a3a',irisDark:'#35201a',irisLight:'#c9946f'}, brow:'#3b2b25' };
export const PATIENT = { name:'patient', kind:'patient', skin:'#f6d9c3', top:'#c3dbf3', topDark:'#a8c6e6', pants:'#a9c8ea', hair:'#4b3029', sleeve:.15, eye:{iris:'#6b4331',irisDark:'#2f1c16',irisLight:'#c58f6a'}, brow:'#4b3029', mask:true };
