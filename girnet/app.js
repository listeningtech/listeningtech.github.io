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

const audioSets={
  controlled:{receivers:["vocals","drums","bass","other"],variants:["input","girnet","attention","htdemucs","reference"],base:"assets/audio/heterogeneous",note:"Motor Tapes – Shore · 5 s · RT60 0.8 s · twelve independently drawn path levels · this example 10.05 dB SI-SDRi (test mean 6.32 dB)."},
  saraga1:{receivers:["vocals","violin","mridangam","ghatam"],variants:["input","girnet"],base:"assets/audio/saraga/concert1",note:"A. V. K. Rajasimhan at Arkay · Nera Nammiti · real close microphones · no clean reference · mean of six fine-tuned models."},
  saraga2:{receivers:["vocals","violin","mridangam","ghatam"],variants:["input","girnet"],base:"assets/audio/saraga/concert2",note:"Akkarai Sisters at Arkay · Brova Barama · real close microphones · no clean reference · mean of six fine-tuned models."}
};
const interventions=[{name:"Oracle",value:6.423,delta:"+0.108"},{name:"Predicted",value:6.316,delta:"reference"},{name:"Uniform",value:5.090,delta:"−1.226"},{name:"Shuffled",value:3.423,delta:"−2.893"},{name:"Transposed",value:2.688,delta:"−3.628"},{name:"Zero",value:0.610,delta:"−5.706"}];

const find = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];
const labels = { input: "Input", girnet: "GIRNet", attention: "Attention", htdemucs: "HTDemucs", reference: "Reference" };
const player = find("#compare-player");
const canvas = find("#waveform");
const svg = "http://www.w3.org/2000/svg";
let matrixSet = "controlled";
let matrixView = "true";
let selectedEdge = [0, 3];
let audioSet = "controlled";
let receiver = "vocals";
let variant = "input";
let pendingSwitch = null;
let peaks = null;
let waveformRequest;
let audioContext;

function markSelected(button, selected) {
  button.classList.toggle("active", selected);
  button.setAttribute("aria-pressed", String(selected));
}

function cellColor(value, difference) {
  const strength = difference ? Math.min(Math.abs(value) / 25, 1) : Math.max(0, Math.min((value + 40) / 40, 1));
  const hue = difference && value > 0 ? 24 : difference ? 221 : 160;
  return `hsl(${hue} 43% ${96 - 30 * strength}%)`;
}

function selectEdge(row, column, restoreFocus = false) {
  selectedEdge = [row, column];
  renderMatrix();
  if (restoreFocus) find(`[data-edge="${row}-${column}"]`).focus({ preventScroll: true });
  if (matrixSet === "controlled" && audioSet === "controlled") {
    selectAudio(matrices.controlled.names[row].toLowerCase(), variant);
  }
}

function renderMatrix() {
  const data = matrices[matrixSet];
  const difference = matrixView === "error";
  const values = difference
    ? data.predicted.map((row, i) => row.map((value, j) => value === null ? null : value - data.true[i][j]))
    : data[matrixView];
  const matrix = find("#matrix");
  matrix.replaceChildren();
  function label(name) {
    const span = document.createElement("span");
    span.className = "label";
    span.textContent = name;
    matrix.append(span);
  }
  label("Mic / Src");
  data.names.forEach(label);
  values.forEach((row, i) => {
    label(data.names[i]);
    row.forEach((value, j) => {
      const button = document.createElement("button");
      const selected = i === selectedEdge[0] && j === selectedEdge[1];
      button.type = "button";
      button.disabled = value === null;
      button.className = value === null ? "diagonal" : selected ? "selected" : "";
      button.textContent = value === null ? "—" : `${difference && value > 0 ? "+" : ""}${value.toFixed(1)}`;
      if (value !== null) {
        button.style.background = cellColor(value, difference);
        button.dataset.edge = `${i}-${j}`;
        button.setAttribute("aria-label", `${data.names[j]} into ${data.names[i]}, ${button.textContent} dB`);
        button.setAttribute("aria-pressed", String(selected));
        button.onclick = () => selectEdge(i, j, true);
      }
      matrix.append(button);
    });
  });
  find("#matrix-context").innerHTML = `<h3>${data.title}</h3><p>${data.copy}</p>`;
  find("#matrix-metrics").innerHTML = data.metrics.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
  find("#matrix-caution").textContent = data.caution;
  find("#matrix-scale").textContent = difference
    ? "Error (dB) · blue underestimates, orange overestimates"
    : matrixSet === "saraga" ? "Calibrated graph score (dB) · darker is stronger" : "Path level (dB) · darker is stronger";
  all("[data-matrix-set]").forEach(button => markSelected(button, button.dataset.matrixSet === matrixSet));
  all("[data-matrix-view]").forEach(button => {
    button.hidden = matrixSet === "saraga";
    markSelected(button, button.dataset.matrixView === matrixView);
  });
  renderEdge(data);
}

function renderEdge(data) {
  const [i, j] = selectedEdge;
  const name = `${data.names[j]} → ${data.names[i]} microphone`;
  const estimated = data.predicted[i][j];
  const truth = data.true?.[i][j];
  const gap = estimated - truth;
  find("#edge-readout").innerHTML = `<strong>${name}</strong><br>${truth === undefined
    ? `Calibrated score ${estimated.toFixed(2)} dB`
    : `True ${truth.toFixed(2)} dB · Estimated ${estimated.toFixed(2)} dB<br>Error ${gap > 0 ? "+" : ""}${gap.toFixed(2)} dB`}`;
  const graph = find("#graph");
  graph.setAttribute("viewBox", "0 0 500 190");
  graph.setAttribute("aria-label", name);
  const path = document.createElementNS(svg, "path");
  path.setAttribute("d", "M132 75 H365");
  path.setAttribute("class", "graph-edge");
  path.style.stroke = "#00634f";
  path.style.strokeWidth = "4";
  find("#graph-edges").replaceChildren(path);
  find("#graph-nodes").innerHTML = [[85, j], [415, i]].map(([x, index]) =>
    `<g class="graph-node selected" transform="translate(${x} 75)"><circle r="41"/><text>${data.names[index][0]}</text><text class="sub" y="78">${data.names[index]}</text></g>`
  ).join("");
}

function setMatrix(dataset) {
  matrixSet = dataset;
  matrixView = dataset === "controlled" ? "true" : "predicted";
  selectedEdge = dataset === "controlled" ? [matrices.controlled.names.indexOf(receiver[0].toUpperCase() + receiver.slice(1)), 3] : [3, 2];
  if (selectedEdge[0] < 0) selectedEdge[0] = 0;
  if (selectedEdge[0] === selectedEdge[1]) selectedEdge[1] = 0;
  renderMatrix();
}

all("[data-matrix-set]").forEach(button => button.onclick = () => setMatrix(button.dataset.matrixSet));
all("[data-matrix-view]").forEach(button => button.onclick = () => {
  matrixView = button.dataset.matrixView;
  renderMatrix();
});
find("#reverse-edge").onclick = () => selectEdge(selectedEdge[1], selectedEdge[0]);

function options(container, values, active, label, select) {
  const group = find(container);
  if (group.dataset.values !== values.join(",")) {
    group.dataset.values = values.join(",");
    group.replaceChildren(...values.map(value => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.value = value;
      button.textContent = label(value);
      button.onclick = () => select(value);
      return button;
    }));
  }
  [...group.children].forEach(button => markSelected(button, button.dataset.value === active));
}

function selectAudio(nextReceiver, nextVariant, restart = false) {
  const data = audioSets[audioSet];
  receiver = nextReceiver;
  variant = nextVariant;
  options("#receiver-buttons", data.receivers, receiver, value => value[0].toUpperCase() + value.slice(1), value => {
    if (matrixSet === "controlled" && audioSet === "controlled") {
      const row = data.receivers.indexOf(value);
      const column = selectedEdge[1] === row ? selectedEdge[0] : selectedEdge[1];
      selectEdge(row, column);
    } else {
      selectAudio(value, variant);
    }
  });
  options("#variant-buttons", data.variants, variant, value => labels[value], value => selectAudio(receiver, value));
  find("#audio-note").textContent = data.note;
  find("#now-playing-label").textContent = `${receiver[0].toUpperCase() + receiver.slice(1)} · ${labels[variant]}`;
  const src = `${data.base}/${receiver}_${variant}.wav`;
  if (player.getAttribute("src") === src) return;
  pendingSwitch = {
    time: restart ? 0 : pendingSwitch?.time ?? player.currentTime,
    playing: !restart && (pendingSwitch?.playing ?? !player.paused)
  };
  find("#audio-error").textContent = "";
  player.src = src;
  loadWaveform(src);
}

player.addEventListener("loadedmetadata", () => {
  if (!pendingSwitch) return;
  const { time, playing } = pendingSwitch;
  pendingSwitch = null;
  player.currentTime = Math.min(time, Math.max(0, player.duration - .02));
  if (playing) player.play().catch(() => { find("#audio-error").textContent = "Press play to resume."; });
});
player.addEventListener("error", () => {
  pendingSwitch = null;
  find("#audio-error").textContent = "This clip could not load. Select another output to continue.";
});
find("#audio-example").onchange = event => {
  audioSet = event.target.value;
  selectAudio(audioSets[audioSet].receivers[0], "input", true);
  setMatrix(audioSet === "controlled" ? "controlled" : "saraga");
};
find("#loop").onclick = event => {
  player.loop = !player.loop;
  event.currentTarget.setAttribute("aria-pressed", String(player.loop));
};

async function loadWaveform(src) {
  waveformRequest?.abort();
  waveformRequest = new AbortController();
  const { signal } = waveformRequest;
  peaks = null;
  drawWaveform();
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  try {
    audioContext ??= new Context();
    const response = await fetch(src, { signal });
    if (!response.ok) return;
    const audio = await audioContext.decodeAudioData(await response.arrayBuffer());
    if (signal.aborted) return;
    const samples = audio.getChannelData(0);
    peaks = Array.from({ length: 100 }, (_, index) => {
      const start = Math.floor(index * samples.length / 100);
      const end = Math.floor((index + 1) * samples.length / 100);
      let peak = 0;
      for (let sample = start; sample < end; sample++) peak = Math.max(peak, Math.abs(samples[sample]));
      return peak;
    });
    drawWaveform();
  } catch {
    // Native audio controls remain available if waveform decoding fails.
  }
}

function drawWaveform() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  const progress = player.duration ? player.currentTime / player.duration : 0;
  context.fillStyle = "#466c62";
  context.fillRect(0, height / 2, width, 1);
  peaks?.forEach((peak, index) => {
    const step = width / peaks.length;
    const barHeight = Math.max(2, peak * height);
    context.fillStyle = index / peaks.length < progress ? "#a5f1d6" : "#638b81";
    context.fillRect(index * step, (height - barHeight) / 2, Math.max(1, step - 1), barHeight);
  });
}

player.addEventListener("timeupdate", drawWaveform);
window.addEventListener("resize", drawWaveform);
canvas.onclick = event => {
  if (Number.isFinite(player.duration)) player.currentTime = player.duration * event.offsetX / canvas.clientWidth;
};

const interventionChart = find("#intervention-bars");
const detail = document.createElement("p");
detail.id = "intervention-detail";
detail.setAttribute("aria-live", "polite");
const buttons = interventions.map(({ name, value, delta }) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "bar-row";
  button.innerHTML = `<span>${name}</span><span class="bar-track"><span class="bar-fill" style="width:${value / 7 * 100}%"></span></span><strong>${value.toFixed(3)} dB</strong>`;
  button.onclick = () => {
    buttons.forEach(item => markSelected(item, item === button));
    detail.textContent = delta === "reference"
      ? "Predicted graph is the comparison reference."
      : `${name} graph: ${delta} dB SI-SDRi relative to the predicted graph.`;
  };
  return button;
});
interventionChart.append(...buttons, detail);
buttons[1].click();
renderMatrix();
selectAudio(receiver, variant, true);
