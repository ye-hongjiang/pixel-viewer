import {offset,Point} from './pixels'
import type {Channel,ImageTab} from './workspace'
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
function preview(data:Uint8ClampedArray,i:number,channel:Channel,bg:number){
    if(channel==='RGBA'&&data[i+3]!==255){
        const alpha=data[i+3]/255
        for(let j=i;j<i+3;j++)data[j]=data[j]*alpha+bg*(1-alpha)
    }else if(channel.length===1){
        const v=data[i+'RGBA'.indexOf(channel)]
        data[i]=data[i+1]=data[i+2]=v
    }
    data[i+3]=255
}
export class Viewport {
    private tab!:ImageTab
    private get state(){return this.tab.view}
    private get left(){return this.state.left+this.canvas.width/2}
    private set left(x:number){this.state.left=x-this.canvas.width/2}
    private get top(){return this.state.top+this.canvas.height/2}
    private set top(y:number){this.state.top=y-this.canvas.height/2}
    private get size(){return this.tab.layout}
    get scale(){return this.state.scale}
    private frame=0
    private buffer?:ImageData
    private ratio=1
    constructor(private canvas:HTMLCanvasElement,private overlay:HTMLCanvasElement,
                private detail:HTMLCanvasElement,private onScale:(n:number)=>void){
        new ResizeObserver(()=>this.resize()).observe(canvas.parentElement!)
        window.addEventListener('resize',()=>this.resize())
        this.resize()
    }
    private resize(){
        const rect=this.canvas.getBoundingClientRect(),r=devicePixelRatio||1
        const w=Math.max(1,Math.round(rect.width*r)),h=Math.max(1,Math.round(rect.height*r))
        if(this.canvas.width===w && this.canvas.height===h && this.ratio===r)return
        this.canvas.width=this.overlay.width=w
        this.canvas.height=this.overlay.height=h
        this.ratio=r
        this.buffer=undefined
        if(this.tab)this.bind(this.tab)
    }
    bind(tab:ImageTab){
        this.tab=tab
        if(this.state.fitting)this.fit()
        else this.move(0,0)
    }
    fit(){
        const pad=2*Math.min(44*this.ratio,.055*Math.min(this.canvas.width,this.canvas.height))
        this.state.fitting=true
        this.state.scale=clamp(Math.min((this.canvas.width-pad)/this.size.width,
            (this.canvas.height-pad)/this.size.height),.001,256)
        this.left=Math.round((this.canvas.width-this.scale*this.size.width)/2)
        this.top=Math.round((this.canvas.height-this.scale*this.size.height)/2)
        this.refresh()
    }
    zoom(n:number,p?:Point){
        if(!Number.isFinite(n)||n<=0)return
        const next=clamp(n,.001,256)
        const {x,y}=p??{x:this.canvas.width/2,y:this.canvas.height/2}
        this.left=x-(x-this.left)*next/this.scale
        this.top=y-(y-this.top)*next/this.scale
        this.state.scale=next
        this.move(0,0)
    }
    move(x:number,y:number){
        this.state.fitting=false
        const edge=(p:number,w:number,n:number)=>{
            const pad=Math.min(32*this.ratio,n/2,w/2)
            return clamp(p,pad-n,w-pad)
        }
        this.left=edge(this.left+x,this.canvas.width,this.size.width*this.scale)
        this.top=edge(this.top+y,this.canvas.height,this.size.height*this.scale)
        this.refresh()
    }
    reveal(point:Point,center=false){
        const shift=(p:number,bounds:number)=>{
            const pad=Math.min(20*this.ratio+this.scale/2,bounds/2)
            return (center?bounds/2:clamp(p,pad,bounds-pad))-p
        }
        const dx=shift(this.left+(point.x+.5)*this.scale,this.canvas.width)
        const dy=shift(this.top+(point.y+.5)*this.scale,this.canvas.height)
        if(dx||dy)this.move(dx,dy)
    }
    local(e:MouseEvent){
        const box=this.canvas.getBoundingClientRect()
        return {x:(e.clientX-box.left)*this.ratio,y:(e.clientY-box.top)*this.ratio}
    }
    hit(p:Point){
        // Match the centre of the actual device pixel drawn under the cursor.
        const x=Math.floor((Math.floor(p.x)+.5-this.left)/this.scale)
        const y=Math.floor((Math.floor(p.y)+.5-this.top)/this.scale)
        if(x>=0&&y>=0&&x<this.size.width&&y<this.size.height)return {x,y}
    }
    refresh(){
        this.onScale(this.scale)
        if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.paint();this.marker()})
    }
    private bg(x:number,y:number){
        const n=10*this.ratio
        return this.state.background==='checker'?((Math.floor(x/n)+Math.floor(y/n))%2?158:203)
            :this.state.background==='white'?255:0
    }
    private paint(){
        const {canvas,scale,left,top,size}=this
        const {write,view:{channel}}=this.tab
        const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height
        const edge=(v:number,n:number)=>clamp(Math.ceil(v-.5),0,n)
        const x0=edge(left,w),y0=edge(top,h)
        const x1=edge(left+size.width*scale,w),y1=edge(top+size.height*scale,h)
        const dw=x1-x0,dh=y1-y0
        ctx.clearRect(0,0,w,h)
        if(!dw||!dh)return
        if(!this.buffer||this.buffer.width!==dw||this.buffer.height!==dh)
            this.buffer=ctx.createImageData(dw,dh)
        const data=this.buffer.data
        const columns=new Int32Array(dw)
        const col=(x:number)=>clamp(Math.floor((x+.5-left)/scale),0,size.width-1)
        const row=(y:number)=>clamp(Math.floor((y+.5-top)/scale),0,size.height-1)
        for(let x=x0;x<x1;x++)columns[x-x0]=col(x)*size.dx
        let i=0
        for(let y=y0;y<y1;y++){
            const base=size.start+row(y)*size.dy
            for(let x=x0;x<x1;x++,i+=4){
                write(base+columns[x-x0],data,i)
                if(channel!=='RGBA'||data[i+3]!==255)preview(data,i,channel,this.bg(x,y))
            }
        }
        ctx.putImageData(this.buffer,x0,y0)
        if(this.state.grid&&scale>=6*this.ratio){
            ctx.fillStyle='rgba(12,16,24,.38)'
            for(let x=col(x0)+1;x<=col(x1-1);x++)ctx.fillRect(Math.ceil(left+x*scale-.5),y0,1,dh)
            for(let y=row(y0)+1;y<=row(y1-1);y++)ctx.fillRect(x0,Math.ceil(top+y*scale-.5),dw,1)
        }
    }
    private marker(){
        const {point}=this.tab
        const {overlay,scale,ratio:r}=this,ctx=overlay.getContext('2d')!
        ctx.clearRect(0,0,overlay.width,overlay.height)
        const cx=Math.round(this.left+(point.x+.5)*scale),cy=Math.round(this.top+(point.y+.5)*scale)
        const d=Math.max(4*r,scale/2)
        ctx.beginPath()
        ctx.rect(cx-d,cy-d,d*2,d*2)
        if(scale<20*r)for(const sign of [-1,1]){
            ctx.moveTo(cx+sign*(d+2*r),cy);ctx.lineTo(cx+sign*(d+10*r),cy)
            ctx.moveTo(cx,cy+sign*(d+2*r));ctx.lineTo(cx,cy+sign*(d+10*r))
        }
        ctx.lineWidth=3*r;ctx.strokeStyle='#151519';ctx.stroke()
        ctx.lineWidth=1.45*r;ctx.strokeStyle='white';ctx.stroke()
    }
    inspect(){
        this.marker()
        const {size,detail}=this
        const {point,write,view:{channel}}=this.tab
        const ctx=detail.getContext('2d')!
        const colors=new Uint8ClampedArray(4)
        ctx.clearRect(0,0,detail.width,detail.height)
        for(let j=0;j<5;j++)for(let i=0;i<13;i++){
            const x=point.x+i-6,y=point.y+j-2
            if(x<0||y<0||x>=size.width||y>=size.height)continue
            write(offset(size,{x,y}),colors,0)
            preview(colors,0,channel,this.bg(i*10*this.ratio,j*10*this.ratio))
            ctx.fillStyle='rgb('+colors.slice(0,3).join(',')+')'
            ctx.fillRect(i*40,j*40,40,40)
            ctx.strokeStyle='#12132140';ctx.lineWidth=2;ctx.strokeRect(i*40,j*40,40,40)
        }
        ctx.lineWidth=8;ctx.strokeStyle='#141417';ctx.strokeRect(240,80,40,40)
        ctx.lineWidth=4;ctx.strokeStyle='white';ctx.strokeRect(240,80,40,40)
    }
}
