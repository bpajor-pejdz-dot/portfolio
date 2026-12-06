import {createRoot} from "react-dom/client";
import type {AdminMediaItem} from "../../apps/web/app/admin/media/media-model";
import {RichPostEditor} from "../../apps/web/app/admin/posts/rich-post-editor";

const mount = document.querySelector<HTMLElement>("#portfolio-rich-editor");
const fallback = document.querySelector<HTMLElement>("#portfolio-markdown-fallback");
const textarea = document.querySelector<HTMLTextAreaElement>("#portfolio-markdown");

if (mount && fallback && textarea) {
  const recover = () => {
    mount.hidden = true;
    fallback.hidden = false;
  };
  const root = createRoot(mount, {onUncaughtError: recover});
  const initialMarkdown = textarea.value;
  const render = (media: AdminMediaItem[] = []) => root.render(<RichPostEditor
    initialMarkdown={initialMarkdown}
    allowInlineMedia
    media={media}
    markdownOnly
    onReady={() => {
      mount.hidden = false;
      fallback.hidden = true;
    }}
    onMarkdownChange={value => {
      textarea.value = value;
    }}
  />);
  async function loadOptions() {
    try {
      const response = await fetch("/admin/media/options",{mode:"same-origin",credentials:"include",redirect:"error",signal:AbortSignal.timeout(6000)});
      if (!response.ok) return;
      const items = await response.json();
      if (Array.isArray(items)) render(items.slice(0,80));
    } catch { /* The regular editor remains usable when media options are unavailable. */ }
  }
  render();
  void loadOptions();
  document.addEventListener("portfolio:media-uploaded",()=>{ void loadOptions(); });
}

const cover = document.querySelector<HTMLElement>("#portfolio-cover");
if (cover) {
  const input = cover.querySelector<HTMLInputElement>("input[type=file]")!;
  const field = cover.querySelector<HTMLSelectElement>("select[name=coverId]")!;
  const status = cover.querySelector<HTMLElement>("[data-cover-status]")!;
  const preview = cover.querySelector<HTMLImageElement>("[data-cover-preview]")!;
  const controls = cover.querySelector<HTMLElement>("[data-cover-controls]")!;
  const remove = cover.querySelector<HTMLButtonElement>("[data-cover-remove]")!;
  const form = field.form!;
  let pending = false;
  controls.hidden = false;
  const showSelected = () => {
    if (field.value) {
      preview.src = "/admin/media/"+field.value;
      preview.hidden = false;
    } else {
      preview.hidden = true;
      preview.removeAttribute("src");
    }
    remove.hidden = !field.value;
  };
  showSelected();
  field.addEventListener("change",showSelected);
  form.addEventListener("submit",event => {
    if (pending) {
      event.preventDefault();
      status.textContent = "Wait for the cover upload to finish.";
    }
  });
  remove.addEventListener("click", () => {
    field.value = "";
    showSelected();
    status.textContent = "Cover removed. Save this post to keep the change.";
  });
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file || pending) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12*1024*1024) {
      status.textContent = "Choose a JPEG, PNG or WebP up to 12 MiB.";
      input.value = "";
      return;
    }
    pending = true;
    input.disabled = remove.disabled = true;
    status.textContent = "Preparing and uploading the cover…";
    let bitmap:ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      if (bitmap.width*bitmap.height > 64_000_000) throw new Error("Choose a smaller source image.");
      const scale = Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1,Math.round(bitmap.width*scale));
      canvas.height = Math.max(1,Math.round(bitmap.height*scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Image conversion is unavailable.");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      let body:Blob | null = null;
      for (const quality of [0.83,0.68,0.5]){
        body = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",quality));
        if (body && body.size <= 524288) break;
      }
      if (!body || body.size > 524288) throw new Error("Choose a smaller cover image.");
      const response = await fetch("/admin/media/upload",{method:"POST",mode:"same-origin",body,credentials:"include",redirect:"error",signal:AbortSignal.timeout(15000)});
      const payload = await response.json();
      if (!response.ok || !/^[a-f0-9-]{36}$/.test(payload.id ?? "")) throw new Error(payload.error || "The image could not be uploaded.");
      field.add(new Option('New upload ('+payload.width+'×'+payload.height+')',payload.id));
      field.value = payload.id;
      showSelected();
      document.dispatchEvent(new Event("portfolio:media-uploaded"));
      status.textContent = "Cover uploaded privately. Enter its description and save the post.";
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "The image could not be uploaded.";
    } finally {
      bitmap?.close();
      input.value = "";
      pending = input.disabled = remove.disabled = false;
    }
  });
}
