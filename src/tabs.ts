import type {ImageTab,ImageWorkspace} from './workspace'
import {icon} from './icons'
import {thumbnail} from './thumbnail'

export class TabStrip {
    private rows=new Map<ImageTab,ReturnType<TabStrip['createRow']>>()
    private strip=document.getElementById('tabs')!
    private prev=document.getElementById('prevTab')!
    private next=document.getElementById('nextTab')!
    private panel=document.getElementById('workspace')!
    constructor(private workspace:ImageWorkspace){
        this.prev.onclick=()=>workspace.step(-1)
        this.next.onclick=()=>workspace.step(1)
        this.strip.onwheel=e=>{
            if(this.strip.scrollWidth>this.strip.clientWidth&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){
                e.preventDefault()
                this.strip.scrollLeft+=e.deltaY*(e.deltaMode?16:1)
            }
        }
        new ResizeObserver(()=>this.reveal()).observe(this.strip)
    }

    sync(){
        const {tabs,current}=this.workspace
        const focused=document.activeElement?.getAttribute('role')==='tab'&&this.strip.contains(document.activeElement)
        const open=new Set(tabs)
        for(const [tab,{row}] of this.rows)if(!open.has(tab)){
            row.remove()
            this.rows.delete(tab)
        }
        this.prev.hidden=this.next.hidden=tabs.length<2
        for(const tab of tabs){
            let entry=this.rows.get(tab)
            if(!entry){
                entry=this.createRow(tab)
                this.rows.set(tab,entry)
            }
            const {row,button,close}=entry
            const selected=tab===current
            if(button.getAttribute('aria-selected')!==String(selected)){
                row.classList.toggle('selected',selected)
                button.setAttribute('aria-selected',String(selected))
                button.tabIndex=selected?0:-1
            }
            if(tab.sample)close.hidden=tabs.length===1
            if(selected){
                this.panel.setAttribute('aria-labelledby',button.id)
                if(focused)button.focus({preventScroll:true})
            }
        }
        this.reveal()
    }
    private reveal(){
        const tab=this.workspace.current
        if(tab)this.rows.get(tab)?.row.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    private createRow(tab:ImageTab){
        const {title,image,sample}=tab
        const row=document.createElement('div'),button=document.createElement('button')
        const close=document.createElement('button'),label=document.createElement('span')
        row.className='tab'
        row.setAttribute('role','presentation')
        button.id='image-tab-'+tab.id
        button.setAttribute('role','tab')
        button.setAttribute('aria-controls','workspace')
        button.setAttribute('aria-label',title)
        button.title=title+'  ·  '+image.w+' × '+image.h
        label.textContent=title
        button.append(thumbnail(image),label)
        if(sample){
            const badge=document.createElement('small')
            badge.textContent='Sample'
            button.append(badge)
        }
        close.innerHTML=icon('close')
        close.className='closeTab'
        close.title='Close '+title
        close.setAttribute('aria-label',close.title)
        close.tabIndex=-1
        button.onclick=()=>this.workspace.select(tab)
        button.onkeydown=e=>{
            if(!['ArrowLeft','ArrowRight','Home','End','Delete'].includes(e.key))return
            e.preventDefault();e.stopPropagation()
            const {tabs}=this.workspace
            if(e.key==='Delete')this.workspace.close()
            else if(e.key==='Home')this.workspace.select(tabs[0])
            else if(e.key==='End')this.workspace.select(tabs[tabs.length-1])
            else this.workspace.step(e.key==='ArrowRight'?1:-1)
        }
        // A mouse click returns the arrows to pixel stepping. Keyboard focus stays on the tablist.
        button.onmousedown=e=>{
            if(e.button===0){
                if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
                e.preventDefault()
            }
        }
        close.onclick=()=>this.workspace.close(tab)
        row.onmousedown=e=>{if(e.button===1)e.preventDefault()}
        row.onmouseup=e=>{if(e.button===1)this.workspace.close(tab)}
        row.append(button,close)
        this.strip.append(row)
        return {row,button,close}
    }
}
