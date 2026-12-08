import {get,write} from "./api.js";
import {el,box,button,link,backLink,badge,emptyState,form,queryForm,pager,table,states,orderStates,session,login,url,go,day,time,period,serverClock,refresh,notice} from "./ui.js";

function pendingKey(action,id) { return ["cinema",session.user.userId,action,id].join("."); }
function pending(key) { return JSON.parse(sessionStorage.getItem(key) || "null"); }
function saveAttempt(key,payload) {
  const attempt={...payload,requestKey:crypto.randomUUID()};
  sessionStorage.setItem(key,JSON.stringify(attempt));
  return attempt;
}
async function transmit(key,path,payload) {
  try {
    const result=await write(path,"POST",payload);
    sessionStorage.removeItem(key);
    return result;
  } catch (e) {
    // 连接中断、5xx 或可重试冲突可能尚未确定结果。恢复时沿用原内容。
    if ([400,404,409].includes(e.status) && e.code !== "RETRY_REQUIRED") sessionStorage.removeItem(key);
    throw e;
  }
}

const seatStates = {AVAILABLE:"可选",SELECTED:"已选",HELD:"占用",SOLD:"已售",DISABLED:"禁用"};
let selectionBeforeLogin;

export async function seats(view,q,id) {
  const {movieId,...filters}=q;
  const back=url("movie/"+movieId,filters);
  const [map,shows]=await Promise.all([
    get("/screenings/"+id+"/seats"),
    get("/movies/"+q.movieId+"/screenings",{date:q.date || day(),cinemaId:q.cinemaId,includeEnded:q.includeEnded,page:q.page || 1,pageSize:10})
  ]);
  const show=shows.items.find(s=>String(s.screeningId)===id);
  if (!show || show.revision!==map.revision) {
    view.append(backLink("返回并刷新场次",back),el("p","场次信息已变更，请重新核对影厅、时间和票价。"),link("核对已有订单","orders"));
    return;
  }
  const now=serverClock(map.serverTime);
  const stop=Date.parse(map.salesStopAt);
  view.append(backLink("返回场次",back),el("h1","选择座位"),
    box("booking-context",el("strong",show.movieTitle),
      el("span",[show.cinemaName,show.hallName,period(show.startsAt,show.endsAt)].join(" · "))));
  const selected=new Map();
  const grid=box("seat-grid scroll");
  grid.tabIndex = 0;
  grid.setAttribute("role","region");
  grid.setAttribute("aria-label","影厅座位图");
  const selection = el("ul");
  const emptySelection = el("p","在座位图中选择 1 至 4 个座位。");
  const total = el("strong");
  const summary = box("booking-summary",el("h2","购票信息"),el("p","单座 ¥"+map.ticketPrice));
  const selectionDetails = box("selection-details",emptySelection,selection,
    box("booking-total",el("span","合计"),total));
  selectionDetails.setAttribute("aria-live","polite");
  const key=session.user && pendingKey("order",id);
  const original=key && pending(key);
  const draft = selectionBeforeLogin;
  const restoredIds = session.user && draft?.screeningId===map.screeningId && draft.revision===map.revision
    ? draft.seatIds : [];
  if (session.user && draft) view.addEventListener("page-ready",()=>{
    if (selectionBeforeLogin === draft) selectionBeforeLogin = undefined;
  },{once:true});
  const groups=new Map();
  const seatNumbers = [...new Set(map.seats.map(seat=>seat.seatNumber))].sort((a,b)=>a-b);
  const lastRow = Math.max(0,...map.seats.map(seat=>seat.rowNumber));
  const lastSeat = seatNumbers.at(-1) || 0;
  // 保留布局中的过道，编号跨度过大的历史布局仍按实际座位紧凑显示。
  const preserveGaps = lastRow*lastSeat <= 1000;
  const columns = new Map(seatNumbers.map((number,index)=>[number,preserveGaps ? number+1 : index+2]));
  const priceInCents = Math.round(Number(map.ticketPrice)*100);
  const amount = count => (priceInCents*count/100).toFixed(2);
  function draw() {
    emptySelection.hidden = selected.size > 0;
    selection.replaceChildren(...[...selected.values()].map(name=>el("li",name)));
    total.textContent = "¥"+amount(selected.size);
    send.disabled = !original && (!selected.size || now()>=stop);
  }
  for (const seat of map.seats) {
    if (!groups.has(seat.rowNumber)) {
      const row = box("seat-row",el("strong",seat.rowNumber+" 排"));
      row.style.setProperty("--seat-columns",preserveGaps ? lastSeat : seatNumbers.length);
      if (preserveGaps) row.style.gridRow = seat.rowNumber;
      groups.set(seat.rowNumber,row);
    }
    const b=el("button",seat.seatNumber);
    b.type="button";
    b.className="seat";
    b.style.gridColumn = columns.get(seat.seatNumber);
    const name=seat.rowNumber+" 排 "+seat.seatNumber+" 座";
    b.disabled=seat.inventoryStatus!=="AVAILABLE" || now()>=stop;
    if (!b.disabled && restoredIds.includes(seat.screeningSeatId)) selected.set(seat.screeningSeatId,name);
    function paint() {
      const active=selected.has(seat.screeningSeatId);
      const state = active ? "SELECTED" : seat.inventoryStatus;
      b.dataset.seatState = state;
      const description = name+" "+(seatStates[state] || state);
      b.title = description;
      b.setAttribute("aria-label",description);
      b.setAttribute("aria-pressed",String(active));
    }
    b.onclick=()=>{
      if (selected.has(seat.screeningSeatId)) selected.delete(seat.screeningSeatId);
      else if (selected.size<4) selected.set(seat.screeningSeatId,name);
      else { notice("每单最多选择 4 座。"); return; }
      paint(); draw();
    };
    paint(); groups.get(seat.rowNumber).append(b);
  }
  grid.append(groups.size ? box("seat-rows booking-seat-rows",[...groups.values()]) : emptyState("暂无座位"));
  const legend = box("seat-legend",Object.entries(seatStates).map(([state,label])=>{
    const swatch = el("span");
    swatch.className = "seat-swatch";
    swatch.dataset.seatState = state;
    swatch.setAttribute("aria-hidden","true");
    return box("legend-entry",swatch,label);
  }));
  const sendLabel = original ? "核对并重试上次下单" : session.user ? "确认下单" : "登录后下单";
  const send=button(sendLabel,async()=>{
    if (!original && !selected.size) throw new Error("请先选择座位。");
    if (!original && now()>=stop) { refresh(); throw new Error("场次已停售，请返回选择其他场次。"); }
    if (!session.user) {
      selectionBeforeLogin = {screeningId:map.screeningId,revision:map.revision,seatIds:[...selected.keys()]};
      return login();
    }
    const seatIds=original?.screeningSeatIds || [...selected.keys()];
    const names=seatIds.map(n=>map.seats.find(s=>s.screeningSeatId===n)).map((s,i)=>s ? s.rowNumber+"排"+s.seatNumber+"座" : "座位编号 "+seatIds[i]);
    const details=original ? "核对上次下单结果，将沿用原请求和座位。" :
      "合计 ¥"+amount(seatIds.length)+"，预计支付截止 "+time(Math.min(now()+600000,stop))+"。"+(now()<stop-25*60000 ? "支付后可在开场前30分钟以前整单退款。" : "现已过退票截止时间，支付后不可退。");
    if (!confirm([show.movieTitle+" · "+show.cinemaName+" · "+show.hallName,names.join("、"),details].join("\n"))) return;
    const attempt=original || saveAttempt(key,{screeningId:map.screeningId,revision:map.revision,screeningSeatIds:seatIds});
    try {
      const order=await transmit(key,"/orders",attempt);
      go("order/"+order.orderId);
    } catch(e) { if (e.status!==401) refresh(); throw e; }
  },"booking-submit");
  draw();
  if (original) {
    grid.inert=true;
    summary.append(el("p","上次下单结果待核对，请使用原请求重试。"),link("查看我的订单","orders"));
  } else {
    summary.append(selectionDetails);
    if (now()>=stop) summary.append(badge("STOPPED"));
  }
  summary.append(send);
  const seatPanel = box("seat-panel",box("screen","银幕"),grid,
    box("seat-panel-footer",legend,button("刷新余座",refresh,"button-secondary button-small")));
  view.append(box("booking-layout",seatPanel,summary));
}
export async function orders(view,q) {
  const result=await get("/orders",{status:q.status,page:q.page || 1,pageSize:10});
  view.append(el("h1","我的订单"),queryForm([{name:"status",title:"订单状态",optional:true,value:q.status || "",options:[["","全部状态"],...orderStates]}],
    v=>go("orders",v)));
  view.append(orderTable(result),pager(result));
}
export function orderTable(result,admin=false) {
  return table(["订单","影片 / 影院","开场时间","成交金额","状态"],result.items.map(o=>[
    link("#"+o.orderId,(admin ? "admin-order/" : "order/")+o.orderId),o.movieTitle+" · "+o.cinemaName,time(o.startsAt),"¥"+o.totalAmount,badge(o.status)
  ]));
}
export async function order(view,q,id,admin=false) {
  const path="/orders/"+id;
  const o=await get((admin ? "/admin" : "")+path);
  const now=serverClock(o.serverTime);
  const name=o.items.map(i=>i.seatLabel).join("、");
  view.append(backLink(admin ? "后台订单" : "我的订单",admin ? "admin/orders" : "orders"),el("h1","订单 #"+o.orderId),
    box("panel order-card",box("actions",el("h2",o.movieTitle),badge(o.status)),el("p",o.cinemaName+" · "+o.hallName),
      el("p",period(o.startsAt,o.endsAt)),box("booking-total",el("span",name),el("strong","¥"+o.totalAmount)),
      el("p","下单 "+time(o.createdAt)+" · 到期 "+time(o.expiresAt)),
      o.paidAt && el("p","支付 "+time(o.paidAt)),o.closedAt && el("p","关闭 "+time(o.closedAt))),
    table(["座位","成交单价"],o.items.map(i=>[i.seatLabel,"¥"+i.ticketPrice])));
  if (o.refund) view.append(box("panel","退款凭证 #"+o.refund.refundId+" · 支付流水 #"+o.refund.paymentAttemptId+" · ¥"+o.refund.refundAmount+" · "+time(o.refund.refundedAt)));
  if (admin) return;
  const key=pendingKey("payment",id);
  const previous=pending(key);
  async function pay(result) {
    const attempt=previous || saveAttempt(key,{simulationResult:result});
    try {
      const res=await transmit(key,path+"/payments",attempt);
      notice(res.payment ? "支付流水 #"+res.payment.paymentAttemptId+" · "+(res.payment.paymentResult==="SUCCESS" ? "模拟支付成功" : "模拟支付失败")+" · "+states[res.order.status] : states[res.order.status]);
    } finally { refresh(); }
  }
  if (previous) view.append(button("用原请求核对上次模拟支付",()=>pay(previous.simulationResult)));
  if (o.status==="PENDING") {
    const countdown=el("p"), terms=el("p"), payControls=box("actions");
    if (!previous) payControls.append(
      button("使用 ¥"+o.totalAmount+" 模拟支付",()=>pay("SUCCESS")),
      button("模拟支付失败",()=>pay("FAILURE"),"button-secondary"));
    const cancel=button("取消订单",async()=>{
      if (confirm("取消整单并释放 "+name+"？")) { await write(path+"/cancel"); refresh(); }
    },"button-secondary");
    view.append(box("panel",el("h2","模拟支付"),
      box("booking-total payment-amount",el("span","本单可用模拟金额"),el("strong","¥"+o.totalAmount)),
      el("p","系统按订单金额提供模拟款，无需充值。"),countdown,terms,payControls,cancel));
    const tick=()=>{
      const left=Math.max(0,Math.ceil((Date.parse(o.expiresAt)-now())/1000));
      countdown.textContent=left ? "剩余支付时间 "+Math.floor(left/60)+" 分 "+left%60+" 秒" : "支付期限已到，请刷新核对订单状态。";
      payControls.hidden=!left;
      terms.textContent=now() < Date.parse(o.refundDeadline) ? "整单退票截止 "+time(o.refundDeadline)+"（北京时间）" : "已过退票截止时间，支付后不可退。";
    };
    tick();
    view.addEventListener("page-ready",()=>{
      const timer=setInterval(()=>view.isConnected ? tick() : clearInterval(timer),500);
    },{once:true});
  }
  if (o.status==="PAID" && o.refundable) view.append(button("申请整单退款",async()=>{
    if (confirm(o.movieTitle+" · "+name+"\n整单退款 ¥"+o.totalAmount+"，确认释放全部座位？")) {
      await write(path+"/refund"); refresh();
    }
  }));
  view.append(button("刷新订单状态",refresh,"button-secondary"));
}
