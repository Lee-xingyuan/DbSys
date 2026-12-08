import {get,write} from "./api.js";
import {box,button,el,form,go,handle,link,login,notice,refresh,route,session} from "./ui.js";
import {movies,movie} from "./catalog.js";
import {order,orders,seats} from "./trade.js";
import {admin} from "./admin.js";

function account(view,register) {
  const specs=[
    {name:"username",title:"用户名",autoComplete:"username",minLength:3,maxLength:32,pattern:"[A-Za-z0-9_]{3,32}",placeholder:"3–32 位字母、数字或下划线"},
    {name:"password",title:"密码",type:"password",autoComplete:register ? "new-password" : "current-password",minLength:12,maxLength:64}
  ];
  const heading = el("h1",register ? "注册账户" : "登录映厅");
  const fields = form(specs,register ? "注册" : "登录",async values=>{
    if (register) {
      await write("/auth/register","POST",values);
      notice("注册成功，请使用新账户登录。");
      go("login");
      return;
    }
    await write("/auth/login","POST",new URLSearchParams(values));
    await get("/auth/csrf");
    session.user=await get("/auth/me");
    const target=sessionStorage.getItem("cinema.return") || "#movies";
    sessionStorage.removeItem("cinema.return");
    location.hash=target;
  });
  view.append(box("account-card",heading,fields,
    link(register ? "已有账户，去登录" : "注册普通用户",register ? "login" : "register")));
}
function navigation(page) {
  const nav=document.querySelector("#nav");
  const group = {
    movie:"movies", seats:"movies", order:"orders", "admin-order":"admin", register:"login"
  }[page] || page;
  const key = JSON.stringify([group,session.user?.userId]);
  if (nav.dataset.view === key) return;
  nav.dataset.view = key;
  function navLink(label, path, active) {
    const item = link(label,path,"nav-link");
    if (active) item.setAttribute("aria-current","page");
    return item;
  }
  const links=[
    navLink("正在上映","movies",group==="movies"),
    navLink("我的订单","orders",group==="orders")
  ];
  if (session.user) {
    if (session.user.role==="ADMIN") links.push(navLink("管理后台","admin/movies",group==="admin"));
    const username = el("span",session.user.username);
    username.className = "nav-username";
    username.title = session.user.username;
    const logout = button("退出",async()=>{
      await write("/auth/logout");
      session.user=null;
      sessionStorage.removeItem("cinema.return");
      go("movies");
      await get("/auth/csrf");
      notice("已退出");
    },"nav-account nav-logout");
    links.push(box("nav-session",username,logout));
  } else {
    links.push(button("登录",login,"nav-account"));
    if (group==="login") links.at(-1).setAttribute("aria-current","page");
  }
  nav.replaceChildren(...links);
}

const main = document.querySelector("#main");
let renderVersion = 0;
let displayedPath;
let focusedField;

// 筛选后结果会重建。按表单位置和控件位置恢复键盘焦点。
main.addEventListener("focusin",event=>{
  const field = event.target;
  focusedField = field.form && {
    form: [...main.querySelectorAll("form")].indexOf(field.form),
    index: [...field.form.elements].indexOf(field)
  };
});

async function render() {
  const version = ++renderVersion;
  const requestedHash = location.hash;
  const currentRequest = () => version === renderVersion && requestedHash === location.hash;
  const {path,q}=route();
  const [page,id]=path.split("/");
  if (["orders","order","admin","admin-order"].includes(page) && !session.user) {
    notice("请先登录，再继续操作。");
    login();
    return;
  }
  const pageChanged = path !== displayedPath;
  navigation(page);
  const view=el("section");
  view.className = "page";
  view.dataset.page = page;
  main.setAttribute("aria-busy","true");
  const outgoing = main.querySelector(".page");
  if (pageChanged && outgoing) outgoing.inert = true;
  try {
    if (["admin","admin-order"].includes(page) && session.user.role!=="ADMIN") throw new Error("该页面需要管理员权限。");
    if (["movie","order","admin-order","seats"].includes(page) && !/^[1-9]\d*$/.test(id || "")) throw new Error("页面编号无效。");
    switch(page) {
      case "movies": await movies(view,q); break;
      case "movie": await movie(view,q,id); break;
      case "seats": await seats(view,q,id); break;
      case "orders": await orders(view,q); break;
      case "order": case "admin-order": await order(view,q,id,page==="admin-order"); break;
      case "admin": await admin(view,q,id); break;
      case "login": case "register": account(view,page==="register"); break;
      default: throw new Error("页面不存在。");
    }
  } catch(e) {
    if (!currentRequest()) return;
    if (e.status===401) { handle(e); return; }
    view.append(box("panel error-panel",el("p",e.message),
      box("actions",button("重新加载",refresh),link("返回影片列表","movies"))));
  }

  if (!currentRequest()) return;
  if (!pageChanged && outgoing?.querySelector("form[data-filter-pending]")) {
    main.removeAttribute("aria-busy");
    return;
  }
  const activeField = document.activeElement;
  const rememberedFocus = main.contains(activeField) ? focusedField : null;
  const selection = activeField?.selectionStart == null ? null : [activeField.selectionStart,activeField.selectionEnd];
  if (pageChanged) view.classList.add("page-enter");
  main.replaceChildren(view);
  main.removeAttribute("aria-busy");
  displayedPath = path;
  view.dispatchEvent(new Event("page-ready"));
  if (pageChanged) {
    window.scrollTo(0,0);
    main.focus({preventScroll:true});
  } else if (rememberedFocus && document.activeElement === document.body) {
    const form = view.querySelectorAll("form")[rememberedFocus.form];
    const field = form?.elements[rememberedFocus.index];
    field?.focus({preventScroll:true});
    if (selection && field?.selectionStart != null) field.setSelectionRange(...selection);
  }
}
async function start() {
  try { session.user=await get("/auth/me"); }
  catch(e) { if (e.status!==401) notice(e.message); }
  window.addEventListener("hashchange",render);
  window.addEventListener("viewrefresh",render);
  document.querySelector(".skip-link").addEventListener("click",event=>{
    event.preventDefault();
    main.focus();
  });
  render();
}
start();
