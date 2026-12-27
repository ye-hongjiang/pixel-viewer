import type {DecodeReply,DecodeRequest,Plane} from './protocol'

type Pending={resolve:(plane:Plane)=>void,reject:(error:Error)=>void}

export class ImageCodec {
    private script:Blob
    private worker?:Worker
    private serial=0
    private pending=new Map<number,Pending>()

    constructor(script:string){
        this.script=new Blob([script],{type:'text/javascript'})
    }

    // The worker takes ownership of the file buffer.
    decode(data:ArrayBuffer):Promise<Plane>{
        return new Promise((resolve,reject)=>{
            const worker=this.worker??=this.start()
            const request:DecodeRequest={id:++this.serial,data}
            this.pending.set(request.id,{resolve,reject})
            try{
                worker.postMessage(request,[data])
            }catch(e){
                this.pending.delete(request.id)
                reject(e)
            }
        })
    }

    private start(){
        const url=URL.createObjectURL(this.script)
        let worker:Worker
        try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
        worker.onmessage=({data}:MessageEvent<DecodeReply>)=>{
            const task=this.pending.get(data.id)
            if(!task)return
            this.pending.delete(data.id)
            if('error' in data)task.reject(Error(data.error))
            else task.resolve(data.plane)
        }
        worker.onerror=worker.onmessageerror=()=>{
            if(this.worker!==worker)return
            this.worker=undefined
            worker.terminate()
            const error=Error('Image worker failed. Try opening the image again.')
            for(const task of this.pending.values())task.reject(error)
            this.pending.clear()
        }
        return worker
    }
}
