const examples = [
  {
    slug: "am_contra_heart_peripheral",
    title: "AM Contra - Heart Peripheral",
    stems: ["vocals", "bass", "drums"]
  },
  {
    slug: "cristina_vane_so_easy",
    title: "Cristina Vane - So Easy",
    stems: ["vocals", "bass", "drums"]
  }
];

const variants = [
  ["input", "Input"],
  ["target", "Target"],
  ["pred", "LDWT"]
];

const container = document.getElementById("examples");

examples.forEach((example) => {
  example.stems.forEach((stem) => {
    const panel = document.createElement("article");
    panel.className = "example";

    const title = document.createElement("h3");
    title.textContent = stem.charAt(0).toUpperCase() + stem.slice(1);
    panel.appendChild(title);

    const subtitle = document.createElement("p");
    subtitle.className = "track-title";
    subtitle.textContent = example.title;
    panel.appendChild(subtitle);

    variants.forEach(([key, label]) => {
      const row = document.createElement("div");
      row.className = "player-row";

      const rowLabel = document.createElement("span");
      rowLabel.textContent = label;
      row.appendChild(rowLabel);

      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = `./assets/audio/${example.slug}/${stem}_${key}.wav`;
      row.appendChild(audio);

      panel.appendChild(row);
    });

    container.appendChild(panel);
  });
});

