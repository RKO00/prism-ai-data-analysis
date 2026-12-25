const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const fmt=(x,compact=false)=>x===null||x===undefined?"—":new Intl.NumberFormat("en-US",{maximumFractionDigits:compact?1:2,notation:compact?"compact":"standard"}).format(x);
let dataset=null, current=null, chartType="line", analysisToken=0, filterToken=0, insightToken=0, lastInsight=null, loading=false;
async function api(path,opts){const r=await fetch(path,opts);const d=await r.json();if(!r.ok)throw Error(typeof d.detail==="string"?d.detail:"Request failed.");return d;}
const post=(path,body)=>api(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
function notice(text,type=""){const n=$("notice");n.textContent=text;n.className=type;n.hidden=!text;}
function options(select,values,defaultValue){select.replaceChildren();for(const e of values){const [value,label]=Array.isArray(e)?e:[e,e];const o=el("option",label);o.value=value;select.append(o);}if(defaultValue!==undefined&&values.some(e=>(Array.isArray(e)?e[0]:e)===defaultValue))select.value=defaultValue;}
function query(){return {metric:$("metric").value,group:$("group").value,aggregation:$("aggregation").value,filter_column:$("filter").value&&$("filtervalue").selectedIndex>0?$("filter").value:null,filter_value:$("filtervalue").selectedIndex>0?$("filtervalue").value:null,version:dataset.version};}
function clearInsight(){insightToken++;lastInsight=null;$("report").disabled=true;const n=$("airesult");n.replaceChildren(el("h3","What's driving performance?"),el("p","Ask Prism to explain the current metrics."));for(const [text,q] of [["Summarize performance ↗","Summarize the strongest and weakest groups and suggest next steps."],["حلل النتائج بالعربية ↗","حلل النتائج الحالية باللغة العربية وقدم توصيات عملية دون اختلاق أرقام."]]){const b=el("button",text,"suggest");b.type="button";b.onclick=()=>{$("question").value=q;$("question").focus();};n.append(b);}}
function renderProfile(d){
  dataset=d;$("datasetname").textContent=d.name;$("demo").hidden=!d.demo;
  $("shape").textContent=fmt(d.rows)+" rows · "+d.columns+" columns";
  $("missing").textContent=fmt(d.missing);$("duplicates").textContent=fmt(d.duplicates);
  const numeric=d.fields.filter(f=>f.kind==="numeric").map(f=>f.name);
  const groups=d.fields.filter(f=>f.kind!=="numeric").map(f=>f.name);
  const categories=d.fields.filter(f=>f.kind==="category"&&f.unique<=500).map(f=>f.name);
  options($("metric"),numeric.length?numeric:[["","No numeric columns"]],numeric.find(n=>/revenue|sales|المبيعات|الإيراد/i.test(n)));
  options($("group"),groups.length?groups:d.fields.map(f=>f.name),d.fields.find(f=>f.kind==="date")?.name);
  options($("filter"),[["","No filter"],...categories],"");
  options($("filtervalue"),[["","All values"]]);$("filtervalue").disabled=true;
  $("aggregation").value=numeric.length?"sum":"count";
  $("aggregation").querySelectorAll("option").forEach(o=>o.disabled=!numeric.length&&o.value!=="count");
  $("metric").disabled=!numeric.length;
  const table=$("table");table.replaceChildren();
  const thead=el("thead"),hr=el("tr");for(const f of d.fields){const th=el("th",f.name);th.scope="col";hr.append(th);}thead.append(hr);table.append(thead);
  const tbody=el("tbody");for(const row of d.preview){const tr=el("tr");for(const v of row){const td=el("td",v===null?"—":String(v));td.title=v===null?"Missing":String(v);tr.append(td);}tbody.append(tr);}table.append(tbody);
  $("quality").replaceChildren();for(const field of d.fields){const r=el("div",undefined,"field");const info=el("b",field.name);const meta=el("small",field.kind+" · "+field.missing+" missing",field.missing?"warn":"");r.append(info,meta);$("quality").append(r);}
  clearInsight();analyze(true);
}
async function analyze(resetChart=false){
  if(!dataset)return;
  const token=++analysisToken;current=null;$("export").disabled=true;$("ask").disabled=true;clearInsight();
  try{const data=await post("/api/analyze",query());if(token!==analysisToken)return;current=data;
    if(resetChart)chartType=data.chronological?"line":"bar";
    $("chartmode").textContent=chartType==="line"?"Switch to bars":"Switch to line";
    const measure=data.aggregation==="count"?"Row count":(data.aggregation==="sum"?"Total ":"Average ")+data.metric;
    $("metriclabel").textContent=measure;$("overall").textContent=fmt(data.overall);
    $("metricnote").textContent=data.filter?data.filter.column+" = "+data.filter.value:"Current selection";
    $("rows").textContent=fmt(data.rows);$("valid").textContent=fmt(data.valid_records)+" valid measure values";
    $("average").textContent=fmt(data.average);$("maximum").textContent=fmt(data.maximum);
    $("charttitle").textContent=measure+" by "+data.group;
    $("chartsubtitle").textContent=data.chronological?"Monthly aggregation":"Grouped results, highest first";
    $("legend").textContent=measure;$("shown").textContent=data.groups.length+" of "+data.groups_total+" groups";
    $("groupvalues").replaceChildren();for(const g of data.groups){const item=el("span",undefined,"group-item");item.append(document.createTextNode(g.label),el("strong",fmt(g.value)));$("groupvalues").append(item);}
    draw();$("export").disabled=false;$("ask").disabled=false;notice("");
  }catch(e){if(token===analysisToken){notice(e.message,"error");draw();}}
}
$("metric").onchange=()=>analyze();$("aggregation").onchange=()=>{$("metric").disabled=$("aggregation").value==="count";analyze();};$("group").onchange=()=>analyze(true);$("filtervalue").onchange=()=>analyze();
$("filter").onchange=async()=>{const token=++filterToken,field=$("filter").value;options($("filtervalue"),[["","All values"]]);$("filtervalue").disabled=true;if(field){try{const d=await api("/api/filter?column="+encodeURIComponent(field)+"&version="+dataset.version);if(token!==filterToken)return;options($("filtervalue"),[["","All values"],...d.values]);$("filtervalue").disabled=false;}catch(e){notice(e.message,"error");}}if(token===filterToken)analyze();};
$("chartmode").onclick=()=>{chartType=chartType==="line"?"bar":"line";$("chartmode").textContent=chartType==="line"?"Switch to bars":"Switch to line";draw();};
function draw(){
  const c=$("chart"),r=c.getBoundingClientRect(),w=r.width,h=r.height;if(!w||!h)return;
  const dpi=window.devicePixelRatio||1;c.width=Math.round(w*dpi);c.height=Math.round(h*dpi);const ctx=c.getContext("2d");ctx.scale(dpi,dpi);ctx.clearRect(0,0,w,h);
  if(!current||!current.groups.length){ctx.fillStyle="#78869a";ctx.font="13px Segoe UI";ctx.textAlign="center";ctx.fillText("No values for this selection",w/2,h/2);return;}
  const data=current.groups,values=data.map(x=>x.value),lo=Math.min(0,...values),hi=Math.max(0,...values);
  const min=lo, max=hi===lo?lo+1:hi, pad={l:59,r:15,t:14,b:44};const pw=Math.max(1,w-pad.l-pad.r),ph=Math.max(1,h-pad.t-pad.b);
  const Y=v=>pad.t+(max-v)/(max-min)*ph;const X=i=>pad.l+(i+.5)*pw/data.length;
  ctx.font="11px Segoe UI";ctx.textAlign="right";ctx.textBaseline="middle";
  for(let i=0;i<=4;i++){const v=min+(max-min)*i/4,y=Y(v);ctx.strokeStyle="#e6ebf2";ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();ctx.fillStyle="#718097";ctx.fillText(fmt(v,true),pad.l-8,y);}
  ctx.strokeStyle="#c1ccda";ctx.beginPath();ctx.moveTo(pad.l,Y(0));ctx.lineTo(w-pad.r,Y(0));ctx.stroke();
  if(chartType==="bar"){
    const bw=Math.min(42,pw/data.length*.57);for(let i=0;i<data.length;i++){const y=Y(values[i]),z=Y(0);ctx.fillStyle="#2b63d5";ctx.fillRect(X(i)-bw/2,Math.min(y,z),bw,Math.max(1,Math.abs(y-z)));}
  }else{
    if(data.length>1){const gradient=ctx.createLinearGradient(0,pad.t,0,h-pad.b);gradient.addColorStop(0,"#2b63d528");gradient.addColorStop(1,"#2b63d503");ctx.beginPath();ctx.moveTo(X(0),Y(0));for(let i=0;i<data.length;i++)ctx.lineTo(X(i),Y(values[i]));ctx.lineTo(X(data.length-1),Y(0));ctx.closePath();ctx.fillStyle=gradient;ctx.fill();ctx.beginPath();for(let i=0;i<data.length;i++){if(i===0)ctx.moveTo(X(i),Y(values[i]));else ctx.lineTo(X(i),Y(values[i]));}ctx.strokeStyle="#2458ce";ctx.lineWidth=2.5;ctx.stroke();}
    for(let i=0;i<data.length;i++){ctx.beginPath();ctx.arc(X(i),Y(values[i]),3.5,0,2*Math.PI);ctx.fillStyle="#fff";ctx.fill();ctx.strokeStyle="#2458ce";ctx.lineWidth=2;ctx.stroke();}
  }
  ctx.fillStyle="#687990";ctx.font="10px Segoe UI";ctx.textAlign="center";const step=Math.max(1,Math.ceil(data.length/Math.max(2,Math.floor(pw/65))));
  for(let i=0;i<data.length;i+=step){let label=data[i].label;if(current.chronological&&/^\d{4}-\d{2}$/.test(label))label=new Date(label+"-01T00:00:00Z").toLocaleDateString("en-US",{month:"short",year:"2-digit",timeZone:"UTC"});if(label.length>11)label=label.slice(0,10)+"…";ctx.fillText(label,X(i),h-pad.b+17);}
  c.setAttribute("aria-label",current.group+" chart: "+data.map(g=>g.label+" "+fmt(g.value)).join(", "));
}
new ResizeObserver(draw).observe($("chart").parentElement);
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=el("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
function csvCell(x){let s=String(x??"");if(typeof x==="string"&&/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
$("export").onclick=()=>{if(current){const rows=[[current.group,current.aggregation+" "+current.metric],...current.groups.map(g=>[g.label,g.value])];download("prism-analysis.csv","\uFEFF"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n"),"text/csv;charset=utf-8");}};
$("provider").onchange=()=>{$("consentlabel").hidden=$("provider").value==="ollama";$("consent").checked=false;};
$("aiform").onsubmit=async e=>{e.preventDefault();if(!current)return;const question=$("question").value.trim(),provider=$("provider").value;if(!question)return;
  if(provider!=="ollama"&&!$("consent").checked){notice("Enable cloud consent or choose Ollama.","error");return;}
  const token=++insightToken;$("ask").disabled=true;$("report").disabled=true;$("airesult").replaceChildren(el("p","Analyzing computed aggregates…"));lastInsight=null;
  try{const d=await post("/api/insights",{...query(),question,provider,allow_cloud:$("consent").checked});if(token!==insightToken)return;
    $("airesult").replaceChildren(el("span",d.provider,"answer-provider"),el("div",d.answer,"answer"));lastInsight=d;$("report").disabled=false;
  }catch(e){if(token===insightToken)$("airesult").replaceChildren(el("p",e.message));}
  finally{if(token===insightToken)$("ask").disabled=false;}
};
$("report").onclick=()=>{if(lastInsight)download("prism-insight.md","# Prism analysis report\n\nProvider: "+lastInsight.provider+"\n\n"+lastInsight.answer+"\n\n## Computed aggregates\n\n"+JSON.stringify(lastInsight.metrics,null,2),"text/markdown");};
$("upload").onclick=()=>$("file").click();
async function loadNew(url,options){if(loading)return;loading=true;$("upload").disabled=true;$("reset").disabled=true;notice("Loading dataset…");try{const d=await api(url,options);filterToken++;renderProfile(d);}catch(e){notice(e.message,"error");}finally{loading=false;$("upload").disabled=false;$("reset").disabled=false;}}
$("file").onchange=()=>{const f=$("file").files[0];$("file").value="";if(!f)return;const fd=new FormData();fd.append("file",f);loadNew("/api/dataset",{method:"POST",body:fd});};
$("reset").onclick=()=>loadNew("/api/demo",{method:"POST"});
(async()=>{try{const s=await api("/api/status");$("status").textContent="API online";$("statusdot").classList.add("online");renderProfile(await api("/api/dataset"));}catch(e){$("status").textContent="API unavailable";notice(e.message,"error");}})();
