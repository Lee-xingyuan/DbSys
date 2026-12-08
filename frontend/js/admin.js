import {all,get,write} from "./api.js";
import {el,box,link,backLink,button,form,queryForm,endedScreeningsFilter,fold,pager,table,emptyState,orderStates,states,badge,go,url,refresh,day,time,period,notice,prose,handle} from "./ui.js";
import {orderTable} from "./trade.js";
import {addPosterPreview,cropValue,posterUrlWithCrop,splitPosterUrl} from "./poster.js";
import {hallLayout} from "./hall-layout.js";
import {financeChart,occupancyChart,orderChart,rankingChart} from "./admin-charts.js";

const sections={movies:"影片资料",cinemas:"影院与影厅",screenings:"排片",orders:"经营订单",reviews:"评论管理",reports:"经营统计",audit:"操作记录"};
const api="/admin/";
const isActive=row=>row.isActive ?? row.active;
const field=(name,title,value="",extra={})=>({name,title,value,...extra});
const number=(name,title,value="",extra={})=>field(name,title,value,{type:"number",min:1,...extra});
const date=(name,title,value)=>field(name,title,value || day(),{type:"date"});
const select=(name,title,options,value="",optional=false)=>field(name,title,value,{options,optional});
function filter(tab,specs) {
  return queryForm(specs,values=>{
    const start=values.from || values.createdDateFrom;
    const end=values.to || values.createdDateTo;
    if (start && end) {
      const days=(Date.parse(end)-Date.parse(start))/86400000;
      if (days<0 || days>365) throw new Error("请选择先后有序、含首尾最多 366 天的日期范围。");
    }
    go("admin/"+tab,values);
  });
}
async function save(path,value,method="POST") {
  await write(api+path,method,value);
  notice("操作已保存。");
  refresh();
}
function confirmAction(label,path,payload,method,style) {
  return button(label,async()=>{ if (confirm("确认"+label+"？")) await save(path,payload,method); },style);
}
const recordAction = "button-secondary button-small";
function recordCard(id,title,status,description,editor,actions) {
  const formPanel = box("admin-record-editor");
  formPanel.id = id;
  formPanel.hidden = true;
  const edit = el("button","编辑资料");
  edit.type = "button";
  edit.className = recordAction;
  edit.setAttribute("aria-expanded","false");
  edit.setAttribute("aria-controls",id);
  edit.onclick = () => {
    const opening = formPanel.hidden;
    if (opening && !formPanel.firstChild) formPanel.append(editor());
    formPanel.hidden = !opening;
    edit.textContent = opening ? "收起编辑" : "编辑资料";
    edit.setAttribute("aria-expanded",String(opening));
  };
  const entry = el("article",box("admin-record-head",
    box("admin-record-copy",box("admin-record-title",el("h3",title),status),description ? el("p",description) : null),
    box("actions admin-record-actions",edit,actions)),formPanel);
  entry.className = "panel admin-record";
  return entry;
}
function movieEditor(m={}) {
  const original=splitPosterUrl(m.posterUrl);
  const editor=form([
    field("title","片名",m.title,{maxLength:120}),field("genre","类型",m.genre,{maxLength:40}),
    number("durationMinutes","片长（分钟）",m.durationMinutes,{max:32767}),
    field("synopsis","剧情简介",m.synopsis,{type:"textarea",maxLength:10000}),
    field("posterUrl","海报地址",original.source,{optional:true,maxLength:500,placeholder:"/images/… 或 https://…"}),
    field("posterFile","选择本地海报（JPG / PNG，最多 5 MB，优先于地址）","",{
      type:"file",optional:true,accept:".jpg,.jpeg,.png,image/jpeg,image/png"
    })
  ],"保存影片",async ({posterFile,...fields})=>{
    const path=m.movieId ? "movies/"+m.movieId : "movies";
    const method=m.movieId ? "PUT" : "POST";
    const crop=readCrop();
    const movie={...fields,durationMinutes:+fields.durationMinutes,posterUrl:null};
    if (!posterFile?.name) {
      movie.posterUrl=posterUrlWithCrop(fields.posterUrl.trim(),crop);
      await save(path,movie,method);
      return;
    }
    if (!posterFile.size || posterFile.size>5*1024*1024) throw new Error("请选择大于 0、且不超过 5 MB 的海报。");

    const upload=new FormData();
    upload.set("movie",new Blob([JSON.stringify(movie)],{type:"application/json"}));
    upload.set("poster",posterFile);
    if (crop) upload.set("posterCrop",cropValue(crop));
    await save(path,upload,method);
  });
  const readCrop=addPosterPreview(editor,original);
  return editor;
}
async function movies(view,q) {
  const result=await get(api+"movies",{page:q.page || 1});
  view.append(fold("新增影片",movieEditor()));
  for (const m of result.items) view.append(recordCard("movie-editor-"+m.movieId,m.title,badge(m.listingStatus),
    "#"+m.movieId+" · "+m.genre+" · "+m.durationMinutes+" 分钟",() => movieEditor(m),
    [confirmAction(m.listingStatus==="LISTED" ? "下架影片" : "上架影片","movies/"+m.movieId+"/listing",{listed:m.listingStatus!=="LISTED"},"POST",recordAction)]));
  view.append(pager(result));
}
function cinemaEditor(c={}) {
  return form([field("cinemaName","影院名称",c.cinemaName,{maxLength:100}),field("address","地址",c.address,{maxLength:255}),
    field("contactPhone","联系电话",c.contactPhone,{maxLength:32})],"保存影院",v=>save(c.cinemaId ? "cinemas/"+c.cinemaId : "cinemas",v,c.cinemaId ? "PUT" : "POST"));
}
async function cinemas(view,q) {
  const result=await get(api+"cinemas",{page:q.page || 1});
  view.append(fold("新增影院",cinemaEditor()));
  for (const c of result.items) view.append(recordCard("cinema-editor-"+c.cinemaId,c.cinemaName,
    badge(isActive(c) ? "营业" : "已停用"),c.address+" · "+c.contactPhone,() => cinemaEditor(c),[
      link("新增影厅",url("admin/halls",{cinemaId:c.cinemaId,add:1}),"linkbutton "+recordAction),
      link("管理影厅",url("admin/halls",{cinemaId:c.cinemaId}),"linkbutton "+recordAction),
      isActive(c) ? confirmAction("停用影院","cinemas/"+c.cinemaId+"/deactivate",undefined,"POST",recordAction) : null
    ]));
  view.append(pager(result));
}
async function halls(view,q) {
  const path="cinemas/"+q.cinemaId+"/halls";
  const [c,result]=await Promise.all([get(api+"cinemas/"+q.cinemaId),get(api+path,{page:q.page || 1})]);
  const hallEditor=h=>form([field("hallName","影厅名称",h?.hallName,{maxLength:64})],"保存影厅",
    v=>h ? save("halls/"+h.hallId,v,"PUT") : save(path,v));
  const createHall=fold("新增影厅",hallEditor());
  createHall.open=q.add==="1" || result.total===0;
  view.append(backLink("返回影院","admin/cinemas"),el("h2",c.cinemaName),createHall);
  for (const h of result.items) view.append(recordCard("hall-editor-"+h.hallId,h.hallName,
    badge(isActive(h) ? "启用" : "停用"),null,() => hallEditor(h),[
      link("查看与编辑座位布局",url("admin/layout",{hallId:h.hallId}),"linkbutton "+recordAction),
      isActive(h) ? confirmAction("停用影厅","halls/"+h.hallId+"/deactivate",undefined,"POST",recordAction) : null
    ]));
  view.append(pager(result));
}
function cinemaOptions(cinemas) { return cinemas.map(c=>[c.cinemaId,c.cinemaName+" #"+c.cinemaId]); }
async function screenings(view,q) {
  const {date:screeningDate,cinemaId,movieId,includeEnded,page}=q;
  const filters={date:screeningDate,cinemaId,movieId,includeEnded};
  const [cinemas,movies,result]=await Promise.all([all(api+"cinemas"),all(api+"movies"),
    get(api+"screenings",{...filters,page:page || 1})]);
  const movieOptions=movies.map(m=>[m.movieId,m.title+" #"+m.movieId]);
  view.append(filter("screenings",[field("date","开场日期（留空不限）",screeningDate,{type:"date",optional:true}),
    select("cinemaId","影院",[["","全部"],...cinemaOptions(cinemas)],cinemaId,true),
    select("movieId","影片",[["","全部"],...movieOptions],movieId,true),endedScreeningsFilter(includeEnded)]));
  view.append(link("新增排片",url("admin/screening-edit",{...filters,page})));
  view.append(table(["场次","影片","影厅","放映时间","票价","状态","操作"],result.items.map(s=>[s.screeningId,s.movieTitle,s.cinemaName+" · "+s.hallName,period(s.startsAt,s.endsAt),"¥"+s.ticketPrice,states[s.status],
    s.status==="SCHEDULED" ? box("actions",link("编辑",url("admin/screening-edit",{...filters,page,id:s.screeningId})),confirmAction("取消排片","screenings/"+s.screeningId+"/cancel",{expectedRevision:s.revision})) : "—"])),pager(result));
}
async function screeningEditor(view,q) {
  const [screening,cinemas,listedMovies]=await Promise.all([
    q.id ? get(api+"screenings/"+q.id) : null,all("/cinemas"),all("/movies")
  ]);
  view.append(backLink("返回排片",url("admin/screenings",{date:q.date,cinemaId:q.cinemaId,movieId:q.movieId,includeEnded:q.includeEnded,page:q.page})));
  if (!cinemas.length) view.append(el("p","尚无启用的影院。",link("管理影院","admin/cinemas")));
  if (!listedMovies.length) view.append(el("p","请先上架影片，再创建排片。",link("管理影片","admin/movies")));
  const initialCinema = screening?.cinemaId ?? q.cinemaId;
  const cinemaValue = cinemas.find(c=>String(c.cinemaId)===String(initialCinema))?.cinemaId ?? cinemas[0]?.cinemaId;
  const initialMovie = screening?.movieId ?? q.movieId;
  const movieValue = listedMovies.find(m=>String(m.movieId)===String(initialMovie))?.movieId
    ?? (listedMovies.length===1 ? listedMovies[0].movieId : "");
  const startsAt = screening
    ? time(screening.startsAt).replace(" ","T")+":"+String(new Date(screening.startsAt).getUTCSeconds()).padStart(2,"0")
    : (q.date || day())+"T19:00";
  const editor = form([
    select("movieId","影片",[["","请选择已上架影片"],...listedMovies.map(m=>[m.movieId,m.title+" #"+m.movieId])],movieValue),
    select("cinemaId","影院",[["","请选择影院"],...cinemaOptions(cinemas)],cinemaValue),
    select("hallId","影厅",[["","请选择影厅"]]),
    field("startsAt","开场时间（北京时间）",startsAt,{type:"datetime-local",step:1}),
    number("ticketPrice","票价（元）",screening?.ticketPrice,{min:"0.01",max:"9999.99",step:"0.01"})
  ],"保存排片",async v=>{
    if (loadedCinema!==v.cinemaId || !v.hallId) throw new Error("请先选择当前影院的影厅。");
    const payload={movieId:+v.movieId,hallId:+v.hallId,startsAt:v.startsAt+(v.startsAt.length===16 ? ":00" : "")+"+08:00",ticketPrice:Number(v.ticketPrice)};
    if (screening) payload.expectedRevision=screening.revision;
    await write(api+"screenings"+(screening ? "/"+screening.screeningId : ""),screening ? "PUT" : "POST",payload);
    notice("排片已保存。");
    go("admin/screenings",{date:q.date ? v.startsAt.slice(0,10) : undefined,
      cinemaId:q.cinemaId ? v.cinemaId : undefined,movieId:q.movieId ? v.movieId : undefined,includeEnded:q.includeEnded});
  });
  const {movieId,cinemaId,hallId}=editor.elements;
  const submit=editor.querySelector('[type="submit"]');
  const status=el("p");
  status.className="hint";
  status.setAttribute("role","status");
  let loadedCinema;
  let loadVersion=0;

  function updateSubmit() {
    submit.disabled=!movieId.value || !hallId.value || loadedCinema!==cinemaId.value;
  }
  async function loadHalls() {
    const version=++loadVersion;
    const selectedCinema=cinemaId.value;
    const preferredHall = loadedCinema===selectedCinema && hallId.value
      ? hallId.value
      : String(screening?.cinemaId)===selectedCinema ? String(screening.hallId) : "";
    loadedCinema=undefined;
    hallId.replaceChildren(new Option("请选择影厅",""));
    hallId.disabled=true;
    updateSubmit();
    if (!selectedCinema) {
      status.textContent="选择影院后加载影厅。";
      return;
    }
    status.textContent="正在加载影厅…";
    try {
      const halls=(await all(api+"cinemas/"+selectedCinema+"/halls")).filter(isActive);
      if (version!==loadVersion) return;
      for (const hall of halls) hallId.add(new Option(hall.hallName,hall.hallId));
      loadedCinema=selectedCinema;
      hallId.disabled=!halls.length;
      if (halls.some(h=>String(h.hallId)===preferredHall)) hallId.value=preferredHall;
      else if (halls.length===1) hallId.value=halls[0].hallId;
      status.textContent=halls.length ? "已加载 "+halls.length+" 个影厅。" : "该影院没有启用的影厅。";
      updateSubmit();
    } catch (error) {
      if (version!==loadVersion) return;
      status.textContent=error.message+" 可点击「载入影厅」重试。";
      if (error.status===401) handle(error);
    }
  }
  cinemaId.addEventListener("change",loadHalls);
  hallId.addEventListener("change",updateSubmit);
  movieId.addEventListener("change",updateSubmit);
  const reload=button("载入影厅",loadHalls,"button-secondary button-small");
  editor.insertBefore(box("actions",reload,status),hallId.closest("label"));
  view.append(editor);
  await loadHalls();
}
async function orders(view,q) {
  const params={cinemaId:q.cinemaId,status:q.status,createdDateFrom:q.createdDateFrom || day(),createdDateTo:q.createdDateTo || day(),page:q.page || 1};
  const [cs,result]=await Promise.all([all(api+"cinemas"),get(api+"orders",params)]);
  view.append(filter("orders",[select("cinemaId","影院",[["","全部"],...cinemaOptions(cs)],q.cinemaId,true),select("status","状态",[["","全部"],...orderStates],q.status,true),
    date("createdDateFrom","下单起日",params.createdDateFrom),date("createdDateTo","下单止日",params.createdDateTo)]));
  try {
    const statuses = params.status ? orderStates.filter(([status]) => status === params.status) : orderStates;
    const rows = await Promise.all(statuses.map(async ([status,label]) => {
      if (params.status) return {label,value:result.total};
      if (result.items.length === result.total) return {label,value:result.items.filter(order => order.status === status).length};
      const {total} = await get(api+"orders",{...params,status,page:1,pageSize:1});
      return {label,value:total};
    }));
    view.append(orderChart(result.total ? rows : []));
  } catch {
    view.append(box("panel",el("h2","订单状态分布"),el("p","图表暂不可用，可继续查看订单明细。")));
  }
  view.append(el("h2","订单明细"),orderTable(result,true),pager(result));
}
async function reviews(view,q) {
  const result=await get(api+"reviews",{movieId:q.movieId,visibility:q.visibility,page:q.page || 1});
  const lastPage = Math.max(1,Math.ceil(result.total/result.pageSize));
  if (result.page > lastPage) {
    go("admin/reviews",{...q,page:lastPage});
    return;
  }
  view.append(filter("reviews",[number("movieId","影片编号",q.movieId,{optional:true}),select("visibility","可见性",[["","全部"],["PUBLIC","公开"],["HIDDEN","隐藏"]],q.visibility,true)]));
  for (const r of result.items) {
    const path = "reviews/"+r.reviewId;
    const hidden = r.visibilityStatus === "HIDDEN";
    const visibility = fold(hidden ? "恢复公开" : "隐藏评论",form([field("reason","处理原因","",{maxLength:255})],"保存可见性",
      v=>save(path+"/visibility",{reason:v.reason,visible:hidden},"PUT")));
    const deletion = fold("删除评论",form([field("reason","删除原因","",{maxLength:255})],"确认删除",async v=>{
      if (!confirm("永久删除这条评论？")) return;
      await write(api+path,"DELETE",v);
      notice("评论已删除。");
      refresh();
    }));
    view.append(box("panel",el("h3",r.authorName+" · "+r.rating+" 星 · "+states[r.visibilityStatus]),
      el("p","影片 #"+r.movieId+" · "+time(r.updatedAt)),prose(r.body),visibility,deletion));
  }
  if (!result.items.length) view.append(emptyState("暂无评论"));
  view.append(pager(result));
}
const auditActions = ["MOVIE_SAVE","MOVIE_LISTING","CINEMA_SAVE","HALL_SAVE","CINEMA_DEACTIVATE","HALL_DEACTIVATE","SEAT_LAYOUT",
  "SCREENING_CREATE","SCREENING_UPDATE","SCREENING_CANCEL","REVIEW_VISIBILITY","REVIEW_DELETE","SIMULATED_PAYMENT","REFUND"];
async function audit(view,q) {
  const params={actorId:q.actorId,actionType:q.actionType,from:q.from || day(),to:q.to || day(),page:q.page || 1};
  const result=await get(api+"audit-logs",params);
  view.append(filter("audit",[date("from","操作起日",params.from),date("to","操作止日",params.to),
    number("actorId","操作人编号",q.actorId,{optional:true}),
    select("actionType","操作类型",[["","全部"],...auditActions.map(action=>[action,action])],q.actionType,true)]),
    table(["时间","操作人","操作","对象","摘要 / 原因","请求号"],result.items.map(a=>[time(a.occurredAt),a.actorUserId,a.actionType,a.targetType+" #"+a.targetId,[a.changeSummary,a.actionReason].filter(Boolean).join(" · "),a.requestId])),pager(result));
}
const pct=n=>n==null ? "—" : n+"%";
async function reports(view,q) {
  const cinemas=await all(api+"cinemas");
  if (!cinemas.length) { view.append(el("p","暂无影院")); return; }
  const params={cinemaId:q.cinemaId || cinemas[0].cinemaId,from:q.from || day(),to:q.to || day()};
  const kinds=[["finance","每日资金"],["movie-ranking","影片净收入排行"],["occupancy","场次上座率"]];
  const kind=kinds.some(([k])=>k===q.kind) ? q.kind : "finance";
  view.append(filter("reports",[select("cinemaId","影院",cinemaOptions(cinemas),params.cinemaId),select("kind","报表",kinds,kind),
    date("from","起日",params.from),date("to","止日",params.to)]));
  const data=await get(api+"reports/"+kind,{...params,...(kind==="finance" ? {} : {page:q.page || 1})});
  if (kind==="finance") view.append(financeChart(data),fold("查看资金明细",table(["日期","尝试","成功","失败","成功率","售票张数","支付额（元）","退款额（元）","净额（元）"],data.map(r=>[r.businessDate,r.attempts,r.successes,r.failures,pct(r.successRate),r.soldTickets,r.paidAmount,r.refundAmount,r.netAmount]))));
  if (kind==="movie-ranking") view.append(rankingChart(data.items),fold("查看影片明细",table(["影片","支付额（元）","退款额（元）","净额（元）"],data.items.map(r=>[r.movieTitle,r.paidAmount,r.refundAmount,r.netAmount]))),pager(data));
  if (kind==="occupancy") view.append(occupancyChart(data.screenings.items,data.total),fold("查看场次明细",
    table(["场次","已售座位","可售容量","上座率"],data.screenings.items.map(r=>[r.screeningId,r.sold,r.capacity,pct(r.occupancyRate)]))),pager(data.screenings));
}
export async function admin(view,q,tab="movies") {
  const pages={movies,cinemas,halls,layout:hallLayout,screenings,"screening-edit":screeningEditor,orders,reviews,reports,audit};
  if (!Object.hasOwn(pages,tab)) throw new Error("后台页面不存在。");
  const parent = ({halls:"cinemas",layout:"cinemas","screening-edit":"screenings"})[tab] || tab;
  const menu = el("nav",Object.entries(sections).map(([key,label])=>{
    const item = link(label,"admin/"+key);
    if (key===parent) item.setAttribute("aria-current","page");
    return item;
  }));
  menu.className = "admin-menu";
  menu.setAttribute("aria-label","后台导航");
  const title = sections[tab] || ({halls:"影厅管理",layout:"座位布局","screening-edit":"维护排片"})[tab];
  const content = box("admin-content",el("h1",title));
  view.append(box("admin-layout",box("admin-sidebar",el("strong","管理后台"),menu),content));
  await pages[tab](content,q);
}
