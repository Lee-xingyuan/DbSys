import {box,el,emptyState} from "./ui.js";

const money = new Intl.NumberFormat("zh-CN",{style:"currency",currency:"CNY"});
const count = new Intl.NumberFormat("zh-CN");
const amount = value => money.format(value);

function figure(title,scope,content) {
  const caption = el("figcaption",el("h2",title),el("p",scope));
  const element = el("figure",caption,content);
  element.className = "panel admin-chart";
  return element;
}

function scrollRegion(label,style,content) {
  const element = box("scroll "+style,content);
  element.tabIndex = 0;
  element.setAttribute("role","region");
  element.setAttribute("aria-label",label);
  return element;
}

function barChart(title,scope,rows,format,maximum=0) {
  if (!rows.length) return figure(title,scope,emptyState("暂无数据"));
  const values = rows.map(row => row.value);
  const min = Math.min(0,...values), max = Math.max(maximum,...values,0);
  const position = value => 100*(value-min)/(max-min || 1);
  const origin = position(0);
  const list = el("ul",rows.map(({label,value,detail}) => {
    const mark = box("chart-bar"+(value < 0 ? " chart-bar-negative" : ""));
    mark.style.setProperty("--bar-start",Math.min(origin,position(value))+"%");
    mark.style.setProperty("--bar-size",Math.abs(position(value)-origin)+"%");
    const track = box("chart-bar-track",mark);
    track.style.setProperty("--origin",origin+"%");
    track.setAttribute("aria-hidden","true");
    const name = el("span",label);
    name.title = label;
    return el("li",name,track,el("strong",detail || format(value)));
  }));
  list.className = "chart-bar-list";
  return figure(title,scope,scrollRegion(title+"图表","chart-bars",list));
}

export function orderChart(rows) {
  return barChart("订单状态分布","统计当前筛选条件下的全部订单",rows,value => count.format(value)+" 单");
}

export function rankingChart(rows) {
  return barChart("影片净收入","当前页 · 按净收入排序",rows.map(row => ({label:row.movieTitle,value:Number(row.netAmount)})),amount);
}

export function occupancyChart(rows,total) {
  const scope = total.capacity
    ? `全时段加权上座率 ${total.occupancyRate}% · 已售 ${total.sold} / 可售 ${total.capacity} · 图中为当前页场次`
    : "暂无可计算的上座率";
  return barChart("场次上座率",scope,rows.map(row => ({label:"场次 #"+row.screeningId,value:Number(row.occupancyRate),
    detail:row.occupancyRate == null ? "—" : `${row.occupancyRate}% · ${row.sold}/${row.capacity}`})),value => value+"%",100);
}

const financeSeries = [
  {field:"paidAmount",label:"支付额",color:"paid"},
  {field:"refundAmount",label:"退款额",color:"refund"},
  {field:"netAmount",label:"净额",color:"net"}
];

export function financeChart(rows) {
  const title = "每日资金";
  const scope = "按支付日和退款日统计 · 人民币";
  if (!rows.length) return figure(title,scope,emptyState("暂无数据"));
  const values = rows.flatMap(row => financeSeries.map(({field}) => Number(row[field])));
  const min = Math.min(0,...values), max = Math.max(0,...values);
  if (min === max) return figure(title,scope,emptyState("所选日期暂无资金变动"));
  const position = value => 100*(value-min)/(max-min);
  const origin = position(0);
  const legend = box("chart-legend",financeSeries.map(({label,color}) => {
    const swatch = box("chart-swatch");
    swatch.dataset.series = color;
    return box("chart-legend-item",swatch,label);
  }));

  const plot = box("finance-plot",rows.map(row => {
    const bars = box("finance-day-bars",financeSeries.map(({field,label,color}) => {
      const value = Number(row[field]);
      const point = position(value);
      const bar = box("finance-bar");
      bar.dataset.series = color;
      bar.style.setProperty("--bar-start",Math.min(origin,point)+"%");
      bar.style.setProperty("--bar-size",Math.abs(point-origin)+"%");
      bar.title = `${row.businessDate} · ${label} ${amount(value)}`;
      return box("finance-bar-track",bar);
    }));
    const label = el("span",row.businessDate.slice(5));
    label.title = row.businessDate;
    return box("finance-day",bars,label);
  }));
  plot.setAttribute("aria-hidden","true");
  const ticks = [min,0,max].filter((value,index) => index === 1 || Math.abs(position(value)-origin) >= 11);
  const axis = box("finance-axis",ticks.map(value => {
    const tick = el("span",amount(value));
    tick.style.setProperty("--tick",position(value)+"%");
    return tick;
  }));
  axis.setAttribute("aria-hidden","true");
  const chart = box("finance-chart",axis,scrollRegion("按日期查看资金柱状图","finance-scroll",plot));
  chart.style.setProperty("--origin",origin+"%");
  return figure(title,scope,[legend,chart]);
}
