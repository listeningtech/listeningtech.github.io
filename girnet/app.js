const matrices = {
  controlled: {
    names: ["Vocals", "Drums", "Bass", "Other"],
    true: [[null,-39.97,-34.66,-1.13],[-12.70,null,-21.33,-16.15],[-38.60,-27.22,null,-11.38],[-31.79,-8.94,-4.41,null]],
    predicted: [[null,-38.53,-32.41,-3.64],[-13.56,null,-14.67,-14.71],[-13.66,-22.56,null,-10.80],[-17.02,-19.15,-4.32,null]],
    title: "One mixture, twelve directed paths",
    copy: "A five-second convolutive MUSDB18HQ test example. Each of the twelve path levels is drawn independently from −40 to 0 dB before rendering; GIRNet predicts its matrix from the contaminated waveforms only.",
    metrics: [["Path levels", "i.i.d., −40 to 0 dB"],["RT60", "0.8 s"],["This example SI-SDRi", "10.05 dB"],["Test-set mean", "6.32 dB"]],
    caution: "True and predicted levels are shown in dB. Predictions preserve much of the ordering but compress the physical range."
  },
  saraga: {
    names: ["Vocals", "Violin", "Mridangam", "Ghatam"],
    predicted: [[null,-21.63,-19.85,-20.47],[-20.30,null,-19.78,-22.97],[-22.01,-23.99,null,-21.04],[-20.41,-20.67,-15.90,null]],
    title: "Population-median real-recording graph",
    copy: "Median calibrated graph scores across 900 segments from 46 Saraga recordings. Click a cell to identify the leaking source and receiving microphone.",
    metrics: [["Recordings", "46"],["Concerts", "5"],["Segments", "900"]],
    caution: "These are model-derived calibrated scores—not measured transfer gains or contamination percentages."
  }
};

let matrixSet = "controlled", matrixView = "true", selectedEdge = [1,2];
const positions = [[250,60],[405,200],[250,345],[95,200]];
const matrixEl = document.querySelector("#matrix");
const edgeGroup = document.querySelector("#graph-edges");
const nodeGroup = document.querySelector("#graph-nodes");

function strengthColor(db){
  const t=Math.max(0,Math.min(1,(db+40)/40));
  if(t>.74) return `rgb(255,${Math.round(128+50*(1-t))},102)`;
  return `rgb(${Math.round(31+45*t)},${Math.round(83+141*t)},${Math.round(91+102*t)})`;
}
function pathFor(sender,receiver){
  const [sx,sy]=positions[sender], [rx,ry]=positions[receiver];
  const dx=rx-sx,dy=ry-sy,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
  const start=[sx+ux*42,sy+uy*42],end=[rx-ux*52,ry-uy*52];
  const bend=(sender<receiver?1:-1)*22, mx=(start[0]+end[0])/2-uy*bend,my=(start[1]+end[1])/2+ux*bend;
  return `M${start[0]} ${start[1]} Q${mx} ${my} ${end[0]} ${end[1]}`;
}
function renderMatrix(){
  const data=matrices[matrixSet], view=matrixSet==="saraga"?"predicted":matrixView, values=data[view];
  matrixEl.innerHTML=`<span class="label"></span>${data.names.map(n=>`<span class="label">${n}</span>`).join("")}`;
  data.names.forEach((receiver,i)=>{
    matrixEl.insertAdjacentHTML("beforeend",`<span class="label">${receiver}</span>`);
    data.names.forEach((sender,j)=>{
      const value=values[i][j], diagonal=value===null, selected=i===selectedEdge[0]&&j===selectedEdge[1];
      const button=document.createElement("button"); button.type="button"; button.className=`${diagonal?"diagonal":""} ${selected?"selected":""}`;
      button.textContent=diagonal?"—":`${value.toFixed(1)} dB`;
      button.setAttribute("aria-label",diagonal?`${receiver} direct path`:`${sender} leaking into ${receiver}: ${value.toFixed(1)} dB`);
      if(!diagonal){button.style.background=strengthColor(value);button.onclick=()=>{selectedEdge=[i,j];renderMatrix();};}
      else button.disabled=true;
      matrixEl.appendChild(button);
    });
  });
  document.querySelector("#matrix-context").innerHTML=`<h3>${data.title}</h3><p>${data.copy}</p>`;
  document.querySelector("#matrix-metrics").innerHTML=data.metrics.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  document.querySelector("#matrix-caution").textContent=data.caution;
  renderGraph(values,data.names,view);
}
function renderGraph(values,names,view){
  edgeGroup.innerHTML=""; nodeGroup.innerHTML="";
  const edges=[]; values.forEach((row,i)=>row.forEach((v,j)=>{if(v!==null)edges.push({i,j,v});}));
  edges.sort((a,b)=>a.v-b.v).forEach(({i,j,v})=>{
    const p=document.createElementNS("http://www.w3.org/2000/svg","path");
    p.setAttribute("d",pathFor(j,i));p.setAttribute("class",`graph-edge ${i===selectedEdge[0]&&j===selectedEdge[1]?"selected":""}`);
    p.style.stroke=strengthColor(v);p.style.color=strengthColor(v);p.style.strokeWidth=String(1.2+5*Math.max(0,(v+40)/40));
    edgeGroup.appendChild(p);
  });
  names.forEach((name,i)=>{const [x,y]=positions[i],g=document.createElementNS("http://www.w3.org/2000/svg","g");g.setAttribute("class",`graph-node ${selectedEdge.includes(i)?"selected":""}`);g.setAttribute("transform",`translate(${x} ${y})`);g.innerHTML=`<circle r="40"/><text y="2">${name[0]}</text><text class="sub" y="58">${name}</text>`;nodeGroup.appendChild(g);});
  const [receiver,sender]=selectedEdge, value=values[receiver][sender];
  document.querySelector("#edge-readout").innerHTML=`<strong>${names[sender]} → ${names[receiver]} microphone</strong><br>${view==="true"?"constructed path":"model score"}: ${value.toFixed(2)} dB`;
}
document.querySelectorAll("[data-matrix-set]").forEach(b=>b.onclick=()=>{matrixSet=b.dataset.matrixSet;matrixView=matrixSet==="saraga"?"predicted":"true";selectedEdge=matrixSet==="saraga"?[3,2]:[1,2];document.querySelectorAll("[data-matrix-set]").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".matrix-view").forEach(x=>{x.disabled=matrixSet==="saraga";x.classList.toggle("active",x.dataset.matrixView===matrixView);});renderMatrix();});
document.querySelectorAll("[data-matrix-view]").forEach(b=>b.onclick=()=>{matrixView=b.dataset.matrixView;document.querySelectorAll("[data-matrix-view]").forEach(x=>x.classList.toggle("active",x===b));renderMatrix();});

const audioSets={
  controlled:{receivers:["vocals","drums","bass","other"],variants:["input","girnet","attention","htdemucs","reference"],base:"assets/audio/heterogeneous",note:"Motor Tapes – Shore · 5 s · RT60 0.8 s · twelve independently drawn path levels · this example 10.05 dB SI-SDRi (test mean 6.32 dB)."},
  saraga1:{receivers:["vocals","violin","mridangam","ghatam"],variants:["input","girnet"],base:"assets/audio/saraga/concert1",note:"A. V. K. Rajasimhan at Arkay · Nera Nammiti · real close microphones · no clean reference · mean of six fine-tuned models."},
  saraga2:{receivers:["vocals","violin","mridangam","ghatam"],variants:["input","girnet"],base:"assets/audio/saraga/concert2",note:"Akkarai Sisters at Arkay · Brova Barama · real close microphones · no clean reference · mean of six fine-tuned models."}
};
const labels={input:"Contaminated input",girnet:"GIRNet",attention:"Attention",htdemucs:"HTDemucs",reference:"Clean reference"};
let audioSet="controlled",receiver="vocals",variant="input"; const player=document.querySelector("#compare-player");
function renderAudioControls(){
  const data=audioSets[audioSet]; if(!data.receivers.includes(receiver))receiver=data.receivers[0];if(!data.variants.includes(variant))variant=data.variants[0];
  document.querySelector("#receiver-buttons").innerHTML=data.receivers.map(x=>`<button data-receiver="${x}" class="${x===receiver?"active":""}">${x[0].toUpperCase()+x.slice(1)}</button>`).join("");
  document.querySelector("#variant-buttons").innerHTML=data.variants.map(x=>`<button data-variant="${x}" class="${x===variant?"active":""}">${labels[x]}</button>`).join("");
  document.querySelectorAll("[data-receiver]").forEach(b=>b.onclick=()=>{receiver=b.dataset.receiver;switchAudio();renderAudioControls();});
  document.querySelectorAll("[data-variant]").forEach(b=>b.onclick=()=>{variant=b.dataset.variant;switchAudio();renderAudioControls();});
  document.querySelector("#audio-note").textContent=data.note;document.querySelector("#now-playing-label").textContent=`${receiver[0].toUpperCase()+receiver.slice(1)} · ${labels[variant]}`;
}
function switchAudio(){
  const t=Number.isFinite(player.currentTime)?player.currentTime:0,playing=!player.paused; const data=audioSets[audioSet];
  player.src=`${data.base}/${receiver}_${variant}.wav`;player.load();
  player.addEventListener("loadedmetadata",()=>{player.currentTime=Math.min(t,Math.max(0,player.duration-.05));if(playing)player.play().catch(()=>{});},{once:true});
}
document.querySelectorAll("[data-audio-set]").forEach(b=>b.onclick=()=>{audioSet=b.dataset.audioSet;receiver=audioSets[audioSet].receivers[0];variant=audioSets[audioSet].variants[0];document.querySelectorAll("[data-audio-set]").forEach(x=>x.classList.toggle("active",x===b));switchAudio();renderAudioControls();});

const interventions=[{name:"Oracle",value:6.423,delta:"+0.108"},{name:"Predicted",value:6.316,delta:"reference"},{name:"Uniform",value:5.090,delta:"−1.226"},{name:"Shuffled",value:3.423,delta:"−2.893"},{name:"Transposed",value:2.688,delta:"−3.628"},{name:"Zero",value:0.610,delta:"−5.706"}];
document.querySelector("#intervention-bars").innerHTML=interventions.map(x=>{const zero=65,span=32,width=Math.abs(x.value)*span/8,left=x.value>=0?zero:zero-width;return `<div class="bar-row"><span>${x.name}</span><div class="bar-track"><i class="bar-zero"></i><i class="bar-fill ${x.value<0?"negative":""}" style="left:${left}%;width:${width}%"></i></div><strong>${x.value.toFixed(3)}</strong></div>`;}).join("");

renderMatrix();renderAudioControls();switchAudio();
