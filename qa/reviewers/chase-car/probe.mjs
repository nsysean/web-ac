// Node re-probe post-merge: build all cars procedural (no GLB in Node => fallback path),
// count calipers/roundels/plates, check caliper parentage + steering travel.
import { register } from 'node:module';
register('data:text/javascript,export async function resolve(s,c,n){ if(s==="three") return {url:"file:///home/hatch/workspace/web-ac/vendor/three.module.js",shortCircuit:true}; return n(s,c); }');
const { buildCarMesh, syncCarMesh } = await import('../../../src/world/carMesh.js');
const { CARS } = await import('../../../src/data/cars.js').catch(()=>({CARS:null}));
let cars = CARS;
if (!cars) { const m = await import('../../../src/data/cars.js'); cars = m.default || m.cars || Object.values(m).find(Array.isArray); }
console.log('cars', cars?.length, cars?.map(c=>c.id+':'+c.class).join(' '));
for (const def of cars) {
  for (const opts of [{}, {number:7}]) {
    try {
      const mesh = buildCarMesh(def, def.colors?.[0], opts);
      const counts={}; const calParents=[];
      mesh.traverse(o=>{ if(o.name) counts[o.name]=(counts[o.name]||0)+1;
        if(o.name==='brakeCaliper') calParents.push(o.parent?.name||'(unnamed)'); });
      const paint = mesh.userData.materials?.paint;
      // steering travel: full lock sync
      syncCarMesh(mesh, {x:0,z:0,heading:0,speedKmh:0,steeringAngle:1,brake:1,wheelSpin:[60,60,60,60]}, 1/60);
      const sw = mesh.userData.steeringPivot?.rotation.z;
      console.log(def.id, def.class, 'num='+(opts.number??'-'),
        'calipers='+(counts.brakeCaliper||0), 'calParent='+[...new Set(calParents)].join(','),
        'roundels='+((counts.doorRoundel||0)+(counts.hoodRoundel||0)+(counts.noseRoundel||0)+(counts.sidepodRoundel||0)),
        'brandPlates='+((counts.brandPlate||0)+(counts.rearBrandPlate||0)+(counts.wingBrandPlate||0)),
        'paint='+(paint?`m${paint.metalness}/r${paint.roughness}/cc${paint.clearcoat}`:'?'),
        'steerWheelDeg='+(sw!=null?Math.round(Math.abs(sw)*180/Math.PI):'?'),
        'wheelRx='+mesh.userData.wheels?.[0]?.rotation.x.toFixed(2));
    } catch(e){ console.log(def.id,'ERR',String(e).slice(0,200)); }
  }
}
const parts = await import('../../../src/world/carMeshParts.js');
for (const hex of ['#c0c4cc','#8a8d93','#f2f2f2','#101216','#d40000','#0033a0'])
  console.log('paintFinish', hex, JSON.stringify(parts.paintFinish(new (await import('../../../vendor/three.module.js')).Color(hex))));
