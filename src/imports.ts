import type {Plane} from './protocol'
import type {ImageWorkspace} from './workspace'

type ImageFile={name:string,size:number,arrayBuffer():Promise<ArrayBuffer>}
export type ImageSource={name:string,getFile():Promise<ImageFile>}
export function browserFile(file:ImageFile):ImageSource{
    return {name:file.name,async getFile(){return file}}
}

type Progress=(index:number,total:number)=>void
export class ImageImports {
    private queue=Promise.resolve()
    constructor(private workspace:ImageWorkspace,private decode:(data:ArrayBuffer)=>Promise<Plane>){}

    open(sources:readonly ImageSource[],progress?:Progress){
        const batch=this.queue.then(()=>this.readBatch(sources,progress))
        // A rejected batch still releases the next one.
        this.queue=batch.then(()=>{},()=>{})
        return batch
    }
    private async readBatch(sources:readonly ImageSource[],progress?:Progress){
        let opened=0,firstError=''
        for(const [i,source] of sources.entries()){
            progress?.(i+1,sources.length)
            try{
                const file=await source.getFile()
                if(file.size>256*1024**2)throw Error('Choose a file up to 256 MiB.')
                const image=await this.decode(await file.arrayBuffer())
                this.workspace.add(file.name,image,opened===0)
                opened++
            }catch(e){
                if(!firstError)firstError=source.name+' — '+(e instanceof Error?e.message:String(e))
            }
        }
        return {opened,failed:sources.length-opened,firstError}
    }
}
