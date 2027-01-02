import {gridKey,type Vec} from '../math.ts'
import {ground} from '../world/relief.ts'
import {CELL} from '../world/roads.ts'
import {Elevation} from './architecture.ts'
import {GRAIN,tint,type Batch,type P3,type Paint} from './batch.ts'
import type {Address} from './plates.ts'
import {clearOfRoads,type Decor} from './streets.ts'
import type {Roads} from '../world/roads.ts'

// Трамвайные пути на Кржижановского у Профсоюзной. Два снимка 6.08.2007 с одного
// места, через 47 секунд, и вид на запад 31.10.2008. Камеры найдены по углам домов,
// рельсам и переходу.
// https://commons.wikimedia.org/wiki/File:Moscow_tram_0100_2007-08_1186404080_Krzhizhanovskogo_Street_Tatra_T3.JPG
// https://commons.wikimedia.org/wiki/File:Moscow_tram_0100_2007-08_1186404127_Krzhizhanovskogo_Street_Tatra_T3.JPG
// https://commons.wikimedia.org/wiki/File:Улица_Кржижановского_в_Москве.JPG

/** s в метрах от середины перекрёстка на восток, d поперёк к северу. */
export const place=(s:number,d:number):Vec=>({x:-3360+.863*s+.505*d,z:7647.6+.505*s-.863*d})
const local=(x:number,z:number)=>[(x+3360)*.863+(z-7647.6)*.505,(x+3360)*.505-(z-7647.6)*.863]
const east=Math.atan2(.863,.505),north=Math.atan2(.505,-.863)

type Line=readonly (readonly [number,number])[]
/** Оси путей на восток и на запад, точки карты. */
const out:Line=[[-131.7,-.12],[-53.2,-1.22],[-11.4,-2.36],[10.1,-2.07],[28.4,-2.52],[42.3,-2.59],[118.3,-4.21]]
const back:Line=[[-136.9,4.69],[-64.2,3.43],[-11.3,2.66],[10.2,2.96],[28.5,2.55],[61,1.95],[132.4,.43]]
const along=(line:Line,s:number)=>{
  const i=Math.max(1,line.findIndex(p=>p[0]>=s)),[a,u]=line[i-1],[c,v]=line[i]
  return u+(v-u)*(s-a)/(c-a)
}
export const axes=(s:number)=>[along(out,s),along(back,s)] as const

/** Участки, где плиты лежат вне проезжей части Профсоюзной. */
export const beds=[[-106,-21.7],[-10.2,3.2],[18.6,108]] as const
/** Стальной настил на восточном полотне Профсоюзной. */
export const grid=[3.3,18.6] as const
/** Площадка вдоль северного пути: от носа до конца мощения. */
export const platforms=[[-106,-21.7],[14.8,108]] as const
/** Растяжки: точки у южного и северного дома. Первые четыре со снимков,
 * две крайние поставлены по их шагу. */
export const spans=[
  {s:-50,south:[-50,-18.5],north:[-50,20.7]},
  {s:17,south:[28,-22.4],north:[33,20.6]},
  {s:38,south:[38,-22.6],north:[38,20.5]},
  {s:76,south:[76,-23.5],north:[76,20.5]},
  {s:-86,south:[-86,-18],north:[-86,20.9]},
  {s:107,south:[107,-22.1],north:[107,20.5]}
] as const
/** Таблички остановок висят на своих растяжках. */
export const boards=[{s:38,d:4.05},{s:-50,d:-4.2}] as const

/** На снимках между путями нет ни одной опоры, провод держат растяжки. */
export function slung(x:number,z:number){
  const [s,d]=local(x,z)
  return s>-108&&s<110&&Math.abs(d)<9
}

const wire=0x3a4040,joint=0x55534d,moss=0x5f6547
const noise=(i:number,j:number)=>{const v=Math.sin(i*127.1+j*311.7)*43758.5;return v-Math.floor(v)}

/** Высота растяжки над путями и у стен. */
const HANG=6.35,WALL=8.6

export function detailsTramProf(b:Batch,key:number,_:Decor,plates:Address[],roads:Roads){
  const mine=(s:number,d=0)=>{
    const p=place(s,d)
    return gridKey(Math.floor(p.x/CELL),Math.floor(p.z/CELL))===key
  }
  const level=b.level
  b.level=null
  const pt=(s:number,d:number,y:number):P3=>{const p=place(s,d);return [p.x,y,p.z]}
  const flat=(s:number,e:number,l:(s:number)=>number,r:(s:number)=>number,y:number,c:Paint)=>
    b.quad(pt(s,l(s),y),pt(s,r(s),y),pt(e,r(e),y),pt(e,l(e),y),c,GRAIN,Math.abs(l(s)-r(s))/3,(e-s)/3)
  /** Кромка суши к северу или к югу от путей, до неё доходит мощение. */
  const edge=(s:number,side:1|-1)=>{
    let d=side>0?4.2:axes(s)[0]-.9
    for(let i=0;i<60;i++,d+=side*.05){
      const p=place(s,d)
      if(!clearOfRoads(roads,p.x,p.z,0))break
    }
    return d
  }
  const rim=(s:number)=>edge(s,1)

  // Плиты рядами поперёк путей: края, колеи и середина.
  const STEP=2.05
  const edges=(s:number)=>{
    const [a,c]=axes(s),m=(a+c)/2,low=edge(s,-1)
    return [c+1.5,c+.76,c,c-.76,(c-.76+m)/2,m,(m+a+.76)/2,a+.76,a,a-.76,Math.min(a-.9,low)]
  }
  for(const [from,to] of beds)for(let i=0,s=from;s<to-.1;i++,s+=STEP){
    if(!mine(s+1))continue
    const e=Math.min(to,s+STEP),near=edges(s),next=edges(e),rows=near.length-1
    const row=(j:number)=>(q:number)=>q===s?near[j]:q===e?next[j]:edges(q)[j]
    for(let j=0;j<rows;j++)
      flat(s,e,row(j),row(j+1),.071,tint(0xa09d95,.9+.17*noise(i+from,j)))
    // Поперечные швы общие, трава пробивается местами, как летом 2007 года.
    flat(s,s+.045,row(0),row(rows),.076,joint)
    for(const j of [0,2,4,5,6,8,10]){
      const at=row(j)
      flat(s,e,q=>at(q)+.02,q=>at(q)-.02,.0765,joint)
      const t=noise(i*3+from,j+20)*3.4
      if(t<1.1)flat(s+t,s+t+.35+t*.5,q=>edges(q)[j]+.035,q=>edges(q)[j]-.035,.078,moss)
    }
  }
  // Настил: стальные листы с поперечными прорезями.
  if(mine(11)){
    const l=(s:number)=>axes(s)[1]+1.45,r=(s:number)=>axes(s)[0]-1.4
    for(let s=grid[0];s<grid[1]-.1;s+=2){
      const e=Math.min(grid[1],s+2)
      flat(s,e,l,r,.074,tint(0x6f7070,.94+.12*noise(s,3)))
      for(let t=s+.1;t<e;t+=.2)flat(t,t+.07,l,r,.079,0x454748)
      flat(e-.02,e+.02,l,r,.081,0x8b8c8a)
    }
  }
  // Асфальт площадки между плитами и бортом.
  for(const [from,to] of platforms)for(let s=from;s<to-.1;s+=3){
    const e=Math.min(to,s+3)
    if(!mine(s+1.5))continue
    flat(s,e,rim,q=>axes(q)[1]+1.5,.0705,0x7b7974)
    // Серый борт к дороге, у носа его продолжает полосатый.
    if(s>24||from<0)b.beam(pt(s,rim(s)-.06,.085),pt(e,rim(e)-.06,.085),.17,0x9c9a93)
  }
  // Узкая полоса плит с южной стороны настила.
  if(mine(16))flat(14.7,grid[1],q=>axes(q)[0]-1.4,q=>edge(q,-1),.071,0x979489)
  // Полосатый борт носа: белые и чёрные камни через один.
  if(mine(20)){
    const line:[number,number][]=[[14.8,axes(15)[1]+1.4],[14.8,5.3],[14.95,5.9]]
    for(let s=15.6;s<=26;s+=1.04)line.push([s,rim(s)-.05])
    let run=0
    for(let i=1;i<line.length;i++){
      const [a,c]=[line[i-1],line[i]],l=Math.hypot(c[0]-a[0],c[1]-a[1])
      b.beam(pt(a[0],a[1],.1),pt(c[0],c[1],.1),.2,Math.floor(run)%2?0x2c2d2d:0xd9d7cd)
      run+=l
    }
  }
  // Растяжка от дома к дому, на ней изоляторы и подвесы обоих проводов.
  for(const {s,south,north:far} of spans){
    if(!mine(s))continue
    const [a,c]=axes(s),l=pt(south[0],south[1],WALL),r=pt(far[0],far[1],WALL)
    const p=pt(s,a-2,HANG),q=pt(s,c+2,HANG)
    b.beam(l,p,.024,wire)
    b.beam(p,q,.024,wire)
    b.beam(q,r,.024,wire)
    for(const d of [a,c]){
      for(const k of [-.38,.38])b.beam(pt(s,d+k,HANG),pt(s,d,5.93),.034,wire)
      for(const k of [-.38,.38])b.beam(pt(s,d+k-.09,HANG),pt(s,d+k+.09,HANG),.07,0x5a3b30)
    }
  }
  // Белая табличка: остановка, под ней маршруты 22 и 26.
  for(const {s,d} of boards){
    if(!mine(s))continue
    const p=place(s,d)
    b.level=ground(p.x,p.z)
    for(const turn of [east,east+Math.PI]){
      const a=new Elevation(b,p.x,p.z,turn),before=plates.length
      a.panel(0,5.72,.016,.82,.5,0xe9e9e4)
      a.panel(0,6.08,.02,.78,.1,0x303438)
      a.sign(plates,0,6.085,.025,.74,.09,'ПРОФСОЮЗНАЯ УЛ.','#303438','#f0f0ea')
      a.sign(plates,0,5.76,.022,.7,.27,'22  26','#e9e9e4','#24272b','bold 38px Arial')
      for(const o of plates.slice(before))o.y+=b.level
    }
    const a=new Elevation(b,p.x,p.z,north)
    for(const k of [-.3,.3]){
      const t=place(s,d+k)
      b.beam([t.x,6.2,t.z],[t.x,HANG+.02,t.z],.02,wire)
    }
    a.box(0,5.71,0,.024,.52,.84,0xb9bab5)
  }
  b.level=level
}
