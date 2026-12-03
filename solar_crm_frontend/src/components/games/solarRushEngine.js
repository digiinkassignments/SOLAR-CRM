export const ROUND_SECONDS=60;
export function createRound(){return {elapsed:0,score:0,lives:3,combo:0,x:450,objects:[],particles:[],spawn:0,invincible:0,ended:false,reason:''};}
export function advanceRound(round,dt,height=520,random=Math.random){
 if(round.ended)return;
 round.elapsed=Math.min(ROUND_SECONDS,round.elapsed+dt);round.invincible=Math.max(0,round.invincible-dt);round.spawn-=dt;
 if(round.spawn<=0){const n=random();round.objects.push({x:45+random()*810,y:-45,type:n<.55?'sun':n<.67?'energy':n<.86?'cloud':'bird',speed:height*(.18+round.elapsed*.0018+random()*.035),phase:random()*6.28});round.spawn=Math.max(.32,.78-round.elapsed*.006);}
 const remaining=[];
 for(const object of round.objects){object.y+=object.speed*dt;object.phase+=dt*3;
  if(Math.abs(object.x-round.x)<65&&object.y>height-107&&object.y<height-32){
   const good=object.type==='sun'||object.type==='energy';
   if(good){round.combo++;round.score+=(object.type==='energy'?25:10)+(round.combo%5===0?20:0);}
   else if(!round.invincible){round.lives--;round.combo=0;round.invincible=1.3;}
   for(let i=0;i<12;i++)round.particles.push({x:object.x,y:object.y,vx:(random()-.5)*220,vy:-random()*180,life:.65,color:good?'#FCD34D':'#FDA4AF'});
  }else if(object.y<height+50)remaining.push(object);
 }
 round.objects=remaining;round.particles=round.particles.filter(p=>{p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=300*dt;return p.life>0;});
 if(round.lives<=0||round.elapsed>=ROUND_SECONDS){round.ended=true;round.reason=round.lives<=0?'Out of shields':'Shift complete';}
}
export function scoreStorageKey(user,host){return `solar-rush:v1:${host}:${user?.id||'guest'}`;}
export function loadScores(storage,key){try{const v=JSON.parse(storage.getItem(key));return {last:Number.isSafeInteger(v?.last)&&v.last>=0?v.last:null,best:Number.isSafeInteger(v?.best)&&v.best>=0?v.best:0};}catch{return {last:null,best:0};}}
export function saveScore(storage,key,score){const old=loadScores(storage,key),value={last:score,best:Math.max(old.best,score)};storage.setItem(key,JSON.stringify(value));return value;}
