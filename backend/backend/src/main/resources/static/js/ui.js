export const session = { user: null };
export const states = {
  PENDING:"待支付", PAID:"已支付", CANCELLED:"已取消", EXPIRED:"已超时", REFUNDED:"已退款",
  SELLING:"可售", STOPPED:"已停售", SOLD_OUT:"已售罄", TEMPORARILY_FULL:"暂时占满",
  SCHEDULED:"已排片", LISTED:"已上架", UNLISTED:"已下架", DRAFT:"草稿", PUBLIC:"公开", HIDDEN:"已隐藏"
};
export const orderStates = Object.keys(states).slice(0,5).map(key => [key,states[key]]);
export function el(tag, ...children) {
  const node = document.createElement(tag);
  for (const child of children.flat()) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
}
export function box(cls,...children) {
  const node = el("div",...children);
  node.className = cls;
  return node;
}
export function link(label, hash, className = "") {
  const a = el("a", label);
  a.href = "#" + hash;
  a.className = className;
  return a;
}
export function backLink(label, hash) {
  return link("← " + label, hash, "back-link");
}
export function badge(state) {
  const label = el("span", states[state] || state || "—");
  label.className = "badge";
  label.dataset.status = state;
  return label;
}
export function notice(message = "") {
  document.querySelector("#notice").textContent = message;
}
export function route() {
  const [path,search] = location.hash.slice(1).split("?");
  return { path:path || "movies", q:Object.fromEntries(new URLSearchParams(search)) };
}
export function url(path, params = {}) {
  const query = new URLSearchParams();
  for (const [k,v] of Object.entries(params)) if (v !== "" && v != null) query.set(k,v);
  return path + (query.size ? "?" + query : "");
}
export function go(path, params) {
  const hash = "#" + url(path,params);
  if (location.hash === hash) refresh();
  else location.hash = hash;
}
export function refresh() { window.dispatchEvent(new Event("viewrefresh")); }
export function login() {
  if (route().path !== "login") sessionStorage.setItem("cinema.return",location.hash);
  go("login");
}
export function handle(error) {
  notice(error.message);
  if (error.status === 401 && route().path !== "login") {
    session.user = null;
    login();
  }
}
export function button(label,action,className = "") {
  const node = el("button",label);
  node.type = "button";
  node.className = className;
  node.onclick = () => run(node,action);
  return node;
}
async function run(node,action) {
  const scope = node.closest(".page,.site-nav");
  if (node.disabled || scope?.inert) return;
  const hash = location.hash;
  const previousFocus = document.activeElement;
  if (scope) scope.inert = true;
  node.disabled = true;
  const label = node.textContent;
  node.textContent = "处理中…";
  notice();
  try { await action(); } catch (e) { handle(e); }
  finally {
    if (scope) scope.inert = false;
    node.disabled = false;
    node.textContent = label;
    if (location.hash === hash && previousFocus?.isConnected && document.activeElement === document.body) {
      previousFocus.focus({preventScroll:true});
    }
  }
}
function dateControl(form,field,title) {
  const picker = el("input");
  picker.type = "date";
  picker.className = "date-picker-native";
  picker.tabIndex = -1;
  picker.setAttribute("aria-label","选择"+title);
  picker.setAttribute("aria-hidden","true");
  for (const constraint of ["min","max","step"]) {
    if (field.hasAttribute(constraint)) picker[constraint] = field[constraint];
  }
  const trigger = el("button");
  trigger.type = "button";
  trigger.className = "date-picker-trigger";
  trigger.title = "打开日历";
  trigger.setAttribute("aria-label","打开日历，选择"+title);
  picker.value = field.value;
  field.type = "text";
  field.placeholder = "yyyy mm dd";
  field.autocomplete = "off";
  field.className = "date-input";
  const displayDate = () => { field.value = picker.value.replaceAll("-"," "); };
  displayDate();

  function syncDate() {
    const parts = field.value.trim().match(/^(\d{4})[ /-]+(\d{1,2})[ /-]+(\d{1,2})$/);
    picker.value = parts ? [parts[1],parts[2].padStart(2,"0"),parts[3].padStart(2,"0")].join("-") : "";
    field.setCustomValidity(field.value && (!picker.value || !picker.validity.valid)
      ? "请输入有效日期，格式为 yyyy mm dd。" : "");
  }

  field.addEventListener("input",syncDate);
  field.addEventListener("blur",() => {
    syncDate();
    if (field.validity.valid) displayDate();
  });
  picker.addEventListener("change",() => {
    displayDate();
    syncDate();
    field.dispatchEvent(new Event("input",{bubbles:true}));
    if (picker.classList.contains("date-picker-fallback")) {
      picker.classList.remove("date-picker-fallback");
      field.focus();
      picker.setAttribute("aria-hidden","true");
    }
  });
  trigger.onclick = () => {
    syncDate();
    if (typeof picker.showPicker === "function") picker.showPicker();
    else {
      picker.classList.add("date-picker-fallback");
      picker.removeAttribute("aria-hidden");
      picker.focus();
    }
  };
  form.addEventListener("formdata",event => {
    syncDate();
    event.formData.set(field.name,picker.value);
  });
  return box("date-control",el("label",title,field),picker,trigger);
}

// spec 的 options 是 [值, 显示名] 数组；其余约束使用 HTML 原生属性。
export function form(specs,label,submit,cls = "") {
  const f = el("form");
  f.className = cls;
  for (const spec of specs) {
    const { name,title,type="text",value="",options,optional=false,...attrs } = spec;
    const field = el(options ? "select" : type === "textarea" ? "textarea" : "input");
    if (field.tagName === "INPUT") field.type = type;
    for (const [val,caption] of options || []) field.add(new Option(caption,val));
    Object.assign(field,{name, required:!optional},attrs);
    if (type !== "file") field.value = value;
    if (type === "checkbox") {
      const label = el("label",field,title);
      label.className = "checkbox-field";
      f.append(label);
    } else {
      f.append(type === "date" ? dateControl(f,field,title) : el("label",title,field));
    }
  }
  if (!label) return f;
  const send = el("button",label);
  send.type = "submit";
  f.append(send);
  f.onsubmit = event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(f));
    run(send,() => submit(data));
  };
  return f;
}
export function queryForm(specs,apply,cls="filters") {
  const f = form(specs,null,null,cls);
  let timer;
  function query() {
    clearTimeout(timer);
    delete f.dataset.filterPending;
    if (!f.isConnected) return;
    if (!f.checkValidity()) {
      notice(f.querySelector("input:invalid,select:invalid")?.validationMessage);
      return;
    }
    notice();
    try { apply(Object.fromEntries(new FormData(f))); } catch (error) { handle(error); }
  }
  function schedule(event) {
    if (!event.target.name || !["text","search","number"].includes(event.target.type)) return;
    clearTimeout(timer);
    f.dataset.filterPending = "";
    if (!event.isComposing) timer = setTimeout(query,350);
  }
  f.addEventListener("input",schedule);
  f.addEventListener("compositionend",schedule);
  f.addEventListener("change",event => {
    if (event.target.matches("select,input[type=checkbox]")) query();
  });
  f.onsubmit = event => {
    event.preventDefault();
    query();
  };
  return f;
}
export function endedScreeningsFilter(value) {
  return {name:"includeEnded",title:"显示已散场",type:"checkbox",value:"true",checked:value==="true",optional:true};
}
export function fold(title, ...children) { return el("details",el("summary",title),...children); }
export function pager(result,key="page") {
  const {path,q} = route();
  const {page,pageSize,total} = result;
  const nav = box("pager","共 "+total+" 条 · 第 "+page+" 页");
  if (page > 1) nav.append(link("上一页",url(path,{...q,[key]:page-1})));
  if (page*pageSize < total) nav.append(link("下一页",url(path,{...q,[key]:page+1})));
  return nav;
}
export function table(headings, rows) {
  if (!rows.length) return emptyState("暂无记录");
  const headers = headings.map(heading => {
    const cell = el("th", heading);
    cell.scope = "col";
    return cell;
  });
  const t = el("table",el("thead",el("tr",headers)));
  t.append(el("tbody",rows.map(row=>el("tr",row.map(value=>el("td",value ?? "—"))))));
  const frame = box("scroll table-frame",t);
  frame.tabIndex = 0;
  frame.setAttribute("role", "region");
  frame.setAttribute("aria-label", headings.filter(Boolean).join("、"));
  return frame;
}
export function emptyState(message) {
  return box("empty-state", el("p", message));
}
const beijingDay = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});
export function day(value=Date.now()) { return beijingDay.format(new Date(value)); }
export function time(value) {
  if (!value) return "—";
  return day(value)+" "+new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(value));
}
export function period(start,end) {
  return time(start)+" 至 "+(day(start) !== day(end) ? "次日 " : "")+time(end).slice(11);
}
export function serverClock(serverTime) {
  const base = Date.parse(serverTime), tick = performance.now();
  return () => base + performance.now() - tick;
}
export function prose(text) { const p=el("p",text); p.className="prose"; return p; }
