import {el,box} from "./ui.js";

const centered={x:50,y:50,zoom:100};

export function splitPosterUrl(value) {
  const source=value || "";
  const hash=source.indexOf("#");
  const suffix=hash<0 ? null : /(?:#|&)cinema-crop=(\d{1,3}),(\d{1,3}),(\d{1,3})$/.exec(source.slice(hash));
  if (!suffix) return {source,crop:null};
  const [x,y,zoom]=suffix.slice(1).map(Number);
  if (x>100 || y>100 || zoom<100 || zoom>300) return {source,crop:null};
  return {source:source.slice(0,hash+suffix.index),crop:{x,y,zoom}};
}

export function cropValue(crop) {
  return [crop.x,crop.y,crop.zoom].join(",");
}

export function posterUrlWithCrop(source,crop) {
  if (!source || !crop) return source || null;
  const separator=source.includes("#") ? "&" : "#";
  const value=source+separator+"cinema-crop="+cropValue(crop);
  if (value.length>500) throw new Error("海报地址太长，无法附加取景设置。可上传原图后再保存。");
  return value;
}

function applyCrop(frame,crop) {
  const {x,y,zoom}=crop || centered;
  frame.classList.toggle("poster-cropped",Boolean(crop));
  frame.style.setProperty("--poster-position",x+"% "+y+"%");
  frame.style.setProperty("--poster-scale",zoom/100);
}

function posterFrame(title,source,crop,{originalLink=false,preview=false}={}) {
  const placeholder=el("span",title);
  const frame=box("poster",placeholder);
  applyCrop(frame,crop);
  if (!source) return frame;
  let imageUrl;
  try { imageUrl=new URL(source,location.origin); }
  catch { return frame; }
  if (!["http:","https:"].includes(imageUrl.protocol) && !(preview && imageUrl.protocol==="blob:")) return frame;

  const image=el("img");
  image.alt=originalLink ? title+" 海报" : "";
  image.decoding="async";
  image.loading=preview || originalLink ? "eager" : "lazy";
  image.onload=()=>{
    frame.classList.toggle("poster-contain",image.naturalWidth<image.naturalHeight);
    frame.classList.add("poster-loaded");
    placeholder.remove();
  };
  image.onerror=()=>{ placeholder.textContent=preview ? "无法预览此图片，请检查海报来源。" : title; };
  if (originalLink) {
    const original=el("a",image);
    original.href=imageUrl.href;
    original.target="_blank";
    original.rel="noopener";
    original.setAttribute("aria-label","查看原始海报");
    frame.append(original);
  } else frame.append(image);
  image.src=imageUrl.href;
  return frame;
}

export function poster(movie,options) {
  const {source,crop}=splitPosterUrl(movie.posterUrl);
  return posterFrame(movie.title,source,crop,options);
}

export function addPosterPreview(editor,original) {
  const {posterUrl,posterFile}=editor.elements;
  const manual=el("input");
  manual.type="checkbox";
  manual.checked=Boolean(original.crop);
  const controls=box("crop-controls");
  const readouts={};
  const inputs={};
  for (const [key,label,min,max] of [["x","水平位置",0,100],["y","垂直位置",0,100],["zoom","缩放",100,300]]) {
    const input=el("input");
    input.type="range";
    input.min=min;
    input.max=max;
    input.value=(original.crop || centered)[key];
    const output=el("output");
    inputs[key]=input;
    readouts[key]=output;
    controls.append(el("label",box("crop-label",label,output),input));
  }
  const surface=box("poster-preview-image");
  const details=el("details",el("summary","调整封面取景"),surface,
    el("p","预览使用首页和详情页的宽幅窗口。"),
    box("crop-toggle",el("label",manual,"手动取景")),controls);
  details.className="poster-preview";
  editor.querySelector('[type="submit"]').before(details);

  let currentSource=original.source;
  let fileUrl;
  let frame;
  const source=()=>posterFile.files[0] || posterUrl.value.trim();
  const crop=()=>manual.checked ? Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.valueAsNumber])) : null;

  function updateSource() {
    const selected=source();
    if (currentSource!==selected) {
      currentSource=selected;
      manual.checked=selected===original.source && Boolean(original.crop);
      for (const [key,input] of Object.entries(inputs)) {
        input.value=(manual.checked ? original.crop : centered)[key];
      }
    }
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl=details.open && selected instanceof File ? URL.createObjectURL(selected) : null;
    if (details.open) {
      frame=posterFrame(editor.elements.title.value || "海报预览",
        fileUrl || (typeof selected==="string" ? selected : ""),crop(),{preview:true});
      surface.replaceChildren(frame);
      if (fileUrl) {
        const url=fileUrl;
        for (const event of ["load","error"]) {
          frame.querySelector("img").addEventListener(event,()=>URL.revokeObjectURL(url),{once:true});
        }
      }
    }
    updateCrop();
  }
  function updateCrop() {
    controls.hidden=!manual.checked;
    for (const [key,output] of Object.entries(readouts)) output.textContent=inputs[key].value+"%";
    if (frame) applyCrop(frame,crop());
  }
  details.addEventListener("toggle",updateSource);
  posterUrl.addEventListener("change",updateSource);
  posterFile.addEventListener("change",()=>{
    if (details.open) updateSource();
    else details.open=true;
  });
  manual.addEventListener("change",updateCrop);
  controls.addEventListener("input",updateCrop);
  updateCrop();
  return ()=>{
    if (currentSource!==source()) updateSource();
    return crop();
  };
}
