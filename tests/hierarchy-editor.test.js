'use strict';
// Zero-dependency DOM-contract smoke test. This tests actual editor.js startup,
// SVG output and event handlers, not browser layout, hit-testing, or popups.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const M=require('../public/js/model');
const AL=require('../public/js/layout-engine');
const H=require('../public/js/hierarchy');
const fixture=require('../public/js/hierarchy-samples');

function boot(sample='gh-nested'){
  const elements=new Map(), handlers=new Map(), windowHandlers=new Map();
  const store=new Map();
  const el=selector=>{
    if(elements.has(selector))return elements.get(selector);
    const out={innerHTML:'',textContent:'',value:selector==='#opt-mode'?'fast':'',checked:selector==='#opt-uml'||selector==='#opt-lanes',hidden:false,dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},
      addEventListener(event,cb){handlers.set(selector+':'+event,cb);},focus(){doc.activeElement=out;},getBoundingClientRect(){return {left:0,top:0,width:1100,height:780};},setAttribute(k,v){out[k]=v;},querySelectorAll(){return [];},contains(){return false;},tagName:selector==='#canvas'?'svg':'DIV',setPointerCapture(){}};
    elements.set(selector,out);return out;
  };
  const doc={querySelector:el,querySelectorAll(){return [];},getElementById:id=>el('#'+id),addEventListener(){},activeElement:null,elementFromPoint(){return null;}};
  const samples={list:fixture.slice(),get(name){return JSON.parse(JSON.stringify(this.list.find(x=>x.name===name)||fixture[0]));}};
  const st={safeName:x=>x,lastName:()=>null,save:async(name,data)=>{store.set(name,JSON.parse(JSON.stringify(data)));return {name,where:['test']};},load:async name=>{if(!store.has(name))throw Error('missing');return store.get(name);}};
  const ctx={document:doc,ActivityLayout:AL,ActivityModel:M,ActivitySamples:samples,ActivityStorage:st,ActivityHierarchy:H,ActivityHierarchySamples:[],location:{search:'?sample='+sample,href:'http://localhost/?sample='+sample},URLSearchParams,URL,console,performance,requestAnimationFrame:cb=>cb(),setTimeout:()=>0,clearTimeout(){},addEventListener:(type,cb)=>{const old=windowHandlers.get(type);windowHandlers.set(type,e=>{if(old)old(e);cb(e);});},localStorage:{setItem(){},getItem(){return null;}}};
  ctx.window=ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/js/editor.js'),'utf8'),ctx,{filename:'editor.js'});
  return {editor:ctx.__editor,el,handlers,windowHandlers,doc,store};
}

test('actual editor starts with hierarchical sample and emits recursive SVG after depth hotkey',()=>{
  const {editor,el,windowHandlers}=boot();
  const svg=el('#canvas');
  assert.match(svg.innerHTML,/hierarchy-collapsed/);
  assert.doesNotMatch(svg.innerHTML,/data-id="authorize"/);
  svg.focus();
  const orig=JSON.stringify(editor.state.root);
  windowHandlers.get('keydown')({key:'3',preventDefault(){}});
  assert.match(svg.innerHTML,/hierarchy-compact/);
  assert.match(svg.innerHTML,/data-id="authorize"/);
  assert.equal((svg.innerHTML.match(/class="activity-level"/g)||[]).length,3);
  assert.equal(JSON.stringify(editor.state.root),orig);
  assert.equal(editor.state.hierarchyView.depth,3);
});
test('actual Ctrl shortcuts and wheel affect only viewport; panning leaves document unchanged',()=>{
  const {editor,el,handlers,windowHandlers}=boot();const svg=el('#canvas');svg.focus();
  const before=JSON.stringify(editor.state.root), k=editor.state.view.k;
  windowHandlers.get('keydown')({key:'=',ctrlKey:true,preventDefault(){}});
  assert.ok(editor.state.view.k>k);
  handlers.get('#canvas:wheel')({clientX:300,clientY:200,deltaY:-100,preventDefault(){}});
  assert.ok(editor.state.view.k>k*1.15);
  const x=editor.state.view.x;
  handlers.get('#canvas:pointerdown')({button:0,clientX:20,clientY:20,pointerId:1});
  handlers.get('#canvas:pointermove')({clientX:70,clientY:20});
  handlers.get('#canvas:pointerup')({});
  assert.equal(editor.state.view.x,x+50);
  assert.equal(JSON.stringify(editor.state.root),before);
});
test('actual editor saves and reloads hierarchy modes and viewport',async()=>{
  const {editor,el,store}=boot('gh-object-flow');
  editor.changeDepth(2);
  assert.match(el('#canvas').innerHTML,/data-flow-kind="object"/);
  await editor.save();
  const saved=store.get('gh-object-flow');
  assert.ok(saved.meta.hierarchy.activities.sub);
  assert.equal(saved.meta.hierarchyView.depth,2);
  assert.ok(saved.meta.hierarchyView.viewport.k>0);
  editor.loadInput(saved,'gh-object-flow',true);
  assert.match(el('#canvas').innerHTML,/hierarchy-compact/);
  assert.equal(editor.state.view.k,saved.meta.hierarchyView.viewport.k);
});
test('context menu commands render normal/fade/hide/collapse/compact and restore modes',()=>{
  const {editor,el,handlers}=boot('gh-sequential'),svg=el('#canvas'),menu=el('#hierarchy-menu');
  const before=JSON.stringify(editor.state.root);
  for(const [initial,cmd,caption,expected] of [
    ['collapsed','normal','Expand Subactivity','normal'],
    ['normal','faded','Fade Subactivity','faded'],
    ['faded','normal','Show Subactivity Normally','normal'],
    ['normal','hidden','Hide Subactivity Contents','hidden'],
    ['hidden','collapsed','Collapse Subactivity','collapsed'],
    ['collapsed','compact','Expand Compactly','compact']]){
    const group={dataset:{mode:initial,hierarchyPath:'["sub"]'}};
    svg.querySelectorAll=()=>[{parentElement:group,getBoundingClientRect:()=>({left:100,right:300,top:100,bottom:260})}];
    handlers.get('#canvas:contextmenu')({clientX:200,clientY:100,preventDefault(){}});
    assert.equal(menu.hidden,false);assert.match(menu.innerHTML,new RegExp(caption));
    handlers.get('#hierarchy-menu:click')({target:{closest:()=>({dataset:{command:cmd}})}});
    assert.equal(menu.hidden,true);
    assert.match(svg.innerHTML,new RegExp('hierarchy-'+expected));
  }
  assert.equal(JSON.stringify(editor.state.root),before);
});
