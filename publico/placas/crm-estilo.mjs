export const estilo=`
:host{display:block;min-width:0;--t:#1c1d1b;--m:#63665f;--b:#dcdfd8;--bg:#f6f6f2;--yellow:#ffca26;--verde:#1a694f;color:var(--t);font:14px/1.45 Arial,system-ui,sans-serif;color-scheme:light;text-align:left}
*{box-sizing:border-box}
h2,h3,h4,p{margin:0}h2{font-size:clamp(23px,3vw,30px);line-height:1.18;letter-spacing:-.8px}h3{font-size:18px;letter-spacing:-.35px}h4{font-size:15px}p,small{color:var(--m)}small{font-size:12px;display:block}b{font-weight:700}
.flex,.actions,.title,.pill,.inline,nav{display:flex;align-items:center;gap:9px}
.flex,.actions,.title{flex-wrap:wrap}.title{justify-content:space-between;gap:15px}.actions{gap:7px}
button,input,select,textarea{color:inherit;font:inherit;background:white;border:1px solid var(--b);border-radius:9px;padding:9px 11px;min-height:39px;min-width:0}
button{display:inline-flex;gap:7px;align-items:center;justify-content:center;cursor:pointer;font-weight:600;line-height:1.2;text-align:center;font-size:13px;transition:background .12s,border-color .12s}
button:hover{border-color:#888c82;background:#fafafa}button:disabled{opacity:.5;cursor:wait}
button.primary{background:var(--yellow);border-color:transparent;color:#161816}button.primary:hover{background:#f4ba00}
button.dark{background:var(--t);color:white}button.dark:hover{background:#45483f}
button.icon{padding:8px;min-height:35px}button.tiny{font-size:12px;min-height:32px;padding:7px 9px}
svg{flex:none;vertical-align:middle}
:focus-visible{outline:3px solid #2467bc;outline-offset:2px}
.pill{gap:6px;display:inline-flex;font-size:12px;font-weight:bold;border-radius:6px;background:#efefea;padding:4px 8px;overflow-wrap:anywhere;max-width:100%}
.warm{background:#fff1bd;color:#765100}.good{background:#e0f0e7;color:var(--verde)}.bad,.error{color:#913722;background:#fbeae6}
.eyebrow{font-size:11px;letter-spacing:1.35px;text-transform:uppercase;font-weight:bold;color:var(--m);margin-bottom:5px}
.summary{margin:20px 0 18px;display:grid;grid-template-columns:repeat(4,1fr);background:white;border:1px solid var(--b);border-radius:15px;overflow:hidden}
.metric{display:flex;gap:12px;align-items:center;padding:18px;border-left:1px solid #ecece8}.metric:first-child{border:0}.metric span{display:grid;place-items:center;background:#f3f3ef;border-radius:12px;width:41px;height:41px;flex:none}.metric:nth-child(2) span{background:#fff2c1}.metric:nth-child(4) span{background:#e2f1eb;color:var(--verde)}.metric b{font-size:23px;line-height:1.1}
nav{padding:4px;gap:3px;background:#e8e9e4;border-radius:11px;overflow:auto;max-width:100%}
nav button{white-space:nowrap;background:transparent;border:0;color:#52544e;min-height:33px;padding:7px 12px}
nav button[aria-pressed=true]{color:var(--t);background:white;box-shadow:0 1px 3px #1717161c}
label{display:grid;align-content:start;gap:5px;color:#50534d;font-size:12px;font-weight:600;min-width:0}input,select,textarea{font-size:14px;font-weight:400;width:100%;color:var(--t);max-width:100%}
input:disabled,select:disabled,input:read-only:not([type=checkbox]):not([type=date]):not([type=file]){background:#f3f4ef}
.check{display:flex;gap:8px;align-items:flex-start;font-size:13px;color:#31332f;font-weight:500;cursor:pointer;margin-top:10px}
input[type=checkbox]{accent-color:#252c22;height:17px;width:17px;min-height:0;flex:none;margin:1px 0}
.filters{display:grid;grid-template-columns:1fr 1fr 1.3fr 1.2fr 1fr auto;align-items:end;gap:9px;padding:14px 0}
.title>label:has(.search){flex:1;max-width:265px}.search{width:100%;min-width:230px}.filters select,.filters input,.search{font-size:13px}
.board{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 36px)/4);gap:12px;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:13px;align-items:stretch;scrollbar-color:#b8bbb2 #efefeb}
.lane{background:#eaece6;padding:10px;border-radius:13px;scroll-snap-align:start;min-height:215px}
.lane h4{display:flex;gap:7px;align-items:center;font-size:13px;margin:4px 2px 14px}
.lane h4:before{content:"";width:9px;height:9px;border-radius:50%;background:var(--dot);flex:none}
.lane h4 b{margin-left:auto;border-radius:6px;padding:2px 7px;color:#4b4d46;background:#ffffffc9}
.empty{text-align:center;padding:22px 12px;border:1px dashed #c5c9bf;border-radius:9px;font-size:13px}
.card{display:block;text-align:left;line-height:1.45;font-weight:400;overflow-wrap:anywhere;border-radius:11px;width:100%;padding:13px;margin-bottom:9px;box-shadow:0 2px 2px #00000004}
.card .block{display:block}.card b{display:block;margin:10px 0 3px;font-size:14px}.card footer{border-top:1px solid #eeefea;margin-top:12px;padding-top:9px;color:var(--m);font-size:12px}.overdue{color:#98381c;font-weight:700}
.table{overflow:auto;max-height:65vh;border-radius:12px;border:1px solid var(--b);background:white}
table{width:100%;border-spacing:0;font-size:13px;white-space:nowrap;font-variant-numeric:tabular-nums}th,td{padding:11px 13px;border-bottom:1px solid #ecece8;text-align:left}
th{font-size:12px;background:#f3f4f0;color:#545850;position:sticky;top:0;z-index:1}tr:last-child td{border-bottom:0}tr:hover td{background:#fffdf3}
td:first-child{position:sticky;left:0;background:white}th:first-child{left:0;z-index:2}
.lead{margin:3px 0 13px}.footnote{margin-top:15px;line-height:1.6}.muted{color:var(--m)}
dialog{color:inherit;background:var(--bg);font:inherit;width:min(760px,100%);max-width:100%;height:100dvh;max-height:none;position:fixed;inset:0 0 0 auto;margin:0;border:0;padding:0;overflow:hidden;box-shadow:-6px 0 35px #10121025}
dialog::backdrop{background:#181a18a1;backdrop-filter:blur(2px)}
dialog[open]{display:flex;flex-direction:column}dialog>header,dialog>footer{padding:16px 22px;background:white;border-bottom:1px solid var(--b)}
dialog>footer{border-bottom:0;border-top:1px solid var(--b)}dialog header h2{font-size:21px;overflow-wrap:anywhere}
dialog main{overflow:auto;overscroll-behavior:contain;padding:16px 22px 36px;flex:auto}
section,.box{background:white;border:1px solid var(--b);border-radius:13px;padding:17px;margin-bottom:12px}
section>h3,section>.title:first-child{margin-bottom:12px}section>p,section>small{margin:8px 0 12px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.full{grid-column:1/-1}.block{margin-top:12px}.note,.error,.ok{padding:11px 14px;line-height:1.5;border-radius:9px;font-size:13px}
.note{background:#fff5d0;color:#594411;margin:12px 0}.ok{background:#dff1e7;color:#205a45}
[role=alert]:empty,[role=status]:empty,[hidden]{display:none!important}
.notice{margin:10px 0}.error{max-height:25vh;overflow:auto}
.item{display:grid;grid-template-columns:minmax(0,1fr) 92px auto;align-items:end;gap:8px;margin:8px 0}
details{margin-top:12px}summary{cursor:pointer;font-weight:bold}.parts{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0}
textarea{resize:vertical;min-height:175px;line-height:1.55}
@media(max-width:940px){.filters{grid-template-columns:repeat(3,minmax(0,1fr))}.metric{padding:14px;gap:9px}.metric span{display:none}.board{grid-auto-columns:calc((100% - 24px)/3)}}
@media(max-width:620px){.summary{grid-template-columns:repeat(2,minmax(0,1fr));margin:15px 0}.metric{padding:12px}.metric span{display:grid;width:32px;height:32px}.metric:nth-child(n+3){border-top:1px solid #ecece8}.metric b{font-size:20px}.filters,.grid.three{grid-template-columns:repeat(2,minmax(0,1fr))}.board{grid-auto-columns:85%}.title>label:has(.search){max-width:none;flex-basis:100%}.search{min-width:0;max-width:none}dialog>header,dialog>footer{padding:12px}dialog main{padding:12px}section{padding:13px}.grid{gap:10px}.item{grid-template-columns:1fr 70px auto}.item label:first-child{grid-column:1/-1}.item label:nth-child(2){grid-column:1/3}nav{width:100%}nav button{padding:8px;flex:1;font-size:12px}.title{gap:10px}input,select,textarea{font-size:16px;min-height:41px}.grid .check{grid-column:1/-1}.card b{font-size:15px}}
@media(max-width:400px){.metric span,nav svg{display:none}.grid,.grid.three{grid-template-columns:1fr}.actions{gap:6px}}
`;
