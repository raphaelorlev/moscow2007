import {greyEntrances} from './metro-street-grey.ts'
import {entrances,byStairs} from '../metro/street.ts'
import * as T from 'three'
import {ground} from '../world/relief.ts'
import {localWalks} from './residents.ts'
import {sidewalk} from './sidewalk.ts'
import {roadside} from './roadside.ts'
import {gubkinYard} from './gubkin-65.ts'
import {kapitolyStreet} from './kapitoly.ts'
import {detailsRio} from './details-rio.ts'
import {dietYard} from './cheryomushkinskaya-11.ts'
import {novyeSquare} from './profsoyuznaya-58.ts'
import {terminus} from './petro-square.ts'
import {tramAlmaz} from './tram-streets-almaz.ts'
import {loopYard} from './cheryomushki-loop.ts'
import {academicSquare} from './academic-square.ts'
import {railHomeYard} from './kanatchikovo-homes.ts'
import {detailsRioMall} from './details-rio-mall.ts'
import {detailsTramProf} from './details-tram-prof.ts'
import {stationYard} from './kanatchikovo-station.ts'
import {detailsShvernika} from './details-shvernika.ts'
import {rioParking} from './rio.ts'
import {redOfficeTrees} from './red-office.ts'
import {hallCell,rioBasement} from './rio-parking.ts'
import {detailsGrimau} from './details-grimau.ts'
import {hospitalYard} from './kanatchikova.ts'
import {detailsUlyanova} from './details-ulyanova.ts'
import {officeYard} from './kanatchikovo-office.ts'
import {detailsNovocher} from './details-novocher.ts'
import {zisMonument} from './zis.ts'
import {garageFence} from './vavilova-21.ts'
import {stationMasts} from './kanatchikovo-masts.ts'
import {detailsNakhimStop} from './details-nakhim-stop.ts'
import {atStation} from '../world/academic-fuel.ts'
import {inSquare,nearExit} from '../world/academic.ts'
import {baseTile} from './land.ts'
import { dist2, gridKey, ungrid, type Vec } from '../math.ts'
import { CELL, Roads } from '../world/roads.ts'
import { CityData, HOUSE, PAVING, PITCH, type Feature } from '../world/tiles.ts'
import {kosyginaBust} from './kosygina-8.ts'
import { makeProp, type PropKind, PROP_SIZE } from '../models/street.ts'
import {forecourt,drawAprons} from './forecourt.ts'
import {plaza,onPlaza} from './plazas.ts'
import {shvernikaRow} from './shvernika-15.ts'
import {templeYard} from './hram-troitsy.ts'
import { radialSights } from '../models/sights.ts'
import { Batch, MEADOW, SLABS, tint } from './batch.ts'
import { Plates,type Address } from './plates.ts'
import {Crossings} from './crossings.ts'
import {krymsky} from './krymsky.ts'
import {kosyginaYard} from './kosygina-6.ts'
import {RIVER_LAYER} from './river.ts'
import {BusinessCenter} from './business.ts'
import {Skyline,type TowerData} from './towers.ts'
import {SportsPark} from './sports-park.ts'
import {BackgroundCity} from './panorama.ts'
import { Horizon } from './horizon.ts'
import {inCourtyardClearing} from './ninth-block.ts'
import {garden} from './yards.ts'
import {approach} from './storefronts.ts'
import {detailsRioCorner} from './details-rio-corner.ts'
import { building } from './buildings.ts'
import { terrain, tree } from './land.ts'
import {type Materials} from './materials.ts'
import {detailsBchSouth} from './details-bch-south.ts'
import {Monuments} from './monuments.ts'
import {suspension} from './nakhimovsky.ts'
import { clearOfRoads, roadSegment, type Decor, type Plant, type Prop, type Block, type Parked, type WalkerLine } from './streets.ts'

interface Patch extends Decor {
  plates:Address[]
  group: T.Group
  x: number
  z: number
  meshes: T.Mesh[]
}

const scratch=new T.Object3D()
const count=128
class Instances {
  group=new T.Group()
  private types=new Map<PropKind,T.InstancedMesh[]>()
  add(p: Prop) {
    let list=this.types.get(p.kind)
    if(!list) {
      list=[]
      for(const src of makeProp(p.kind).children as T.Mesh[]){
        const mesh=new T.InstancedMesh(src.geometry,src.material,count)
        mesh.name=p.kind
        mesh.count=0
        mesh.castShadow=mesh.receiveShadow=true
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        this.group.add(mesh)
        list.push(mesh)
      }
      this.types.set(p.kind,list)
    }
    scratch.position.set(p.x,p.y+ground(p.x,p.z),p.z)
    scratch.rotation.set(0,-p.heading,0)
    scratch.updateMatrix()
    for(const mesh of list) {
      if(mesh.count<count)mesh.setMatrixAt(mesh.count++,scratch.matrix)
    }
  }
  begin() {
    for(const list of this.types.values())for(const mesh of list)mesh.count=0
  }
  end() {
    for(const list of this.types.values())for(const mesh of list) {
      mesh.visible=mesh.count>0
      if(mesh.visible) {
        mesh.instanceMatrix.needsUpdate=true
        mesh.computeBoundingSphere()
      }
    }
  }
}

export const landmarkFootprint=(f:Feature)=>radialSights.some(s=>dist2(s,f)<s.radius*s.radius)
const protectedArea=(x:number,z:number)=>radialSights.some(s=>(s.x-x)**2+(s.z-z)**2<s.radius*s.radius)
const solids=new Set(['kiosk','flowers','stop','garage','phone'])

export class City {
  blocksMetroView?:(p:Plant,detail:boolean)=>boolean
  readonly root=new T.Group()
  readonly horizon:Horizon
  readonly distant:BackgroundCity
  readonly skyline:Skyline
  private business:BusinessCenter
  private park:SportsPark
  private crossings:Crossings
  private patches=new Map<number,Patch>()
  private horizonRange=0
  private inst=new Instances()
  readonly detail=new T.Group()
  private plates=new Plates(this.detail)
  private plan: number[]=[]
  private focus={x:Infinity,z:Infinity}
  private range=0
  private dirty=false
  private propsDirty=true
  private lastProps={x:Infinity,z:Infinity}
  private krymsky?:T.Mesh
  private monuments:Monuments
  private shadowChanged=false
  readonly world:CityData
  private roads:Roads
  private mat:Materials
  readonly parked: Parked[]=[]
  readonly walkers: WalkerLine[]=[]
  readonly obstacles: Block[]=[]
  readonly lights: Prop[]=[]
  readonly signals: Prop[]=[]
  viewTrees(p:Vec) {
    const trees=[]
    for(const patch of this.patches.values())if(dist2(patch,p)<240**2){
      for(const tree of patch.plants)if(dist2(p,tree)<161**2)trees.push(tree)
    }
    return trees
  }
  // В одном квартале может быть несколько удалённых друг от друга
  // выходов. Проверяем ячейки самой лестницы и соседнего тротуара.
  readyAt(p:Vec){
    if(!this.world.readyAround(p))return false
    for(let i=Math.floor((p.x-32)/CELL);i<=Math.floor((p.x+32)/CELL);i++)
      for(let j=Math.floor((p.z-32)/CELL);j<=Math.floor((p.z+32)/CELL);j++)
        if(!this.patches.has(gridKey(i,j)))return false
    return true
  }
  get pending() { return this.plan.length }
  get count() { return this.patches.size }
  constructor(world:CityData,roads:Roads,mat:Materials,towers:TowerData) {
    this.world=world
    this.roads=roads
    this.mat=mat
    this.root.add(this.inst.group)
    this.monuments=new Monuments(this.root,mat.lights,()=>{this.shadowChanged=true})
    this.business=new BusinessCenter(this.root,mat.skyline,world.plans)
    this.skyline=new Skyline(this.root,mat.skyline,towers)
    this.crossings=new Crossings(this.root,roads,mat.ground)
    this.park=new SportsPark(this.root,mat,roads,world)
    this.distant=new BackgroundCity(this.root,mat.lights)
    this.horizon=new Horizon(this.root,world,roads,mat.ground)
    world.onRegion=()=>{this.dirty=true}
  }

  private build(key:number) {
    const [i,j]=ungrid(key)
    const b=new Batch(), leaves=new Batch()
    const x=i*CELL,z=j*CELL
    const group=new T.Group()
    const patch:Patch={group,plates:[],x:x+CELL/2,z:z+CELL/2,props:[],cars:[],walks:[],plants:[],obstacles:[],meshes:[]}
    const central=Math.hypot(x+CELL/2,z+CELL/2)<2680
    const scale=central?12:17
    baseTile(b,i,j,CELL,central?tint(0xf6ebe1,1.15):0xe9e3ca,central?SLABS:MEADOW,scale,true)
    for (const f of this.world.owned(key)) {
      if(f.kind===HOUSE) {
        if(!landmarkFootprint(f)){
          building(b,f,this.roads,patch.plates,this.world)
          garden(b,patch,this.roads,this.world,f)
        }
      } else terrain(b,patch,this.roads,this.world,f)
    }
    terminus(b,key,{decor:patch,plates:patch.plates})
    entrances(b,key,patch,patch.plates)
    greyEntrances(b,key,patch,patch.plates)
    const occupied=roadside(b,key,patch,this.roads,this.world,patch.plates)
    const props=patch.props.length,parked=patch.cars.length
    for (const index of this.roads.grid.get(key)??[]) roadSegment(b,patch,this.roads,this.world,index)
    // На привокзальных площадях своё освещение и стоянки. Реальные
    // остановки, киоски и выходы метро из исходного слоя оставляем.
    const steps=(x:number,z:number)=>x> -3320&&x< -2230&&z>7190&&z<7950&&this.world.has(x,z,PAVING,.72)
    const entrance=(x:number,z:number)=>approach(x,z)||steps(x,z)||byStairs(x,z)
    let used=props
    for(let i=props;i<patch.props.length;i++){
      const p=patch.props[i]
      if(p.kind==='signal'||!atStation(p.x,p.z)&&!occupied(p.x,p.z,1.65,p.kind)&&!forecourt(p.x,p.z)&&!inSquare(p.x,p.z)&&!nearExit(p.x,p.z)&&!entrance(p.x,p.z))patch.props[used++]=p
    }
    patch.props.length=used
    detailsGrimau(b,key,patch,patch.plates)
    used=0
    for(let i=0;i<patch.cars.length;i++){
      const p=patch.cars[i]
      if(atStation(p.x,p.z)||occupied(p.x,p.z,i<parked?1.12:7)||approach(p.x,p.z,p.heading))continue
      if(i>=parked&&(forecourt(p.x,p.z)||inSquare(p.x,p.z)||nearExit(p.x,p.z)||steps(p.x,p.z)))continue
      patch.cars[used++]=p
    }
    patch.cars.length=used
    gubkinYard(b,key,patch)
    kapitolyStreet(key,{decor:patch})
    detailsRioCorner(b,key,patch,this.roads)
    dietYard(key,patch)
    novyeSquare(b,key,patch,patch.plates)
    plaza(b,key,patch.plates)
    detailsNovocher(b,key,patch,this.roads)
    academicSquare(b,key,{decor:patch,plates:patch.plates})
    detailsUlyanova(b,key,patch,patch.plates)
    stationMasts(b,key,{decor:patch})
    kosyginaBust(b,key,patch)
    zisMonument(b,key,patch,patch.plates)
    garageFence(b,key,patch,patch.plates)
    redOfficeTrees(key,patch)
    detailsNakhimStop(b,key,patch,patch.plates,this.roads)
    hospitalYard(b,key,{decor:patch,roads:this.roads})
    officeYard(b,key,{decor:patch,roads:this.roads})
    kosyginaYard(key,patch)
    rioParking(b,key,{decor:patch,plates:patch.plates,roads:this.roads,world:this.world})
    detailsRioMall(b,key,patch)
    detailsTramProf(b,key,patch,patch.plates,this.roads)
    drawAprons(b,key,{decor:patch,roads:this.roads,world:this.world})
    detailsRio(b,key,patch,this.roads,this.world)
    stationYard(b,key,{decor:patch,roads:this.roads})
    railHomeYard(b,key,{decor:patch,roads:this.roads})
    detailsShvernika(b,key,patch,patch.plates)
    this.park.decorate(patch,key)
    shvernikaRow(b,key,patch,patch.plates)
    templeYard(b,key,patch)
    tramAlmaz(b,key,patch,this.roads,this.world)
    loopYard(b,key,patch)
    // Прореживаем тесные группы деревьев при пересечении скверов и полос вдоль улиц.
    const spacing=new Set<number>(),detail=patch.plants.length<125
    detailsBchSouth(b,key,patch,patch.plates)
    let count=0
    for(const p of patch.plants) {
      if(byStairs(p.x,p.z))continue
      const k=p.type===8?gridKey(Math.floor(p.x),Math.floor(p.z)):gridKey(Math.floor(p.x/4),Math.floor(p.z/4))
      if(spacing.has(k)||atStation(p.x,p.z)||this.world.has(p.x,p.z,PITCH,.36)||inCourtyardClearing(p.x,p.z)||occupied(p.x,p.z,p.r*.86)||entrance(p.x,p.z)||nearExit(p.x,p.z)||this.world.onTrack(p.x,p.z,.68)||this.world.onPaving(p.x,p.z,.47)||protectedArea(p.x,p.z)||!p.bed&&onPlaza(p.x,p.z)||forecourt(p.x,p.z))continue
      spacing.add(k)
      if(this.blocksMetroView?.(p,detail))continue
      patch.plants[count++]=p
      b.level=leaves.level=ground(p.x,p.z)+(p.bed??0)
      tree(b,leaves,p,detail)
    }
    patch.plants.length=count
    for(const p of patch.props) {
      if(p.wires)suspension(b,p,p.wires)
      if(solids.has(p.kind)) patch.obstacles.push({x:p.x,z:p.z,w:PROP_SIZE[p.kind].width,d:PROP_SIZE[p.kind].depth,heading:p.heading})
    }
    // Предметы и машины уже на своих местах. Обычным прохожим подбираем свободную полосу.
    patch.walks=patch.walks.flatMap(line=>line.kind?[line]:sidewalk(line,patch,
      (x,z)=>this.world.blocked(x,z,.3),
      (x,z)=>this.world.onPath(x,z,.3,true)||this.world.onTrack(x,z,.3)||!clearOfRoads(this.roads,x,z,.3))??[])
    const add=(batch:Batch,mat:T.Material,root=group)=>{
      if(!batch.size)return
      const mesh=new T.Mesh(batch.geometry(),mat)
      mesh.castShadow=mesh.receiveShadow=true
      mesh.matrixAutoUpdate=false
      root.add(mesh)
      patch.meshes.push(mesh)
    }
    add(b,this.mat.ground)
    add(leaves,this.mat.canopy)
    if(key===hallCell){
      const hall=new Batch()
      rioBasement(hall,patch.plates,patch.cars)
      add(hall,this.mat.ground,this.detail)
    }
    this.horizon.remove(key)
    this.root.add(group)
    this.patches.set(key,patch)
    if(dist2(patch,this.lastProps)<=270**2)this.propsDirty=true
    return patch
  }

  private remove(key:number,p:Patch) {
    this.root.remove(p.group)
    for(const mesh of p.meshes){
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    this.patches.delete(key)
    if(dist2(p,this.lastProps)<=270**2)this.propsDirty=true
  }
  private request(p:Vec,range:number,panorama:number) {
    this.horizonRange=panorama
    this.focus={x:p.x,z:p.z}
    this.range=range
    this.dirty=false
    const maxDist=range+CELL*.71
    const plan:number[]=[]
    for(let i=Math.floor((p.x-range)/CELL);i<=Math.floor((p.x+range)/CELL);i++) {
      for(let j=Math.floor((p.z-range)/CELL);j<=Math.floor((p.z+range)/CELL);j++){
        const key=gridKey(i,j)
        if(this.patches.has(key)||!this.world.ready(i,j))continue
        const dx=(i+.5)*CELL-p.x,dz=(j+.5)*CELL-p.z
        if(dx*dx+dz*dz<maxDist*maxDist)plan.push(key)
      }
    }
    for(const [key,patch] of this.patches)if(dist2(p,patch)>(maxDist+80)**2)this.remove(key,patch)
    const order=(k:number)=>{
      const [i,j]=ungrid(k)
      return ((i+.5)*CELL-p.x)**2+((j+.5)*CELL-p.z)**2
    }
    this.plan=plan.sort((a,b)=>order(b)-order(a))
    this.horizon.plan(p,panorama,this.patches,this.plan)
    this.distant.plan(p,panorama)
    this.skyline.update(p)
    this.business.update(p)
    this.park.update(p)
    this.crossings.update(p,panorama)
    const overRiver=(p.x+1315)**2+(p.z-1790)**2<(panorama+410)**2
    if(overRiver&&!this.krymsky){
      const b=new Batch()
      krymsky(b,this.roads)
      this.krymsky=new T.Mesh(b.geometry(),this.mat.ground)
      this.krymsky.layers.enable(RIVER_LAYER)
      this.krymsky.name='Крымский мост'
      this.krymsky.matrixAutoUpdate=false
      this.krymsky.castShadow=this.krymsky.receiveShadow=true
      this.root.add(this.krymsky)
    }
    if(this.krymsky)this.krymsky.visible=overRiver
    this.monuments.plan(p,panorama)
  }
  private refresh(p:Vec,force=false) {
    this.propsDirty=false
    this.lastProps={x:p.x,z:p.z}
    this.inst.begin()
    const plates:Address[]=[]
    const props:Prop[]=[]
    const candidates:Parked[]=[],basement:Parked[]=[]
    const trunks:Plant[]=[]
    this.parked.length=this.walkers.length=this.obstacles.length=this.lights.length=this.signals.length=0
    for(const patch of this.patches.values()) {
      if(dist2(patch,p)>270**2)continue
      plates.push(...patch.plates)
      for(const obj of patch.props) {
        if(dist2(obj,p)>157**2)continue
        if(obj.kind==='lamp')this.lights.push(obj)
        if(obj.kind==='signal')this.signals.push(obj)
        props.push(obj)
        if(!obj.bare)this.inst.add(obj)
      }
      for(const tree of patch.plants)if(dist2(tree,p)<158**2){
        trunks.push(tree)
        if(tree.type!==8&&dist2(tree,p)<74**2)this.obstacles.push({x:tree.x,z:tree.z,w:.29,d:.29,heading:0})
      }
      for(const car of patch.cars)if(dist2(car,p)<152**2)(car.y< -2?basement:candidates).push(car)
      this.walkers.push(...patch.walks)
      this.obstacles.push(...patch.obstacles)
    }
    for(const c of candidates){
      const cs=Math.cos(c.heading),sn=Math.sin(c.heading)
      const collision=(o:Vec,r:number)=>{
        const x=o.x-c.x,z=o.z-c.z
        return Math.abs(x*cs+z*sn)<1+r&&Math.abs(z*cs-x*sn)<2.41+r
      }
      if(onPlaza(c.x,c.z)||this.world.onTrack(c.x,c.z,1.3))continue
      if(props.some(o=>dist2(o,c)<30 && collision(o,solids.has(o.kind)?1.9:o.kind==='bench'?.92:.29)))continue
      if(trunks.some(o=>dist2(o,c)<12&&collision(o,.24)))continue
      if(this.parked.some(o=>dist2(o,c)<25&&collision(o,1.47)))continue
      this.parked.push(c)
    }
    localWalks(this.walkers,p,this.parked,props,trunks)
    // У машин на нижнем ярусе свой ряд. На тротуаре над ними можно ходить.
    this.parked.push(...basement)
    this.mat.shade.update(p,trunks,props,this.world,this.patches.keys(),force)
    this.plates.update(p,plates)
    this.inst.end()
  }

  async prepare(p:Vec,range=185) {
    this.monuments.plan(p,605)
    await Promise.all([this.world.load(p,Math.max(620,range+345)),this.distant.prepare(p)])
    this.request(p,range,605)
    let stamp=performance.now()
    while(this.plan.length) {
      this.build(this.plan.pop()!)
      if(performance.now()-stamp>14) {
        await new Promise<void>(resolve=>setTimeout(resolve,0))
        stamp=performance.now()
      }
    }
    await this.monuments.ready()
    this.horizon.fill(3)
    this.refresh(p,true)
  }

  update(p:Vec,range=185,panorama=range+80) {
    this.world.update(p)
    if(this.dirty || dist2(this.focus,p)>24**2 || this.range!==range || this.horizonRange!==panorama)
      this.request(p,range,panorama)
    const moved=dist2(this.lastProps,p)
    const patch=this.plan.length?this.build(this.plan.pop()!):null
    if(patch){
      // Дальняя геометрия может подождать кадр до расстановки машин и
      // пересчёта теней. В радиусе столкновений обновляем всё сразу.
      if(moved>26**2||dist2(p,patch)<(CELL*.71+74)**2)this.refresh(p)
    }else{
      if(this.propsDirty||moved>22**2)this.refresh(p)
      this.horizon.fill()
      this.distant.fill()
    }
    const updateShadows=!!patch||this.shadowChanged
    this.shadowChanged=false
    return updateShadows
  }
}
