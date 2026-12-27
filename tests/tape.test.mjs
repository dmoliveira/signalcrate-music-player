import test from 'node:test'
import assert from 'node:assert/strict'
import { reels, needleAngle, vuLevel } from '../src/tape.ts'

test('the tape stays on the two spools and moves from supply to take-up', () => {
  for (let i=0;i<=500;i++) {
    const { left, right }=reels(i,500)
    assert.ok(Math.abs(left**2 + right**2 - (41**2+91**2))<1e-6)
    assert.ok(Math.abs(right - reels(500-i,500).left)<1e-10)
  }
  assert.equal(reels(-1,60).left,91)
  assert.equal(reels(64,60).left,41)
  assert.equal(reels(1,0).left,reels(1,0).right)
  assert.deepEqual(reels(NaN,Infinity),reels(0,0))
})

test('each reel has the same tape speed at the rim as its pack changes', () => {
  for (const time of [0,5,42,99]) {
    const a=reels(time,100),b=reels(time+.001,100)
    const speed=(r,x,y)=>((y-x+360)%360)*r/.001
    assert.ok(Math.abs(speed(a.left,a.supply,b.supply)-8700)<.2)
    assert.ok(Math.abs(speed(a.right,a.takeup,b.takeup)-8700)<.2)
  }
})

test('meter reference, stops, silence and smoothing are independent of refresh rate',()=>{
  const ref=new Float32Array(256).fill(10**(-14/20))
  const zero=new Float32Array(256)
  assert.equal(needleAngle(0),-52)
  assert.equal(needleAngle(2),52)
  assert.equal(vuLevel(zero,0,4),0)
  assert.ok(vuLevel(zero,1,.25)<.5)
  assert.ok(Math.abs(vuLevel(ref,0,8)-10**(-3/20))<1e-6)
  assert.ok(Math.abs(vuLevel(ref,0,.1)-vuLevel(ref,vuLevel(ref,0,.05),.05))<1e-9)
})
