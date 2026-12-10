# Group G & H — Hierarchical Activity Diagram Navigation

## Architecture and integration contract

The root document retains the v2 `lanes`, `nodes`, `edges` and `meta` format. Hierarchical definitions are stored once in `meta.hierarchy.activities` as an ID-indexed dictionary. The activity ID is independent of its label, coordinates and occurrence path. The root ID is `meta.hierarchy.rootId`.

For example, a parent action uses:

```json
{
  "id": "pay",
  "type": "action",
  "semanticType": "CallBehaviorAction",
  "subactivityId": "payment-activity",
  "label": "Process Payment",
  "lane": "L",
  "x": 600,
  "y": 350,
  "width": 126,
  "height": 46,
  "expandedGeometry": { "width": 640, "height": 560 }
}
```

The dictionary entry `payment-activity` contains the ordinary Activity Studio graph, including local lanes, nodes, edges and meta. Each child graph can itself contain hierarchical references. Input types `StructuredActivityNode`, `CallBehaviorAction` and `ObjectNode` retain their original semantics via `semanticType` while using the existing layout type. References to missing activities, cycles and invalid explicitly supplied boundary endpoints are rejected instead of inventing behavior.

An external incoming edge remains a single edge in the containing graph:

```json
{
  "id": "order-input",
  "from": "receive",
  "to": "pay",
  "flowKind": "object",
  "label": "Order",
  "sourcePort": {"side":"right","ratio":0.5},
  "targetPort": {"side":"left","ratio":0.75},
  "targetEndpoint": {
    "activityId": "payment-activity",
    "nodeId": "validate",
    "port": {"side":"top","ratio":0.5}
  }
}
```

Outgoing edges can provide `sourceEndpoint` in the same format. These records identify the original internal endpoint and port without synthesizing new model nodes or connections. `flowKind` is `control` or `object`; existing aliases are read for display. Control and object flows remain separate and keep their own IDs and labels. If an endpoint is not supplied by the authoring model, it is shown at the activity interface, not attached to an invented internal node.

The original saved action geometry is never resized by a display command. The full region uses its saved dimensions, centered on the action; if absent, the initial full region is calculated once at load. A separate projected rendering graph changes only visible boxes. For each occurrence, a local SVG group is translated and uniformly scaled; nodes, labels, edge routes and nested regions stay in local coordinates. Original port ratios project onto the visible boundary. Internal continuation strokes connect supplied boundary endpoints when a region is expanded.

`meta.hierarchyView` stores root viewing preferences (occurrence-path mode map, hierarchy depth, viewport and external visibility); child contexts use browser localStorage keyed by document and per-window ID. Occurrence keys are JSON arrays of stable node IDs (e.g. `["process","pay"]`). Separate views share saved definitions. Graph-level merging on Save preserves unrelated changes from another window; simultaneous edits to the same graph use the later save. Refresh/reopen to read the latest saved definition.

## Files

- `public/js/hierarchy.js`: definition lookup, validation, viewer state, geometry projection, recursive scene, boundary continuation, persistence.
- `public/js/hierarchy-samples.js`: six deterministic acceptance fixtures.
- `public/js/editor.js`: integrates SVG recursive groups with the original renderer, selection, hit-testing, viewport, menu and child-window startup.
- `public/js/model.js`: retains semantic type information while normalizing layout types.
- `public/index.html`, `public/css/style.css`: hierarchy controls and styling.
- `tests/hierarchy.test.js`: graph, projection, state, identity, persistence and multi-view tests.
- `tests/hierarchy-editor.test.js`: actual editor startup, SVG markup and event handlers in a lightweight DOM-contract harness.

## Manual demo checklist

Run `npm start` and open the editor. The following is a reproducible real-browser verification procedure, complementary to the Node tests.

1. Select **GH 1 · Sequential subactivity**. Right-click Process → Expand Subactivity. The children and dotted enclosure appear. Right-click a little to either side of the boundary; menu still opens.
2. Fade the expanded element: internal nodes and edges remain visible but low contrast. Show normally. Hide: the area stays the same size, and external arrows remain. Show normally.
3. Collapse the region. Confirm Receive and Ship do not move. Drag the collapsed Process node, expand and verify the child positions are unchanged locally.
4. Select **GH 2 · Three-level hierarchy**. Focus the canvas; press 1, 2, 3. Verify the third level appears only at depth 3. Scroll toward Payment to inspect Authorize/Transfer. Press Ctrl+Plus/Minus; test that this scales the viewport, not the browser UI. Drag blank space and ordinary nodes separately.
5. Collapse Process, expand compactly, and expand Payment compactly inside it. Collapse Process then expand; Payment's previous mode is retained. Confirm that depth changes do not alter zoom/pan.
6. Select **GH 3** then **GH 4**. Expand the subactivity. Verify decision/merge, guard labels, fork/join, shape identity, and flow direction.
7. Select **GH 5**. Expand then collapse. Check that teal object flows and control flows remain separately visible. Repeat with **GH 6** (six distinct boundary connections).
8. Open GH 6 Process in a new window from its context menu. Verify three inbound/three outbound placeholders, their direction, names and flow types. Toggle external connections off/on. Zoom and pan independently; confirm the parent view does not change.
9. From GH 2, open Process in a new window, and then Payment in another window. Move a node in the focused child and save. Refresh the parent and confirm the saved child geometry is shared rather than duplicated. Close children; the parent remains.
10. Save a mixed display state with a non-default zoom/pan. Reopen the saved file; confirm geometry, depth, modes and boundary IDs. In a child window, refresh the same URL to restore its independent viewer preferences.
11. Open any original flat sample; verify node dragging, ordinary edge handles, auto-placement, undo/redo, JSON import and export continue to work.

## Testing and limitations

- The original 93 Node tests are retained. New tests cover the six fixtures, five modes, nested depth, original data invariance, typed boundary connections, invalid references, save/restore, shared references and editor handlers.
- The DOM-contract tests exercise real editor code and generated SVG, but they are **not** a full browser interaction test. Chromium was unavailable in the execution environment and connected browsers could not reach its local server. The manual demo checklist above remains necessary for final visual acceptance.
- Hierarchy definition creation/deletion, membership editing, process algebra parsing/conversion, pin synthesis, adaptive auto-layout and live conflict resolution are intentionally outside this assignment.
- Child nodes can be selected and dragged inline. For full sidebar property and edge-handle editing, open the child activity in a focused window. Parent edges attached to a hierarchy retain original routes; their segment handles are disabled in the projected view because display geometry differs from the stored geometry.
- Existing flat model format is compatible; the hierarchy schema is an explicit proposed integration contract for Groups I/P and Q/T, and should be adapted if those teams use a different hierarchy representation.
- Very dense layouts can overlap after expansion, as allowed in the assignment. The original layout is not rearranged.
- External flows without explicit inner endpoint metadata terminate at an abstract activity interface. No invented inner endpoints are generated.
- Child views require a shared saved document and a browser permitting popups; use the local HTTP server rather than file:// for reliable multi-window storage.
