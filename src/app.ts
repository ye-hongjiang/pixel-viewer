import {backgroundMenu} from './background'
import {ImageCodec} from './codec'
import {ImageImports,browserFile,ImageSource} from './imports'
import {Filter,Point,strings} from './pixels'
import {TabStrip} from './tabs'
import {thumbnail} from './thumbnail'
import {Viewport} from './viewport'
import {Channel,ImageTab,ImageWorkspace} from './workspace'
import {desktop,diskHandle} from './desktop'
import {icon,initIcons} from './icons'
declare const BUILD_INFO:{version:string}
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const input=(id:string)=>el<HTMLInputElement>(id)
const click=(id:string,fn:()=>void)=>el(id).onclick=fn
const pressed=(id:string,b:boolean)=>el(id).setAttribute('aria-pressed',String(b))
const channels=Array.from(el('channels').querySelectorAll('button'))
const dialog=el<HTMLDialogElement>('dialog')
const sidebar=document.querySelector('aside')!
let timer=0
function toast(message:string,timeout=2100){
    clearTimeout(timer)
    el('notice').textContent=message
    if(timeout)timer=window.setTimeout(()=>el('notice').textContent='',timeout)
}
function fail(error:unknown){toast(error instanceof Error?error.message:String(error),5000)}
const codec=new ImageCodec(el('worker').textContent!)
const workspace=new ImageWorkspace()
const tabs=new TabStrip(workspace)
const imports=new ImageImports(workspace,data=>codec.decode(data))
let active:ImageTab
const canvas=el<HTMLCanvasElement>('image')
const view=new Viewport(canvas,el('overlay'),el('detail'),s=>{
    if(document.activeElement!==input('zoom'))input('zoom').value=Number((s*100).toFixed(2))+'%'
    pressed('fit',active.view.fitting)
    pressed('actual',!active.view.fitting&&s===1)
})
// One column per channel keeps byte and normalized values aligned with their levels.
const cells=Array.from('RGBA',channel=>{
    const level=document.createElement('div')
    level.className='bar'
    level.innerHTML='<b>'+channel+'</b><div><em></em></div>'
    el('bars').append(level)
    const cell=(row:string)=>{
        const value=document.createElement('span')
        value.dataset.channel=channel
        el(row).querySelector('code')!.append(value)
        return value
    }
    return {fill:level.querySelector('em')!,byte:cell('decimal'),float:cell('float')}
})
function show(){
    const point=active.point,rgba=active.rgba(),values=strings(rgba)
    view.inspect()
    for(const k of ['x','y'] as const)if(document.activeElement!==input(k))input(k).value=String(point[k])
    el('swatch').style.backgroundColor=values.hex.slice(0,7)
    el('hex').querySelector('code')!.textContent=values.hex
    el('hex').setAttribute('aria-label','Copy RGBA hex '+values.hex)
    el('decimal').setAttribute('aria-label','Copy decimal RGBA '+values.decimal)
    el('float').setAttribute('aria-label','Copy normalized RGBA '+values.float)
    cells.forEach(({fill,byte,float},i)=>{
        fill.style.width=rgba[i]/255*100+'%'
        byte.textContent=String(rgba[i])
        float.textContent=(rgba[i]/255).toFixed(4)
    })
    el('where').querySelector('code')!.textContent='X '+point.x+'  Y '+point.y
    el('image').setAttribute('aria-label',active.title+', X '+point.x+', Y '+point.y
        +', '+(active.sourceRead?'Source':'Result')+' RGBA '+values.decimal)
}
function renderPin(){
    const on=active.locked
    pressed('pin',on)
    el('pin').querySelector('span')!.textContent=on?'Pinned':'Live'
    el('pinHints').classList.toggle('pinned',on)
}
function pin(on:boolean){
    active.locked=on
    renderPin()
}
function renderReadout(){
    pressed('original',active.sourceRead);pressed('result',!active.sourceRead)
    show()
}
function update(){
    const {filter,layout}=active
    el('dims').textContent=layout.width+' × '+layout.height
    el('ev').textContent=filter.exposure.toFixed(1)+' EV'
    input('exposure').setAttribute('aria-valuetext',el('ev').textContent!)
    renderReadout()
    view.refresh()
}
function renderChannel(){
    for(const button of channels)button.setAttribute('aria-pressed',String(button.textContent===active.view.channel))
}
function channel(c:Channel){
    if(!active)return
    active.view.channel=c
    renderChannel()
    view.refresh();show()
}
function renderOrientation(){
    const {turn,mirror}=active.orientation
    // The internal mirror follows the rotation. A half turn plus a horizontal
    // reflection is a vertical flip, so describe it in screen coordinates.
    const labels=mirror
        ? ['Flipped horizontally','90° CW · Flip H','Flipped vertically','90° CW · Flip V']
        : ['Original','90° CW','180°','90° CCW']
    el('orientationPreview').replaceChildren(thumbnail(active.image,active.layout))
    el('orientationLabel').textContent=labels[turn]
    el<HTMLButtonElement>('restoreOrientation').disabled=!turn&&!mirror
}
function display(){
    const {image,filter,view:settings}=active
    el('format').textContent=image.format
    el('windowTitle').textContent=active.title
    el('format').title=image.bits+'-bit '+(image.format==='BMP'?'pixels':'samples')
    input('transfer').value=filter.transfer
    input('exposure').value=String(filter.exposure)
    input('gray').checked=filter.gray
    input('invert').checked=filter.invert
    renderBackground(settings.background)
    pressed('grid',settings.grid)
    renderPin()
    renderChannel()
    renderOrientation()
    view.bind(active)
    update()
}
workspace.onChange=()=>{
    const tab=workspace.current
    if(tab&&tab!==active){
        // Commit an in-progress coordinate edit to the previously displayed image.
        const focused=document.activeElement
        if(focused instanceof HTMLInputElement||focused instanceof HTMLSelectElement)focused.blur()
        drag=undefined
        canvas.classList.remove('moving')
        active=tab
        display()
        if(focused===el('open'))canvas.focus({preventScroll:true})
    }
    tabs.sync()
}
async function openImages(files:ImageSource[]){
    if(!files.length)return
    try{
        await ready
        const {failed,firstError}=await imports.open(files,(i,total)=>{
            toast(total===1?'Opening image…':'Opening '+i+' / '+total+'…',0)
        })
        toast(failed?(failed>1?failed+' files failed. First error: ':'')+firstError:'',5000)
    }catch(e){fail(e)}
}
async function sample(){
    const bytes=Uint8Array.from(atob(el('demo').textContent!),c=>c.charCodeAt(0))
    workspace.setSample('sunset-ridge.png',await codec.decode(bytes.buffer))
}
function paths(list:string[]){
    el('drop').hidden=true
    openImages(list.map(diskHandle))
}
async function copy(k:keyof ReturnType<typeof strings>){
    if(!active)return
    const text=strings(active.rgba())[k]
    try{
        if(desktop?.copyText)await desktop.copyText(text)
        else if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text)
        else throw Error()
        toast('Copied '+text,1400)
    }catch{
        const field=document.createElement('textarea')
        field.value=text;document.body.append(field);field.select()
        const success=document.execCommand('copy')
        field.remove()
        toast(success?'Copied '+text:'Clipboard unavailable')
    }
}
initIcons()
el('version').textContent='v'+BUILD_INFO.version
const controls=desktop?.windowControls
if(controls){
    const bar=el('titlebar'),name=el('appName'),maximize=el('max')
    const mark=name.querySelector('img')!
    mark.src=mark.dataset.desktopSrc!
    bar.prepend(name)
    bar.hidden=false
    click('min',controls.minimize);click('max',controls.toggleMaximize);click('close',controls.close)
    controls.onMaximized(max=>{
        maximize.title=max?'Restore':'Maximize'
        maximize.setAttribute('aria-label',maximize.title)
        maximize.innerHTML=icon(max?'restoreWindow':'max')
    })
}
click('open',async()=>{
    if(desktop)try{paths(await desktop.pick())}catch(e){fail(e)}
    else input('file').click()
})
input('file').onchange=()=>{
    openImages(Array.from(input('file').files??[],browserFile))
    input('file').value=''
}
desktop?.onDrop(paths)
window.addEventListener('dragover',e=>{e.preventDefault();el('drop').hidden=false})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)el('drop').hidden=true})
window.addEventListener('drop',e=>{
    e.preventDefault();el('drop').hidden=true
    const list=e.dataTransfer?.files
    if(list?.length)openImages(Array.from(list,browserFile))
    else toast('Drop PNG, JPEG or BMP images.')
})
window.addEventListener('paste',e=>{
    const files=(e as ClipboardEvent).clipboardData?.files
    if(files?.length){e.preventDefault();openImages(Array.from(files,browserFile))}
})
click('help',()=>{
    dialog.showModal()
    dialog.scrollTop=0
})
click('dismiss',()=>dialog.close())
click('restore',()=>{
    dialog.close()
    try{workspace.loadSample()}catch(e){fail(e)}
})
click('license',()=>{
    const pre=dialog.querySelector('pre')!
    if(!pre.textContent)pre.textContent=el('licenses').textContent
    pre.hidden=!pre.hidden
    el('license').setAttribute('aria-expanded',String(!pre.hidden))
    if(!pre.hidden)pre.scrollIntoView({block:'nearest'})
})
function panel(visible:boolean){
    if(!visible&&sidebar.contains(document.activeElement))el('panel').focus()
    sidebar.hidden=!visible
    el('panel').setAttribute('aria-expanded',String(visible))
    pressed('panel',visible)
}
const narrow=matchMedia('(max-width:52rem)')
const wrapped=matchMedia('(max-width:56rem)')
function layoutTools(){
    // Keep sequential focus in visual order when zoom controls wrap to a second row.
    const header=document.querySelector('header')!
    const utilities=header.querySelector('.utilities')!
    const zoom=header.querySelector('.zoomTools')!
    if(wrapped.matches)header.append(zoom)
    else header.insertBefore(zoom,utilities)
}
wrapped.addEventListener('change',layoutTools)
narrow.addEventListener('change',()=>panel(!narrow.matches))
layoutTools()
panel(!narrow.matches)
click('panel',()=>panel(sidebar.hidden))
function jumpTo(section:string,control:string){
    el(section).scrollIntoView({block:'start'})
    el(control).focus({preventScroll:true})
}
click('toAdjust',()=>jumpTo('adjust','transfer'))
click('toPixels',()=>jumpTo('pixels','pin'))
for(const mode of ['original','result'])click(mode,()=>{
    if(!active)return
    active.sourceRead=mode==='original'
    renderReadout()
})
for(const k of ['hex','decimal','float'] as const){
    el(k).insertAdjacentHTML('beforeend',icon('copy'))
    click(k,()=>copy(k))
}
for(const k of ['x','y','zoom'] as const){
    const field=input(k)
    let edited=false
    field.onfocus=()=>{edited=false;field.select()}
    field.oninput=()=>{edited=true}
    field.onkeydown=e=>{
        if(e.key==='Enter'||e.key==='Escape'){
            e.preventDefault()
            if(e.key==='Escape')edited=false
            field.blur()
        }
    }
    field.onblur=()=>{
        if(!active)return
        const val=Number(field.value.trim().replace(/%$/,''))
        if(k==='zoom'){
            if(edited){
                if(Number.isFinite(val)&&val>0)zoomTo(val/100)
                else toast('Enter a zoom percentage from 0.1 to 25600.')
            }
            field.value=Number((view.scale*100).toFixed(2))+'%'
        }else{
            const limit=k==='x'?active.layout.width:active.layout.height
            if(edited&&field.value.trim()&&Number.isInteger(val)&&val>=0&&val<limit){
                pin(true);pick({...active.point,[k]:val});view.reveal(active.point)
            }else if(edited)toast('Enter a whole number from 0 to '+(limit-1)+' for '+k.toUpperCase()+'.')
            field.value=String(active.point[k])
        }
    }
}
function zoomTo(n:number){
    view.zoom(n)
    if(active.locked)view.reveal(active.point,true)
}
// Pointer actions should leave Space available for Fit. Keyboard activation
// keeps focus on the button so that Space can still operate it normally.
function viewCommand(id:string,run:()=>void){
    el(id).onclick=e=>{
        if(!active)return
        if(e.detail>0||document.activeElement!==e.currentTarget)canvas.focus({preventScroll:true})
        run()
    }
}
viewCommand('pin',()=>pin(!active.locked))
viewCommand('minus',()=>zoomTo(view.scale/1.25))
viewCommand('plus',()=>zoomTo(view.scale*1.25))
viewCommand('fit',()=>view.fit())
viewCommand('actual',()=>zoomTo(1))
viewCommand('grid',()=>{
    const settings=active.view
    pressed('grid',settings.grid=!settings.grid)
    view.refresh()
    if(settings.grid&&view.scale<6*devicePixelRatio)toast('Grid appears at '+600*devicePixelRatio+'% zoom')
})
const renderBackground=backgroundMenu(value=>{
    if(!active)return
    active.view.background=value
    renderBackground(value)
    view.refresh();show()
})
for(const button of channels)button.onclick=()=>channel(button.textContent as Channel)
function applyOrientation(op:string){
    if(op==='restore')active.resetOrientation()
    else active.orient(op)
    if(active.view.fitting)view.fit()
    else view.reveal(active.point,true)
    renderOrientation()
    update()
}
for(const op of ['cw','ccw','horizontal','vertical'])viewCommand(op,()=>applyOrientation(op))
viewCommand('restoreOrientation',()=>applyOrientation('restore'))
for(const k of ['transfer','exposure','invert','gray'])input(k).oninput=()=>{
    if(!active)return
    active.adjust({transfer:input('transfer').value as Filter['transfer'],
        exposure:+input('exposure').value,invert:input('invert').checked,gray:input('gray').checked})
    update()
}
click('reset',()=>{
    if(!active)return
    active.reset()
    display()
})
function pick(point:Point){
    active.inspect(point)
    show()
}
let drag:{from:Point,last:Point,id:number,moved:boolean}|undefined
canvas.onwheel=e=>{
    e.preventDefault()
    if(!active)return
    canvas.focus({preventScroll:true})
    const delta=e.deltaY*(e.deltaMode?16:1)
    view.zoom(view.scale*Math.exp(-Math.max(-400,Math.min(400,delta))*.002),view.local(e))
    const p=view.hit(view.local(e))
    if(p&&!active.locked)pick(p)
}
canvas.onpointerdown=e=>{
    if(!active||drag||e.button>1)return
    canvas.focus({preventScroll:true})
    const from=view.local(e)
    drag={from,last:from,id:e.pointerId,moved:false}
    canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
    if(!active)return
    const p=view.local(e)
    if(drag){
        if(drag.id!==e.pointerId)return
        if(!drag.moved&&Math.hypot(p.x-drag.from.x,p.y-drag.from.y)<3*devicePixelRatio)return
        canvas.classList.add('moving')
        view.move(p.x-drag.last.x,p.y-drag.last.y)
        drag.moved=true;drag.last=p
    }else if(!active.locked){
        const target=view.hit(p),point=active.point
        if(target&&(target.x!==point.x||target.y!==point.y))pick(target)
    }
}
canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const p=view.hit(view.local(e))
    if(p&&!drag.moved&&e.button===0){
        const point=active.point
        pin(!(active.locked&&point.x===p.x&&point.y===p.y));pick(p)
    }
    drag=undefined;canvas.classList.remove('moving')
}
canvas.onlostpointercapture=()=>{drag=undefined;canvas.classList.remove('moving')}
window.addEventListener('keydown',e=>{
    if(dialog.open||!active||e.altKey||((e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)&&!e.ctrlKey&&!e.metaKey))return
    const key=e.key.toLowerCase()
    if(e.ctrlKey||e.metaKey){
        if(key==='tab'||e.code==='Tab'){e.preventDefault();workspace.step(e.shiftKey?-1:1);return}
        if(key==='w'&&desktop){e.preventDefault();workspace.close();return}
        if(key!=='c'&&key!=='o')return
        if(key==='c'&&e.target instanceof HTMLInputElement&&e.target.selectionStart!==e.target.selectionEnd)return
        e.preventDefault()
        if(key==='c')copy(e.shiftKey?'decimal':'hex')
        else el('open').click()
        return
    }
    if(key===' '&&e.target instanceof HTMLButtonElement)return
    if(key==='['||key===']'){e.preventDefault();workspace.step(key==='['?-1:1);return}
    if(key.startsWith('arrow')){
        e.preventDefault()
        const step=e.shiftKey?10:1
        active.nudge(key==='arrowleft'?-step:key==='arrowright'?step:0,
            key==='arrowup'?-step:key==='arrowdown'?step:0)
        renderPin();show()
        view.reveal(active.point)
    }else if(key==='escape')pin(false)
    else if(['r','a','b'].includes(key)||(key==='g'&&e.shiftKey))channel(active.view.channel===key.toUpperCase()?'RGBA':key.toUpperCase() as Channel)
    else{
        const map:Record<string,string>={'?':'help','1':'actual',f:'fit',' ':'fit',g:'grid',i:'panel','+':'plus','=':'plus','-':'minus',h:'horizontal',v:'vertical',p:'pin'}
        if(map[key]){e.preventDefault();el(map[key]).click()}
    }
})
let ready=sample().catch(fail)
workspace.onSampleNeeded=closing=>{
    ready=sample().then(()=>{
        if(closing)workspace.close(closing)
        else workspace.loadSample()
    }).catch(fail)
}
