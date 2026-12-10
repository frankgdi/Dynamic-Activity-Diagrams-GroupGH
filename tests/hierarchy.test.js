'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const H=require('../public/js/hierarchy');
const M=require('../public/js/model');
const fixtures=require('../public/js/hierarchy-samples');
const load=name=>H.prepare(fixtures.find(f=>f.name===name)).doc;
const mode=(v,path,m)=>{v.modes[JSON.stringify(path)]=m;};
const plain=x=>JSON.parse(JSON.stringify(x));

test('all six GH acceptance diagrams load and retain every original edge and definition',()=>{
  for(const f of fixtures) {
    const r=H.prepare(f).doc;
    assert.equal(r.edges.length,f.edges.length);
    for(const [id,g] of Object.entries(f.meta.hierarchy.activities)) {
      const actual=H.library(r)[id];
      assert.deepEqual(actual.nodes.map(n=>n.id),g.nodes.map(n=>n.id));
      assert.deepEqual(actual.edges.map(e=>[e.id,e.from,e.to]),g.edges.map(e=>[e.id,e.from,e.to]));
    }
    for(const e of r.edges) {
      const orig=f.edges.find(x=>x.id===e.id);
      assert.deepEqual(e.sourceEndpoint,orig.sourceEndpoint);
      assert.deepEqual(e.targetEndpoint,orig.targetEndpoint);
      assert.equal(H.edgeKind(e),orig.flowKind);
    }
  }
});
test('normal/faded/hidden use identical geometry; collapse has actual action size; compact smaller',()=>{
  const r=load('gh-sequential'),v=H.newView(),node=M.nodeById(r,'sub'),before=JSON.stringify(r);
  const entries={};
  for(const m of H.MODES){mode(v,['sub'],m);entries[m]=H.scene(r,v).children.get('sub');}
  for(const m of ['faded','hidden']) assert.deepEqual(entries[m].box,entries.normal.box);
  assert.equal(entries.collapsed.box.width,node.width);
  assert.equal(entries.collapsed.box.height,node.height);
  assert.equal(entries.hidden.child,null);
  assert.equal(entries.collapsed.child,null);
  assert.ok(entries.faded.child);
  assert.ok(entries.compact.box.width<entries.normal.box.width);
  assert.ok(entries.compact.transform.k<entries.normal.transform.k);
  assert.equal(JSON.stringify(r),before);
});
test('depth hotkeys reveal three levels while preserving viewport and underlying graph',()=>{
  const r=load('gh-nested'),v=H.newView({viewport:{x:11,y:23,k:5}}),before=JSON.stringify(r);
  H.setDepth(r,v,[],1);assert.equal(H.scene(r,v).children.get('sub').child,null);
  H.setDepth(r,v,[],2);assert.equal(H.scene(r,v).children.get('sub').child.children.get('payment').child,null);
  H.setDepth(r,v,[],3);const tree=H.scene(r,v).children.get('sub');
  const nested=tree.child.children.get('payment');
  assert.ok(nested.child.graph.nodes.some(n=>n.id==='authorize'));
  assert.ok(tree.transform.k*nested.transform.k<tree.transform.k);
  assert.deepEqual(v.viewport,{x:11,y:23,k:5});
  assert.equal(JSON.stringify(r),before);
});
test('manual nested choices survive parent collapse and expansion',()=>{
  const r=load('gh-nested'),v=H.newView();
  mode(v,['sub'],'normal');mode(v,['sub','payment'],'faded');
  mode(v,['sub'],'collapsed');assert.equal(H.scene(r,v).children.get('sub').child,null);
  mode(v,['sub'],'normal');assert.equal(H.scene(r,v).children.get('sub').child.children.get('payment').mode,'faded');
});
test('boundary flows keep separate IDs, types and exact inner endpoints in all modes',()=>{
  const r=load('gh-multiple-boundary'),v=H.newView(),original=plain(r.edges);
  for(const m of H.MODES) {
    mode(v,['sub'],m);
    const sc=H.scene(r,v),entry=sc.children.get('sub');
    assert.equal(sc.projected.edges.length,6);
    assert.equal(sc.projected.edges.filter(e=>H.edgeKind(e)==='object').length,2);
    for(const e of sc.projected.edges){
      const pts=M.edgePoints(sc.projected,e);
      assert.ok(pts.length>=2);assert.ok(pts.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
    }
    const continuations=H.continuations(sc,entry);
    assert.equal(continuations.length,entry.child?6:0);
    for(const l of continuations){assert.deepEqual(l.edge,original.find(e=>e.id===l.edge.id));assert.ok(Number.isFinite(l.inner.x));}
  }
  assert.deepEqual(r.edges,original);
});
test('external placeholders refer to original directions, endpoint IDs and external nodes',()=>{
  const r=load('gh-multiple-boundary'),links=H.externalConnections(r,['sub']);
  assert.equal(links.length,6);
  assert.equal(links.filter(l=>l.side==='target').length,3);
  assert.equal(links.filter(l=>l.side==='source').length,3);
  assert.equal(links.filter(l=>H.edgeKind(l.edge)==='object').length,2);
  for(const l of links) {
    assert.strictEqual(l.edge,r.edges.find(e=>e.id===l.edge.id));
    assert.strictEqual(l.externalNode,M.nodeById(r,l.side==='target'?l.edge.from:l.edge.to));
    assert.ok(M.nodeById(H.graphAt(r,['sub']),l.endpoint.nodeId));
  }
});
test('normalization retains semantic distinctions between StructuredActivityNode, CallBehaviorAction and ObjectNode',()=>{
  const r=load('gh-nested');
  assert.equal(M.nodeById(r,'sub').semanticType,'StructuredActivityNode');
  assert.equal(M.nodeById(H.graphAt(r,['sub']),'payment').semanticType,'CallBehaviorAction');
  assert.equal(M.nodeById(load('gh-object-flow'),'data').semanticType,'ObjectNode');
});
test('save/reopen restores local node positions, edge waypoints, view state and original boundary IDs',()=>{
  const r=load('gh-nested'),g=H.graphAt(r,['sub','payment']);
  M.moveNode(g,'authorize',92,115);
  const v=H.newView({depth:3,viewport:{x:22,y:56,k:8},external:false});
  mode(v,['sub'],'compact');mode(v,['sub','payment'],'hidden');
  r.meta.hierarchyView=v;
  const saved=H.serialize(r),restored=H.prepare(saved).doc;
  assert.deepEqual(restored.meta.hierarchyView,v);
  for(const [id,old] of Object.entries(H.library(r))){
    const after=H.library(restored)[id];
    assert.deepEqual(after.nodes,old.nodes);
    assert.deepEqual(after.edges,old.edges);
  }
  assert.deepEqual(restored.edges,r.edges);
});
test('two different viewing contexts have independent navigation over one activity definition',()=>{
  const r=load('gh-nested'),parent=H.newView(),child=H.newView();
  H.setDepth(r,parent,[],3);H.setDepth(r,child,['sub'],1);
  child.external=false;child.viewport={x:1,y:2,k:4};
  assert.equal(parent.external,true);
  assert.equal(H.getMode(parent,['sub'],'payment'),'compact');
  assert.equal(H.getMode(child,['sub'],'payment'),'collapsed');
  assert.strictEqual(H.scene(r,child,['sub']).graph,H.library(r).sub);
});
test('ordinary nodes do not gain hierarchy and invalid references / cycles fail closed',()=>{
  const r=load('gh-sequential');assert.equal(H.childId(r,r.nodes[0]),null);
  const invalid=plain(fixtures[0]);invalid.nodes[1].subactivityId='missing';assert.throws(()=>H.prepare(invalid),/Unknown subactivity/);
  const cycle=plain(fixtures[0]);cycle.meta.hierarchy.activities.sub.nodes[0].subactivityId='sub';assert.throws(()=>H.prepare(cycle),/Cyclic hierarchy/);
  const endpoint=plain(fixtures[0]);endpoint.edges[0].targetEndpoint.nodeId='missing';assert.throws(()=>H.prepare(endpoint),/Invalid boundary endpoint/);
});
test('shared referenced activity has separate occurrence modes without duplicated definitions',()=>{
  const f=plain(fixtures[0]);f.nodes.push({...f.nodes[1],id:'sub2',x:800});
  const r=H.prepare(f).doc,v=H.newView();mode(v,['sub'],'compact');mode(v,['sub2'],'normal');
  assert.strictEqual(H.graphAt(r,['sub']),H.graphAt(r,['sub2']));
  const sc=H.scene(r,v);assert.equal(sc.children.get('sub').mode,'compact');assert.equal(sc.children.get('sub2').mode,'normal');
});
test('saving from child view preserves unrelated shared edits and parent view preferences',()=>{
  const base=load('gh-nested'),local=plain(base),remote=plain(base);
  M.moveNode(H.library(local).payment,'authorize',95,110);
  M.moveNode(remote,'receive',85,385);
  remote.meta.hierarchyView=H.newView({depth:3,viewport:{x:7,y:8,k:2}});
  const merged=H.mergeSaved(base,local,remote,{childView:true});
  assert.deepEqual(merged.nodes,remote.nodes);
  assert.deepEqual(merged.meta.hierarchy.activities.payment.nodes,local.meta.hierarchy.activities.payment.nodes);
  assert.deepEqual(merged.meta.hierarchyView,remote.meta.hierarchyView);
  H.validate(merged);
});
