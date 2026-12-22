const W = 1080;
const H = 1350;
const status = document.querySelector("#status");

async function dataUrl(path) {
  const blob = await (await fetch(path)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/** Draws the poster on a canvas. An SVG used as an image cannot load fonts, so they go inside it. */
async function posterImage() {
  const [medium, bold] = await Promise.all(
    ["500Medium", "700Bold"].map((weight) => dataUrl(`/fonts/SpaceGrotesk_${weight}.ttf`)),
  );
  const svg = document.querySelector(".poster svg").cloneNode(true);
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = [[500, medium], [700, bold]]
    .map(([weight, url]) => `@font-face{font-family:"Space Grotesk";font-weight:${weight};src:url(${url})}`)
    .join("");
  svg.prepend(style);
  const source = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    const image = new Image(W, H);
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const context = canvas.getContext("2d");
    // Safari can finish loading the image before the fonts inside it. The second pass has them.
    context.drawImage(image, 0, 0, W, H);
    await new Promise((resolve) => setTimeout(resolve, 150));
    context.drawImage(image, 0, 0, W, H);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty image"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(source);
  }
}

function onClick(button, action) {
  button?.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "";
    try {
      await action(button);
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "That did not work. A screenshot of the poster works too.";
    } finally {
      button.disabled = false;
    }
  });
}

const download = document.querySelector("#download");
onClick(download, async () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await posterImage());
  link.download = download.dataset.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  status.textContent = "Saved. Attach it to your post.";
});

const share = document.querySelector("#share");
if (share && navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] })) {
  share.hidden = false;
  // Phones only allow sharing right after a tap, so the image is ready before it.
  const ready = posterImage();
  ready.catch(() => {});
  onClick(share, async () => {
    const file = new File([await ready], download.dataset.name, { type: "image/png" });
    await navigator.share({ files: [file], text: `${share.dataset.text} ${share.dataset.url}` });
  });
}

for (const form of document.querySelectorAll("form")) {
  form.addEventListener("submit", () => {
    const button = form.querySelector("button");
    button.textContent = "Counting…";
    button.disabled = true;
  });
}
// Coming back with the browser's back button restores the page as it was left.
addEventListener("pageshow", (event) => event.persisted && location.reload());
