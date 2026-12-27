import {icon} from './icons'

// Keep the menu in the toolbar's tab order, even when its row wraps.
export function backgroundMenu(select:(value:string)=>void){
    const trigger=document.getElementById('background') as HTMLButtonElement
    const menu=document.getElementById('backgroundMenu')!
    const choices=Array.from(menu.querySelectorAll('button'))
    trigger.insertAdjacentHTML('beforeend',icon('down'))

    function close(restoreFocus=false){
        if(menu.hidden)return
        menu.hidden=true
        trigger.setAttribute('aria-expanded','false')
        if(restoreFocus)trigger.focus({preventScroll:true})
    }
    function render(value:string){
        close()
        trigger.value=value
        for(const item of choices){
            const checked=item.value===value
            item.setAttribute('aria-checked',String(checked))
            if(checked)trigger.title='Transparency background ('+item.textContent!.trim()+')'
        }
    }
    function position(){
        if(menu.hidden)return
        const rect=trigger.getBoundingClientRect()
        if(rect.bottom<=0||rect.top>=innerHeight)return close()
        const below=innerHeight-rect.bottom,above=rect.top
        const up=below<menu.scrollHeight+16&&above>below
        menu.style.maxHeight=Math.max(0,(up?above:below)-16)+'px'
        menu.style.top=(up?rect.top-8-menu.offsetHeight:rect.bottom+8)+'px'
        menu.style.left=Math.max(8,Math.min(rect.right,innerWidth-8)-menu.offsetWidth)+'px'
    }
    function open(){
        menu.hidden=false
        trigger.setAttribute('aria-expanded','true')
        position()
        choices.find(item=>item.value===trigger.value)!.focus()
    }
    trigger.onclick=()=>menu.hidden?open():close()
    trigger.onkeydown=e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            e.stopPropagation()
            open()
        }
    }
    for(const item of choices){
        item.insertAdjacentHTML('beforeend',icon('check'))
        item.onclick=()=>{
            close(true)
            select(item.value)
        }
    }
    menu.onkeydown=e=>{
        if(e.ctrlKey||e.metaKey||e.altKey)return
        // Menu navigation must never move or release a pinned pixel.
        e.stopPropagation()
        const i=choices.indexOf(document.activeElement as HTMLButtonElement)
        const n=choices.length
        switch(e.key){
            case 'Tab': close(true);return
            case 'Escape': close(true);break
            case 'Home': choices[0].focus();break
            case 'End': choices[n-1].focus();break
            case 'ArrowDown': choices[(i+1)%n].focus();break
            case 'ArrowUp': choices[(i+n-1)%n].focus();break
            default:
                if(e.key.length===1&&e.key!==' ')
                    choices.find(item=>item.textContent!.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus()
                else return
        }
        e.preventDefault()
    }
    function outside(e:Event){
        if(!menu.hidden&&!trigger.contains(e.target as Node)&&!menu.contains(e.target as Node))close()
    }
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('focusin',outside)
    window.addEventListener('blur',()=>close())
    window.addEventListener('resize',()=>close(true))
    window.addEventListener('scroll',position)
    return render
}
