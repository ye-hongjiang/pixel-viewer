import type {DecodeReply,DecodeRequest,Plane} from './protocol'

interface Core {
    HEAPU8:Uint8Array; HEAPU32:Uint32Array
    _malloc(n:number):number; _free(p:number):void
    _decode(p:number,n:number,meta:number):number; _last_error():number; UTF8ToString(p:number):string
}
declare const bootCore:()=>Promise<Core>
let engine:Promise<Core>|undefined

function decode(core:Core,data:ArrayBuffer):Plane{
    // Reserve five uint32 metadata fields followed by the file contents.
    const meta=core._malloc(20+data.byteLength)
    if(!meta)throw Error('Not enough memory for this image.')
    const ptr=meta+20
    let decoded=0
    try{
        core.HEAPU8.set(new Uint8Array(data),ptr)
        decoded=core._decode(ptr,data.byteLength,meta)
        if(!decoded)throw Error(core.UTF8ToString(core._last_error()))
        const [w,h,bits,channels,kind]=core.HEAPU32.subarray(meta/4,meta/4+5)
        const bytes=core.HEAPU8.slice(decoded,decoded+4*w*h)
        const format=['','PNG','JPEG','BMP'][kind]
        return {w,h,bits,channels,format,bytes}
    }finally{
        if(decoded)core._free(decoded)
        core._free(meta)
    }
}

function reply(message:DecodeReply){
    if('error' in message)postMessage(message)
    else postMessage(message,[message.plane.bytes.buffer])
}

self.onmessage=async({data:{id,data}}:MessageEvent<DecodeRequest>)=>{
    try{
        engine??=bootCore().catch(e=>{engine=undefined;throw e})
        reply({id,plane:decode(await engine,data)})
    }catch(e){
        reply({id,error:e instanceof Error?e.message:'Cannot process this image.'})
    }
}
