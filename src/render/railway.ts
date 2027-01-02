import {alongBridge,tramHeight,tramRamp,tramRise} from '../world/railway.ts'
import {singleTrack,tramBridges} from '../world/tramways.ts'
import {trackOffset,tramSections} from '../world/turnouts.ts'
import {photographedMasts} from './details-shvernika.ts'
import type {Roads} from '../world/roads.ts'
import type {CityData,Feature} from '../world/tiles.ts'
import {Batch,GRAIN,ASPHALT,SLABS,type P3} from './batch.ts'
import {clearOfRoads,type Decor} from './streets.ts'
import {loopTrack} from '../world/cheryomushki-loop.ts'
import {loopBed} from './cheryomushki-loop.ts'
import {luzhnikiRail} from '../world/river-crossings.ts'
import {upperTracks,lowerTracks} from '../world/petro-rail.ts'
import {savelovoBridge,octoberTracks} from './petro-rail.ts'
import {railViaduct} from './luzhniki-rail.ts'
import {railLine} from './rail-line.ts'
import {ownMasts} from './details-rio.ts'
import {slung} from './details-tram-prof.ts'
import {support} from './rail-support.ts'

/** Обе головки рельса разрезаются по тем же граням, что и балласт.
 * При длинных звеньях путь не повисает над дном выемки. */
export function track(b:Batch,f:Feature,tram:boolean,g:Roads,world:CityData,decor?:Decor){
  if(!tram&&luzhnikiRail(f.seed,f.x,f.z))return railViaduct(b,f,g,world,decor)
  const detail=!!decor
  if(!tram&&upperTracks(f.seed,f.x,f.z))return savelovoBridge(b,f,g,world,decor)
  if(!tram&&lowerTracks(f.seed,f.x,f.z))return octoberTracks(b,f,detail)
  if(!tram)return railLine(b,f,g,world,decor)
  const pair=!singleTrack.has(f.seed)
  const span=tramBridges.has(f.seed)
  const separate=span&&f.seed===45384
  const deck=pair?3.72:1.75,top=.089
  const shifts=pair?[-trackOffset,trackOffset]:[0]
  const line=tramSections(f,world),loop=loopTrack(f)
  b.level=null
  let lastPoleX=Infinity,lastPoleZ=Infinity
  for(let n=1;n<line.length;n++){
    const start=line[n-1],end=line[n],{x,z}=start,bx=end.x,bz=end.z
    const len=Math.hypot(bx-x,bz-z)
    if(len<.08)continue
    const u=(bx-x)/len,v=(bz-z)/len,heading=Math.atan2(v,u)
    const at=(d:number,s:number,y:number):P3=>{
      const t=d/len,r=1-t
      return [x*r+bx*t+s*(start.nx*r+end.nx*t),y,z*r+bz*t+s*(start.nz*r+end.nz*t)]
    }
    const ramp=tramRamp(f.seed,x,z)||tramRamp(f.seed,bx,bz)
    if(separate)b.profile=tramHeight
    else if(ramp)b.profile=(px,pz)=>tramRise(f.seed,px,pz)
    else if(start.landing||end.landing)b.profile=tramHeight
    else b.profile=alongBridge(g,x,z,u,v,len)
    const strip=(s:number,y:number,width:number,color:number,tile=GRAIN)=>{
      const l=s-width/2,r=s+width/2
      b.quad(at(0,l,y),at(0,r,y),at(len,r,y),at(len,l,y),color,tile,width/4,len/4)
    }
    if(loop)loopBed(b,at,len,loop,g,detail)
    else if(pair||span)strip(0,.0687,deck*2,0xb6aaa0,span?ASPHALT:SLABS)
    else{
      // На обособленной ветке видны щебень и шпалы. Там, где путь
      // пересекает улицу, их перекрывает дорожная одежда.
      strip(0,-.041,3.28,0x897d6d)
      strip(0,-.028,2.77,0x9f907c)
      if(detail){
        const sleepers=Math.max(1,Math.round(len/1.03))
        for(let i=0;i<sleepers;i++){
          const t=(i+.5)*len/sleepers
          const [sx,,sz]=at(t,0,0)
          if(!clearOfRoads(g,sx,sz,.49))continue
          const a=Math.max(0,t-.126),c=Math.min(len,t+.126)
          b.quad(at(a,-1.23,.009),at(a,1.23,.009),at(c,1.23,.009),at(c,-1.23,.009),0x6a5849)
        }
      }
    }
    const elevated=!!(b.profile&&!separate&&(span||!start.landing&&!end.landing))
    if(separate||elevated){
      const count=Math.ceil(len/5)
      for(let j=0;j<count;j++){
        const a=len*j/count,c=len*(j+1)/count
        const [mx,,mz]=at((a+c)/2,0,0)
        if(!separate&&(!b.profile||b.profile(mx,mz)<.12))continue
        b.quad(at(a,-deck,-.94),at(c,-deck,-.94),at(c,deck,-.94),at(a,deck,-.94),0x6a6862)
        for(const s of [-deck,deck]){
          const [l,r]=s<0?[a,c]:[c,a]
          b.quad(at(l,s,.079),at(r,s,.079),at(r,s,-.94),at(l,s,-.94),0x95968d,GRAIN)
          if(detail&&(separate||ramp)&&b.profile!(mx,mz)>.56){
            for(const h of [.29,1.08])b.beam(at(a,s,h),at(c,s,h),.106,0x627774)
            b.beam(at(a,s,.065),at(a,s,1.12),.113,0x637b76)
          }
        }
      }
    }
    for(const offset of shifts)for(const d of [-.76,.76]){
      const s=offset+d
      strip(s,top,.228,0x423e37)
      if(detail){
        strip(s,top+.011,.094,0xd3cfc3)
        if(start.blade||end.blade){
          const a=start.blade?0:len,c=len-a,sign=start.blade?1:-1
          const tip=s-Math.sign(d)*.05,heel=s-Math.sign(d)*.19
          b.quad(at(a,tip-sign*.01,.102),at(a,tip+sign*.01,.102),at(c,heel+sign*.05,.102),at(c,heel-sign*.05,.102),0xabaea9,GRAIN)
        }
      }
    }
    if(detail){
      const parts=Math.max(1,Math.ceil(len/37))
      for(let j=0;j<parts;j++){
        const a=j*len/parts,c=(j+1)*len/parts
        for(const s of shifts){
          if(c-a<7){
            b.beam(at(a,s,5.91),at(c,s,5.91),.036,0x3e4543)
            continue
          }
          const sag=.146*Math.min(1,(c-a)/25)
          b.beam(at(a,s,5.91),at((a+c)*.5,s,5.91-sag),.036,0x3e4543)
          b.beam(at((a+c)*.5,s,5.91-sag),at(c,s,5.91),.036,0x3e4543)
        }
        if((c-a)<9)continue
        const [ax,,az]=at(a,0,0)
        if(photographedMasts(ax,az)||slung(ax,az))continue
        if((ax-lastPoleX)**2+(az-lastPoleZ)**2<15**2)continue
        const detached=separate||ramp&&b.profile!(ax,az)>.7
        // У стрелки ближняя сторона бывает занята вторым путём.
        // Сначала проверяем обе стороны, затем удлиняем консоль.
        const offsets=detached?[deck]:[deck+.58,-deck-.58,deck+3.16,-deck-3.16,deck+5.4,-deck-5.4]
        for(const offset of offsets){
          const s=j%2===0?offset:-offset,side=Math.sign(s)
          const [px,,pz]=at(a,s,0)
          if(ownMasts(ax,az))break
          if(!detached&&(!clearOfRoads(g,px,pz,.52)||world.blocked(px,pz,.52)||
              world.onPath(px,pz,.31,true)||world.onTrack(px,pz,.33)))continue
          lastPoleX=ax
          lastPoleZ=az
          b.box(px,-.11,pz,.16,6.54,.16,0x757b73)
          b.box(px,-.07,pz,.24,1.24,.24,0x4c554f)
          b.beam(at(a,s,6.03),at(a,-side*(pair?1.98:.36),6.03),.065,0x676f69)
          b.beam(at(a,s,5.34),at(a,s-side*1.98,6.03),.059,0x656c66)
          for(const d of shifts)b.beam(at(a,d,5.88),at(a,d,6.07),.107,0x3a3931)
          break
        }
      }
    }
    const lift=b.profile
    b.profile=undefined
    if(ramp&&lift&&decor){
      const divisions=Math.max(1,Math.round(len/25))
      for(let j=0;j<divisions;j++){
        const [px,,pz]=at(len*(j+.5)/divisions,0,0)
        const dy=lift(px,pz)
        if(dy<3.6||world.onTrack(px,pz,3,true))continue
        support(b,decor,g,world,px,pz,heading+Math.PI*.5,deck*2,dy,true)
      }
    }
    if(separate&&decor)for(const d of [15.6,37.4,59.2]){
      const [x,,z]=at(d,0,0)
      support(b,decor,g,world,x,z,heading+Math.PI*.5,deck*2,tramHeight(x,z),true)
    }
  }
}
