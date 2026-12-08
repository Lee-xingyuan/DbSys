import {get,write} from "./api.js";
import {backLink,box,button,el,emptyState,form,notice,prose,refresh,url} from "./ui.js";

const maxSeats = 1000;
const labels = {AVAILABLE:"可售", DISABLED:"禁用", EMPTY:"留空"};

function rectangle(rowCount,seatsPerRow,state) {
  return Array.from({length:rowCount},(_,row) =>
    Array.from({length:seatsPerRow},(_,seat) => ({rowNumber:row+1,seatNumber:seat+1,state})));
}

function savedGrid(seats,rowCount,seatsPerRow) {
  const rows = rectangle(rowCount,seatsPerRow,"EMPTY");
  const sparseRows = new Map();
  for (const seat of seats) {
    const state = (seat.isActive ?? seat.active) ? "AVAILABLE" : "DISABLED";
    if (rows.length) {
      rows[seat.rowNumber-1][seat.seatNumber-1].state = state;
    } else {
      if (!sparseRows.has(seat.rowNumber)) sparseRows.set(seat.rowNumber,[]);
      sparseRows.get(seat.rowNumber).push({rowNumber:seat.rowNumber,seatNumber:seat.seatNumber,state});
    }
  }
  return rows.length ? rows : [...sparseRows.values()];
}

function seatRecords(rows) {
  return rows.flat().filter(seat => seat.state !== "EMPTY").map(({rowNumber,seatNumber,state}) =>
    ({rowNumber,seatNumber,active:state === "AVAILABLE"}));
}

function seatSelector(onEdit) {
  const grid = box("scroll seat-grid layout-grid");
  grid.tabIndex = 0;
  grid.setAttribute("role","region");
  grid.setAttribute("aria-label","影厅座位图");
  const counter = el("span");
  counter.className = "layout-selection-status";
  counter.setAttribute("role","status");
  const hint = el("p","拖动框选，或点击排号、列号选择整排、整列。");
  hint.className = "layout-hint";
  let cells = [];
  let selection = new Set();
  let map, rowHeads, columnHeads, outline, drag;

  function control(label,action,style="") {
    const node = el("button",label);
    node.type = "button";
    node.className = style;
    node.onclick = action;
    return node;
  }
  const actions = Object.entries(labels).map(([state,label]) => {
    const swatch = el("span");
    swatch.className = "seat-swatch";
    swatch.dataset.seatState = state;
    swatch.setAttribute("aria-hidden","true");
    const action = control("设为"+label,() => {
      for (const cell of selection) {
        cell.seat.state = state;
        paintSeat(cell);
      }
      selectCells([]);
      grid.focus({preventScroll:true});
      onEdit();
    },"button-secondary button-small");
    action.prepend(swatch);
    return action;
  });
  const clear = control("清除选择",() => {
    selectCells([]);
    grid.focus({preventScroll:true});
  },"button-secondary button-small");
  const toolbar = box("actions layout-tools",counter,actions,clear);

  function selectCells(next) {
    const selected = new Set(next);
    for (const cell of selection) if (!selected.has(cell)) cell.node.setAttribute("aria-pressed","false");
    for (const cell of selected) cell.node.setAttribute("aria-pressed","true");
    selection = selected;
    counter.textContent = `已选 ${selection.size} 个位置`;
    for (const action of [...actions,clear]) action.disabled = !selection.size;
  }

  function toggleCell(cell) {
    const next = new Set(selection);
    if (next.has(cell)) next.delete(cell);
    else next.add(cell);
    selectCells(next);
  }

  function selectLine(line) {
    selectCells(line.length === selection.size && line.every(cell => selection.has(cell)) ? [] : line);
  }

  function paintSeat({node,seat}) {
    const label = `${seat.rowNumber} 排 ${seat.seatNumber} 座 · ${labels[seat.state]}`;
    node.textContent = seat.state === "EMPTY" ? "·" : seat.seatNumber;
    node.dataset.seatState = seat.state;
    node.title = label;
    node.setAttribute("aria-label",label);
  }

  function drawRectangle() {
    const frame = map.getBoundingClientRect();
    const nearest = (heads,point,offset,size) => {
      const first = heads[0];
      if (heads.length === 1) return 0;
      const step = heads[1][offset]-first[offset];
      return Math.max(0,Math.min(heads.length-1,Math.round((point-first[offset]-first[size]/2)/step)));
    };
    const column = nearest(columnHeads,drag.x-frame.left,"offsetLeft","offsetWidth");
    const row = nearest(rowHeads,drag.y-frame.top,"offsetTop","offsetHeight");
    if (row === drag.lastRow && column === drag.lastColumn) return;
    drag.lastRow = row;
    drag.lastColumn = column;
    const top = Math.min(row,drag.start.row), bottom = Math.max(row,drag.start.row);
    const left = Math.min(column,drag.start.column), right = Math.max(column,drag.start.column);
    outline.hidden = false;
    outline.style.gridArea = `${top+2} / ${left+2} / ${bottom+3} / ${right+3}`;
    selectCells(cells.filter(cell => cell.row >= top && cell.row <= bottom && cell.column >= left && cell.column <= right));
  }

  function scrollSelection() {
    if (!grid.isConnected) {
      endDrag(true);
      return;
    }
    const bounds = grid.getBoundingClientRect();
    const speed = (position,start,end) => position < start+35 ? -12 : position > end-35 ? 12 : 0;
    const x = speed(drag.x,bounds.left,bounds.right);
    const y = speed(drag.y,bounds.top,bounds.bottom);
    if (x || y) {
      grid.scrollBy(x,y);
      drawRectangle();
    }
    drag.frame = requestAnimationFrame(scrollSelection);
  }

  function endDrag(cancelled=false) {
    if (!drag) return;
    const finished = drag;
    drag = null;
    cancelAnimationFrame(finished.frame);
    outline.hidden = true;
    if (grid.hasPointerCapture(finished.id)) grid.releasePointerCapture(finished.id);
    if (cancelled) selectCells(finished.previous);
    else if (!finished.moved) toggleCell(finished.start);
  }

  grid.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.moved && Math.hypot(drag.x-drag.initialX,drag.y-drag.initialY) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.frame = requestAnimationFrame(scrollSelection);
    }
    drawRectangle();
  };
  grid.onpointerup = event => { if (drag?.id === event.pointerId) endDrag(); };
  grid.onpointercancel = grid.onlostpointercapture = event => {
    if (drag?.id === event.pointerId) endDrag(true);
  };
  grid.onkeydown = event => {
    if (event.key !== "Escape") return;
    if (drag) endDrag(true);
    else selectCells([]);
  };

  function render(rows) {
    endDrag(true);
    selectCells([]);
    toolbar.hidden = hint.hidden = !rows.length;
    if (!rows.length) {
      grid.replaceChildren(emptyState("设置排数和每排座位数，生成这间影厅的座位图。"));
      return;
    }
    const numbers = [...new Set(rows.flat().map(seat => seat.seatNumber))].sort((a,b) => a-b);
    const columns = new Map(numbers.map((number,index) => [number,index]));
    cells = rows.flatMap((seats,row) => seats.map(seat => ({seat,row,column:columns.get(seat.seatNumber)})));
    const rowLines = rows.map(() => []);
    const columnLines = numbers.map(() => []);
    for (const cell of cells) {
      rowLines[cell.row].push(cell);
      columnLines[cell.column].push(cell);
    }
    const head = (label,name,style,row,column,line) => {
      const node = control(label,() => selectLine(line),"layout-line "+style);
      node.style.gridArea = `${row} / ${column}`;
      node.title = name;
      node.setAttribute("aria-label",name);
      return node;
    };
    rowHeads = rows.map((seats,index) => head(seats[0].rowNumber+" 排",`选择第 ${seats[0].rowNumber} 排`,"layout-row-heading",index+2,1,rowLines[index]));
    columnHeads = numbers.map((number,index) => head(number,`选择第 ${number} 列`,"layout-column-heading",1,index+2,columnLines[index]));
    outline = box("layout-outline");
    outline.hidden = true;
    outline.setAttribute("aria-hidden","true");
    const nodes = rowLines.flatMap((line,row) => [rowHeads[row],...line.map(cell => {
      const node = control("",event => {
        if (event.detail === 0 || event.pointerType === "touch") toggleCell(cell);
      },"seat");
      cell.node = node;
      node.style.gridArea = `${cell.row+2} / ${cell.column+2}`;
      node.setAttribute("aria-pressed","false");
      paintSeat(cell);
      node.onpointerdown = event => {
        if (event.button !== 0 || event.pointerType === "touch" || drag) return;
        drag = {id:event.pointerId,start:cell,initialX:event.clientX,initialY:event.clientY,previous:selection};
        grid.setPointerCapture(event.pointerId);
      };
      return node;
    })]);
    map = box("layout-seat-map",box("layout-grid-corner","排 / 列"),columnHeads,nodes,outline);
    map.style.setProperty("--seat-columns",numbers.length);
    grid.replaceChildren(map);
  }

  return {render,element:box("layout-selection",toolbar,hint,box("screen","银幕"),grid)};
}

export async function hallLayout(view,{hallId}) {
  const path = "/admin/halls/"+hallId;
  const [hall,seats] = await Promise.all([get(path),get(path+"/seats")]);
  seats.sort((a,b) => a.rowNumber-b.rowNumber || a.seatNumber-b.seatNumber);
  const rowCount = Math.max(0,...seats.map(seat => seat.rowNumber));
  const seatsPerRow = Math.max(0,...seats.map(seat => seat.seatNumber));
  const oversized = rowCount*seatsPerRow > maxSeats;
  const original = savedGrid(seats,oversized ? 0 : rowCount,seatsPerRow);
  let draft = [];
  let saved = JSON.stringify(seatRecords(original));

  const status = el("p");
  status.className = "layout-status";
  status.setAttribute("role","status");
  const selector = seatSelector(updateSummary);

  const sizes = form([
    {name:"rowCount",title:"排数",type:"number",value:rowCount && !oversized ? rowCount : 6,min:1,max:maxSeats,step:1},
    {name:"seatsPerRow",title:"每排座位数",type:"number",value:seatsPerRow && !oversized ? seatsPerRow : 10,min:1,max:maxSeats,step:1}
  ],"生成座位图",values => {
    const rows = Number(values.rowCount), columns = Number(values.seatsPerRow);
    if (rows*columns > maxSeats) throw new Error("一次最多可生成 1000 个位置，请减少排数或每排座位数。");
    if (draft.length && !confirm("生成座位图会替换当前草稿。继续生成？")) return;
    draft = rectangle(rows,columns,"AVAILABLE");
    renderGrid();
  },"layout-size-form");
  for (const input of sizes.querySelectorAll("input")) input.defaultValue = input.value;

  const reset = el("button","还原已保存布局");
  reset.type = "button";
  reset.className = "button-secondary";
  reset.onclick = () => {
    notice();
    restore();
  };
  const save = button("保存整厅布局",async () => {
    const records = seatRecords(draft);
    const payload = JSON.stringify(records);
    if (!records.length || payload === saved) return;
    if (!confirm(`将当前布局保存为 ${records.length} 个座位？`)) return;
    try {
      await write(path+"/seats","POST",{seats:records});
    } catch (error) {
      if (error.code === "LAYOUT_FROZEN") throw new Error("该影厅已有排片，座位布局无法保存。");
      throw error;
    }
    saved = payload;
    notice("座位布局已保存。");
    refresh();
  });

  function updateSummary() {
    const records = seatRecords(draft);
    const available = records.filter(seat => seat.active).length;
    const empty = draft.flat().length-records.length;
    const changed = JSON.stringify(records) !== saved;
    const sameSize = draft.length === original.length && draft.every((row,index) => row.length === original[index].length);
    status.textContent = `座位 ${records.length} · 可售 ${available} · 禁用 ${records.length-available} · 留空 ${empty}`;
    if (changed) status.textContent += records.length ? " · 有未保存的修改" : " · 至少保留 1 个座位";
    reset.disabled = !changed && sameSize;
    save.disabled = !records.length || !changed;
  }

  function renderGrid() {
    selector.render(draft);
    updateSummary();
  }

  function restore() {
    draft = original.map(row => row.map(seat => ({...seat})));
    sizes.reset();
    renderGrid();
  }

  restore();
  view.append(backLink("返回影厅",url("admin/halls",{cinemaId:hall.cinemaId})),
    box("panel hall-layout-panel",el("h2",hall.hallName),sizes,
      oversized ? prose("原布局的座位编号跨度较大，座位图按排紧凑显示，保留原有编号。") : null,
      box("layout-editor",selector.element,status),
      box("actions layout-actions",save,reset),
      prose("保存会替换整厅布局。已有排片的影厅无法修改座位布局。")));
}
