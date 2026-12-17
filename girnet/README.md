# GIRNet project page

Project page for **GIRNet: Directed-Graph Learning for Interpretable Microphone Bleed Reduction**
(Rajesh Rameshbabu, Santhosh Reddy, Padmanabhan Rajan, Ryan M. Corey).

- **Listen**: four 5-s examples (two random-level MUSDB18-HQ test mixtures, two Saraga concerts). Switch microphone and system during playback; a spectrogram of the current signal follows the playhead.
- **Spectrograms**: reference, contaminated input, and a selectable estimate on one time axis, log-frequency axis, and absolute dB scale; click a panel to play it from that point.
- **Bleed matrix**: true and estimated matrices, directed graph, per-path readout, and estimated-versus-true scatter, all linked.

Spectrograms are computed in the browser from the WAV files (2048-point Hann STFT, hop 256, 40 Hz–16 kHz log axis, −90 to −20 dB re full scale), so the page needs to be served over HTTP:

```bash
python -m http.server 8000   # then open http://localhost:8000
```

## Data notes

- All signals of one microphone share one gain (no per-file loudness normalization).
- `data.js` holds per-example edge levels and SI-SDRi computed from the float model outputs of the evaluated checkpoints.
- MUSDB example 2 (test mixture 1954) has the highest mean GIRNet SI-SDRi of the 4,500 test mixtures and the lowest graph correlation.
- Saraga examples have no clean reference; their graph values are calibrated model estimates.
