import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {verify} from './metrics.mjs'
const require=createRequire(import.meta.url)
const engine=require.resolve('../reference/js/physics.js')
const clean=verify(require(engine).ClothSimulation)
if(Object.values(clean).some(r=>!r.pass))throw Error('Clean control failed: '+JSON.stringify(clean))
// Blind mutation at public API boundaries. Each temporary module extends the
// original export without inspecting, serializing or rewriting its source.
const faults=[
 ['Q06','unseeded gust generator',`
 constructor(p){super(p);this.gust=p.windProfile==='gusty_crosswind'}
 stepMany(n){
  for(let i=0;i<n;i++){
   if(this.gust)this.setParams({windSpeed:13.5+3.2*(2*Math.random()-1)})
   this.stepOnce()
  }
 }`,m=>m.gusty_crosswind[0].every((v,i)=>v!==m.gusty_crosswind[1][i])],
 ['Q04','all materials use cotton coefficients',`
 constructor(p){super({...p,materialId:'cotton'})}`,m=>m.silk===m.cotton&&m.cotton===m.canvas],
 ['Q03','bottom corner skips constraint projection',`
 stepOnce(){
  const tip=this.particles[272],y=tip.y
  const result=super.stepOnce()
  // Unconstrained Euler gravity update on the omitted degree of freedom.
  this.v=(this.v??0)+981/120
  tip.y=y+this.v/120
  return result
 }`,m=>Object.values(m.peaks).some(v=>Number.isFinite(v)&&v>5)],
 ['Q05','omit last sample',`
 exportCSV(){return super.exportCSV().trimEnd().split(/\\r?\\n/).slice(0,-1).join('\\n')}`,m=>m.counts[600]===599],
 ['Q02','spurious energy gain in calm telemetry',`
 stepMany(n){
  super.stepMany(n)
  for(const h of this.history)if(h.wind_speed===0)h.total_energy+=h.step
 }`,m=>m.end>m.start],
 ['Q07','sphere projection disabled',`
 constructor(p){super({...p,sphereEnabled:false})}`,m=>m.sphere>0]
]
const dir=mkdtempSync(join(tmpdir(),'cloth-13697-'))
let kills=0
try{
 for(const [i,[id,name,body,witness]] of faults.entries()){
  const path=join(dir,'M'+(i+1)+'.cjs')
  writeFileSync(path,`const {ClothSimulation}=require(${JSON.stringify(engine)})
module.exports=class Mutant extends ClothSimulation {${body}}`)
  const r=verify(require(path),id)[id]
  const killed=!r.pass&&!r.error&&witness(r.measured)
  if(killed)kills++
  console.log('M'+(i+1),name,killed?'KILLED by':'NOT KILLED by',id,JSON.stringify(r.measured??r.error))
 }
}finally{rmSync(dir,{recursive:true,force:true})}
console.log(`${kills}/6 killed (${(100*kills/6).toFixed(1)}%)`)
if(kills!==6)process.exitCode=1
