import * as THREE from 'three';
import {OrbitControls} from 'three/addons/OrbitControls.js';
import {FIGURES} from './scene-data.mjs';

export async function createScene(canvas){
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.setClearColor(0,0);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.1,70);
  camera.position.set(.2,.3,12.5);
  const controls=new OrbitControls(camera,canvas);controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.06;controls.minDistance=6;controls.maxDistance=27;controls.rotateSpeed=.7;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;controls.autoRotate=!reduced;controls.autoRotateSpeed=.23;controls.enabled=false;canvas.style.touchAction='pan-y';
  const group=new THREE.Group();scene.add(group);
  const texCanvas=document.createElement('canvas');texCanvas.width=128;texCanvas.height=128;const ctx=texCanvas.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);for(const [at,color]of [[0,'rgba(255,249,255,1)'],[.07,'rgba(255,241,255,.98)'],[.14,'rgba(222,208,255,.9)'],[.27,'rgba(184,156,244,.38)'],[.6,'rgba(155,127,224,.08)'],[1,'rgba(147,122,209,0)']])gradient.addColorStop(at,color);ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const texture=new THREE.CanvasTexture(texCanvas);texture.colorSpace=THREE.SRGBColorSpace;
  let seed=321;const random=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};
  const dust=[];for(let i=0;i<550;i++)dust.push((random()-.5)*15,(random()-.5)*12,(random()-.5)*11);
  const dustGeometry=new THREE.BufferGeometry();dustGeometry.setAttribute('position',new THREE.Float32BufferAttribute(dust,3));scene.add(new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:0xc4b8e5,size:.015,transparent:true,opacity:.27})));
  for(let axis=0;axis<3;axis++){
    const points=[];for(let i=0;i<96;i++){const a=i/96*Math.PI*2;const p=[Math.cos(a)*3.05,Math.sin(a)*3.05,0];if(axis===1)[p[0],p[2]]=[p[2],p[0]];if(axis===2)[p[1],p[2]]=[p[2],p[1]];points.push(new THREE.Vector3(...p));}
    const geometry=new THREE.BufferGeometry().setFromPoints(points);scene.add(new THREE.LineLoop(geometry,new THREE.LineBasicMaterial({color:0x9c88be,transparent:true,opacity:.045})));
  }
  let objects=[],signature='',animations=[],previous=new Map(),lastFrame=0,lastTime=0;
  function resize(){const r=canvas.parentElement.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();if(!controls.enabled&&camera.position.length()<12.4)camera.position.set(.2,.3,Math.max(12.5,10/camera.aspect));}
  new ResizeObserver(resize).observe(canvas.parentElement);resize();
  function clear(){for(const o of objects){group.remove(o);o.geometry?.dispose();o.material?.dispose();}objects=[];animations=[];}
  function add(object){group.add(object);objects.push(object);return object;}
  function fade(material,from,to){material.opacity=reduced?to:from;if(!reduced)animations.push({material,from,to,start:performance.now()});}
  function update(weeks,selected){
    const next=JSON.stringify([selected,weeks.map(w=>[w.start,w.days.map(d=>[d.hasAction,d.starIntensity])])]);if(next===signature)return;signature=next;clear();
    const before=previous;previous=new Map();
    weeks.forEach((week,index)=>{
      const active=week.start===selected,n=weeks.length;
      const y=n===1?0:1-2*(index+.5)/n,r=Math.sqrt(Math.max(0,1-y*y)),angle=index*Math.PI*(3-Math.sqrt(5));
      const center=n===1?new THREE.Vector3():new THREE.Vector3(Math.cos(angle)*r,y,Math.sin(angle)*r).multiplyScalar(2.25);
      const localScale=n===1?1.3:Math.max(.23,Math.min(.62,1.5/Math.sqrt(n)));
      const normal=n===1?new THREE.Vector3(0,0,1):center.clone().normalize();
      const orientation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
      const figure=FIGURES[index%FIGURES.length];
      const positions=figure.points.slice(0,7).map(p=>new THREE.Vector3(...p).multiplyScalar(localScale).applyQuaternion(orientation).add(center));
      for(const [a,b]of figure.edges){if(a>=7||b>=7)continue;const both=week.days[a].hasAction&&week.days[b].hasAction;const line=add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([positions[a],positions[b]]),new THREE.LineBasicMaterial({color:active?0xcab8f0:0x9688b8,transparent:true,opacity:both?(active?.4:.12):(active?.05:.018)})));if(both)fade(line.material,0,active?.4:.12);}
      week.days.forEach((day,i)=>{
        if(!day.hasAction){const ghost=add(new THREE.Mesh(new THREE.SphereGeometry(active?.015:.01,8,8),new THREE.MeshBasicMaterial({color:0xa49abd,transparent:true,opacity:active?.23:.08})));ghost.position.copy(positions[i]);return;}
        const intensity=day.starIntensity,opacity=(.53+intensity*.47)*(active?1:.37),scale=(.4+intensity*.1)*(n===1?1.2:.9)*(active?1: .8);
        const sprite=add(new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending})));sprite.position.copy(positions[i]);sprite.scale.setScalar(scale);
        const core=add(new THREE.Mesh(new THREE.SphereGeometry((.022+intensity*.005)*(active?1:.8),10,10),new THREE.MeshBasicMaterial({color:active?0xf6eeff:0xb8a8d8,transparent:true,opacity:active?.88:.4})));core.position.copy(positions[i]);
        fade(sprite.material,before.get(day.date)||0,opacity);previous.set(day.date,opacity);
      });
    });
    const focused=weeks.find(w=>w.start===selected);
    canvas.setAttribute('aria-label',`Космос: ${weeks.filter(w=>w.active>0).length} недель с записями. Выбранная неделя с ${selected}: ${focused?.active||0} из 7 дней со звездой.`);
  }
  function frame(time){requestAnimationFrame(frame);if(document.hidden||time-lastFrame<32)return;lastFrame=time;if(!canvas.clientWidth||!canvas.clientHeight)return;const delta=lastTime?Math.min(.1,(time-lastTime)/1000):.016;lastTime=time;animations=animations.filter(a=>{const p=Math.min(1,(time-a.start)/650);a.material.opacity=a.from+(a.to-a.from)*(1-Math.pow(1-p,3));return p<1;});controls.update(delta);renderer.render(scene,camera);}
  requestAnimationFrame(frame);
  return{update,toggleRotation(){controls.autoRotate=!controls.autoRotate;return controls.autoRotate;},setInteraction(on){controls.enabled=on;canvas.style.touchAction=on?'none':'pan-y';},reset(){camera.position.set(.2,.3,Math.max(12.5,10/camera.aspect));controls.target.set(0,0,0);controls.update();}};
}
