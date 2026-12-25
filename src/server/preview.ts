/** Dev-only source instrumentation. Never writes metadata into project files. */
import path from "node:path";
import os from "node:os";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import ts from "typescript";
import react from "@vitejs/plugin-react";
import {
  createServer,
  type HtmlTagDescriptor,
  type ViteDevServer,
  type Plugin,
} from "vite";
import type { AnalysisReport, SourcePatch } from "../engine/types.js";
import { parseSource } from "../engine/analyzer.js";
import { hashSource, readProjectFile } from "../engine/safety.js";
import { canvasRulesSource, DRAG_START_PX, HANDLES, SNAP_PX } from "../canvas/geometry.js";
import { isBoardProvider, MAX_BOARD_PROVIDERS } from "../engine/board-providers.js";

type DesignTarget = {
  file: string;
  componentName: string;
  defaultExported: boolean;
  providerIds?: readonly string[];
  /** Boolean props that open a popup. Without them its design would be an empty page. */
  openProps?: string[];
};
const TAILWIND_IMPORT = /@import\s+(?:url\(\s*)?(["'])tailwindcss(?:\/[^"']*)?\1[^;]*;/g;
/** Names dialogs, drawers and menus commonly use for "is it open?". */
const OPEN_PROP = /^(?:(?:is)?(?:open|opened|visible|shown)|show)$/i;

/** Vite uses forward-slash module IDs on every platform. */
export function designModulePath(root: string): string {
  return `${root.replace(/\\/g, "/").replace(/\/+$/, "")}/__uiux_design.jsx`;
}

export function instrumentSource(code: string, file: string): string {
  const source = ts.createSourceFile(
    file,
    code,
    ts.ScriptTarget.Latest,
    true,
    /\.tsx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JSX,
  );
  const inserts: { at: number; text: string }[] = [];
  // Ids are source positions, so each element also says which version of the source they belong to.
  const version = hashSource(code).slice(0, 10);
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = opening.tagName.getText(source);
      if (/^[a-z][\w-]*$/.test(tag)) {
        const id = `${file}:${node.getStart(source)}`;
        const at = opening.attributes.end;
        inserts.push({ at, text: ` data-uiux-id=${JSON.stringify(id)} data-uiux-version="${version}"` });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const insert of inserts.sort((a, b) => b.at - a.at))
    code = code.slice(0, insert.at) + insert.text + code.slice(insert.at);
  return code;
}

export function bridgeSource(parentOrigin: string): string {
  return `(() => {
    const parentOrigin = ${JSON.stringify(parentOrigin)};
    ${canvasRulesSource()}
    // The Studio restores each page's own scroll position; the browser would reuse the previous page's.
    history.scrollRestoration='manual';
    parent.postMessage({type:'uiux:loading'},parentOrigin);
    let mode = 'design', selected = null, selectedMany = [], dragState = null;
    let movablePositions=[];
    const cursorMarked=new Map();
    const cursorStyle=document.createElement('style');
    cursorStyle.textContent='[data-uiux-movable="true"], [data-uiux-movable="true"] * { cursor: move !important; touch-action: none !important; } [data-uiux-movable="false"], [data-uiux-movable="false"] * { cursor: not-allowed !important; }';
    document.head.append(cursorStyle);
    const updateCursors=()=>{
      cursorMarked.forEach((previous,el)=>previous===null?el.removeAttribute('data-uiux-movable'):el.setAttribute('data-uiux-movable',previous));
      cursorMarked.clear();
      if(mode==='design')movablePositions.forEach(value=>{const el=findPosition(value);if(el&&!cursorMarked.has(el)){cursorMarked.set(el,el.getAttribute('data-uiux-movable'));el.setAttribute('data-uiux-movable',String(value.movable===true))}});
    };
    const outline = document.createElement('div');
    outline.setAttribute('aria-hidden', 'true');
    outline.dataset.uiuxSelection='primary';
    Object.assign(outline.style, {position:'fixed',pointerEvents:'none',zIndex:'2147483647',border:'1px solid #0b62c4',boxShadow:'0 0 0 1px #fff',display:'none',boxSizing:'border-box'});
    const selectionLabel=document.createElement('span');
    Object.assign(selectionLabel.style,{position:'absolute',left:'-1px',top:'-20px',padding:'1px 5px',background:'#0b62c4',color:'#fff',font:'12px/16px system-ui,sans-serif',whiteSpace:'nowrap'});
    outline.append(selectionLabel);
    const hoverOutline=document.createElement('div');
    hoverOutline.setAttribute('aria-hidden','true');hoverOutline.dataset.uiuxSelection='hover';
    Object.assign(hoverOutline.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483645',border:'1px solid #0b62c4',boxShadow:'0 0 0 1px rgba(255,255,255,.6)',display:'none',boxSizing:'border-box'});
    let hovered=null;
    const visualGroup = el => {
      let node = el;
      let best = el;
      for (let depth = 0; depth < 4 && node?.parentElement; depth += 1) {
        node = node.parentElement;
        if (!node || node === document.body) break;
        const hasLabel = !!node.querySelector('label');
        const hasControl = !!node.querySelector('input,select,textarea,button,[role="combobox"]');
        const r = node.getBoundingClientRect();
        if (hasLabel && hasControl && r.width > 0 && r.height > 0 && r.width < innerWidth * 0.8 && r.height < innerHeight * 0.6) best = node;
      }
      return best;
    };
    // A host element is edited as itself. A component usage is edited through the element it renders.
    let hosts=new Map(), names=new Map(), canvasScale=1;
    // Lines keep their thickness on screen when the canvas is zoomed out.
    const lineWidth=()=>Math.max(1,1/canvasScale)+'px';
    const hostOf=el=>hosts.get(el)||el;
    // A hot update replaces the ids in the page a moment after Studio has moved on. The version tells them apart.
    const isElement=(el,value)=>{
      const known=value?.rendered?.[el.getAttribute('data-uiux-version')];
      return el.getAttribute('data-uiux-id')===(known===undefined?value?.elementId:known);
    };
    const resolveHost=(item,el=findPosition(item))=>{
      if(!el||!item.component)return el;
      const roots=Array.isArray(item.roots)?item.roots:[];
      for(let node=el;node;node=node.parentElement)if(node.hasAttribute('data-uiux-id')&&roots.some(root=>isElement(node,root)))return node;
      return visualGroup(el);
    };
    const elementAt = (x,y) => Number.isFinite(x)&&Number.isFinite(y)?document.elementsFromPoint(x,y).find(el=>!el.closest('[data-uiux-overlay]'))||null:null;
    // Drawn only from fixed text, so nothing from the page can end up in this markup.
    const lockMark='<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" style="margin-left:4px;vertical-align:-1px"><rect x="3" y="7" width="10" height="7" rx="1"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>';
    // One frame with eight handles around everything in the selection that can change size.
    const frameBox=document.createElement('div');
    frameBox.setAttribute('aria-hidden','true');frameBox.dataset.uiuxOverlay='frame';
    frameBox.style.cssText='all:initial;position:fixed;display:none;box-sizing:border-box;pointer-events:none;z-index:2147483647';
    const handles=${JSON.stringify(HANDLES)}.map(name=>{
      const node=document.createElement('div');
      node.dataset.uiuxHandle=name;
      const cursor=name.length===2?(name==='nw'||name==='se'?'nwse':'nesw'):name==='n'||name==='s'?'ns':'ew';
      node.style.cssText='all:initial;position:absolute;box-sizing:border-box;background:#fff;border:1px solid #0b62c4;pointer-events:auto;touch-action:none;transform:translate(-50%,-50%);cursor:'+cursor+'-resize;'+
        'left:'+(name.includes('w')?0:name.includes('e')?100:50)+'%;top:'+(name.includes('n')?0:name.includes('s')?100:50)+'%';
      frameBox.append(node);return node;
    });
    const rectBox = el => {const r=el.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height};};
    const replaced=new Set(['IMG','INPUT','BUTTON','SELECT','TEXTAREA','VIDEO','CANVAS','IFRAME','SVG','svg']);
    const canResize = el => replaced.has(el.tagName)||getComputedStyle(el).display!=='inline';
    // Selected objects that can move. One inside another goes along with it.
    const movableHosts = target => {
      const elements=[...new Set((!target||selectedMany.includes(target)?selectedMany:[target]).filter(el=>el&&movability.get(el)!==false).map(hostOf))];
      return elements.filter(el=>!elements.some(other=>other!==el&&other.contains(el)));
    };
    const showFrame = () => {
      // Studio says a moment after a press what can change, so there are no handles before that.
      const hostsToSize=mode==='design'&&!textEditor&&selectedMany.every(el=>movability.has(el))?movableHosts().filter(canResize):[];
      if(!hostsToSize.length||marquee){frameBox.style.display='none';return;}
      if(!frameBox.parentNode)document.documentElement.append(frameBox);
      const box=unionBox(hostsToSize.map(rectBox)),size=8/canvasScale;
      Object.assign(frameBox.style,{display:'block',left:box.x+'px',top:box.y+'px',width:box.width+'px',height:box.height+'px',border:hostsToSize.length>1?lineWidth()+' dashed #0b62c4':'0'});
      // Small objects keep room for a press on the object itself.
      const wide=box.width*canvasScale>=32,tall=box.height*canvasScale>=32;
      // On a thin object they sit outside it, so its middle still takes clicks.
      const out=(name,first,last,room)=>name.includes(first)?(room?-50:-100):name.includes(last)?(room?-50:0):-50;
      handles.forEach(node=>{
        const name=node.dataset.uiuxHandle;
        Object.assign(node.style,{width:size+'px',height:size+'px',borderWidth:lineWidth(),transform:'translate('+out(name,'w','e',wide)+'%,'+out(name,'n','s',tall)+'%)',display:name==='se'||(name.length===2?wide||tall:name==='n'||name==='s'?wide:tall)?'block':'none'});
      });
    };
    // Lines and distances while an object lines up with another one, and the place a new object will take.
    const guideLayer=document.createElement('div');
    guideLayer.setAttribute('aria-hidden','true');guideLayer.dataset.uiuxOverlay='guides';
    guideLayer.style.cssText='all:initial;position:fixed;left:0;top:0;pointer-events:none;z-index:2147483647';
    const bar = (kind,left,top,width,height,color) => {
      const node=document.createElement('div');node.dataset.uiuxGuide=kind;
      node.style.cssText='all:initial;position:fixed;pointer-events:none;background:'+color+';left:'+left+'px;top:'+top+'px;width:'+width+'px;height:'+height+'px';
      guideLayer.append(node);return node;
    };
    const tag = (kind,text,x,y,color) => {
      const node=document.createElement('span');node.dataset.uiuxGuide=kind;node.textContent=text;
      node.style.cssText='all:initial;position:fixed;pointer-events:none;white-space:nowrap;padding:1px 5px;border-radius:3px;background:'+color+';color:#fff;font:12px/16px system-ui,sans-serif;transform-origin:left top;transform:scale('+Math.max(1,1/canvasScale)+');left:'+x+'px;top:'+y+'px';
      guideLayer.append(node);return node;
    };
    const clearGuides = () => {guideLayer.replaceChildren();guideLayer.remove();};
    const showGuides = guides => {
      clearGuides();
      if(!guides.length)return;
      document.documentElement.append(guideLayer);
      const thick=Math.max(1,1/canvasScale);
      for(const guide of guides){
        const vertical=guide.axis==='x',length=guide.to-guide.from;
        bar('line',vertical?guide.at-thick/2:guide.from,vertical?guide.from:guide.at-thick/2,vertical?thick:length,vertical?length:thick,'#d6249f');
        if(guide.gap!==null)tag('gap',String(Math.round(guide.gap)),vertical?guide.at+4:guide.gapAt,vertical?guide.gapAt:guide.at+4,'#d6249f');
      }
    };
    const attach = () => { if (!outline.parentNode) document.documentElement.append(outline);if(!hoverOutline.parentNode)document.documentElement.append(hoverOutline); };
    const show = el => {
      attach();
      if (!el || mode !== 'design') { outline.style.display='none'; return; }
      const r=hostOf(el).getBoundingClientRect();
      const labelRoom=20/canvasScale,roomAbove=r.top>=labelRoom;
      selectionLabel.textContent=names.get(el)||el.tagName.toLowerCase();
      if(movability.get(el)===false)selectionLabel.insertAdjacentHTML('beforeend',lockMark);
      selectionLabel.style.transform=canvasScale<1?'scale('+1/canvasScale+')':'';
      selectionLabel.style.transformOrigin=roomAbove?'left bottom':'left top';
      selectionLabel.style.top=roomAbove?'-20px':'calc(100% + 2px)';
      selectionLabel.style.visibility=roomAbove||r.bottom+labelRoom<=innerHeight?'visible':'hidden';
      Object.assign(outline.style,{display:'block',borderWidth:lineWidth(),left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    };
    const showHover = el => {attach();hovered=el;if(!el||el===selected||mode!=='design'){hoverOutline.style.display='none';return;}const r=hostOf(el).getBoundingClientRect();Object.assign(hoverOutline.style,{display:'block',borderWidth:lineWidth(),left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});};
    let multiOutlines=[];
    const showMany = () => {
      multiOutlines.forEach(item=>item.remove());multiOutlines=[];
      showFrame();
      if(mode!=='design')return;
      selectedMany.filter(el=>el&&el!==selected).forEach(el=>{
        const marker=document.createElement('div');
        marker.setAttribute('aria-hidden','true');
        const r=hostOf(el).getBoundingClientRect();
        marker.dataset.uiuxSelection='additional';
        Object.assign(marker.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483646',border:lineWidth()+(movability.get(el)===false?' dashed':' solid')+' #0b62c4',boxShadow:'0 0 0 1px #fff',boxSizing:'border-box',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
        document.documentElement.append(marker);multiOutlines.push(marker);
      });
    };
    const sourcePosition = el => {
      const elementId=el?.getAttribute('data-uiux-id');
      if(!elementId)return {elementId:null,instanceIndex:-1};
      const version=el.getAttribute('data-uiux-version');
      const matches=Array.from(document.querySelectorAll('[data-uiux-id]')).filter(candidate=>candidate.getAttribute('data-uiux-id')===elementId);
      const rect=el.getBoundingClientRect();
      const identity={}; for(const name of ['id','name','aria-label']){const value=el.getAttribute(name);if(value!==null)identity[name]=value.slice(0,500);}
      return {elementId,version,instanceIndex:matches.indexOf(el),renderedText:(el.textContent||'').trim().slice(0,500),identity,rect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height}};
    };
    const findPosition = value => {
      const matches=Array.from(document.querySelectorAll('[data-uiux-id]')).filter(el=>isElement(el,value));
      const index=Number(value?.instanceIndex);
      return Number.isInteger(index)&&index>=0?matches[index]||matches[0]:matches[0];
    };
    const choose = (el,additive=false) => {
      if(!el)return;
      const existing=selectedMany.indexOf(el);
      const isSelected=!additive||existing<0;
      if(!additive)selectedMany=[el];
      else if(existing>=0)selectedMany.splice(existing,1);
      else selectedMany.push(el);
      selected=isSelected?el:(selectedMany.at(-1)||null);
      show(selected);showMany();
      parent.postMessage({type:'uiux:select',...sourcePosition(el),additive,selected:isSelected},parentOrigin);
    };
    const containerTags=new Set(['DIV','SECTION','ARTICLE','ASIDE','HEADER','FOOTER','MAIN','NAV','FORM','FIELDSET','LI','TD']);
    // Dropping on a heading or button adds next to it, inside the container that holds it.
    const dropContainer = node => {
      const first=node.closest?.('[data-uiux-id]')||null;
      for(let el=first;el;el=el.parentElement?.closest('[data-uiux-id]'))if(containerTags.has(el.tagName))return el;
      return first;
    };
    // Studio lists where source can take new content: inside an element, or next to it.
    let dropRules=null;
    const allowed = (kind,el) => !dropRules||dropRules[kind].has(el.getAttribute('data-uiux-version')+':'+el.getAttribute('data-uiux-id'));
    const outer = el => el?.parentElement?.closest('[data-uiux-id]')||null;
    // Neighbours on one line follow each other from left to right, others from top to bottom.
    const flowAxis = el => {
      const other=el.nextElementSibling||el.previousElementSibling;
      if(other){
        const a=el.getBoundingClientRect(),b=other.getBoundingClientRect();
        if(b.width||b.height)return Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>Math.min(a.height,b.height)/2?'x':'y';
      }
      const style=getComputedStyle(el.parentElement);
      return style.display.includes('flex')&&style.flexDirection.startsWith('row')||getComputedStyle(el).display.startsWith('inline')?'x':'y';
    };
    const dropPlan = (x,y) => {
      const under=elementAt(x,y)?.closest('[data-uiux-id]');
      if(!under)return null;
      let container=dropContainer(under);
      while(container&&!allowed('inside',container))container=outer(container);
      if(!container)return {refused:true,element:under};
      const beside = (el,axis,position) => ({container:outer(el)||container,element:el,axis,position});
      // A narrow band along the edge of a container means next to it, so there is a way in between two of them.
      if(allowed('beside',container)&&outer(container)){
        const axis=flowAxis(container),r=container.getBoundingClientRect(),size=axis==='x'?r.width:r.height;
        const band=Math.min(8/canvasScale,size/4),from=axis==='x'?x-r.left:y-r.top;
        if(from<band)return beside(container,axis,'before');
        if(size-from<band)return beside(container,axis,'after');
      }
      const children=Array.from(container.children).filter(el=>el.matches('[data-uiux-id]')&&el.getClientRects().length);
      const far = el => {const r=el.getBoundingClientRect();return Math.hypot(Math.max(r.left-x,0,x-r.right),Math.max(r.top-y,0,y-r.bottom));};
      const near=children.reduce((best,el)=>!best||far(el)<far(best)?el:best,null);
      if(!near)return {container,element:container,position:'inside'};
      const axis=flowAxis(near),r=near.getBoundingClientRect(),first=axis==='x'?x<(r.left+r.right)/2:y<(r.top+r.bottom)/2;
      // Behind the last one is the end of the container, which also works when code draws the others.
      if(!first&&near===children.at(-1))return {container,element:container,line:near,axis,position:'inside'};
      return allowed('beside',near)?beside(near,axis,first?'before':'after'):{container,element:container,position:'inside'};
    };
    const showDrop = (plan,x,y) => {
      clearGuides();
      if(!plan){showHover(null);return;}
      document.documentElement.append(guideLayer);
      const words=dropRules?.words||{},note = (text,color) => {if(text)tag('note',text,Math.min(x+14/canvasScale,innerWidth-160/canvasScale),Math.min(y+16/canvasScale,innerHeight-26/canvasScale),color);};
      if(plan.refused){showHover(null);note(words.refused,'#b42318');return;}
      showHover(plan.container);
      const line=plan.line||(plan.position==='inside'?null:plan.element);
      if(line){
        const r=line.getBoundingClientRect(),after=plan.position!=='before',thick=3/canvasScale;
        const next=after?line.nextElementSibling:line.previousElementSibling,other=next&&next.getClientRects().length?next.getBoundingClientRect():null;
        const middle = (edge,facing) => other&&Math.abs(facing-edge)<200?(edge+facing)/2:edge;
        if(plan.axis==='x')bar('insert',middle(after?r.right:r.left,other&&(after?other.left:other.right))-thick/2,r.top,thick,r.height,'#0b62c4');
        else bar('insert',r.left,middle(after?r.bottom:r.top,other&&(after?other.top:other.bottom))-thick/2,r.width,thick,'#0b62c4');
      }
      note((words[plan.position]||'').replace('{name}',plan.element.tagName.toLowerCase()),'#0b62c4');
    };
    // The empty part of a wrapper counts as page background until that wrapper is selected.
    const isBackground = (el,event) => event.target===el&&event.pointerType!=='touch'&&!selectedMany.includes(el)&&containerTags.has(el.tagName)&&
      el.childElementCount>0&&!Array.from(el.childNodes).some(node=>node.nodeType===3&&node.data.trim());
    let marquee = null;
    const startMarquee = (event,target) => {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;border:1px solid #0b62c4;background:rgba(11,98,196,.12);pointer-events:none;z-index:2147483646;left:0;top:0;width:0;height:0';
      document.body.appendChild(box);
      marquee = { pointerId: event.pointerId, target, x: event.clientX, y: event.clientY, box, additive: event.ctrlKey || event.metaKey || event.shiftKey };
      event.preventDefault();
    };
    const updateMarquee = event => {
      if (!marquee) return;
      const x = Math.min(marquee.x, event.clientX), y = Math.min(marquee.y, event.clientY);
      marquee.box.style.left = x + 'px'; marquee.box.style.top = y + 'px';
      marquee.box.style.width = Math.abs(event.clientX - marquee.x) + 'px';
      marquee.box.style.height = Math.abs(event.clientY - marquee.y) + 'px';
    };
    const finishMarquee = event => {
      if (!marquee) return;
      const state = marquee; marquee = null; state.box.remove();
      const left = Math.min(state.x, event.clientX), top = Math.min(state.y, event.clientY);
      const right = Math.max(state.x, event.clientX), bottom = Math.max(state.y, event.clientY);
      if (right - left < 4 && bottom - top < 4) { choose(state.target, state.additive); return; }
      const enclosed = Array.from(document.querySelectorAll('[data-uiux-id]')).filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.left >= left && rect.right <= right && rect.top >= top && rect.bottom <= bottom;
      });
      // Elements are nested, so an enclosed object already stands for everything inside it.
      const items = enclosed.filter(el => !enclosed.some(other => other !== el && other.contains(el))).map(el => ({ ...sourcePosition(el), additive: state.additive, selected: true }));
      if (items.length) parent.postMessage({ type: 'uiux:marquee', items, additive: state.additive }, parentOrigin);
    };
    const beginDrag = (event,el) => {
      if(!el||event.button!==0)return;
      const additive=event.ctrlKey||event.metaKey||event.shiftKey;
      const keepGroup=!additive&&selectedMany.length>1&&selectedMany.includes(el);
      if(additive)choose(el,true);
      else if(!keepGroup)choose(el,false);
      else {selected=el;show(selected);showMany();}
      if(pendingMove)return;
      dragState={pointerId:event.pointerId,x:event.clientX,y:event.clientY,dx:0,dy:0,items:[],moved:false,keepGroup,target:el};
    };
    // Studio reports which selected objects can move. Unknown ones are checked when the drop is saved.
    let movability=new Map();
    const blockedStyle=document.createElement('style');
    blockedStyle.textContent='*{cursor:not-allowed!important}';
    // Resolved at the first movement, when Studio has confirmed which objects the selection edits.
    const DRAGGED=['transform','transition','width','height'];
    const dragItems = elements => elements.map(el=>{
      const style=getComputedStyle(el),box=rectBox(el);
      return {el,box,transform:el.style.transform,
        // The space that padding and border add to the width and height written in the style.
        extra:style.boxSizing==='border-box'?{x:0,y:0}:{x:box.width-(parseFloat(style.width)||0),y:box.height-(parseFloat(style.height)||0)},
        styles:DRAGGED.map(name=>[name,el.style.getPropertyValue(name),el.style.getPropertyPriority(name)])};
    });
    const restoreDrag = state => state.items.forEach(item=>item.styles.forEach(([name,value,priority])=>{
      if(value)item.el.style.setProperty(name,value,priority);else item.el.style.removeProperty(name);
    }));
    const shiftItem = (item,dx,dy) => {
      item.el.style.setProperty('transition','none');
      item.el.style.setProperty('transform',(item.transform?item.transform+' ':'')+'translate('+dx+'px,'+dy+'px)');
    };
    // What a dragged object can line up with: its neighbours and the element around them. A neighbour
    // that the new margin would push along is no fixed line in that direction.
    const snapTargets = hosts => {
      const targets={x:[],y:[]},from=unionBox(hosts.map(rectBox)),seen=new Set();
      for(const parent of new Set(hosts.map(el=>el.parentElement))){
        if(!parent||parent===document.documentElement)continue;
        const around=rectBox(parent);
        targets.x.push({...around,width:around.width});
        targets.y.push({...around,height:0});
        for(const el of Array.from(parent.children).slice(0,200)){
          if(seen.has(el)||hosts.some(host=>host===el||host.contains(el))||!el.closest('[data-uiux-id]')||el.closest('[data-uiux-overlay]'))continue;
          seen.add(el);
          const box=rectBox(el);
          if(!box.width||!box.height)continue;
          const placed=['absolute','fixed'].includes(getComputedStyle(el).position);
          if(placed||box.x<from.x+from.width-1)targets.x.push(box);
          if(placed||box.y<from.y+from.height-1)targets.y.push(box);
        }
      }
      return targets;
    };
    const guidesAt = (box,targets,axes) => axes.flatMap(axis=>{
      const fixed=guidesFor(box,targets[axis].filter(target=>targets.x.includes(target)&&targets.y.includes(target)),[axis]);
      return guidesFor(box,targets[axis],[axis]).map(guide=>({...guide,gap:fixed.find(other=>Math.abs(other.at-guide.at)<.01)?.gap??null,gapAt:fixed.find(other=>Math.abs(other.at-guide.at)<.01)?.gapAt??guide.gapAt}));
    });
    const startGesture = (state,elements) => {
      state.items=dragItems(elements);state.moved=true;
      state.from=unionBox(state.items.map(item=>item.box));
      state.targets=snapTargets(elements);
      state.scroll={x:scrollX,y:scrollY};
      parent.postMessage({type:'uiux:gesture',active:true},parentOrigin);
    };
    const endGesture = () => {clearGuides();parent.postMessage({type:'uiux:gesture',active:false},parentOrigin);};
    const cents=value=>Math.round(value*100)/100;
    const moveTo = (state,event) => {
      const free=lockAxis(event.clientX-state.x,event.clientY-state.y,event.shiftKey);
      let dx=Math.round(free.dx),dy=Math.round(free.dy);
      const axes=!event.shiftKey?['x','y']:dy?['y']:['x'],caught=[];
      if(!event.altKey)for(const axis of axes){
        const snap=snapMove(state.from,dx,dy,state.targets[axis],${SNAP_PX}/canvasScale,[axis]);
        if(!snap.snapped.length)continue;
        caught.push(axis);
        if(axis==='x')dx=cents(snap.dx);else dy=cents(snap.dy);
      }
      state.dx=dx;state.dy=dy;
      state.items.forEach(item=>shiftItem(item,dx,dy));
      showGuides(guidesAt({...state.from,x:state.from.x+dx,y:state.from.y+dy},state.targets,caught));
    };
    const resizeTo = (state,event) => {
      const {from,handle}=state;
      let dx=Math.round(event.clientX-state.x),dy=Math.round(event.clientY-state.y),caught=[];
      if(!event.altKey){
        for(const axis of ['x','y']){
          const snap=snapResize(from,handle,dx,dy,state.targets[axis],${SNAP_PX}/canvasScale);
          if(!snap.snapped.includes(axis))continue;
          caught.push(axis);
          if(axis==='x')dx=cents(snap.dx);else dy=cents(snap.dy);
        }
      }
      const to=resizeFrame(from,handle,dx,dy,smallestFrame(state.items.map(item=>item.box),from,8));
      state.to=to;
      const sideways=/[ew]/.test(handle),upright=/[ns]/.test(handle);
      state.items.forEach(item=>{
        const box=scaleInto(item.box,from,to);
        shiftItem(item,0,0);
        if(sideways)item.el.style.setProperty('width',Math.max(0,box.width-item.extra.x)+'px');
        if(upright)item.el.style.setProperty('height',Math.max(0,box.height-item.extra.y)+'px');
        // The layout may put the resized object elsewhere, so measure before moving it into the frame.
        const now=rectBox(item.el);
        shiftItem(item,box.x-now.x,box.y-now.y);
      });
      // Only the edges that move can be lined up.
      const edge={x:handle.includes('e')?to.x+to.width:to.x,y:handle.includes('s')?to.y+to.height:to.y};
      showGuides(guidesAt(to,state.targets,caught).filter(guide=>Math.abs(guide.at-edge[guide.axis])<.01));
    };
    // After a drop the object keeps its dragged look until Studio places or cancels it.
    let pendingMove=null, lastPlacement=null;
    const settleMove = () => {
      if(!pendingMove)return;
      clearTimeout(pendingMove.timer);restoreDrag(pendingMove);pendingMove=null;
    };
    const pageEdges = el => {
      const r=el.getBoundingClientRect();
      return {left:r.left+scrollX,right:r.right+scrollX,top:r.top+scrollY,bottom:r.bottom+scrollY,width:r.width,height:r.height};
    };
    const edgesBox = edges => ({x:edges.left,y:edges.top,width:edges.width,height:edges.height});
    // The room inside an element: without its border and padding.
    const roomIn = el => {
      const edges=pageEdges(el),style=getComputedStyle(el),size=name=>parseFloat(style[name])||0;
      const left=size('borderLeftWidth')+size('paddingLeft'),top=size('borderTopWidth')+size('paddingTop');
      return {x:edges.left+left,y:edges.top+top,width:edges.width-left-size('borderRightWidth')-size('paddingRight'),height:edges.height-top-size('borderBottomWidth')-size('paddingBottom')};
    };
    const undoPlacement = token => {
      if(!lastPlacement||lastPlacement.token!==token)return;
      for(const item of lastPlacement.undo.reverse()){
        if(item.value)item.el.style.setProperty(item.name,item.value,item.priority);else item.el.style.removeProperty(item.name);
      }
      lastPlacement=null;
    };
    // Moves objects with the margins that will be saved, and measures the result, so the
    // canvas shows the saved layout rather than an estimate of it.
    const placeObjects = data => {
      settleMove();
      const entries=(Array.isArray(data.items)?data.items:[]).map((item,index)=>{
        const host=resolveHost(item);
        if(!host)return null;
        const copies=item.component?[]:Array.from(document.querySelectorAll('[data-uiux-id]')).filter(el=>isElement(el,item));
        return {index,host,copies:copies.length?copies:[host],start:pageEdges(host),goals:[],changes:new Map()};
      });
      if(!entries.length||entries.includes(null)){parent.postMessage({type:'uiux:placed',token:data.token,missing:true},parentOrigin);return;}
      // One object inside another follows it, so only the outer ones get a place of their own.
      const own=entries.filter(entry=>!entries.some(other=>other.host!==entry.host&&other.host.contains(entry.host)));
      const goal=(entry,edge,at)=>entry.goals.push({edge,at});
      if(['left','right','centerH','top','bottom','middleV'].includes(data.align)){
        const boxes=own.map(entry=>edgesBox(entry.start)),root=document.documentElement;
        const ends=data.align==='right'||data.align==='bottom',upright=['top','bottom','middleV'].includes(data.align);
        const placed=data.to==='page'?alignBoxes(boxes,data.align,{x:0,y:0,width:root.clientWidth,height:Math.max(root.clientHeight,root.scrollHeight)})
          :data.to==='parent'?own.map((entry,index)=>alignBoxes([boxes[index]],data.align,roomIn(entry.host.parentElement))[0])
          :alignBoxes(boxes,data.align);
        own.forEach((entry,index)=>upright?goal(entry,ends?'bottom':'top',placed[index].y+(ends?placed[index].height:0)):goal(entry,ends?'right':'left',placed[index].x+(ends?placed[index].width:0)));
      } else if(data.distribute==='x'||data.distribute==='y'){
        const axis=data.distribute,parentBox=data.to==='page'?{x:0,y:0,width:document.documentElement.clientWidth,height:document.documentElement.scrollHeight}:data.to==='parent'?roomIn(own[0].host.parentElement):undefined;
        distributeBoxes(own.map(entry=>edgesBox(entry.start)),axis,parentBox).forEach((box,index)=>goal(own[index],axis==='x'?'left':'top',box[axis]));
      } else if(data.resize){
        const {from,to,handle}=data.resize;
        own.forEach(entry=>{
          const box=scaleInto(edgesBox(entry.start),from,to);
          if(/[ew]/.test(handle)){goal(entry,'width',box.width);goal(entry,'left',box.x);}
          if(/[ns]/.test(handle)){goal(entry,'height',box.height);goal(entry,'top',box.y);}
        });
      } else entries.forEach(entry=>{
        if(data.dx)goal(entry,'left',entry.start.left+data.dx);
        if(data.dy)goal(entry,'top',entry.start.top+data.dy);
      });
      const still=document.createElement('style');
      still.textContent='*,*::before,*::after{transition:none!important}';
      document.head.append(still);
      const undo=[];
      const write=(entry,name,value)=>entry.copies.forEach(el=>{
        if(!undo.some(item=>item.el===el&&item.name===name))undo.push({el,name,value:el.style.getPropertyValue(name),priority:el.style.getPropertyPriority(name)});
        if(value)el.style.setProperty(name,value);else el.style.removeProperty(name);
      });
      const px=value=>Math.round(value*100)/100+'px';
      const adjust=(entry,goal)=>{
        const at=()=>pageEdges(entry.host)[goal.edge];
        const error=goal.at-at();
        if(Math.abs(error)<.3)return false;
        const pairs=goal.edge==='width'||goal.edge==='height'?[[goal.edge,1]]:goal.edge==='left'||goal.edge==='right'?[['margin-left',1],['margin-right',-1]]:[['margin-top',1],['margin-bottom',-1]];
        for(const [name,sign] of pairs){
          const previous=entry.host.style.getPropertyValue(name);
          const base=parseFloat(getComputedStyle(entry.host).getPropertyValue(name))||0,from=at();
          write(entry,name,px(base+sign*error));
          const moved=at()-from;
          if(moved/error>.05&&Math.abs(moved-error)>=.05)write(entry,name,px(base+sign*error*error/moved));
          if(Math.abs(goal.at-at())<Math.abs(error)*.9){entry.changes.set(name,entry.host.style.getPropertyValue(name));return true;}
          write(entry,name,previous);
        }
        return false;
      };
      // Document order: moving one object can already carry the following or nested ones.
      const ordered=[...entries].sort((a,b)=>a.host===b.host?0:a.host.compareDocumentPosition(b.host)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
      for(let pass=0;pass<6;pass+=1){
        let changed=false;
        for(const entry of ordered)for(const goal of entry.goals)changed=adjust(entry,goal)||changed;
        if(!changed)break;
      }
      document.documentElement.getBoundingClientRect();
      still.remove();
      lastPlacement={token:data.token,undo};
      show(selected);showMany();
      const names={'margin-left':'marginLeft','margin-right':'marginRight','margin-top':'marginTop','margin-bottom':'marginBottom'};
      parent.postMessage({type:'uiux:placed',token:data.token,missing:false,
        blocked:entries.some(entry=>entry.goals.some(goal=>Math.abs(goal.at-pageEdges(entry.host)[goal.edge])>1)),
        items:entries.map(entry=>{const end=pageEdges(entry.host);return {left:end.left,top:end.top,...(data.resize?{width:end.width,height:end.height}:{}),changes:[...entry.changes].map(([name,value])=>({name:names[name]||name,value}))};})},parentOrigin);
    };
    // Keep the reading position across preview reloads. Positions are reported only after the
    // previous ones were restored, so a short, still-loading page cannot overwrite them.
    let reportScroll=false,scrollQueue=new Set();
    const positionOf = el => {
      const elementId=el.getAttribute?.('data-uiux-id');
      return elementId?{elementId,version:el.getAttribute('data-uiux-version'),instanceIndex:Array.from(document.querySelectorAll('[data-uiux-id]')).filter(item=>item.getAttribute('data-uiux-id')===elementId).indexOf(el)}:null;
    };
    window.addEventListener('scroll',event=>{
      if(!reportScroll)return;
      if(!scrollQueue.size)requestAnimationFrame(()=>{
        const queue=scrollQueue;scrollQueue=new Set();
        queue.forEach(target=>{
          const page=target===document,el=page?document.scrollingElement:target,position=page?{elementId:null,instanceIndex:0}:positionOf(target);
          if(el&&position)parent.postMessage({type:'uiux:scroll',...position,left:el.scrollLeft,top:el.scrollTop},parentOrigin);
        });
      });
      scrollQueue.add(event.target);
    },true);
    const restoreScroll = items => {
      const until=performance.now()+1500;
      let stopped=false;
      const stop=()=>{stopped=true;};
      ['wheel','pointerdown','keydown'].forEach(type=>window.addEventListener(type,stop,{capture:true,once:true}));
      const step=()=>{
        const waiting=!stopped&&items.filter(item=>{
          const el=item.elementId===null?document.scrollingElement:findPosition(item);
          if(!el)return true;
          el.scrollTo({left:item.left,top:item.top,behavior:'instant'});
          return Math.abs(el.scrollTop-item.top)>1||Math.abs(el.scrollLeft-item.left)>1;
        }).length>0;
        if(waiting&&performance.now()<until)requestAnimationFrame(step);else requestAnimationFrame(()=>{reportScroll=true;});
      };
      step();
    };
    const cancelGesture = pointerId => {
      blockedStyle.remove();
      if(marquee && (pointerId===undefined || marquee.pointerId===pointerId)){
        marquee.box.remove();marquee=null;
      }
      if(dragState && (pointerId===undefined || dragState.pointerId===pointerId)){
        restoreDrag(dragState);if(dragState.moved)endGesture();dragState=null;show(selected);showMany();
      }
    };
    // Text is edited in place, in a field that looks like the element it covers.
    let textEditor=null;
    const closeText = save => {
      const editor=textEditor;if(!editor)return;
      textEditor=null;editor.field.remove();
      if(save&&editor.field.value!==editor.value)parent.postMessage({type:'uiux:text',value:editor.field.value},parentOrigin);
      show(selected);showMany();
      parent.postMessage({type:'uiux:text-closed'},parentOrigin);
    };
    const openText = data => {
      closeText(true);
      const host=resolveHost(data);
      if(!host||typeof data.value!=='string')return;
      host.scrollIntoView({block:'nearest',inline:'nearest'});
      const field=document.createElement('textarea'),box=rectBox(host),style=getComputedStyle(host);
      field.dataset.uiuxOverlay='text';field.setAttribute('aria-label',String(data.label||''));field.value=data.value;
      let background='#fff';
      for(let node=host;node;node=node.parentElement){const value=getComputedStyle(node).backgroundColor;if(value&&value!=='transparent'&&!/,\\s*0\\)$/.test(value)){background=value;break;}}
      field.style.cssText='all:initial;position:fixed;box-sizing:border-box;margin:0;border:0;resize:none;overflow:auto;white-space:pre-wrap;overflow-wrap:break-word;cursor:text;z-index:2147483647;outline:'+Math.max(2,2/canvasScale)+'px solid #0b62c4';
      for(const name of ['fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','textAlign','textTransform','color','paddingTop','paddingRight','paddingBottom','paddingLeft','borderRadius'])field.style[name]=style[name];
      Object.assign(field.style,{background,left:box.x+'px',top:box.y+'px',width:Math.max(box.width,80/canvasScale)+'px',height:Math.max(box.height,24/canvasScale)+'px'});
      document.documentElement.append(field);
      textEditor={field,value:data.value};
      field.addEventListener('blur',()=>closeText(true));
      field.focus({preventScroll:true});field.select();
      show(selected);showMany();
    };
    // Holding Space moves the page under the pointer.
    let panHeld=false,pan=null,tool='select';
    const panStyle=document.createElement('style');
    const holdPan = held => {
      panHeld=held||tool==='hand';if(!held&&pan)pan=null;
      panStyle.textContent='*{cursor:'+(pan?'grabbing':panHeld?'grab':'text')+'!important}';
      if(panHeld||tool==='text')document.head.append(panStyle);else panStyle.remove();
    };
    const isMac=/Mac|iPhone|iPad/.test(navigator.platform);
    const postKey = event => parent.postMessage({type:'uiux:key',key:event.key,code:event.code,ctrlKey:event.ctrlKey,metaKey:event.metaKey,shiftKey:event.shiftKey},parentOrigin);
    const openMenu = (x,y) => {
      const target=elementAt(x,y)?.closest('[data-uiux-id]');
      if(target&&!selectedMany.includes(target))choose(target);
      parent.postMessage({type:'uiux:context',x,y},parentOrigin);
    };
    const block = event => {
      if(mode!=='design')return;
      if(textEditor){
        if(textEditor.field===event.target){
          // The page must not see these events; typing itself still works.
          event.stopImmediatePropagation();
          if(event.type==='keydown'&&!event.isComposing&&(event.key==='Escape'||event.key==='Enter'&&!event.shiftKey)){event.preventDefault();closeText(event.key==='Enter');}
          else if(event.type==='keydown'&&(event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&event.key.toLowerCase()==='s'){event.preventDefault();closeText(true);postKey(event);}
          return;
        }
        if(event.type==='pointerdown')closeText(true);
      }
      if(event.type==='keydown' && !['Enter',' ','Escape'].includes(event.key))return;
      if(event.type!=='touchstart')event.preventDefault();
      event.stopImmediatePropagation();
      if(event.type==='pointerdown'){
        if(!event.isPrimary||event.button!==0||dragState||marquee||pan)return;
        if(panHeld){
          try {event.target.setPointerCapture?.(event.pointerId);} catch {}
          let area=event.target;
          while(area&&area!==document.body&&!(area.scrollHeight>area.clientHeight&&/auto|scroll/.test(getComputedStyle(area).overflowY)||area.scrollWidth>area.clientWidth&&/auto|scroll/.test(getComputedStyle(area).overflowX)))area=area.parentElement;
          pan={pointerId:event.pointerId,area:!area||area===document.body?document.scrollingElement:area,x:event.screenX,y:event.screenY};
          holdPan(true);return;
        }
        const handle=event.target.closest?.('[data-uiux-handle]')?.dataset.uiuxHandle;
        if(handle){
          if(pendingMove)return;
          try {event.target.setPointerCapture?.(event.pointerId);} catch {}
          dragState={pointerId:event.pointerId,x:event.clientX,y:event.clientY,items:[],moved:false,target:movability.get(selected)===false?selectedMany.find(el=>movability.get(el)!==false)||selected:selected,handle,additive:event.ctrlKey||event.metaKey||event.shiftKey};
          return;
        }
        const target=event.target.closest?.('[data-uiux-id]');
        if(!target&&event.pointerType==='touch')return;
        if(tool==='text'){if(target)choose(target);return;}
        try {event.target.setPointerCapture?.(event.pointerId);} catch {}
        if(target&&!isBackground(target,event)) beginDrag(event,target); else startMarquee(event,target);
      }
      if(event.type==='click'&&tool==='text'){
        const target=elementAt(event.clientX,event.clientY)?.closest('[data-uiux-id]');
        if(target)parent.postMessage({type:'uiux:edit-text',...sourcePosition(target)},parentOrigin);
      }
      if(event.type==='dblclick'&&tool!=='text'){
        const target=elementAt(event.clientX,event.clientY)?.closest('[data-uiux-id]');
        if(target&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey)parent.postMessage({type:'uiux:edit-text',double:true,...sourcePosition(target)},parentOrigin);
      }
      if(event.type==='keydown'&&event.key===' '&&!event.repeat)holdPan(true);
      if(event.type==='keydown'&&event.key==='Escape'){
        if(dragState||marquee)cancelGesture();
        else if(tool!=='select')parent.postMessage({type:'uiux:tool-select'},parentOrigin);
        else choose(selected?.parentElement?.closest('[data-uiux-id]'));
      }
    };
    ['click','dblclick','pointerdown','mousedown','mouseup','touchstart','submit','beforeinput','change','keydown'].forEach(type=>window.addEventListener(type,block,true));
    // While a component is being operated, a link or form must not replace the page being designed.
    ['click','submit'].forEach(type=>window.addEventListener(type,event=>{
      if(mode==='interact'&&!event.defaultPrevented&&(type==='submit'||event.target.closest?.('a[href]')))event.preventDefault();
    }));
    window.addEventListener('keyup',event=>{if(event.key===' ')holdPan(false);},true);
    window.addEventListener('contextmenu',event=>{
      if(mode!=='design'||textEditor?.field===event.target)return;
      event.preventDefault();event.stopImmediatePropagation();
      // On macOS Ctrl+click adds to the selection, like everywhere else in Studio.
      if(!(isMac&&event.ctrlKey))openMenu(event.clientX,event.clientY);
    },true);
    window.addEventListener('wheel',event=>{
      if(!event.ctrlKey&&!event.metaKey)return;
      event.preventDefault();event.stopImmediatePropagation();
      parent.postMessage({type:'uiux:wheel',deltaY:event.deltaY,x:event.clientX,y:event.clientY},parentOrigin);
    },{capture:true,passive:false});
    window.addEventListener('pointermove',event=>{
      if(mode!=='design')return;
      if(pan&&pan.pointerId===event.pointerId){
        const dx=(event.screenX-pan.x)/canvasScale,dy=(event.screenY-pan.y)/canvasScale,left=pan.area.scrollLeft;
        pan.x=event.screenX;pan.y=event.screenY;
        pan.area.scrollBy({left:-dx,top:-dy,behavior:'instant'});
        // An enlarged canvas is wider than its panel, and only Studio can scroll that.
        if(Math.abs(pan.area.scrollLeft-left)<Math.abs(dx)/2)parent.postMessage({type:'uiux:pan-by',dx:dx*canvasScale},parentOrigin);
        return;
      }
      if(marquee&&marquee.pointerId===event.pointerId){ updateMarquee(event); return; }
      if(!dragState||dragState.pointerId!==event.pointerId)return;
      if(!dragState.moved&&Math.hypot(event.clientX-dragState.x,event.clientY-dragState.y)*canvasScale<${DRAG_START_PX})return;
      event.preventDefault();event.stopImmediatePropagation();
      if(!dragState.moved&&!dragState.handle&&movability.get(dragState.target)===false){
        parent.postMessage({type:'uiux:move-blocked'},parentOrigin);
        dragState=null;document.head.append(blockedStyle);
        return;
      }
      if(!dragState.moved){
        const elements=dragState.handle?movableHosts().filter(canResize):movableHosts(dragState.target);
        if(!elements.length){dragState=null;return;}
        startGesture(dragState,elements);
      }
      if(dragState.handle)resizeTo(dragState,event);else moveTo(dragState,event);
      show(selected);showMany();
    },true);
    window.addEventListener('pointerup',event=>{
      blockedStyle.remove();
      if(pan&&pan.pointerId===event.pointerId){pan=null;holdPan(panHeld);return;}
      if(marquee&&marquee.pointerId===event.pointerId){ finishMarquee(event); return; }
      if(!dragState||dragState.pointerId!==event.pointerId)return;
      const state=dragState;dragState=null;
      if(state.moved)endGesture();
      const {dx,dy,from,to,handle,scroll}=state;
      const changed=state.moved&&(handle?!!to&&['x','y','width','height'].some(name=>Math.abs(to[name]-from[name])>.01):!!(dx||dy));
      if(!changed)restoreDrag(state);
      show(selected);showMany();
      if(changed){
        event.preventDefault();event.stopImmediatePropagation();
        pendingMove={...state,timer:setTimeout(settleMove,15000)};
        const onPage=box=>({...box,x:box.x+scroll.x,y:box.y+scroll.y});
        parent.postMessage(handle?{type:'uiux:resize',...sourcePosition(state.target),handle,from:onPage(from),to:onPage(to)}:{type:'uiux:move',...sourcePosition(state.target),dx,dy},parentOrigin);
      } else if(state.keepGroup) choose(state.target,false);
      // A press on a handle without a drag is meant for the object under it.
      else if(handle&&!state.moved){const under=elementAt(event.clientX,event.clientY)?.closest('[data-uiux-id]');if(under&&(state.additive||!selectedMany.includes(under)))choose(under,state.additive);}
    },true);
    window.addEventListener('pointercancel',event=>cancelGesture(event.pointerId),true);
    window.addEventListener('lostpointercapture',event=>cancelGesture(event.pointerId),true);
    window.addEventListener('blur',()=>cancelGesture());
    window.addEventListener('keydown',event=>{
      if(mode!=='design'||textEditor)return;
      // Studio owns the shortcuts. Only these leave the page, and only while designing.
      const command=(event.ctrlKey||event.metaKey)&&!event.altKey;
      if(command&&!event.shiftKey&&'saydgecv[]'.includes(event.key.toLowerCase())&&event.key.toLowerCase()!=='y'||command&&event.shiftKey&&event.key.toLowerCase()==='g'||
        !command&&event.shiftKey&&!event.altKey&&['Digit0','Digit1'].includes(event.code)){
        event.preventDefault();event.stopImmediatePropagation();
        postKey(event);return;
      }
      if((event.ctrlKey||event.metaKey)&&!event.shiftKey&&event.key.toLowerCase()==='z'){
        event.preventDefault();event.stopImmediatePropagation();
        parent.postMessage({type:'uiux:undo'},parentOrigin);return;
      }
      if((event.ctrlKey||event.metaKey)&&(event.key.toLowerCase()==='y'&&!event.shiftKey||event.key.toLowerCase()==='z'&&event.shiftKey)){
        event.preventDefault();event.stopImmediatePropagation();
        parent.postMessage({type:'uiux:redo'},parentOrigin);return;
      }
      if(selected&&!event.repeat&&['Delete','Backspace'].includes(event.key)){
        event.preventDefault();event.stopImmediatePropagation();
        parent.postMessage({type:'uiux:delete',...sourcePosition(selected)},parentOrigin);return;
      }
      if(!selected||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      parent.postMessage({type:'uiux:nudge',...sourcePosition(selected),direction:event.key,fast:event.ctrlKey||event.metaKey},parentOrigin);
    },true);
    window.addEventListener('mouseover',e=>{if(mode==='design')showHover(e.target.closest?.('[data-uiux-id]'));},true);
    window.addEventListener('mouseout',()=>showHover(null),true);
    window.addEventListener('scroll',()=>{show(selected);showMany();showHover(hovered);},true);
    window.addEventListener('resize',()=>{show(selected);showMany();showHover(hovered);});
    const dropInto=(plan,tag,componentId)=>{
      const target=plan.container,beside=plan.position==='inside'?null:{elementId:plan.element.getAttribute('data-uiux-id'),version:plan.element.getAttribute('data-uiux-version'),position:plan.position};
      showDrop(null);
      selected=target;
      selectedMany=[target];
      show(selected);showMany();
      parent.postMessage({type:'uiux:drop',elementId:target.getAttribute('data-uiux-id'),version:target.getAttribute('data-uiux-version'),beside,tag,componentId},parentOrigin);
    };
    window.addEventListener('dragover',event=>{
      if(mode!=='design')return;
      const plan=dropPlan(event.clientX,event.clientY);
      if(!plan)return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if(event.dataTransfer)event.dataTransfer.dropEffect=plan.refused?'none':'copy';
      showDrop(plan,event.clientX,event.clientY);
    },true);
    window.addEventListener('drop',event=>{
      if(mode!=='design')return;
      const plan=dropPlan(event.clientX,event.clientY);
      showDrop(null);
      if(!plan||plan.refused)return;
      const transfer=event.dataTransfer;
      let tag=transfer?.getData('uiux/tag')||'';
      let componentId=transfer?.getData('uiux/component')||'';
      if(!tag&&!componentId){
        try {
          const fallback=JSON.parse(transfer?.getData('text/plain')||'{}');
          if(fallback.kind==='tag')tag=String(fallback.value||'');
          if(fallback.kind==='component')componentId=String(fallback.value||'');
        } catch {}
      }
      if(!tag&&!componentId)return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dropInto(plan,tag,componentId);
    },true);
    window.addEventListener('message',event=>{
      if(event.origin!==parentOrigin||event.source!==parent)return;
      if(event.data?.type==='uiux:mode'){const next=event.data.mode==='interact'?'interact':'design',nextTool=next==='design'&&['text','hand'].includes(event.data.tool)?event.data.tool:'select';if(next!==mode||nextTool!==tool){cancelGesture();closeText(true);tool=nextTool;holdPan(false);}mode=next;show(selected);showMany();showHover(null);updateCursors();}
      // Browsers keep a drag out of an isolated frame, so Studio reports where the pointer is.
      if(mode==='design'&&event.data?.type==='uiux:pick-at'){
        const x=Number(event.data.x),y=Number(event.data.y),el=elementAt(x,y)?.closest('[data-uiux-id]');
        if(event.data.menu===true)openMenu(x,y);
        else if(el)choose(el,event.data.additive===true);
      }
      if(mode==='design'&&(event.data?.type==='uiux:drag-over'||event.data?.type==='uiux:drop-at')){
        const {x,y}=event.data,plan=dropPlan(x,y);
        if(event.data.type==='uiux:drag-over')showDrop(plan,x,y);
        else if(plan&&!plan.refused)dropInto(plan,String(event.data.tag||''),String(event.data.componentId||''));
        else {showDrop(null);parent.postMessage({type:'uiux:drop-missed'},parentOrigin);}
      }
      if(event.data?.type==='uiux:drop-rules'){
        const set=items=>new Set((Array.isArray(items)?items:[]).flatMap(item=>Object.entries(item||{}).map(([version,id])=>version+':'+id)));
        dropRules={inside:set(event.data.inside),beside:set(event.data.beside),words:event.data.words&&typeof event.data.words==='object'?event.data.words:{}};
      }
      if(event.data?.type==='uiux:cancel'){closeText(false);cancelGesture();showDrop(null);}
      if(mode==='design'&&event.data?.type==='uiux:pan')holdPan(event.data.held===true);
      if(event.data?.type==='uiux:scroll-by')document.scrollingElement.scrollBy({top:Number(event.data.top)||0,behavior:'instant'});
      if(mode==='design'&&event.data?.type==='uiux:text-edit')openText(event.data);
      if(event.data?.type==='uiux:place')placeObjects(event.data);
      if(event.data?.type==='uiux:place-cancel'){settleMove();undoPlacement(event.data.token);show(selected);showMany();}
      if(event.data?.type==='uiux:verify')requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const missed=(Array.isArray(event.data.items)?event.data.items:[]).some(item=>{
          const host=resolveHost(item);if(!host)return false;
          const end=pageEdges(host);return ['left','top','width','height'].some(edge=>Number.isFinite(item[edge])&&Math.abs(end[edge]-item[edge])>2);
        });
        parent.postMessage({type:'uiux:verified',missed},parentOrigin);
      }));
      // Studio holds a key back until this answer, which follows every click that came before it.
      if(event.data?.type==='uiux:turn'&&Number.isSafeInteger(event.data.token))parent.postMessage({type:'uiux:turn',token:event.data.token},parentOrigin);
      if(event.data?.type==='uiux:select'){selected=findPosition(event.data);selectedMany=selected?[selected]:[];show(selected);showMany();}
      if(event.data?.type==='uiux:select-many'){
        selectedMany=(Array.isArray(event.data.selections)?event.data.selections:[]).map(findPosition).filter(Boolean);
        selected=findPosition(event.data.primary)||selectedMany.at(-1)||null;
        hosts=new Map((Array.isArray(event.data.selections)?event.data.selections:[]).flatMap(item=>{const el=findPosition(item);return el?[[el,resolveHost(item,el)]]:[];}));
        names=new Map((Array.isArray(event.data.selections)?event.data.selections:[]).flatMap(item=>{const el=findPosition(item);return el&&typeof item.name==='string'?[[el,item.name.slice(0,80)]]:[];}));
        movability=new Map((Array.isArray(event.data.selections)?event.data.selections:[]).flatMap(item=>{const el=findPosition(item);return el?[[el,item.movable===true]]:[];}));
        const scale=Number(event.data.scale);canvasScale=scale>0?scale:1;
        show(selected);showMany();
        movablePositions=(Array.isArray(event.data.selections)?event.data.selections:[]).filter(Boolean);updateCursors();
        parent.postMessage({type:'uiux:versions',versions:[...new Set(Array.from(document.querySelectorAll('[data-uiux-version]'),el=>el.getAttribute('data-uiux-version')))]},parentOrigin);
        if(typeof event.data.placeKey==='string'){
          const places=selectedMany.map(el=>{const host=hostOf(el);return host.parentElement&&/flex|grid/.test(getComputedStyle(host.parentElement).display)?'container':/absolute|fixed/.test(getComputedStyle(host).position)?'positioned':'';});
          parent.postMessage({type:'uiux:place-kind',key:event.data.placeKey,place:places.find(Boolean)||''},parentOrigin);
        }
        if(Array.isArray(event.data.scroll))restoreScroll(event.data.scroll);
        if(Number.isSafeInteger(event.data.readyToken))parent.postMessage({type:'uiux:selection-applied',token:event.data.readyToken},parentOrigin);
      }
    });
    let failed = false;
    const reportError = value => {failed=true;parent.postMessage({type:'uiux:error',message:String(value?.message||value||'Preview runtime error').slice(0,300)},parentOrigin);};
    window.addEventListener('error',event=>{if(event.error||event.message)reportError(event.error||event.message);});
    window.addEventListener('unhandledrejection',event=>reportError(event.reason));
    const started = performance.now();
    let emptySince;
    const verifyRender = () => {
      if(failed)return;
      const rendered = document.querySelector('[data-uiux-id]');
      const overlay = document.querySelector('vite-error-overlay');
      if(rendered&&!overlay){parent.postMessage({type:'uiux:ready'},parentOrigin);return;}
      // A component may show nothing until its props change. That is a state to design from, not a failure.
      if(!overlay&&document.documentElement.dataset.uiuxDesign==='mounted'&&!document.getElementById('root')?.childElementCount){
        emptySince??=performance.now();
        if(performance.now()-emptySince>1500){parent.postMessage({type:'uiux:ready',empty:true},parentOrigin);return;}
      }
      if(overlay||performance.now()-started>8000){reportError(overlay?.shadowRoot?.textContent||'No instrumented React elements rendered. Inspect the preview and project entry point.');return;}
      requestAnimationFrame(verifyRender);
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',verifyRender,{once:true});else verifyRender();
  })();`;
}

export function designNetworkGuardSource(): string {
  return `(() => {
    const mockPath = '/__uiux_design_api_mock';
    const blocked = (method, value) => {
      try {
        const url = new URL(String(value || ''), location.href);
        return url.origin !== location.origin || !/^(GET|HEAD)$/i.test(String(method || 'GET')) || /\\.SVC$/i.test(url.pathname);
      } catch { return true; }
    };
    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input, init = {}) => {
      const method = init.method || (typeof input === 'object' && input?.method) || 'GET';
      const url = typeof input === 'string' || input instanceof URL ? input : input?.url;
      return blocked(method, url)
        ? nativeFetch(mockPath, { method: 'GET', credentials: 'same-origin' })
        : nativeFetch(input, init);
    };
    const nativeOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url, async = true, user, password) {
      if (blocked(method, url)) {
        this.__uiuxOriginalUrl = String(url || '');
        return nativeOpen.call(this, 'GET', mockPath, async);
      }
      return nativeOpen.call(this, method, url, async, user, password);
    };
    const nativeBeacon = navigator.sendBeacon?.bind(navigator);
    if (nativeBeacon) navigator.sendBeacon = (url, data) =>
      blocked('POST', url) ? true : nativeBeacon(url, data);
    window.__UIUX_DESIGN_NETWORK_MOCKED__ = true;
  })();`;
}

export class ProjectPreview {
  private server: ViteDevServer | null = null;
  private patch: SourcePatch | null = null;
  private draftSources = new Map<string, string>();
  /** Draft content the open page was last told to render. */
  private renderedSources = new Map<string, string>();
  private cacheDirectory: string | null = null;
  private root = "";
  private report: AnalysisReport | null = null;
  private designTarget: DesignTarget | null = null;
  url: string | null = null;
  private async localModule(file: string, specifier: string) {
    if (!specifier.startsWith(".")) return null;
    const base = path.posix.normalize(
      path.posix.join(path.posix.dirname(file), specifier),
    );
    const existing = new Set(this.report?.files.map((item) => item.file) || []);
    for (const candidate of [
      base,
      ...[".tsx", ".ts", ".jsx", ".js", ".mts", ".cts", ".mjs", ".cjs"].map(
        (extension) => base + extension,
      ),
      ...[".tsx", ".ts", ".jsx", ".js", ".mts", ".cts", ".mjs", ".cjs"].map(
        (extension) => `${base}/index${extension}`,
      ),
    ])
      if (existing.has(candidate)) return candidate;
    return null;
  }
  private async designProviders(target: DesignTarget) {
    if (!this.report) return [];
    if (target.providerIds?.length) {
      const targetId = `${target.file}#${target.componentName}`;
      return target.providerIds.map(id => {
        const provider = this.report?.components.find(item => item.id === id);
        if (!provider || !isBoardProvider(provider, targetId))
          throw new Error("Select local exported Providers with no required props besides children.");
        return { file: provider.source.file, name: provider.name, defaultExported: !!provider.defaultExported };
      });
    }
    const files = new Map(this.report.files.map((item) => [item.file, item]));
    type Provider = AnalysisReport["components"][number];
    /** Local files reached from here: every import, or only the hooks a component calls itself. */
    const reach = (start: string, hooksOnly: boolean) => {
      const seen = new Set([start]);
      for (const file of seen)
        for (const imported of files.get(file)?.imports ?? [])
          if (imported.resolved && files.has(imported.resolved) && (!hooksOnly || /^use[A-Z]/.test(imported.name))) seen.add(imported.resolved);
      return [...seen];
    };
    const needs = async (start: string, hooksOnly: boolean) => {
      const found = new Set<Provider>();
      for (const file of reach(start, hooksOnly))
        for (const context of await this.contextsUsed(file)) {
          // The context may be created in this file, or in one that only holds the context value.
          const contextFile = files.get(file)!.imports.find((item) => item.name === context && item.resolved)?.resolved ?? file;
          const candidates = this.report!.components.filter((component) =>
            isBoardProvider(component, `${target.file}#${target.componentName}`) && (component.source.file === contextFile ||
              files.get(component.source.file)?.imports.some((item) => item.name === context && item.resolved === contextFile)));
          const provider = candidates.find((component) => component.name === context.replace(/Context$/, "Provider")) ??
            (candidates.length === 1 ? candidates[0] : undefined);
          if (provider) found.add(provider);
        }
      return found;
    };
    // What a provider calls itself must be mounted around it; what its children use only should be, when possible.
    const own = new Map<Provider, Set<Provider>>();
    const inner = new Map<Provider, Set<Provider>>();
    const all = await needs(target.file, false);
    for (const provider of all) {
      own.set(provider, await needs(provider.source.file, true));
      inner.set(provider, await needs(provider.source.file, false));
      for (const next of [...own.get(provider)!, ...inner.get(provider)!]) all.add(next);
    }
    const requires = (from: Provider, to: Provider, seen = new Set<Provider>()): boolean =>
      [...(own.get(from) ?? [])].some((next) => next !== from && (next === to || (!seen.has(next) && requires(next, to, seen.add(next)))));
    const ordered = new Set<Provider>();
    const open = new Set<Provider>();
    const add = (provider: Provider) => {
      if (ordered.has(provider) || open.has(provider)) return;
      open.add(provider);
      own.get(provider)!.forEach(add);
      for (const next of inner.get(provider)!) if (!requires(next, provider)) add(next);
      ordered.add(provider);
    };
    all.forEach(add);
    return [...ordered].map((provider) => ({ file: provider.source.file, name: provider.name, defaultExported: !!provider.defaultExported }));
  }
  private contexts = new Map<string, string[]>();
  /** Names of the contexts a file reads with useContext or use. */
  private async contextsUsed(file: string): Promise<string[]> {
    const key = `${file}:${this.report?.files.find((item) => item.file === file)?.hash}`;
    const known = this.contexts.get(key);
    if (known) return known;
    const contexts = new Set<string>();
    // A file the tool cannot read safely (for example one that is not UTF-8) simply adds no provider.
    const text = await readProjectFile(this.root, file).catch(() => "");
    // Only the name counts here, because an import can give the hook another name.
    if (/\buse(?:Context)?\b/.test(text)) {
      const source = parseSource(file, text);
      const reactNames = new Set<string>();
      const hooks = new Set<string>();
      for (const statement of source.statements) {
        if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== "react") continue;
        const clause = statement.importClause;
        if (clause?.name) reactNames.add(clause.name.text);
        const bindings = clause?.namedBindings;
        if (bindings && ts.isNamespaceImport(bindings)) reactNames.add(bindings.name.text);
        if (bindings && ts.isNamedImports(bindings)) for (const binding of bindings.elements) {
          if (["useContext", "use"].includes((binding.propertyName ?? binding.name).text)) hooks.add(binding.name.text);
        }
      }
      const findContexts = (node: ts.Node) => {
        if (ts.isCallExpression(node) && node.arguments[0] && ts.isIdentifier(node.arguments[0])) {
          const callee = node.expression;
          if ((ts.isIdentifier(callee) && hooks.has(callee.text)) ||
              (ts.isPropertyAccessExpression(callee) && ["useContext", "use"].includes(callee.name.text) &&
                ts.isIdentifier(callee.expression) && reactNames.has(callee.expression.text))) {
            contexts.add(node.arguments[0].text);
          }
        }
        ts.forEachChild(node, findContexts);
      };
      findContexts(source);
    }
    this.contexts.set(key, [...contexts]);
    return [...contexts];
  }
  private async designSideEffects() {
    if (!this.report) return [];
    const html = await readProjectFile(this.root, "index.html");
    const entry = html.match(
      /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+)["']/i,
    )?.[1];
    if (!entry) return [];
    const entryFile = entry.replace(/^\.\//, "").replace(/^\//, "");
    const entrySource = await readProjectFile(this.root, entryFile);
    const sf = parseSource(entryFile, entrySource);
    const effects: string[] = [];
    for (const statement of sf.statements) {
      if (
        !ts.isImportDeclaration(statement) ||
        statement.importClause ||
        !ts.isStringLiteral(statement.moduleSpecifier)
      )
        continue;
      const resolved = await this.localModule(
        entryFile,
        statement.moduleSpecifier.text,
      );
      if (resolved) effects.push(resolved);
    }
    return effects;
  }
  private async designModule(studioOrigin: string) {
    if (!this.designTarget) throw new Error("No design component selected.");
    const target = this.designTarget;
    const providers = await this.designProviders(target);
    const sideEffects = await this.designSideEffects();
    const imports = sideEffects.map(file => `import ${JSON.stringify("/" + file)};`);
    providers.forEach((provider, index) =>
      imports.push(
        provider.defaultExported
          ? `import Provider${index} from ${JSON.stringify("/" + provider.file)};`
          : `import { ${provider.name} as Provider${index} } from ${JSON.stringify("/" + provider.file)};`,
      ),
    );
    imports.push(
      target.defaultExported
        ? `import Target from ${JSON.stringify("/" + target.file)};`
        : `import { ${target.componentName} as Target } from ${JSON.stringify("/" + target.file)};`,
    );
    const open = providers.map((_, index) => `<Provider${index}>`).join("");
    const close = providers
      .map((_, index) => `</Provider${providers.length - index - 1}>`)
      .join("");
    return `import React from "react";
import { createRoot } from "react-dom/client";
${imports.join("\n")}
class DesignBoundary extends React.Component {
  constructor(props){super(props);this.state={error:null};}
  static getDerivedStateFromError(error){return {error};}
  componentDidUpdate(previous){if(this.state.error && previous.children !== this.props.children) this.setState({error:null});}
  render(){return this.state.error ? <pre style={{padding:24,color:"#b42318",whiteSpace:"pre-wrap"}}>{String(this.state.error?.stack||this.state.error)}</pre> : this.props.children;}
}
const root = createRoot(document.getElementById("root"));
const opened = ${JSON.stringify(Object.fromEntries((target.openProps ?? []).map((name) => [name, true])))};
function Mounted() {
  React.useEffect(() => { document.documentElement.dataset.uiuxDesign = "mounted"; }, []);
  return null;
}
function render(props = {}) {
  root.render(<DesignBoundary><Mounted />${open}<Target viewCd=${JSON.stringify(target.componentName)} {...opened} {...props} />${close}</DesignBoundary>);
}
window.addEventListener("message", event => {
  if (event.source !== window.parent || event.origin !== ${JSON.stringify(studioOrigin)} ||
      event.data?.type !== "uiux:board-args" || event.data.component !== ${JSON.stringify(`${target.file}#${target.componentName}`)}) return;
  const props = event.data.props;
  if (props && typeof props === "object" && !Array.isArray(props)) render(props);
});
render();`;
  }
  async start(report: AnalysisReport, studioOrigin: string) {
    await this.stop();
    if (report.detected.framework === "nextjs")
      throw new Error(
        "Next.js supports static analysis in this version. Runtime selection requires a Next adapter; use the project dev server separately.",
      );
    if (!["vite-react", "react"].includes(report.detected.framework))
      throw new Error(
        "Instrumented preview requires a React project with an index.html entry. Static inspection is still available.",
      );
    await fs.access(path.join(report.projectRoot, "index.html"));
    this.root = report.projectRoot;
    this.report = report;
    this.designTarget = null;
    const toolRequire = createRequire(import.meta.url);
    const projectRequire = createRequire(path.join(this.root, "package.json"));
    const aliases: Record<string, string> = {};
    const runtimePaths: string[] = [];
    const warnings = [
      "Approved app preview source executes locally and may make network requests on mount. Isolated component Design mocks fetch/XHR service requests; other application side effects may still run.",
      "Preview uses the built-in Vite adapter; project scripts, Vite/PostCSS config files and lifecycle hooks are not executed. Custom plugins may need the project’s own dev server.",
    ];
    for (const name of ["react", "react-dom"]) {
      let packageFile: string;
      try {
        packageFile = projectRequire.resolve(`${name}/package.json`);
      } catch {
        packageFile = toolRequire.resolve(`${name}/package.json`);
        warnings.push(
          `${name} is provided by the studio for this preview; install the generated project’s dependencies before standalone use.`,
        );
      }
      aliases[name] = path.dirname(packageFile);
      runtimePaths.push(aliases[name]);
    }
    for (const [key, paths] of Object.entries(report.detected.aliases)) {
      const wildcard = key.endsWith("/*");
      if (
        !key ||
        key === "react" ||
        key === "react-dom" ||
        (key.includes("*") && (!wildcard || key.slice(0, -2).includes("*")))
      ) {
        warnings.push(
          `Ignored alias ${key}: the name is reserved or its wildcard is unsupported.`,
        );
        continue;
      }
      const aliasKey = wildcard ? key.slice(0, -2) : key;
      let resolved = false;
      for (const rawTarget of paths) {
        const targetWildcard = rawTarget.endsWith("/*");
        if (
          rawTarget.includes("*") &&
          (!targetWildcard || rawTarget.slice(0, -2).includes("*"))
        )
          continue;
        if (wildcard !== targetWildcard) continue;
        const aliasTarget = targetWildcard ? rawTarget.slice(0, -2) : rawTarget;
        try {
          const candidate = await fs.realpath(
            path.resolve(this.root, aliasTarget),
          );
          if (
            candidate === this.root ||
            candidate.startsWith(this.root + path.sep)
          ) {
            aliases[aliasKey] = candidate;
            resolved = true;
            break;
          }
        } catch {
          /* Try the next configured target. */
        }
      }
      if (!resolved)
        warnings.push(
          `Ignored alias ${key}: no configured target resolved safely inside the project.`,
        );
    }
    const owner = this;
    const designModuleId = designModulePath(this.root);
    this.cacheDirectory = await fs.mkdtemp(
      path.join(os.tmpdir(), "react-uiux-preview-"),
    );
    let tailwindInstalled = true;
    try { projectRequire.resolve("tailwindcss/package.json"); } catch { tailwindInstalled = false; }
    const plugin: Plugin = {
      name: "react-uiux-dev-source-map",
      enforce: "pre",
      resolveId(id) {
        if (id === "/__uiux_design.jsx") return designModuleId;
      },
      async load(id) {
        if (id === designModuleId) return await owner.designModule(studioOrigin);
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const requestPath = req.url?.split("?")[0];
          if (
            requestPath === "/__uiux_design_api_mock" &&
            owner.designTarget
          ) {
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(
              JSON.stringify({
                __uiuxMock: true,
                output: { grid01: [] },
                SysInfo: {},
                Account: {},
                EtcInfo: {},
              }),
            );
            return;
          }
          if (requestPath === "/__uiux_bridge.js") {
            res.setHeader("Content-Type", "text/javascript; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(
              (owner.designTarget ? designNetworkGuardSource() : "") +
                bridgeSource(studioOrigin),
            );
            return;
          }
          next();
        });
      },
      transformIndexHtml(html) {
        const next = owner.designTarget
          ? html.replace(
              /<script\b[^>]*\btype=["']module["'][^>]*>[\s\S]*?<\/script>/gi,
              "",
            )
          : html;
        const tags: HtmlTagDescriptor[] = [
          {
            tag: "script",
            attrs: { src: "/__uiux_bridge.js" },
            injectTo: "head-prepend",
          },
        ];
        if (owner.designTarget)
          tags.push({
            tag: "script",
            attrs: { type: "module", src: "/__uiux_design.jsx" },
            injectTo: "body",
          });
        return { html: next, tags };
      },
      async transform(code, id) {
        const absolute = id.split("?")[0];
        // Tailwind is not compiled here. Importing it from a project that is not installed yet would stop the page.
        if (/\.(?:css|pcss|postcss)$/.test(absolute) && !tailwindInstalled)
          return { code: code.replace(TAILWIND_IMPORT, (rule) => `/*${rule.replace(/\*\//g, "")}*/`), map: null };
        if (!/\.[jt]sx$/.test(absolute) || absolute.includes("/node_modules/"))
          return null;
        const file = path
          .relative(owner.root, absolute)
          .split(path.sep)
          .join("/");
        if (file.startsWith("../") || path.isAbsolute(file)) return null;
        if (owner.draftSources.has(file)) code = owner.draftSources.get(file)!;
        else if (owner.patch?.file === file) code = owner.patch.after;
        return { code: instrumentSource(code, file), map: null };
      },
    };
    try {
      this.server = await createServer({
        configFile: false,
        root: this.root,
        envFile: false,
        cacheDir: this.cacheDirectory,
        plugins: [plugin, react({ exclude: [/[/\\]node_modules[/\\]/, /[/\\]__uiux_design\.jsx$/] })],
        resolve: { alias: aliases },
        css: { postcss: { plugins: [] } },
        // The app has one entry; other HTML files in public/ are not part of it.
        optimizeDeps: { entries: ["index.html"] },
        server: {
          host: "127.0.0.1",
          port: 0,
          strictPort: true,
          cors: false,
          fs: { strict: true, allow: [this.root, ...runtimePaths] },
        },
        oxc: { jsx: { runtime: "automatic" } },
        clearScreen: false,
        logLevel: "error",
      });
      await this.server.listen();
      const address = this.server.httpServer!.address();
      if (!address || typeof address === "string")
        throw new Error("Preview failed to bind a loopback port");
      this.url = `http://127.0.0.1:${address.port}`;
      return { url: this.url, kind: "instrumented-vite", warnings, stylesIncomplete: await this.needsStyleBuild() };
    } catch (error) {
      await this.stop();
      throw error;
    }
  }
  /** Tailwind and PostCSS need project plugins, which this preview deliberately does not run. */
  private async needsStyleBuild(): Promise<boolean> {
    const names = await fs.readdir(this.root).catch(() => [] as string[]);
    if (names.some(name => /^(?:postcss|tailwind)\.config\.[cm]?[jt]s$|^\.postcssrc/.test(name))) return true;
    try {
      const manifest = JSON.parse(await readProjectFile(this.root, "package.json")) as Record<string, Record<string, string> | undefined>;
      return ["dependencies", "devDependencies"].some(group => !!manifest[group] && "tailwindcss" in manifest[group]!);
    } catch {
      return false;
    }
  }
  async overlay(patch: SourcePatch | null) {
    this.patch = patch;
    this.draftSources.clear();
    this.renderedSources.clear();
    if (!this.server) return;
    this.server.moduleGraph.invalidateAll();
    this.server.ws.send({ type: "full-reload", path: "*" });
  }
  async refreshStylesheet(file: string): Promise<boolean> {
    if (!this.server || this.patch || this.draftSources.size || !file.endsWith(".css") || file.endsWith(".module.css")) return false;
    const absolute = path.resolve(this.root, file).split(path.sep).join("/");
    const modules = [...this.server.moduleGraph.getModulesByFile(absolute) ?? []];
    if (modules.some(module => module.isSelfAccepting !== true || module.url.includes("?"))) return false;
    await Promise.all(modules.map(module => this.server!.reloadModule(module)));
    return true;
  }

  /**
   * Serve the current draft from now on without reloading the open page, which already
   * shows the change. Any later reload or tab switch then renders the same draft.
   */
  syncDraft(sources: ReadonlyMap<string, string>) {
    const server = this.server;
    if (!server) return;
    const changed = [...new Set([...this.draftSources.keys(), ...sources.keys()])]
      .filter(file => this.draftSources.get(file) !== sources.get(file));
    this.patch = null;
    this.draftSources = new Map(sources);
    for (const file of changed)
      for (const module of server.moduleGraph.getModulesByFile(path.resolve(this.root, file).split(path.sep).join("/")) ?? [])
        server.moduleGraph.invalidateModule(module);
  }

  async draftOverlay(sources: ReadonlyMap<string, string>, allowHot = false): Promise<boolean> {
    const previous = this.renderedSources;
    const served = this.draftSources;
    const legacyPatch = this.patch;
    this.patch = null;
    this.draftSources = new Map(sources);
    this.renderedSources = new Map(sources);
    const server = this.server;
    if (!server) return false;

    const changed = [...new Set([...previous.keys(), ...sources.keys()])]
      .filter(file => previous.get(file) !== sources.get(file));
    // Two quick edits can both be in the first drawing. The second one then has nothing left to draw,
    // and a reload would only close what is open on the page.
    if (allowHot && !legacyPatch && !changed.length && served.size === sources.size &&
        [...sources].every(([file, source]) => served.get(file) === source)) return true;
    // A project entry module can run createRoot again when reevaluated. Live draft
    // refresh is scoped to the selected isolated component module.
    const target = this.designTarget?.file;
    const mountCall = /\b(?:createRoot|hydrateRoot)\s*\(/;
    if (allowHot && !legacyPatch && target && changed.length === 1 && changed[0] === target &&
        /\.[jt]sx$/.test(target) && !mountCall.test(sources.get(target) ?? previous.get(target) ?? "")) {
      const modules = changed.map(file => [...server.moduleGraph.getModulesByFile(
        path.resolve(this.root, file).split(path.sep).join("/"),
      ) ?? []]);
      if (modules.every(entries => entries.length > 0 &&
          entries.every(module => module.isSelfAccepting === true && !module.url.includes("?")))) {
        try {
          await Promise.all(modules.flat().map(module => server.reloadModule(module)));
          return true;
        } catch {
          // Leave the same overlay in place for a full refresh.
        }
      }
    }
    server.moduleGraph.invalidateAll();
    server.ws.send({ type: "full-reload", path: "*" });
    return false;
  }

  async design(target: DesignTarget | null) {
    if (!this.server) throw new Error("Start the approved preview first.");
    if (target) {
      const component = this.report?.components.find(
        (item) =>
          item.source.file === target.file &&
          item.name === target.componentName,
      );
      if (!component)
        throw new Error("The selected design component is no longer indexed.");
      if (!component.exported)
        throw new Error(
          "This component is private to its source module and cannot be opened in an isolated design. Select its exported owner instead.",
        );
      const providerIds = target.providerIds ?? [];
      if (providerIds.length > MAX_BOARD_PROVIDERS || new Set(providerIds).size !== providerIds.length)
        throw new Error("Choose up to four distinct preview providers.");
      const nextTarget: DesignTarget = {
        file: component.source.file,
        componentName: component.name,
        defaultExported: !!component.defaultExported,
        providerIds,
        openProps: component.props
          .filter((prop) => OPEN_PROP.test(prop.name) && !prop.options && !["string", "number"].includes(prop.type.trim()))
          .map((prop) => prop.name),
      };
      const providers = await this.designProviders(nextTarget);
      this.designTarget = nextTarget;
      this.renderedSources = new Map(this.draftSources);
      this.server.moduleGraph.invalidateAll();
      this.server.ws.send({ type: "full-reload", path: "*" });
      return { target: nextTarget, providers };
    }
    this.designTarget = null;
    this.renderedSources = new Map(this.draftSources);
    this.server.moduleGraph.invalidateAll();
    this.server.ws.send({ type: "full-reload", path: "*" });
    return { target: null, providers: [] };
  }
  async stop() {
    if (this.server) await this.server.close();
    const cacheDirectory = this.cacheDirectory;
    this.server = null;
    this.patch = null;
    this.report = null;
    this.designTarget = null;
    this.url = null;
    this.cacheDirectory = null;
    if (cacheDirectory)
      await fs.rm(cacheDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
