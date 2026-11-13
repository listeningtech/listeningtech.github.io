# GIRNet supplementary site

Interactive supplementary material for **GIRNet: Directed-Graph Learning for Interpretable Microphone Bleed Reduction**.

The page is intentionally more than an audio list. It connects three pieces of evidence:

1. an interactive directed bleed matrix whose rows are receiving microphones and columns are leaking sources;
2. synchronized A/B audio for GIRNet, Attention, matched HTDemucs, contaminated input, and reference;
3. fixed-weight graph interventions showing that edge direction changes the separator output.

## Local preview

Serve this directory with any static HTTP server, for example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Data notes

- Controlled audio is a five-second heterogeneous convolutive MUSDB18HQ example. Every signal for a receiver uses one shared gain.
- Saraga examples have no clean references and are for qualitative inspection only.
- Saraga graph values are calibrated model scores, not measured acoustic transfer gains or contamination percentages.
- Aggregate metrics and graph statistics are copied from the evaluation artifacts in the public GIRNet code repository.

## Authors

Rajesh Rameshbabu, Santhosh Reddy, Ryan M. Corey, and Padmanabhan Rajan.
