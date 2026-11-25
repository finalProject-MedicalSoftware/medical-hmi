import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V = (x,y,z)=>new THREE.Vector3(x,y,z);
export const M = (color,o={}) => new THREE.MeshStandardMaterial({ color, roughness:.7, metalness:0, ...o });
export const P = (color,o={}) => new THREE.MeshPhysicalMaterial({ color, roughness:.32, metalness:0, clearcoat:.7, clearcoatRoughness:.22, ...o });

export function mesh(geo, mat, name){ const m=new THREE.Mesh(geo,mat); if(name) m.name=name; m.castShadow=true; m.receiveShadow=true; return m; }
export function node(name,x=0,y=0,z=0){ const o=new THREE.Object3D(); o.name=name; o.position.set(x,y,z); return o; }

/** tapered capsule hanging down -Y from origin */
export function limbGeo(len,r0,r1,seg=36){
  const cyl=new THREE.CylinderGeometry(r0,r1,len,seg,1,true); cyl.translate(0,-len/2,0);
  const a=new THREE.SphereGeometry(r0,seg,18); const b=new THREE.SphereGeometry(r1,seg,18); b.translate(0,-len,0);
  return mergeGeometries([cyl,a,b].map(g=>g.index?g:g));
}
/** rotate a -Y limb so it points along +X (dir=1) or -X (dir=-1) */
export function alongX(g,dir){ g.rotateZ(dir*Math.PI/2); return g; }

/** lathe body of revolution; rFn(t) radius at t in 0..1 (bottom→top) */
export function bodyGeo(y0,y1,rFn,seg=64,rows=40){
  const pts=[]; for(let i=0;i<=rows;i++){ const t=i/rows; pts.push(new THREE.Vector2(Math.max(rFn(t),0.0005), y0+(y1-y0)*t)); }
  return new THREE.LatheGeometry(pts,seg);
}

/** sphere-surface point (three's sphere convention, front = +Z at phi=PI/2) */
export function sp(R,phi,theta){ return V(-R*Math.cos(phi)*Math.sin(theta), R*Math.cos(theta), R*Math.sin(phi)*Math.sin(theta)); }

/** cap over sphere; tb(phi) = max theta (boundary) per azimuth */
export function capGeo(R,tb,seg=96,rows=32){
  const pos=[],idx=[]; 
  for(let i=0;i<=seg;i++){ const phi=i/seg*Math.PI*2; const tm=tb(phi);
    for(let j=0;j<=rows;j++){ const th=j/rows*tm; const p=sp(R,phi,th); pos.push(p.x,p.y,p.z);} }
  const w=rows+1;
  for(let i=0;i<seg;i++) for(let j=0;j<rows;j++){ const a=i*w+j,b=(i+1)*w+j,c=(i+1)*w+j+1,d=i*w+j+1; idx.push(a,d,b, b,d,c); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setIndex(idx); g.computeVertexNormals();
  // fix seam normals by welding-ish: average first/last column
  const n=g.attributes.normal; for(let j=0;j<=rows;j++){ const a=j,b=seg*w+j; const nx=(n.getX(a)+n.getX(b))/2,ny=(n.getY(a)+n.getY(b))/2,nz=(n.getZ(a)+n.getZ(b))/2; n.setXYZ(a,nx,ny,nz); n.setXYZ(b,nx,ny,nz);} 
  return g;
}

/** swept tapered lock. pts = array of Vector3, width/thick fns of t. 'center' gives outward ref for frame */
export function lockGeo(pts,wFn,tFn,center=V(0,0,0),seg=26,rad=10){
  const curve=new THREE.CatmullRomCurve3(pts,false,'catmullrom',.5);
  const pos=[],idx=[];
  for(let i=0;i<=seg;i++){ const t=i/seg; const p=curve.getPointAt(t); const T=curve.getTangentAt(t).normalize();
    let out=p.clone().sub(center).normalize(); let B=new THREE.Vector3().crossVectors(T,out); if(B.lengthSq()<1e-6) B.set(1,0,0); B.normalize();
    const N=new THREE.Vector3().crossVectors(B,T).normalize();
    const w=wFn(t), th=tFn(t);
    for(let j=0;j<rad;j++){ const a=j/rad*Math.PI*2; const q=p.clone().addScaledVector(B,Math.cos(a)*w).addScaledVector(N,Math.sin(a)*th); pos.push(q.x,q.y,q.z);} }
  for(let i=0;i<seg;i++) for(let j=0;j<rad;j++){ const a=i*rad+j,b=i*rad+(j+1)%rad,c=(i+1)*rad+j,d=(i+1)*rad+(j+1)%rad; idx.push(a,c,b, b,c,d); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const taper=(a,b=0.0006)=>t=>Math.max(b, a*(t<.12?(.55+t/.12*.45):(1-Math.pow((t-.12)/.88,1.6)*0.985)));

/** lock that follows a head sphere surface from (phi0,th0) to (phi1,th1), lifted off by `lift`, with outward flick */
export function surfLock({R,phi0,th0,phi1,th1,lift=.012,flick=0,w=.03,th=.016,n=7,bend=0,tip=.02,center=V(0,0,0)}){
  const pts=[];
  for(let i=0;i<n;i++){ const t=i/(n-1);
    const e=t*t*(3-2*t)*.35+t*.65;
    const phi=phi0+(phi1-phi0)*e + bend*Math.sin(Math.PI*t);
    const theta=th0+(th1-th0)*t;
    const r=R*(1+ lift + flick*Math.pow(t,3) + .006*Math.sin(Math.PI*t));
    pts.push(sp(r,phi,theta));
  }
  return lockGeo(pts,taper(w,Math.max(.0006,w*tip)),taper(th,Math.max(.0006,th*Math.max(tip,.25))),center);
}

/** curved decal that hugs a sphere of radius R; origin at surface point so you can scale/blink it */
export function decal(tex,w,h,R,yaw,pitch,{lift=.0018,rough=.7,color=0xffffff,name}={}){
  const g=new THREE.PlaneGeometry(w,h,16,16); const p=g.attributes.position;
  for(let i=0;i<p.count;i++){ const x=p.getX(i),y=p.getY(i); p.setZ(i, Math.sqrt(Math.max(R*R-x*x-y*y,1e-5))-R); }
  g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:tex,transparent:true,roughness:rough,metalness:0,color,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  m.position.z=R+lift; m.name=name||'decal'; m.renderOrder=2;
  const piv=new THREE.Group(); piv.name=(name||'decal')+'_pivot'; piv.rotation.set(pitch,yaw,0,'YXZ'); piv.add(m); return {pivot:piv,mesh:m};
}

export function canvasTex(w,h,draw){
  const c=document.createElement('canvas'); c.width=w; c.height=h; const ctx=c.getContext('2d'); draw(ctx,w,h);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; t.needsUpdate=true; return t;
}
export { THREE, mergeGeometries };
