import test from 'node:test'
import assert from 'node:assert/strict'
import { makeStation, bookmarks, canBookmark, stationList, nextStation, onlineAddress, website, listLimit, previewStationList,
  droppedLink, stationDraft, webGuides } from '../src/online.ts'
import { rainwave, rainwavePage, rainwaveOgg, watchRainwave } from '../src/rainwave.ts'
import { Tuner } from '../src/Tuner.ts'
import { exportProfile, importProfile } from '../src/backup.ts'
import { newProfile, restoreProfile } from '../src/model.ts'
import { describe } from '../src/files.ts'
import { jumpResults, playOnce } from '../src/jump.ts'
import { jacketSlot, spriteCenter } from '../src/jackets.ts'

const station = makeStation('radio', 'https://RADIO.example/live', 'Night')
const song = makeStation('audio', 'https://radio.example/song.webm')
const site = makeStation('site', 'https://ocremix.org/')
const signed = makeStation('radio', 'https://radio.example/live?access=secret')
test('remote links are explicit and cannot be confused with private launcher addresses', () => {
  for (const url of ['//radio.example/p', 'https://user:password@radio.example/track', 'http://example.org',
    'data:audio/mpeg,123', 'blob:https://app', 'file:///local.mp3', 'http://127.0.0.1:4187/local/secret',
    'smb://other/music.mp3', 'javascript:alert(1)', 'https://host\n/path', 'https://one\\@other/', 'https://' + 'a'.repeat(4096)]) {
    assert.equal(onlineAddress(url), undefined, url)
  }
  assert.equal(onlineAddress('http://127.0.0.1:1234/test').origin,'http://127.0.0.1:1234')
  assert.deepEqual(station, { kind:'radio',url:'https://radio.example/live', name:'Night' })
  assert.equal(makeStation('unknown', site.url), undefined)
  assert.equal(website(new URL(site.url)), true)
  assert.equal(website(new URL('https://example.org/track.mp3')), false)
  assert.equal(website(new URL('https://rainwave.cc/ocremix/')), true)
  assert.equal(website(new URL('https://notyoutube.com/music')), false)
  assert.equal(canBookmark(signed), false)
  assert.equal(canBookmark(makeStation('audio',song.url+'#key')), false)
})
test('dropped addresses and site shortcuts stay editable, with no traffic', t => {
  const request = t.mock.method(globalThis,'fetch',() => assert.fail('unexpected request'))
  assert.equal(droppedLink('# selected\r\nhttps://radio.example/live\r\nhttps://ignored.example/').url,station.url)
  assert.equal(droppedLink('https://radio.example/song.webm?access=once').kind,'audio')
  assert.equal(droppedLink('file:///file.mp3'),undefined)
  for (const guide of webGuides) assert.equal(makeStation('site', guide.url).kind, 'site')
  assert.equal(droppedLink('https://ocremix.org/').kind, 'site')
  assert.equal(stationDraft(station.url,station.url.length).preview.stations[0].url,station.url)
  assert.match(stationDraft(station.url,listLimit+1).problem,/256 KiB/)
  assert.match(stationDraft('#EXT-X-STREAM-INF:one\nhttps://media.example/live',150).problem,/HLS/)
  assert.equal(request.mock.callCount(),0)
})
test('OC ReMix page, relay, and playlist entries resolve to one public station without a lookup', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected request'))
  for (const url of [rainwavePage, rainwavePage.slice(0, -1), rainwave.url]) {
    assert.deepEqual(droppedLink(url), rainwave)
    assert.deepEqual(makeStation('radio', url), rainwave)
    assert.equal(makeStation('site', url).url, url)
  }
  assert.deepEqual(stationList(rainwavePage + '\n' + rainwave.url).stations, [rainwave])
  assert.deepEqual(bookmarks([rainwave, makeStation('radio', rainwavePage)]), [rainwave])
  assert.equal(droppedLink(rainwavePage + '?private=once').kind, 'site')
  assert.equal(droppedLink('https://rainwave.cc/game/').kind, 'site')
  assert.equal(droppedLink('https://other.example/ocremix/').url, 'https://other.example/ocremix/')
  assert.equal(fetch.mock.callCount(), 0)
})
test('station bookmarks are unique, private to this browser and absent from portable backups', () => {
  const profile = newProfile('Radio')
  const input = [station, signed, null, {}, { url: 23, kind:'site', name:'x' }, station, site]
  assert.deepEqual(bookmarks(input), [station, site])
  const p = restoreProfile({ ...profile, stations: input, remainingTime:true, illustrated:false, roomMode:'Tape', visual:'Tape' })
  assert.deepEqual(p.stations, [station, site])
  const json = exportProfile(p)
  assert.doesNotMatch(json, /radio\.example|ocremix\.org|secret/)
  const copy = importProfile(json)
  assert.deepEqual(copy.stations, [])
  assert.deepEqual([copy.illustrated, copy.remainingTime,copy.roomMode,copy.visual],[false,true,'Tape','Tape'])
  const legacy = JSON.parse(json)
  delete legacy.settings.illustrated
  delete legacy.settings.remainingTime
  legacy.settings.stations = input
  const old = importProfile(JSON.stringify(legacy))
  assert.deepEqual([old.illustrated, old.remainingTime, old.stations],[true,false,[]])
})
test('local M3U and PLS previews keep station names and skip unsafe, duplicate and nested links', () => {
  const result=stationList('\uFEFF#EXTM3U\r\n#EXTINF:-1,Radio, 雪\nhttps://radio.example/live\nother.wav\nhttps://radio.example/live\nfile://foo\nhttps://other.example/a.m3u\nhttps://ocremix.org/')
  assert.deepEqual(result.stations,[{...station,name:'Radio, 雪'},site])
  assert.equal(result.skipped,4)
  const pls=stationList('[playlist]\nFile1=https://radio.example/live\nFile2=/skip\nTitle1=Night\nNumberOfEntries=2')
  assert.deepEqual(pls,{stations:[station],skipped:1})
  assert.throws(()=>stationList('#EXTM3U\n#EXT-X-TARGETDURATION:5\nhttps://example.org/seg1.ts'),/HLS/)
  assert.throws(()=>stationList('x'.repeat(listLimit+1)), /256 KiB/)
  assert.throws(()=>stationList('not a link'), /No usable/)
})
test('preview reads one private, uncached text response and preserves the broadcast type', async t => {
  const target = 'https://radio.example/list.m3u?access=once'
  const signal = new AbortController().signal
  const playlist = '#EXTM3U\n#EXTINF:183,Sea 雪\nhttps://radio.example/song.webm\n#EXTINF:-1,Night\nhttps://radio.example/live'
  const bytes = new TextEncoder().encode(playlist)
  const request = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.href, target)
    assert.deepEqual(init, {mode:'cors',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal})
    const chunks = new ReadableStream({
      start(controller) {
        const split = bytes.indexOf(0xe9) + 1
        controller.enqueue(bytes.slice(0,split))
        controller.enqueue(bytes.slice(split))
        controller.close()
      }
    })
    return new Response(chunks, {headers:{'Content-Type':'audio/x-mpegurl; charset=utf-8'}})
  })
  const result = await previewStationList(target,signal)
  assert.deepEqual(result.stations,[{...song,name:'Sea 雪'},station])
  assert.equal(request.mock.callCount(),1)
  assert.equal(stationList('[playlist]\nFile1='+song.url+'\nLength1=82').stations[0].kind,'audio')
})
test('a remote list never follows a redirect or reads a media body, HTML or an oversized response', async t => {
  const signal = new AbortController().signal
  const url = 'https://radio.example/list.pls'
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('', {status: 302}))
  for (const value of ['http://radio.example/list.m3u',station.url,'https://host/f.mp3?f=1.pls','https://host/live.m3u8']) {
    await assert.rejects(previewStationList(value, signal), /HTTPS link/)
  }
  assert.equal(request.mock.callCount(),0)
  await assert.rejects(previewStationList(url, signal), /Could not open/)
  for (const type of ['audio/mpeg','text/html','image/png']) {
    request.mock.mockImplementation(async () => new Response(station.url,{headers:{'Content-Type':type}}))
    await assert.rejects(previewStationList(url,signal), /text station/)
  }
  request.mock.mockImplementation(async () => new Response(station.url,{headers:{'Content-Length':String(listLimit+1)}}))
  await assert.rejects(previewStationList(url,signal), /256 KiB/)
  request.mock.mockImplementation(async () => new Response('é'.repeat(listLimit/2 + 1)))
  await assert.rejects(previewStationList(url,signal), /256 KiB/)
})
test('next and previous cycle playable saved stations only', () => {
  const list=[station,site,song]
  assert.equal(nextStation([site], station, 1), undefined)
  assert.equal(nextStation([station,site], station, 1), undefined)
  assert.equal(nextStation(list, song, 1), station)
  assert.equal(nextStation(list, station, -1), song)
  assert.equal(nextStation(list, signed, -1), song)
})
test('jump finds cross-folder fuzzy matches and preserves custom queue context and priority', () => {
  const tracks=['Folder A/Brisa Azul.mp3','Folder B/Brisa Azul.mp3','Folder C/Sea.mp3','Drive/Last.mp3'].map(x=>describe('Music/'+x,'Music'))
  const index=new Map(tracks.map(t=>[t.id,t]))
  const [a,b,c,d]=tracks.map(t=>t.id)
  const p={ ...newProfile('A'),current:c,position:14,history:[a,b],requests:[b,d],remaining:[a],
    playingMix:'Drive',playingList:'library',playingMatches:[c,a],tracks}
  assert.equal(jumpResults('brsia azul',index,new Set([b,c]),p)[0].id,b)
  assert.equal(jumpResults('',index,new Set(),p)[0].id,b)
  const played=playOnce(p,b)
  assert.deepEqual(played,{...p,current:b,history:[a,b,c],requests:[d],position:0})
  assert.equal(playOnce(p,c),p)
  assert.deepEqual(playOnce(p,a).remaining,[])
})
test('jacket slots are stable and stay safely inside their sprite cell', () => {
  const slots=new Set(Array.from({length:500},(_,i)=>jacketSlot('Folder/Track '+i+'.mp3')))
  assert.equal(slots.size,16)
  for (let i=0;i<4;i++) {
    const crop=parseFloat(spriteCenter(i))/100 * (4*1.06-1)
    assert.ok(crop>i*1.06 && crop+1 < (i+1)*1.06)
  }
})

function harness(t) {
  const instances=[]
  const previous=globalThis.Audio
  globalThis.Audio=class {
    constructor(){instances.push(this)}
    currentTime=0; duration=150; buffered={length:0}; paused=true; src=''
    play(){this.paused=false;return Promise.resolve()}
    pause(){this.paused=true}
    load(){}
    removeAttribute(){this.src=''}
  }
  let connected=0
  const player={context:{resume:async()=>{}},connectOnline(){connected++;return ()=>connected--}}
  const history=[]
  const tuner=new Tuner(status=>history.push(status))
  const settings={volume:.4,muted:false,rate:1.5}
  t.after(()=>{tuner.close();globalThis.Audio=previous})
  return {tuner,instances,settings,history,connected:()=>connected,tune:item=>tuner.tune(player,settings,item)}
}
test('one native fallback after a media error, then a visible error without silent looping', t => {
  const h=harness(t)
  h.tune(station)
  assert.equal(h.connected(),1)
  const first=h.instances[0]
  assert.equal(first.crossOrigin,'anonymous')
  first.onerror()
  assert.equal(h.instances.length,2)
  const native=h.instances[1]
  assert.equal(first.src,'')
  assert.equal(h.connected(),0)
  assert.equal(native.crossOrigin,undefined)
  assert.equal(native.playbackRate,1)
  assert.equal(native.volume,.4)
  h.tuner.apply({...h.settings,muted:true})
  assert.equal(native.muted,true)
  first.onended()
  assert.equal(h.tuner.current.status,'connecting')
  native.onerror()
  assert.equal(h.tuner.current.status,'error')
  assert.equal(h.instances.length,2)
  assert.equal(native.src,'')
})
test('pause disconnects live streams, late events never revive a superseded or closed source',t=>{
  const h=harness(t)
  h.tune(site)
  assert.equal(h.instances.length,0)
  h.tune(station)
  const live=h.instances[0]
  live.onplaying()
  live.onloadedmetadata()
  h.tuner.seek(32)
  assert.equal(live.currentTime,0)
  h.tuner.toggle()
  assert.equal(live.src,'')
  assert.equal(h.tuner.current.status,'paused')
  h.tuner.toggle()
  const next=h.instances[1]
  next.onplaying()
  live.onerror()
  live.onpause()
  assert.equal(h.tuner.current.status,'playing')
  h.tuner.close()
  next.onerror()
  assert.equal(next.src,'')
  assert.equal(h.tuner.current,undefined)
  assert.equal(h.connected(),0)
  assert.equal(h.instances.length,2)
})
test('cold starts, stalled broadcasts and paused files have bounded, independent waits', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h=harness(t)
  h.tune(station)
  t.mock.timers.tick(18001)
  assert.equal(h.tuner.current.status,'error')
  assert.equal(h.instances[0].src,'')
  h.tuner.retry()
  const live = h.instances[1]
  live.onplaying()
  live.onwaiting()
  t.mock.timers.tick(12000)
  live.onwaiting()
  t.mock.timers.tick(6001)
  assert.equal(h.tuner.current.status,'error')
  assert.equal(live.src,'')
  assert.equal(h.connected(),0)
  h.tune(song)
  const file = h.instances[2]
  file.onplaying()
  file.onwaiting()
  h.tuner.pause()
  t.mock.timers.tick(19000)
  assert.equal(h.tuner.current.status,'paused')
  h.tuner.toggle()
  file.onplaying()
  t.mock.timers.tick(19000)
  assert.equal(h.tuner.current.status,'playing')
})
test('finite online tracks support seeking, rate, resume, retry and end without local auto-advance',t=>{
  const h=harness(t)
  h.tune(song)
  const first=h.instances[0]
  first.onloadedmetadata()
  first.onplaying()
  assert.equal(first.playbackRate,1.5)
  h.tuner.seek(23)
  h.tuner.pause()
  assert.equal(first.currentTime,23)
  h.tuner.toggle()
  assert.equal(h.instances.length,1)
  first.onplaying()
  first.onerror()
  assert.equal(h.tuner.current.status,'error')
  h.tuner.retry()
  const next=h.instances[1]
  next.onloadedmetadata()
  assert.equal(next.currentTime,23)
  next.onplaying()
  next.onended()
  assert.equal(h.tuner.current.position,0)
  assert.equal(h.tuner.current.status,'paused')
  assert.equal(next.src,'')
})

test('OC ReMix plays the official relay and follows only the current programme until pause', async t => {
  const h = harness(t)
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    return Response.json({
      all_stations_info: { 2: { title: 'Live title', artists: 'Artist', album: 'Album' } },
      sched_current: { sid: 2, end: 160, songs: [{ title: 'Other candidate' }] }, api_info: { time: 100 }
    })
  })
  h.tune(rainwave)
  const live = h.instances[0]
  assert.equal(live.src, rainwave.url)
  assert.equal(live.crossOrigin, undefined)
  assert.equal(calls.length, 0)
  assert.equal(live.playbackRate, 1)
  live.onplaying()
  live.onplaying()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://rainwave.cc/api4/info?sid=2')
  assert.equal(calls[0].options.credentials, 'omit')
  assert.equal(h.tuner.current.track.title, 'Live title')
  assert.equal(h.tuner.current.track.artist, 'Artist')
  assert.equal(h.tuner.current.item.name, rainwave.name)
  h.tuner.pause()
  assert.equal(live.src, '')
  assert.equal(calls[0].options.signal.aborted, true)
  h.tuner.toggle()
  assert.equal(h.instances[1].src, rainwave.url)
  assert.equal(h.tuner.current.track.title, rainwave.name)
  h.instances[1].onplaying()
  h.tune(station)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls[1].options.signal.aborted, true)
  assert.equal(h.tuner.current.track.title, station.name)
})

test('OC ReMix tries Ogg once in a compatible browser and retries the MP3 on demand', t => {
  const h = harness(t)
  h.tune(rainwave)
  h.instances[0].canPlayType = () => 'probably'
  h.instances[0].onerror()
  assert.equal(h.instances[0].src, '')
  assert.equal(h.instances[1].src, rainwaveOgg)
  h.instances[1].onerror()
  assert.equal(h.tuner.current.status, 'error')
  assert.equal(h.instances.length, 2)
  h.tuner.retry()
  assert.equal(h.instances[2].src, rainwave.url)
})

test('Rainwave metadata failures retry on a timer and cancellation stops future polls', async t => {
  const timers = t.mock.timers
  timers.enable({ apis: ['setTimeout'] })
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  const titles = []
  const stop = watchRainwave(item => titles.push(item.title))
  await new Promise(resolve => setImmediate(resolve))
  timers.tick(60000)
  await new Promise(resolve => setImmediate(resolve))
  stop()
  timers.tick(180000)
  assert.equal(fetch.mock.callCount(), 2)
  assert.deepEqual(titles, [])
})
