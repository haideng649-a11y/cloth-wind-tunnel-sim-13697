import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
const require=createRequire(import.meta.url)
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
const base=JSON.parse(read('rubric/baseline_hashes.json')).calm_curtain_cotton
const ref=read('inputs/reference.csv').trim().split(/\r?\n/)
const header='step,time_s,material,wind_speed,wind_angle_deg,gravity,kinetic_energy,potential_energy,elastic_energy,total_energy,max_strain_pct,tip_x,tip_y,tip_disp_px'
const profiles=JSON.parse(read('inputs/wind.json')).profiles
const sha=s=>createHash('sha256').update(s).digest('hex')
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const max=a=>Math.max(...a)
export function verify(C,only){
 const results={}
 function check(id,target,test){
  if(only && only!==id)return
  try{
   const [pass,measured]=test()
   results[id]={pass:pass===true,target,measured}
  }catch(e){results[id]={pass:false,target,error:String(e)}}
 }
 function make(materialId='cotton',windProfile='calm',extra={}){
  const p=profiles.find(p=>p.id===windProfile)
  return new C({materialId,windProfile,windSpeed:p.wind_speed,windAngleDeg:p.wind_angle_deg,
   gravity:9.81,iterations:16,seed:13697,mountMode:'curtain',sphereEnabled:false,...extra})
 }
 let calm
 function settled(){
  if(!calm){calm=make();calm.stepMany(600)}
  return calm
 }
 check('Q01','273 positions and CSV tip <= 2.0 px',()=>{
  const s=settled(), a=s.particles, b=base.final_particles
  const row=ref[600].split(',')
  const peak=max(b.map((p,i)=>p.index===a[i].index?distance(a[i],p):Infinity))
  const tip=Math.hypot(a[272].x-row[11],a[272].y-row[12])
  return [ref.length===601&&ref[0]===header&&+row[0]===600&&a.length===273&&b.length===273&&peak<=2&&tip<=2,{peak,tip}]
 })
 check('Q02','end < start, rise <= min(0.6 J,0.01%), rolling rebound <= 0.06 J, block rise <= 1e-6 J',()=>{
  const e=settled().history.map(h=>h.total_energy)
  const start=e[0],end=e.at(-1),limit=Math.min(.6,start*.0001)
  const rise=max(e.slice(1).map((v,i)=>v-e[i]))
  const means=e.slice(49).map((_,i)=>e.slice(i,i+50).reduce((a,b)=>a+b,0)/50)
  let low=Infinity,rebound=0,blockRise=0
  means.forEach((v,i)=>{
   low=Math.min(low,v);rebound=Math.max(rebound,v-low)
   if(i&&i%50===0)blockRise=Math.max(blockRise,v-means[i-50])
  })
  return [e.length===600&&e.every(Number.isFinite)&&end<start&&rise<=limit&&rebound<=.06&&blockRise<=1e-6,{start,end,rise,limit,rebound,blockRise}]
 })
 const materials=['silk','cotton','canvas'],tips=[]
 check('Q03','all 16-iteration peaks <= 5%, finite, cotton calm 4 > 16',()=>{
  function peak(s){
   let worst=0
   for(let n=0;n<600;n++){
    s.stepOnce()
    const a=s.particles
    if(a.length!==273||s.lastMetrics.has_nan)throw Error('invalid grid or NaN')
    worst=Math.max(worst,s.lastMetrics.max_strain_pct)
    for(let i=0;i<273;i++){
     if(i%21)worst=Math.max(worst,100*Math.abs(distance(a[i],a[i-1])/18-1))
     if(i>=21)worst=Math.max(worst,100*Math.abs(distance(a[i],a[i-21])/18-1))
    }
   }
   return worst
  }
  const peaks={}
  for(const m of materials)for(const p of ['calm','tunnel_nominal','gusty_crosswind']){
   const s=make(m,p)
   peaks[m+'_'+p]=peak(s)
   if(p==='tunnel_nominal')tips.push(s.lastMetrics.tip_disp_px)
  }
  const four=peak(make('cotton','calm',{iterations:4}))
  return [max(Object.values(peaks))<=5&&Number.isFinite(four)&&four>peaks.cotton_calm,{peaks,four}]
 })
 check('Q04','600th step 10 m/s curtain silk > cotton > canvas (px)',()=>{
  if(tips.length!==3){
   tips.length=0
   for(const m of materials){const s=make(m,'tunnel_nominal');s.stepMany(600);tips.push(s.lastMetrics.tip_disp_px)}
  }
  return [tips.every(Number.isFinite)&&tips[0]>tips[1]&&tips[1]>tips[2]&&tips[2]>=0,Object.fromEntries(materials.map((m,i)=>[m,tips[i]]))]
 })
 check('Q05','rows === steps (0,1,37,600), exact header, 14 typed fields',()=>{
  const s=make(),counts={}
  let valid=true,prev=0
  for(const n of [0,1,37,600]){
   s.stepMany(n-prev);prev=n
   const [head,...rows]=s.exportCSV().replace(/\r?\n$/,'').split(/\r?\n/)
   counts[n]=rows.length
   valid &&= head===header&&rows.length===n&&rows.every((line,i)=>{
    const a=line.split(',')
    return a.length===14&&+a[0]===i+1&&a.every((x,j)=>j===2?x==='cotton':x.trim()!==''&&Number.isFinite(+x))
   })
  }
  return [valid,{counts,valid}]
 })
 check('Q06','reset + 600 steps identical hash & CSV SHA256, dt=1/120 s',()=>{
  const runs={}
  let ok=true
  for(const p of ['calm','gusty_crosswind']){
   const s=make('cotton',p)
   function run(){
    s.stepMany(600)
    ok &&= s.history.length===600&&s.history.every((h,i)=>h.step===i+1&&Math.abs(h.time_s-(i+1)/120)<=.00000051)
    return [s.getStateHash(),sha(s.exportCSV())]
   }
   const a=run();s.reset();ok &&= s.history.length===0
   const b=run();runs[p]=[a,b]
   ok &&= !!a[0]&&a[0]===b[0]&&a[1]===b[1]
  }
  return [ok,runs]
 })
 check('Q07','sphere/floor penetration <= 1e-8 px, active candidates < 273, floor reached',()=>{
  const s=make('cotton','calm',{sphereEnabled:true,sphereX:430,sphereY:265,sphereRadius:52})
  const f=make()
  for(const p of f.particles)if(p.pinned)f.togglePin(p.index)
  let sphere=0,floor=0,candidates=0,bottom=0,valid=true
  for(let i=0;i<240;i++){
   s.stepOnce();f.stepOnce()
   const k=s.lastMetrics.spatial_hash_candidates
   valid &&= Number.isInteger(k)&&k>=0&&k<273
   candidates=Math.max(candidates,k)
   for(const p of s.particles){
    sphere=Math.max(sphere,52-Math.hypot(p.x-430,p.y-265))
    floor=Math.max(floor,p.y-498)
   }
   for(const p of f.particles)bottom=Math.max(bottom,p.y)
  }
  floor=Math.max(floor,bottom-498)
  return [valid&&candidates>0&&sphere<=1e-8&&floor<=1e-8&&bottom>=497.99,{sphere,floor,candidates,bottom}]
 })
 return results
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const results=verify(require('../reference/js/physics.js').ClothSimulation)
 console.log(JSON.stringify(results,null,2))
 console.error('Gate | Result | Measured | Threshold')
 for(const [id,r] of Object.entries(results))
  console.error(id,'|',r.pass?'PASS':'FAIL','|',JSON.stringify(r.measured??r.error),'|',r.target)
 if(!Object.values(results).every(r=>r.pass))process.exitCode=1
}
