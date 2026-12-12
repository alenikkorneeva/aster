import {FIGURES} from './scene-data.mjs';
export function createFallback(original){
  let canvas=original;if(!canvas.getContext('2d')){canvas=original.cloneNode();original.replaceWith(canvas);}const ctx=canvas.getContext('2d');let weeks=[],selected='';
  function draw(){const rect=canvas.parentElement.getBoundingClientRect();if(!rect.width||!rect.height||!ctx)return;const dpr=Math.min(devicePixelRatio,2);canvas.width=rect.width*dpr;canvas.height=rect.height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,rect.width,rect.height);
    const columns=Math.max(1,Math.ceil(Math.sqrt(weeks.length))),rows=Math.max(1,Math.ceil(weeks.length/columns)),width=rect.width/columns,height=rect.height/rows;
    weeks.forEach((week,index)=>{const x=(index%columns+.5)*width,y=(Math.floor(index/columns)+.5)*height,scale=Math.min(width/4.7,height/3.8),f=FIGURES[index%FIGURES.length],active=week.start===selected;
      for(const [a,b]of f.edges){if(a>=7||b>=7)continue;ctx.strokeStyle=week.days[a].hasAction&&week.days[b].hasAction?(active?'#c7ade177':'#9985b52b'):'#9b88b40e';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(x+f.points[a][0]*scale,y-f.points[a][1]*scale);ctx.lineTo(x+f.points[b][0]*scale,y-f.points[b][1]*scale);ctx.stroke();}
      week.days.forEach((day,i)=>{const px=x+f.points[i][0]*scale,py=y-f.points[i][1]*scale;if(day.hasAction){const radius=(12+day.starIntensity*5)*(active?1:.7),g=ctx.createRadialGradient(px,py,0,px,py,radius);g.addColorStop(0,active?'#edddffff':'#cab5e966');g.addColorStop(.2,active?'#c5a0ed88':'#a98ac733');g.addColorStop(1,'#a98ac700');ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,radius,0,Math.PI*2);ctx.fill();}else{ctx.fillStyle='#9b87ba22';ctx.fillRect(px,py,1.5,1.5);}});
    });canvas.setAttribute('aria-label',`Плоская схема ${weeks.length} недель. Выбранная неделя с ${selected}.`);
  }
  new ResizeObserver(draw).observe(canvas.parentElement);return{update(next,key){weeks=next;selected=key;draw();},reset:draw,toggleRotation(){return false;},setInteraction(){}};
}
