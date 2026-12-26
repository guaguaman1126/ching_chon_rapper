// Node-only smoke tests, no browser or audio playback required.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict'), path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const elements=new Map();
const element=id=>{
  if(!elements.has(id)) elements.set(id,{value:id==='bpm'?'70.5':id==='offset'?'0.235':'0.5',children:[],classList:{toggle(){}},getContext(){return {setTransform(){},clearRect(){},fillText(){}}},clientWidth:320,clientHeight:200});
  return elements.get(id);
};
const sandbox={document:{getElementById:element},window:{devicePixelRatio:1,addEventListener(){}},console,assert};
vm.createContext(sandbox);
vm.runInContext(js,sandbox); // parses all JS and runs initial rendering
vm.runInContext(`
const sample=grid(70.5,.235);
assert.equal(sample.offsetStart,.235);
assert.equal(config().introBeats,16);
assert.equal(config().loopBeats,8);
assert.equal(config().introBars,4);
assert.equal(config().loopBars,2);
assert.ok(Math.abs(sample.loopStart-(.235+16*60/70.5))<1e-9);
assert.ok(Math.abs(sample.loopEnd-sample.loopStart-8*60/70.5)<1e-9);
assert.equal(valid(grid(0,0)),false);
assert.equal(valid(grid(70.5,-1)),false);
buffer={duration:181.3246};
assert.ok(canPlay(sample));
buffer={duration:20};
assert.equal(canPlay(sample),false);
const testSession={g:sample,start:sample.loopEnd-2*sample.beat,when:100};
ctx={currentTime:100};
assert.ok(Math.abs(playhead(testSession)-testSession.start)<1e-9);
ctx.currentTime=100+2*sample.beat+.25;
assert.ok(Math.abs(playhead(testSession)-(sample.loopStart+.25))<1e-9);
ctx.currentTime+=8*sample.beat;
assert.ok(Math.abs(playhead(testSession)-(sample.loopStart+.25))<1e-9);
`,sandbox);
console.log('PASS: HTML JS syntax, initial render, 16+8 beat boundaries, validation, seam wrap and repeated loop math.');
