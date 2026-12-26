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
.metric{display:flex;gap:12px;align-items:center;padding:18px;border-left:1px solid #ecece8}.metric:first-child{border:0}.metric span:first-child{display:grid;place-items:center;background:#f3f3ef;border-radius:12px;width:41px;height:41px;flex:none}.metric b{font-size:23px;line-height:1.1}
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
@media(max-width:940px){.filters{grid-template-columns:repeat(3,minmax(0,1fr))}.metric{padding:14px;gap:9px}.metric span:first-child{display:none}.board{grid-auto-columns:calc((100% - 24px)/3)}}
@media(max-width:620px){.summary{grid-template-columns:repeat(2,minmax(0,1fr));margin:15px 0}.metric{padding:12px}.metric span:first-child{display:grid;width:32px;height:32px}.metric:nth-child(n+3){border-top:1px solid #ecece8}.metric b{font-size:20px}.filters,.grid.three{grid-template-columns:repeat(2,minmax(0,1fr))}.board{grid-auto-columns:85%}.title>label:has(.search){max-width:none;flex-basis:100%}.search{min-width:0;max-width:none}dialog>header,dialog>footer{padding:12px}dialog main{padding:12px}section{padding:13px}.grid{gap:10px}.item{grid-template-columns:1fr 70px auto}.item label:first-child{grid-column:1/-1}.item label:nth-child(2){grid-column:1/3}nav{width:100%}nav button{padding:8px;flex:1;font-size:12px}.title{gap:10px}input,select,textarea{font-size:16px;min-height:41px}.grid .check{grid-column:1/-1}.card b{font-size:15px}}
@media(max-width:400px){.metric span:first-child,nav svg{display:none}.grid,.grid.three{grid-template-columns:1fr}.actions{gap:6px}}
dialog .aux-ficha{padding-top:10px;border-top:1px solid var(--b);margin:10px 0 0}
dialog .aux-ficha summary,dialog .etapa-ficha summary{font-size:13px;font-weight:650;color:#244342}
dialog .aux-ficha summary:hover,dialog .etapa-ficha summary:hover{color:#095b53;text-decoration:underline}
dialog .aux-ficha p{overflow-wrap:anywhere}
dialog .ficha-rapida,dialog .cotacao-rapida,dialog .etapa-ficha{padding:14px 16px;margin:0 0 10px}
dialog .ficha-rapida>small,dialog .cotacao-rapida>small{margin:6px 0 0}
dialog .cotacao-rapida>.title{margin-bottom:0}
dialog .cotacao-rapida h3{font-size:16px}
dialog .ficha-rapida .grid{gap:10px}
dialog .rodape-ficha{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px}
dialog .rodape-ficha .check{margin:0}
dialog .equipe label{display:flex;align-items:center;gap:6px}
dialog .equipe select{width:auto;min-height:32px;padding:5px 9px;font-size:13px}
dialog #linhas>.linha-rapida{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:10px;align-items:end;margin:10px 0;padding:10px 0 0;border-top:1px solid var(--b)}
.linha-rapida .modelo-placa{min-width:0;grid-column:auto;font-size:12px}
.linha-rapida .modelo,.linha-rapida .qtd{height:40px;min-height:40px;padding:6px 8px}
.grupo-item{display:grid;gap:5px;color:#395453;font-size:12px;font-weight:600}
.op-medida,.op-qtd{display:flex;height:40px;gap:0}
dialog .op-medida button,dialog .op-qtd button,dialog .op-qtd input{border-radius:0;margin-left:-1px;min-height:40px;color:#172f31}
dialog .op-medida button{font-size:13px;min-width:52px;padding:5px}
dialog .op-medida button[aria-pressed=true]{background:#ffcb26;color:#171912;border-color:#d0a624;z-index:1}
dialog .op-qtd button{min-width:32px;padding:5px}
dialog .op-qtd button.menos{font-size:0;gap:0}
dialog .op-qtd button.menos::before{content:'−';font-size:19px;font-weight:500;line-height:1}
dialog .op-qtd input{width:48px;text-align:center;padding:4px;appearance:textfield;font-variant-numeric:tabular-nums}
dialog .op-qtd input::-webkit-inner-spin-button,dialog .op-qtd input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
dialog :is(.op-medida,.op-qtd)>:first-child{border-top-left-radius:8px;border-bottom-left-radius:8px;margin:0}
dialog :is(.op-medida,.op-qtd)>:last-child{border-top-right-radius:8px;border-bottom-right-radius:8px}
dialog .linha-rapida [disabled]{cursor:default;opacity:.85}
dialog .linha-rapida [data-cmd=remover]{min-height:40px;border-color:transparent}
dialog .linha-rapida [data-cmd=remover]:hover{color:#913722;background:#fbeae6}
dialog .cotacao-rapida #pecas{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;background:#edf6f3;border-radius:8px;color:#095b53;font-size:13px}
dialog .cotacao-rapida #pecas h4{font-size:13px}
dialog .cotacao-rapida #pecas .parts{margin:0}
dialog .cotacao-rapida #pecas .pill{background:white}
dialog #controle{padding:0;border:0;margin:8px 0 0}
dialog [data-cmd=sugerir]{margin-top:8px;color:#095b53}
@media(max-width:620px){
  dialog .ficha-rapida,dialog .cotacao-rapida,dialog .etapa-ficha{padding:12px}
  dialog .ficha-rapida .grid.three{grid-template-columns:repeat(2,minmax(0,1fr))}
  dialog .ficha-rapida .grid.three>label:nth-child(3){grid-column:1/-1}
  dialog .rodape-ficha .tiny{min-height:38px}
  dialog #linhas>.linha-rapida{grid-template-columns:auto auto auto;justify-content:space-between;gap:6px}
  dialog .linha-rapida .modelo-placa{grid-column:1/-1}
  dialog .op-qtd button{min-width:34px}
  dialog .equipe select{min-height:38px;font-size:16px}
}
@media(max-width:365px){
  dialog .ficha-rapida .grid.three{grid-template-columns:minmax(0,1fr)}
  dialog #linhas>.linha-rapida{grid-template-columns:1fr auto}
  dialog .linha-rapida [data-cmd=remover]{grid-row:1;grid-column:2}
  dialog .linha-rapida .modelo-placa{grid-column:1}
  dialog .op-qtd input{width:40px}
}
:host{--t:#1c232b;--m:#626b78;--b:#dfe4e9;--bg:#f5f6f8;--yellow:#ffcb26;--verde:#095b53;font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
h2{font-size:clamp(23px,2vw,29px)}h3{font-size:17px}button,input,select,textarea{border-radius:8px}button:not(:disabled):hover{border-color:#b7c1ca}
.summary{gap:1px;border-radius:12px;background:var(--b);margin:18px 0}
button.metric{justify-content:flex-start;text-align:left;gap:13px;border-radius:0;border:0;padding:15px 17px;background:white}
button.metric span+span{display:block;text-align:left;width:auto;height:auto;background:transparent;line-height:1.4;color:var(--t);font-weight:450;flex:1}
button.metric span:first-child{background:#f3f5f7;border-radius:9px}
button.metric:nth-child(2) span:first-child{color:#975611;background:#fff3d8}
button.metric:nth-child(3) span:first-child{color:#4569a1;background:#eef3ff}
button.metric:nth-child(4) span:first-child{color:#136c5b;background:#e5f5ed}
button.metric:hover{background:#f8f9fa}
button.metric[aria-pressed=true]{box-shadow:inset 0 -3px var(--yellow);background:#fffbeb}
button.metric:focus-visible{outline-offset:-3px}button.metric b{font-variant-numeric:tabular-nums;letter-spacing:-.65px}
.filters{grid-template-columns:repeat(5,minmax(0,1fr));background:white;border:1px solid var(--b);border-radius:11px;margin-bottom:14px;padding:13px;align-items:end}
.filters input,.filters select{min-width:0}
.pd-buscar{display:flex;align-items:center;gap:8px;min-width:0}
.pd-buscar button{flex:none}.pd-buscar button[aria-expanded=true]{background:#edf1f5}
.ferramentas{margin-bottom:15px;gap:10px}
.ferramentas nav{background:#e7ebef;padding:4px}.ferramentas nav button{color:#495666}
.ferramentas nav button[aria-pressed=true]{color:var(--t)}
.lane{background:#e9edf1;border-radius:12px;min-height:200px}
.card{border-color:#dde3e9;border-radius:10px;box-shadow:0 1px 2px #1c2d3910}
.card b{font-weight:670}.card footer{border-color:#e9edf1}.card .block{color:#205b56;font-size:13px;font-weight:550}
.empty{color:#5f6b78;border-color:#c3ccd5}
.table th{background:#f7f8fa}
#rapido{font-size:12px;color:#095b53}#rapido .inline{align-items:end;flex-wrap:wrap}#rapido label{flex:1;min-width:min(100%,180px)}
#duplicado button{margin:4px}
dialog .aux-ficha .inline{flex-wrap:wrap}dialog .aux-ficha .inline select{flex:1;min-width:120px}
dialog main{scroll-padding-bottom:10px}
@media(max-width:1160px){.filters{grid-template-columns:repeat(3,minmax(0,1fr))}.metric span:first-child{display:none}button.metric{padding:13px}}
@media(max-width:840px){.summary{grid-template-columns:1fr 1fr}button.metric{padding:10px 14px}.metric span:first-child{display:grid}.pd-buscar{width:100%}.pd-buscar input{min-width:0}}
@media(max-width:620px){.filters{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.filters input,.filters select,.pd-buscar input{font-size:16px}.pd-buscar input::placeholder{font-size:13px}button.metric{gap:7px;padding:11px}.summary{margin:12px 0}.metric small{font-size:11px}.board{grid-auto-columns:89%}.ferramentas{margin-bottom:12px}dialog>footer{padding-bottom:calc(env(safe-area-inset-bottom) + 12px)}}
@media(max-width:435px){button.metric span:first-child{display:none}button.metric b{font-size:18px}.title:has(>h2) .actions{width:100%}.title:has(>h2) button.primary{margin-left:auto}}
@media print{.ferramentas,.filters,.actions,.footnote{display:none}.board{display:block}.lane{break-inside:avoid;min-height:0}.table{overflow:visible;max-height:none}dialog[open]{position:static;overflow:visible}}
`;
