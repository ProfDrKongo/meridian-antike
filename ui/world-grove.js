// Stylized Nature MegaKit by Quaternius (CC0), see assets/images/Stilisierte Natur.
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'

const base = '/assets/images/Stilisierte%20Natur/glTF/'
const names = ['CommonTree_5','CommonTree_3','Pine_5','Bush_Common_Flowers',
  'Rock_Medium_2','Fern_1','Flower_3_Group','Grass_Common_Short']

// Keep one copy of the geometry and texture data across turns.
export async function loadGrove(T) {
  const loader = new GLTFLoader()
  const textures = new Map()
  // The models share bark and leaf textures. Decode each diffuse map only once.
  loader.register(parser=>({
    name:'MeridianNature',
    beforeRoot(){
      for(const mat of parser.json.materials) delete mat.normalTexture
    },
    loadTexture(index){
      const source=parser.json.textures[index].source
      const uri=parser.json.images[source].uri
      if(!textures.has(uri)) textures.set(uri,parser.loadTextureImage(index,source,parser.textureLoader))
      return textures.get(uri)
    }
  }))
  const library = new Map()
  await Promise.all(names.map(async name=>{
    try {
      const {scene} = await loader.loadAsync(base+name+'.gltf')
      const box = new T.Box3().setFromObject(scene)
      const parts = []
      scene.traverse(node=>{
        if (!node.isMesh) return
        const src = node.material
        const foliage = /Leaves|Grass/.test(src.name)
        const material = new T.MeshLambertMaterial({
          map:src.map, side:src.side, alphaTest:src.alphaTest,
          vertexColors:!!node.geometry.attributes.color
        })
        if (foliage) {
          material.alphaTest=.09
          material.emissiveMap=material.map
          material.emissive.setRGB(.25,.28,.14)
          const breeze = material.userData.breeze = {value:0}
          const snow = material.userData.snow = {value:0}
          material.onBeforeCompile=shader=>{
            shader.uniforms.uSnow=snow
            shader.uniforms.uBreeze=breeze
            shader.vertexShader='uniform float uBreeze;\n'+shader.vertexShader.replace(
              '#include <begin_vertex>', `
              #include <begin_vertex>
              vec2 root=instanceMatrix[3].xz;
              float phase=dot(root,vec2(1.13,.53))+uBreeze*1.75;
              transformed.x+=max(0.,position.y)*(.013*sin(phase)+.006*sin(2.7*phase+position.z));
              `)
            shader.fragmentShader='uniform float uSnow;\n'+shader.fragmentShader.replace(
              '#include <color_fragment>', `
              #include <color_fragment>
              diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.69,.82,.94),uSnow);
              `)
          }
        }
        parts.push({geometry:node.geometry,material,foliage,local:node.matrixWorld.clone()})
      })
      library.set(name,{parts,size:box.max.y})
    } catch (error) {
      console.warn('Naturmodell fehlt:',name,error)
    }
  }))
  return library
}

export function grove(T,library,group) {
  const batches=new Map()
  const transform=new T.Object3D()
  function plant(name,x,y,z,size,angle,memory,tone=0xffffff,detail=0) {
    const model=library?.get(name)
    if (!model) return false
    transform.position.set(x,y-.025*size,z)
    transform.rotation.y=angle
    transform.scale.setScalar(size/model.size)
    transform.updateMatrix()
    for(const part of model.parts) {
      if(!batches.has(part)) batches.set(part,[])
      const tint=new T.Color(part.foliage ? tone : 0xffffff)
      if(part.foliage) tint.multiplyScalar(name==='Pine_5'?2.15:1.55)
      if(memory) tint.multiplyScalar(.36)
      batches.get(part).push({matrix:transform.matrix.clone().multiply(part.local),tint,detail})
    }
    return true
  }
  function finish() {
    const trees=[]
    for(const [part,items] of batches){
      const mesh=new T.InstancedMesh(part.geometry,part.material,items.length)
      mesh.userData.grove=true
      mesh.frustumCulled=false
      mesh.receiveShadow=true
      mesh.castShadow=items[0].detail===0
      group.add(mesh)
      trees.push({mesh,items,part})
    }
    const clip=new T.Matrix4(), pos=new T.Vector3()
    const previous=new T.Matrix4()
    let lastSeason
    const autumn=new T.Color(3.8,.61,.27), color=new T.Color()
    return (camera,zoom,season,time)=>{
      for(const {part} of trees) if(part.foliage) part.material.userData.breeze.value=time
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      if(previous.equals(clip) && lastSeason===season) return
      previous.copy(clip)
      lastSeason=season
      for(const {mesh,items,part} of trees){
        if(part.foliage) part.material.userData.snow.value=season==='winter' ? .48 : 0
        mesh.count=0
        for(const {matrix,tint,detail} of items){
          if (zoom<detail) continue
          pos.setFromMatrixPosition(matrix).applyMatrix4(clip)
          if (Math.abs(pos.x)>1+.09*zoom || Math.abs(pos.y)>1+.17*zoom) continue
          mesh.setMatrixAt(mesh.count,matrix)
          color.copy(tint)
          if(part.foliage && season==='autumn') color.multiply(autumn)
          if(part.foliage && season==='spring') color.multiplyScalar(1.24)
          mesh.setColorAt(mesh.count++,color)
        }
        mesh.visible=mesh.count>0
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
    }
  }
  return {plant,finish}
}
