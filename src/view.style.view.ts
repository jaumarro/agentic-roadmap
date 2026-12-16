import { CARD_HEIGHT_PX, CARD_WIDTH_PX } from './view.layout.service.ts';

/** The viewer's stylesheet: Paper in light, and Slate under `data-theme=dark`, which the script sets. */
export const VIEW_STYLE = `
:root{--bg:#F5F3EC;--chrome:#FFFFFF;--card:#FFFFFF;--line:#E2DED3;--line2:#ECE9E1;--ink:#111318;--ink2:#2A2E37;--muted:#5F6571;--hover:#EFECE4;--sel:#ECE8DE;
--ready:#2F6FEB;--started:#BA7A00;--done:#16946A;--waiting:#858B97;--next:#EE4A26;--risk:#C9412B;--edge:#8D8879;--field:#858A94;
--readytx:#2259C9;--startedtx:#855600;--donetx:#0B7350;--nexttx:#BF3416;--risktx:#B5341F;
--readybg:#EAF0FD;--startedbg:#FCF1DC;--donebg:#E3F2EC;--nextbg:#FFEDE7;--riskbg:#FBE7E3;--dots:#DDD8CB;--cmd:#111318;--cmdink:#F5F3EC;
--tipshadow:0 10px 30px rgba(17,19,24,.14),0 1px 2px rgba(17,19,24,.06);
--t-hover:120ms;--t-dim:160ms;--t-tip:120ms;--t-panel:220ms;--t-state:400ms;--hop:40ms;--ease-out:cubic-bezier(.2,.8,.2,1);
--mono:"JetBrains Mono","SF Mono",ui-monospace,Menlo,Consolas,monospace;--sans:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:light}
:root[data-theme=dark]{--bg:#0F1115;--chrome:#14171C;--card:#181B21;--line:#262A33;--line2:#1E2128;--ink:#E6E8EC;--ink2:#C9CCD3;--muted:#9BA1AD;--hover:#1C1F26;--sel:#20242C;
--ready:#5E8BFF;--started:#F0B44C;--done:#3FB68B;--waiting:#6F7684;--next:#FF6A47;--risk:#F07167;--edge:#666C7A;--field:#6B7280;
--readytx:#7DA1FF;--startedtx:#F0B44C;--donetx:#3FB68B;--nexttx:#FF7A5A;--risktx:#F07167;
--readybg:rgba(94,139,255,.13);--startedbg:rgba(240,180,76,.13);--donebg:rgba(63,182,139,.12);--nextbg:rgba(255,106,71,.13);--riskbg:rgba(240,113,103,.14);--dots:#1C1F25;--cmd:#090A0D;--cmdink:#E6E8EC;
--tipshadow:0 10px 30px rgba(0,0,0,.5);color-scheme:dark}
@media (prefers-reduced-motion:reduce){:root{--t-hover:0ms;--t-dim:0ms;--t-tip:80ms;--t-panel:0ms;--t-state:0ms;--hop:0ms}}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--bg);color:var(--ink);font:14px/1.45 var(--sans);-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
a{color:inherit;text-decoration:none}
code,.m,kbd{font-family:var(--mono)}
:focus-visible{outline:2px solid var(--ready);outline-offset:2px;border-radius:6px}
#app{height:100%;display:flex;flex-direction:column}
.top{height:52px;flex:none;display:flex;align-items:center;gap:16px;padding:0 16px;background:var(--chrome);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:8px;font:600 14.5px var(--mono);white-space:nowrap}
.brand i{font-style:normal;font-weight:400;color:var(--muted)}
.logo{width:24px;height:24px;flex:none}.logo .ink{stroke:var(--ink)}.logo .fill{fill:var(--ink)}.logo .body{fill:var(--chrome)}
.crumb{font:500 12.5px var(--mono);color:var(--muted);padding-left:16px;border-left:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px}
.prog{display:flex;align-items:center;gap:10px;font:500 12.5px var(--mono);white-space:nowrap}
.bar{width:120px;height:6px;border-radius:9px;background:var(--line);overflow:hidden}.bar b{display:block;height:100%;background:var(--done);transition:width var(--t-state) var(--ease-out)}
.live{font:600 10.5px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--donetx);display:flex;align-items:center;gap:6px}
.live:before{content:"";width:7px;height:7px;border-radius:50%;background:var(--done);animation:breathe 2.4s ease-in-out infinite}
.live.off{color:var(--muted)}.live.off:before{background:var(--muted);animation:none}
@keyframes breathe{50%{opacity:.35}}
.sp{flex:1}
.search{width:280px;height:32px;border:1px solid var(--field);border-radius:8px;display:flex;align-items:center;gap:8px;padding:0 8px 0 10px;color:var(--muted);background:var(--bg);cursor:text;transition:border-color var(--t-hover)}
.search:focus-within{border-color:var(--ready)}
.search input{flex:1;min-width:0;border:0;background:none;outline:none;color:var(--ink);font:13px var(--sans)}
.search input::-webkit-search-cancel-button{display:none}
kbd{font-size:10.5px;border:1px solid var(--line);border-radius:4px;padding:0 5px;color:var(--muted);background:var(--chrome)}
.icon{width:32px;height:32px;border:1px solid var(--line);border-radius:8px;display:grid;place-items:center;color:var(--muted);transition:background var(--t-hover),color var(--t-hover)}
.icon:hover{background:var(--hover);color:var(--ink)}
.results{position:fixed;top:48px;right:64px;width:420px;max-height:60vh;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:var(--tipshadow);padding:6px;z-index:30}
.result{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border-radius:8px;text-align:left;font-size:13px}
.result code{font-size:11.5px;color:var(--muted);width:58px;flex:none}
.result .k{margin-left:auto;font:500 11px var(--mono);color:var(--muted)}
.result.on,.result:hover{background:var(--sel)}
.results .none{padding:10px;color:var(--muted);font-size:13px}
.body{flex:1;display:flex;min-height:0}
.side{width:264px;flex:none;border-right:1px solid var(--line);padding:14px 10px;display:flex;flex-direction:column;gap:1px;background:var(--chrome);overflow:auto}
.fil{height:32px;flex:none;border:1px solid var(--field);border-radius:8px;padding:0 10px;color:var(--ink);font:13px var(--sans);margin-bottom:10px;background:var(--bg);outline:none}
.fil:focus{border-color:var(--ready)}
.ch{font:600 10px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:14px 8px 6px}
.blk{display:grid;grid-template-columns:40px 1fr auto;align-items:center;gap:3px 8px;padding:7px 8px;border-radius:8px;font-size:13.5px;transition:background var(--t-hover)}
.blk:hover{background:var(--hover)}
.blk.on{background:var(--sel)}
.blk.whole .bn{font-weight:600}
.blk code{font-size:11px;color:var(--muted);font-weight:600}
.ic{flex:none;vertical-align:-2px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.skip{position:absolute;left:8px;top:-48px;z-index:50;padding:8px 12px;border-radius:8px;background:var(--ink);color:var(--bg);font:500 13px var(--sans)}
.skip:focus{top:8px}
main:focus,.panel:focus{outline:none}
.blk .bn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.blk small{font:500 11px var(--mono);color:var(--muted)}
.mini{grid-column:2/4;height:3px;border-radius:3px;background:var(--line);overflow:hidden;display:block}.mini b{display:block;height:100%;border-radius:3px;background:var(--done);transition:width var(--t-state) var(--ease-out)}
.blk[hidden]{display:none}
.fold{margin:12px 0 0}.fold summary{font-size:12px;color:var(--muted);padding:4px 8px;cursor:pointer;list-style:none}.fold summary::-webkit-details-marker{display:none}
.fold summary:before{content:"";display:inline-block;width:6px;height:6px;border-right:1.7px solid;border-bottom:1.7px solid;transform:rotate(-45deg);margin:0 9px 1px 2px;transition:transform var(--t-hover)}
.fold[open] summary:before{transform:rotate(45deg);margin-bottom:3px}
.focus{font:500 11.5px var(--mono);color:var(--muted);padding:10px 8px 2px;border-top:1px solid var(--line2);margin-top:12px}
.star{color:var(--nexttx);font:600 11px var(--mono);margin-left:5px}
main{flex:1;min-width:0;overflow:auto;display:flex;flex-direction:column}
.page{display:none;flex-direction:column;gap:14px;padding:20px 24px;min-height:100%;animation:enter 180ms ease}
.page.on{display:flex}
@keyframes enter{from{opacity:0}}
.hd{display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap}
.eyebrow{font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}
.hd h1{margin:0;font-size:22px;letter-spacing:-.01em;font-weight:650}
.hd h1 code{font-size:15px;color:var(--muted);font-weight:600;margin-right:10px}
.counts{display:flex;gap:14px;font:500 12px var(--mono);color:var(--muted);margin-left:auto;padding-bottom:3px}
.counts span{display:flex;align-items:center;gap:6px}.counts b{color:var(--ink);font-weight:600}
.intro{font-size:13.5px;color:var(--ink2);max-width:760px;white-space:pre-wrap}.intro p{margin:0 0 6px}
.about{font-size:12.5px;color:var(--muted);display:flex;align-items:center;gap:6px}
.wchip{font:600 11px var(--mono);border:1px solid var(--line);border-radius:999px;padding:1px 8px;color:var(--ink);background:var(--card);transition:border-color var(--t-hover)}
.wchip:hover{border-color:var(--ink)}
.now{display:flex;align-items:center;gap:16px;padding:12px 16px;border-radius:12px;background:var(--card);border:1px solid var(--line);border-left:4px solid var(--next)}
.now.is-empty{border-left-color:var(--line);gap:12px}
.nowl{display:grid;gap:2px;min-width:0;flex:1}
.now .lab{font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--nexttx)}
.now.is-empty .lab{color:var(--muted)}
.now .t{font-size:15.5px;font-weight:600;display:flex;gap:10px;align-items:baseline;text-align:left}
.now .t:hover{text-decoration:underline;text-underline-offset:3px}
.now .t code{font-size:12.5px;color:var(--muted)}
.now .d{font-size:13px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmd{display:flex;align-items:center;gap:10px;background:var(--cmd);color:var(--cmdink);border-radius:8px;padding:8px 10px 8px 12px;font:500 12.5px var(--mono);flex:none;max-width:100%}
:root[data-theme=dark] .cmd{border:1px solid var(--line)}
.cmd small{color:#8A8F9A;font-size:11px}
.copy{font:600 10.5px var(--mono);text-transform:uppercase;letter-spacing:.06em;color:#8A8F9A;border:1px solid #3A3F4A;border-radius:5px;padding:1px 6px;min-height:24px;cursor:copy;transition:color var(--t-hover),border-color var(--t-hover)}
.copy:hover{color:var(--cmdink);border-color:var(--cmdink)}
.copy.inline{color:var(--ink);border-color:var(--line);text-transform:none;letter-spacing:0;font-size:12px}
.tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);align-items:flex-end}
.tab{padding:8px 12px;font-size:13.5px;font-weight:500;color:var(--muted);border-bottom:2px solid transparent;margin-bottom:-1px;transition:color var(--t-hover),border-color var(--t-hover)}
.tab:hover{color:var(--ink)}
.tab.on{color:var(--ink);border-color:var(--ink)}
.tab{white-space:nowrap}
.tools{margin-left:auto;display:flex;gap:12px;padding-bottom:6px;align-items:center;min-width:0}
.tools[hidden]{display:none}
.tools .seg{flex:none}.seg button{white-space:nowrap}
.note{font-size:12px;color:var(--muted);min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.seg{display:flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;font-size:12.5px}
.seg button{padding:4px 10px;color:var(--muted);transition:background var(--t-hover),color var(--t-hover)}
.seg button:hover{color:var(--ink)}
.seg button.on{background:var(--sel);color:var(--ink);font-weight:500}
.edges.is-square,:root[data-lines=square] .edges.is-free{display:none}
:root[data-lines=square] .edges.is-square{display:inline}
.tabpane{display:none;flex-direction:column;gap:10px;flex:1;min-height:0}
.tabpane.on{display:flex}
.gview{display:none;flex:1;min-height:0}.gview.on{display:flex}
.gview[data-g=blocks].on~.legend .hint{display:none}
.canvas{flex:1;min-height:360px;border:1px solid var(--line);border-radius:12px;background:var(--bg);background-image:radial-gradient(var(--dots) 1px,transparent 1px);background-size:16px 16px;overflow:auto;cursor:grab;position:relative}
.canvas.panning{cursor:grabbing;user-select:none}
.canvas.zooming{cursor:zoom-in}
.canvas>svg,.canvas>.bgraph{display:block;margin:auto}
.empty{display:grid;place-items:center;gap:8px;padding:60px;color:var(--muted);text-align:center;cursor:default;height:100%}
.empty .logo{width:48px;height:48px;opacity:.7}
.legend{display:flex;gap:14px;font:500 11.5px var(--mono);color:var(--muted);align-items:center;flex-wrap:wrap}
.legend span{display:flex;align-items:center;gap:6px}
.legend .hint{margin-left:auto}
.legend-critical{stroke:var(--ink);stroke-width:2.4}
.dot{flex:none;display:inline-block;vertical-align:middle}
.f-done{fill:var(--done)}.f-started{fill:var(--started)}.f-next{fill:var(--next)}.f-card{fill:var(--card)}.f-white{fill:#fff}.f-waiting{fill:var(--waiting)}.f-risk{fill:var(--risk)}
.s-ready{stroke:var(--ready)}.s-waiting{stroke:var(--waiting)}.s-white{stroke:#fff}.s-card{stroke:var(--card)}.s-started{stroke:var(--started)}
.tgraph text{font-family:var(--mono)}
.colh{font-size:10px;font-weight:600;letter-spacing:.12em;fill:var(--muted)}
.lane line{stroke:var(--line);stroke-dasharray:2 6}
.laneh{font-size:11px;font-weight:700;fill:var(--ink2)}.lanen{font-size:10.5px;fill:var(--muted);font-family:var(--sans)!important}.lanee{font-size:11.5px;fill:var(--muted);font-style:italic;font-family:var(--sans)!important}
.edge{fill:none;stroke:var(--edge);stroke-width:1.5;transition:opacity var(--t-dim),stroke var(--t-dim),stroke-width var(--t-dim)}
.edge.is-critical{stroke:var(--ink);stroke-width:2.4}
.edge.pile-edge{stroke-dasharray:3 4;opacity:.7}
.edge.is-back{stroke-dasharray:4 4}
.arrow-plain{fill:var(--edge)}.arrow-critical{fill:var(--ink)}
.node{cursor:pointer;outline:none;transition:opacity var(--t-dim)}
.node .halo{fill:var(--ready);opacity:0;transition:opacity var(--t-hover)}
.node.is-next .halo{fill:var(--next);opacity:.16}
.node .ring{fill:none;stroke:transparent;stroke-width:2.4;transition:stroke var(--t-hover)}
.node .pop{transition:transform var(--t-hover) var(--ease-out)}
.node:hover .pop{transform:scale(1.1)}
.node:hover .halo{opacity:.12}
.node.is-next:hover .halo{opacity:.24}
.node:active .pop{transform:scale(.94);transition-duration:80ms}
.node:focus-visible .ring{stroke:var(--ready);stroke-width:2}
.node.sel .ring{stroke:var(--ink)}
.nid{font-size:11.5px;font-weight:700;fill:var(--ink)}
.node.is-next .nid{fill:var(--nexttx)}
.star-t{fill:var(--nexttx)}
.ntitle{font-size:11.5px;fill:var(--muted);font-family:var(--sans)!important}
.pile{cursor:pointer;outline:none}.pile circle{fill:var(--donebg);stroke:var(--done);stroke-opacity:.5;transition:stroke-opacity var(--t-hover)}
.pile:hover circle,.pile:focus-visible circle{stroke-opacity:1}
.pilen{font-size:13px;font-weight:700;fill:var(--donetx)}.pilel{font-size:8.5px;fill:var(--donetx)}
svg.lighting .node,svg.lighting .pile{opacity:.5}
svg.lighting .edge{opacity:.25}
svg.lighting .node.lit,svg.lighting .pile.lit,svg.lighting .edge.lit{opacity:1}
svg.lighting .edge.lit:not(.is-critical){stroke:var(--ink2);stroke-width:1.8}
svg.filtering .node:not(.match){opacity:.15}
.node.changed .pop{animation:pulse var(--t-state) var(--ease-out)}
.node.changed .halo{animation:flash 900ms ease-out}
.pile.changed circle{animation:pulse var(--t-state) var(--ease-out);transform-box:fill-box;transform-origin:center}
@keyframes pulse{0%{transform:scale(.6)}60%{transform:scale(1.18)}100%{transform:scale(1)}}
@keyframes flash{0%{opacity:.45;fill:var(--done)}100%{opacity:0}}
.bgraph{position:relative}
.bgraph svg{position:absolute;inset:0}
.bcard{position:absolute;width:${CARD_WIDTH_PX}px;height:${CARD_HEIGHT_PX}px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:4px;align-content:start;transition:border-color var(--t-hover),box-shadow var(--t-hover),transform var(--t-hover) var(--ease-out),opacity var(--t-dim);cursor:pointer}
.bcard:hover{border-color:var(--ink2);box-shadow:var(--tipshadow)}
.bcard.is-done{opacity:.9}
.bcard .mini{grid-column:auto}
.bh{display:flex;align-items:center;gap:4px}.bh code{font-size:11px;font-weight:700;color:var(--muted)}
.bcount{margin-left:auto;font:500 11px var(--mono);color:var(--muted)}
.bname{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bmeta{display:flex;gap:8px;font:500 11px var(--mono);color:var(--muted);white-space:nowrap;overflow:hidden}
.bnext b{color:var(--nexttx)}
.t-started{color:var(--startedtx)}.t-ready{color:var(--readytx)}.t-risky{color:var(--risktx)}
.chip{font:600 11px var(--mono);padding:2px 8px 2px 5px;border-radius:999px;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.c-done{background:var(--donebg);color:var(--donetx)}.c-started{background:var(--startedbg);color:var(--startedtx)}.c-ready{background:var(--readybg);color:var(--readytx)}.c-next{background:var(--nextbg);color:var(--nexttx)}.c-waiting{background:var(--hover);color:var(--muted)}
.tag{font:600 11px var(--mono);padding:2px 8px;border-radius:999px;display:inline-flex;align-items:center;gap:5px}
.t-critical{background:var(--ink);color:var(--bg)}
.tag.t-risky{background:var(--riskbg)}
.tablewrap{display:flex;flex-direction:column;gap:10px;min-height:0}
.filters{display:flex;gap:6px;flex-wrap:wrap}
.fchip{font:500 12px var(--mono);border:1px solid var(--line);border-radius:999px;padding:2px 10px;color:var(--muted);background:var(--card);transition:all var(--t-hover)}
.fchip:hover{color:var(--ink)}.fchip.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.tbl{border:1px solid var(--line);border-radius:12px;overflow:auto;background:var(--card)}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;font:600 10.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);padding:9px 12px;border-bottom:1px solid var(--line);background:var(--chrome);white-space:nowrap;position:sticky;top:0;z-index:1}
th[data-sort]{cursor:pointer;user-select:none}th[data-sort]:hover{color:var(--ink)}
th.asc:after{content:" ↑"}th.desc:after{content:" ↓"}th.asc,th.desc{color:var(--ink)}
td{padding:9px 12px;border-bottom:1px solid var(--line2);white-space:nowrap}
td.ttl{white-space:normal;min-width:240px}
tbody tr{cursor:pointer;transition:background var(--t-hover)}
tbody tr:hover td{background:var(--hover)}
tbody tr.sel td{background:var(--sel)}
tbody tr[data-state=done] td{color:var(--muted)}
tbody tr:last-child td{border-bottom:0}
tbody tr[hidden]{display:none}
td code{font-size:12px;font-weight:600}
td.m{font:500 12px var(--mono);color:var(--muted)}
.crit{color:var(--ink)}
.board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:start}
.col{background:var(--hover);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px}
.col h4{margin:0 2px 4px;font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);display:flex;justify-content:space-between}
.bc{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:8px 10px;display:grid;gap:3px;text-align:left;transition:border-color var(--t-hover),transform var(--t-hover) var(--ease-out),box-shadow var(--t-hover)}
.bc:hover{border-color:var(--ink2);box-shadow:0 4px 14px rgba(17,19,24,.08)}
.bc:active{transform:scale(.98)}
.bc.sel{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.bc .r{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font:500 11px var(--mono);color:var(--muted)}
.bc .r code{font-weight:700;color:var(--ink2)}
.bc .tt{font-size:13px;font-weight:500}
.bc.is-next{border-color:var(--next);box-shadow:0 0 0 1px var(--next)}
.bc[data-state=done] .tt{color:var(--muted)}
.crit-dot{font:600 10px var(--mono);background:var(--ink);color:var(--bg);border-radius:999px;padding:0 6px}
.br{font:500 11px var(--mono);color:var(--startedtx)}
.more{font-size:12px;color:var(--muted);padding:2px 4px}
.divider{width:6px;margin:0 -3px;cursor:col-resize;z-index:5;flex:none;position:relative}
.divider:after{content:"";position:absolute;inset:0 2px;background:transparent;transition:background var(--t-hover)}
.divider:hover:after,.divider.dragging:after{background:var(--ready)}
.panel{width:400px;flex:none;border-left:1px solid var(--line);background:var(--chrome);padding:18px 20px;display:flex;flex-direction:column;gap:14px;overflow:auto;animation:slide var(--t-panel) var(--ease-out)}
.panel[hidden]{display:none}
@keyframes slide{from{transform:translateX(24px);opacity:0}}
.panel.leaving{transition:transform 160ms ease-in,opacity 160ms ease-in;transform:translateX(24px);opacity:0}
.ph{display:flex;align-items:center;gap:8px}
.ph code{font-size:12.5px;color:var(--muted);font-weight:700}
.crumb-link{font-size:12.5px;color:var(--muted)}.crumb-link:hover{color:var(--ink);text-decoration:underline}
.x{margin-left:auto;font:500 10.5px var(--mono);border:1px solid var(--field);border-radius:4px;padding:0 6px;min-height:24px;color:var(--muted)}
.x:hover{color:var(--ink);border-color:var(--ink)}
.panel h2{margin:-4px 0 0;font-size:19px;letter-spacing:-.01em;line-height:1.3}
.tags{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.alerts{display:flex;align-items:center;gap:5px;font:600 11px var(--mono);color:var(--muted);border:1px solid var(--field);border-radius:999px;padding:2px 8px}
.alerts.is-problem{color:var(--startedtx);border-color:var(--started)}
.alerts.is-error{color:var(--risktx);border-color:var(--risk)}
.alerts[hidden]{display:none}
.callout{display:flex;align-items:flex-start;gap:8px;padding:9px 12px;border-radius:10px;background:var(--hover);color:var(--ink);font-size:13px;line-height:19px}
.callout .ic{color:var(--muted);margin-top:2px}
/* A line 1px taller than the text's centres the label's smaller capitals on the text's; font alone resets it to normal. */
.callout .ck{font:600 10.5px/20px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.callout .ct{flex:1;min-width:0}
.callout .ct::first-letter{text-transform:uppercase}
.callout.is-problem{background:var(--startedbg)}.callout.is-problem .ic,.callout.is-problem .ck{color:var(--startedtx)}
.callout.is-error{background:var(--riskbg)}.callout.is-error .ic,.callout.is-error .ck{color:var(--risktx)}
.lead{font:600 11.5px var(--mono);border:1px solid var(--field);border-radius:6px;padding:1px 7px;background:var(--card);color:var(--ink2)}
.lead:hover{border-color:var(--ink)}
.figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.fig{display:grid;gap:2px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.fig small{font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.fig b{font:600 20px var(--sans)}.fig span{font-size:12.5px;color:var(--muted)}
.path{display:flex;flex-wrap:wrap;gap:6px}
.calm{color:var(--muted);font-size:13.5px;margin:0}
.said{font-size:13.5px;margin:0}
.sec{display:grid;gap:6px}
.sec>b{font:600 10.5px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.dw{background:var(--hover);border-radius:10px;padding:10px 12px;font-size:13.5px;line-height:1.5;white-space:pre-wrap}
.dep{display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;font-size:13px;background:var(--card);text-align:left;transition:border-color var(--t-hover)}
.dep:hover{border-color:var(--ink2)}
.dep code{font-size:11.5px;color:var(--muted);font-weight:700;flex:none}
.dep .dt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dep .ds{margin-left:auto;font:500 11px var(--mono);color:var(--muted);flex:none}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.fact{border:1px solid var(--line);border-radius:8px;padding:7px 10px;background:var(--card)}
.fact.wide{grid-column:1/-1}
.fact small{display:block;font:600 10px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:2px}
.fact span{font:500 13px var(--mono);word-break:break-all}
.fact .ref{font-family:var(--sans);word-break:normal}
.tip{position:fixed;z-index:40;max-width:320px;width:max-content;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:var(--tipshadow);padding:12px 14px;display:grid;gap:8px;font-size:13px;color:var(--ink);pointer-events:none;opacity:0;transform:translateY(4px);transition:opacity var(--t-tip) ease,transform var(--t-tip) ease}
.tip.show{opacity:1;transform:none}
.tip.sm{padding:8px 10px;border-radius:9px;font-size:12.5px;color:var(--ink2);max-width:280px}
.tip .h{display:flex;align-items:center;gap:6px;font:600 11.5px var(--mono);color:var(--muted)}
.tip .h .r{margin-left:auto;display:flex;gap:4px}
.tip .tt{font-size:15px;font-weight:600;letter-spacing:-.005em;line-height:1.25}
.tip .dw{font-size:12.5px;color:var(--ink2);line-height:1.45;padding:7px 9px;border-radius:8px}
.tip .dw b{display:block;font:600 9.5px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin-bottom:2px}
.tfacts{display:flex;gap:12px;font:500 11.5px var(--mono);color:var(--muted)}.tfacts b{color:var(--ink);font-weight:600}
.deps{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font:500 11.5px var(--mono);color:var(--muted)}
.deps.t-started{color:var(--startedtx)}
.pill{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);border-radius:999px;padding:1px 8px 1px 4px;color:var(--ink)}
.ft{display:flex;gap:10px;font-size:11.5px;color:var(--muted);border-top:1px solid var(--line2);padding-top:8px}
.ftr{margin-left:auto}
.toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:var(--ink);color:var(--bg);font:500 12.5px var(--mono);padding:7px 12px;border-radius:8px;z-index:50;animation:enter 120ms ease}
.tip[hidden]{display:none}
a[data-tip-text],button[data-tip-text],.pile[data-href]{cursor:pointer}
@media (max-width:1100px){.panel{position:fixed;top:52px;right:0;bottom:0;z-index:20;max-width:calc(100vw - 32px);box-shadow:var(--tipshadow)}.divider{display:none}}
@media (max-width:1100px){.board{grid-template-columns:repeat(4,minmax(200px,1fr));overflow-x:auto}}
@media (max-width:760px){.side,.crumb,.prog .bar{display:none}.search{width:auto;flex:1;min-width:120px}}
`;
