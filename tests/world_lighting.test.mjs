import test from 'node:test'
import assert from 'node:assert/strict'
import {opaqueFoot} from '../ui/world-sprites.mjs'
import {roadSurface} from '../ui/world-roads.mjs'

test('Spriteanker ignoriert Schatten und einzelne Pixel unter dem Kiel',()=>{
  const rgba=new Uint8ClampedArray(400)
  const pixel=(x,y,a)=>{rgba[4*(10*y+x)+3]=a}
  for(let x=0;x<10;x++) pixel(x,9,65)
  pixel(3,8,255)
  pixel(4,7,160)
  pixel(5,7,255)
  assert.equal(opaqueFoot(rgba,10,10),.8)
  pixel(4,9,255)
  pixel(5,9,255)
  assert.equal(opaqueFoot(rgba,10,10),null)
})

test('Straße steigt stetig vom Wasser zum unveränderten Hochufer',()=>{
  assert.ok(roadSurface(0)>0)
  for(let i=1;i<=200;i++){
    const step=roadSurface(i/1000)-roadSurface((i-1)/1000)
    assert.ok(step>=0 && step<.00101)
  }
  assert.equal(roadSurface(.2),.2)
})
