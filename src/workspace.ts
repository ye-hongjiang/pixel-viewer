import {identity,layout,neutral,offset,oriented,position,processor} from './pixels'
import type {Filter,Layout,Point,Pose} from './pixels'
import type {Plane} from './protocol'

export type Channel='RGBA'|'RGB'|'R'|'G'|'B'|'A'

export class ImageTab {
    // Store translation relative to the viewport centre, even while another tab is visible.
    readonly view={scale:1,left:0,top:0,fitting:true,channel:'RGBA' as Channel,grid:true,background:'checker'}
    locked=false
    sourceRead=false
    private pose=identity()
    private colors=neutral()
    private mapping:Layout
    private sourceIndex:number
    private process:ReturnType<typeof processor>

    constructor(readonly id:number,readonly name:string,readonly title:string,
                readonly image:Plane,readonly sample:boolean){
        this.mapping=layout(image,this.pose)
        this.process=processor(image,this.colors)
        const x=sample?Math.min(109,image.w-1):Math.floor(image.w/2)
        const y=sample?Math.min(70,image.h-1):Math.floor(image.h/2)
        this.sourceIndex=y*image.w+x
    }

    get layout(){return this.mapping}
    get orientation():Readonly<Pose>{return this.pose}
    get filter():Readonly<Filter>{return this.colors}
    get write(){return this.process}
    // Keeping the source index stable makes every rotation and reflection preserve the picked texel.
    get point(){return position(this.mapping,this.sourceIndex)}
    inspect(point:Point){
        const {x,y}=point
        if(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<this.mapping.width&&y<this.mapping.height)
            this.sourceIndex=offset(this.mapping,point)
    }
    nudge(dx:number,dy:number){
        const {x,y}=this.point
        this.inspect({x:Math.max(0,Math.min(this.mapping.width-1,x+dx)),
                      y:Math.max(0,Math.min(this.mapping.height-1,y+dy))})
        this.locked=true
    }
    rgba(){
        const at=this.sourceIndex*4
        if(this.sourceRead)return this.image.bytes.slice(at,at+4)
        const result=new Uint8Array(4)
        this.process(this.sourceIndex,result,0)
        return result
    }
    adjust(filter:Filter){
        this.colors={...filter}
        this.process=processor(this.image,this.colors)
        this.sourceRead=false
    }
    orient(op:string){
        this.pose=oriented(this.pose,op)
        this.mapping=layout(this.image,this.pose)
    }
    resetOrientation(){
        this.pose=identity()
        this.mapping=layout(this.image,this.pose)
    }
    reset(){
        if(this.pose.turn||this.pose.mirror)this.view.fitting=true
        this.resetOrientation()
        this.adjust(neutral())
    }
}

export class ImageWorkspace {
    private list:ImageTab[]=[]
    private active?:ImageTab
    private sample?:{name:string,image:Plane}
    private serial=0
    onChange=()=>{}
    onSampleNeeded: (closing?:ImageTab)=>void=()=>{}

    constructor(private readonly byteLimit=1024**3){}
    get tabs():readonly ImageTab[]{return this.list}
    get current(){return this.active}

    setSample(name:string,image:Plane){
        this.sample={name,image}
        if(!this.active)this.loadSample()
    }
    loadSample(){
        const tab=this.list.find(t=>t.sample)
        if(tab)this.select(tab)
        else if(this.sample)this.insert(this.sample.name,this.sample.image,true,true)
        else this.onSampleNeeded()
    }
    add(name:string,image:Plane,activate=true){
        return this.insert(name,image,false,activate)
    }
    private insert(name:string,image:Plane,sample:boolean,activate:boolean){
        // Check the resulting set before replacing the initial sample. Failure leaves it intact.
        const replacing=!sample&&this.list.length===1&&this.list[0].sample
        const keep=replacing?[]:this.list
        const used=keep.reduce((sum,t)=>sum+t.image.bytes.byteLength,0)
        if(used+image.bytes.byteLength>this.byteLimit)
            throw Error('Open images would exceed 1 GiB. Close some tabs and try again.')
        const titles=new Set(keep.map(t=>t.title))
        let title=name
        for(let i=2;titles.has(title);i++)title=name+' ('+i+')'
        const tab=new ImageTab(++this.serial,name,title,image,sample)
        this.list=[...keep,tab]
        if(activate||replacing||!this.active)this.active=tab
        this.onChange()
        return tab
    }
    select(tab:ImageTab){
        if(!this.list.includes(tab))return
        this.active=tab
        this.onChange()
    }
    step(delta:number){
        if(!this.active)return
        const n=this.list.length
        this.select(this.list[((this.list.indexOf(this.active)+delta)%n+n)%n])
    }
    close(tab=this.active){
        if(!tab)return
        const index=this.list.indexOf(tab)
        if(index<0||this.list.length===1&&tab.sample)return
        // A failed startup must not strand the last user image or discard it during a retry.
        if(this.list.length===1&&!this.sample)return this.onSampleNeeded(tab)
        this.list.splice(index,1)
        if(tab===this.active)this.active=this.list[index]??this.list[index-1]
        if(!this.active)this.loadSample()
        else this.onChange()
    }
}
