import test from 'node:test'
import assert from 'node:assert/strict'
import {city,roads} from './fixture'
import {gridKey} from '../src/math'
import {TRAMLINE,type Feature} from '../src/world/tiles'
import {CELL} from '../src/world/roads'
import {ground} from '../src/world/relief'
import {Batch} from '../src/render/batch'
import {track} from '../src/render/railway'
import {clearOfRoads,type Decor} from '../src/render/streets'
import type {Address} from '../src/render/plates'
import {axes,beds,boards,detailsTramProf,grid,place,platforms,slung,spans} from '../src/render/details-tram-prof'

const empty=():Decor=>({props:[],cars:[],obstacles:[],plants:[],walks:[]})
const cell=(s:number)=>{const p=place(s,0);return gridKey(Math.floor(p.x/CELL),Math.floor(p.z/CELL))}
const keys=[...new Set(Array.from({length:225},(_,i)=>cell(i-110)))]
const local=(x:number,z:number)=>[(x+3360)*.863+(z-7647.6)*.505,(x+3360)*.505-(z-7647.6)*.863]
const draw=()=>{
  const b=new Batch(),plates:Address[]=[],d=empty()
  for(const key of keys)detailsTramProf(b,key,d,plates,roads)
  return {b,plates,d}
}

test('Оси путей совпадают с картой, плиты не выходят на Профсоюзную',async()=>{
  const world=city()
  await world.load(place(0,0),200)
  let checked=0
  for(const s of [-90,-50,-20,0,20,40,90])for(const [i,d] of axes(s).entries()){
    const p=place(s,d)
    const near=world.at(p.x,p.z).filter((f:Feature)=>f.kind===TRAMLINE)
    for(const f of near)for(let k=2;k<f.p.length;k+=2){
      const a=local(f.p[k-2],f.p[k-1]),c=local(f.p[k],f.p[k+1]),t=(s-a[0])/(c[0]-a[0])
      if(t<0||t>1)continue
      const v=a[1]+(c[1]-a[1])*t
      if(Math.abs(v-d)>2)continue
      assert.ok(Math.abs(v-d)<.12,`${s} ${i} ${v-d}`)
      checked++
    }
  }
  assert.ok(checked>=10,String(checked))
  for(const [from,to] of beds)for(let s=from+.3;s<to-.2;s+=1.5)for(const d of axes(s)){
    const p=place(s,d)
    assert.ok(clearOfRoads(roads,p.x,p.z,0),`${s} ${d}`)
  }
  // Настил перекрывает проезжую часть целиком, площадка на неё не заходит.
  const mid=place(9,0)
  assert.ok(!clearOfRoads(roads,mid.x,mid.z,0)&&grid[0]<3.5&&grid[1]>14.6)
  for(const [from,to] of platforms)for(let s=from+.2;s<to;s+=2){
    const p=place(s,4.4)
    assert.ok(clearOfRoads(roads,p.x,p.z,0),String(s))
  }
})

test('Опор между путями нет, контактный провод остаётся',async()=>{
  const world=city(),b=new Batch()
  await world.load(place(0,0),200)
  const seen=new Set<number>()
  for(const key of keys)for(const f of world.owned(key))if(f.kind===TRAMLINE&&!seen.has(f.seed*7+f.x)){
    seen.add(f.seed*7+f.x)
    track(b,f,true,roads,world,empty())
  }
  let wire=0
  for(let i=0;i<b.pos.length;i+=3){
    const [s,d]=local(b.pos[i],b.pos[i+2])
    if(s<-95||s>95||Math.abs(d)>8)continue
    const h=b.pos[i+1]-ground(b.pos[i],b.pos[i+2])
    assert.ok(h<.3||h>5.5,`${s} ${h}`)
    if(h>5.5)wire++
  }
  assert.ok(wire>20)
  const far=place(160,0)
  assert.ok(slung(place(0,2).x,place(0,2).z)&&!slung(far.x,far.z))
})

test('Растяжки идут от дома к дому выше вагона и грузовика',async()=>{
  const world=city(),{b,d}=draw()
  await world.load(place(0,0),200)
  for(const {s,south,north} of spans)for(const [u,v] of [south,north]){
    const out=place(u,v),hit=[.2,.6,1,1.5].some(k=>{
      const p=place(u,v+Math.sign(v)*k)
      return world.blocked(p.x,p.z,.05)
    })
    assert.ok(hit&&Math.abs(u-s)<17,`${s}: ${u} ${v} ${out.x}`)
  }
  for(let i=0;i<b.pos.length;i+=3){
    const h=b.pos[i+1]-ground(b.pos[i],b.pos[i+2])
    assert.ok(h<.3||h>5.6,String(h))
  }
  // Площадка свободна, новых препятствий нет.
  assert.equal(d.obstacles.length+d.props.length,0)
})

test('Надписи только прочитанные, каждая клетка рисует своё один раз',()=>{
  const {b,plates}=draw()
  assert.equal(boards.length,2)
  assert.deepEqual([...new Set(plates.map(p=>p.name.split('|')[3]))].sort(),['22  26','ПРОФСОЮЗНАЯ УЛ.'])
  assert.equal(plates.length,8)
  for(const p of plates){
    const h=p.y-ground(p.x,p.z)
    assert.ok(h>5.6&&h<6.4,String(h))
  }
  assert.ok(b.index.length/3<9000,String(b.index.length/3))
  const other=new Batch(),none:Address[]=[]
  other.level=4
  detailsTramProf(other,gridKey(0,0),empty(),none,roads)
  assert.equal(other.size+none.length,0)
  assert.equal(other.level,4)
})
